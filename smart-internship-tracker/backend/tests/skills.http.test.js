jest.mock('../src/models/User', () => require('./helpers/fakeUserModel'));
jest.mock('../src/models/Resume', () => require('./helpers/fakeResumeModel'));
jest.mock('../src/models/Roadmap', () => require('./helpers/fakeRoadmapModel'));
jest.mock('../src/models/Notification', () => require('./helpers/fakeNotificationModel'));
jest.mock('../src/models/NotificationSettings', () => require('./helpers/fakeSettingsModel'));
// Internship fake that honours { status } so "only ACTIVE listings count as demand" is really tested.
jest.mock('../src/models/Internship', () => {
  let store = [];
  const chain = (v) => { const p = Promise.resolve(v); ['select', 'limit', 'sort'].forEach((m) => { p[m] = () => p; }); p.lean = () => p; return p; };
  return { __reset: () => { store = []; }, __add: (d) => store.push({ status: 'ACTIVE', ...d }), find: (f = {}) => chain(store.filter((d) => !f.status || d.status === f.status).map((d) => ({ ...d }))) };
});
jest.mock('../src/services/geminiClient', () => {
  const ApiErr = require('../src/utils/ApiError');
  class GeminiError extends ApiErr { constructor(code, technical) { super(502, 'The AI returned a roadmap we could not use. Please try again.', undefined, code); this.technical = technical; } }
  return { generateText: jest.fn(), isConfigured: jest.fn(() => true), GeminiError };
});

const request = require('supertest');
const app = require('../src/app');
const FakeUser = require('./helpers/fakeUserModel');
const FakeResume = require('./helpers/fakeResumeModel');
const FakeRoadmap = require('./helpers/fakeRoadmapModel');
const FakeNotification = require('./helpers/fakeNotificationModel');
const FakeInternship = require('../src/models/Internship');
const gemini = require('../src/services/geminiClient');
const ApiError = require('../src/utils/ApiError');

async function login(email = 'a@example.com') {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/register').send({ name: 'Asha', email, password: 'Password123' });
  return { agent, id: res.body.data.user._id };
}
const giveResume = (userId, skills) => FakeResume.create({ user: userId, isActive: true, skills, extractedSkills: skills, originalName: 'cv.pdf', storedName: 'x.pdf', size: 1 });
const item = (skill) => ({ skill, why: 'Because it matters', topics: ['basics'], exercises: ['practice'], project: 'Build a thing', weeks: 2, resources: [{ title: 'Official docs', type: 'docs' }] });
const answer = (...skills) => JSON.stringify({ summary: 'Your plan', skills: skills.map(item) });

beforeEach(() => {
  FakeUser.__reset(); FakeResume.__reset(); FakeRoadmap.__reset(); FakeInternship.__reset(); FakeNotification.__reset();
  gemini.generateText.mockReset(); gemini.isConfigured.mockReturnValue(true);
  FakeInternship.__add({ title: 'Backend Developer Intern', skills: ['Java', 'SQL', 'Docker'] });
  FakeInternship.__add({ title: 'Backend Intern', skills: ['Java', 'Spring Boot', 'SQL'] });
  FakeInternship.__add({ title: 'Frontend Intern', skills: ['React', 'JavaScript'] });
  FakeInternship.__add({ title: 'Backend Old Listing', skills: ['COBOL', 'COBOL2'], status: 'EXPIRED' }); // must NOT count
  FakeInternship.__add({ title: 'Backend Mystery', skills: [] });
});

test('every skills endpoint requires login', async () => {
  for (const [m, u] of [['get', '/api/skills/meta'], ['get', '/api/skills/overview'], ['get', '/api/skills/demand'], ['get', '/api/skills/gap'], ['get', '/api/skills/roadmap'], ['post', '/api/skills/roadmap'], ['patch', '/api/skills/roadmap/x/progress']]) {
    expect((await request(app)[m](u)).status).toBe(401);
  }
});

describe('market demand', () => {
  test('counts only ACTIVE listings; role filter uses the title', async () => {
    const { agent } = await login();
    const all = (await agent.get('/api/skills/demand')).body.data;
    expect(all).toMatchObject({ totalInternships: 4, withSkills: 3 });
    expect(all.skills.find((s) => s.skill === 'COBOL')).toBeUndefined();
    expect(all.skills[0]).toEqual({ skill: 'Java', count: 2, percent: 67 });
    const be = (await agent.get('/api/skills/demand?role=BACKEND')).body.data;
    expect(be.role.label).toBe('Backend Developer');
    expect(be.totalInternships).toBe(3);
    expect(be.skills.map((s) => s.skill)).not.toContain('React');
  });
  test('unknown role -> 400', async () => {
    const { agent } = await login();
    expect((await agent.get('/api/skills/demand?role=WIZARD')).status).toBe(400);
  });
  test('empty database -> empty list, no invented numbers', async () => {
    FakeInternship.__reset();
    const { agent } = await login();
    expect((await agent.get('/api/skills/demand')).body.data).toMatchObject({ totalInternships: 0, skills: [] });
  });
});

describe('gap', () => {
  test('without a resume', async () => {
    const { agent } = await login();
    const d = (await agent.get('/api/skills/gap?role=BACKEND')).body.data;
    expect(d.hasResume).toBe(false);
  });
  test('with a resume: existing / missing / coverage / priority', async () => {
    const { agent, id } = await login();
    await giveResume(id, ['Java', 'Git']);
    const d = (await agent.get('/api/skills/gap?role=BACKEND')).body.data;
    expect(d.existing.map((s) => s.skill)).toEqual(['Java']);
    expect(d.missing.map((s) => s.skill)).toEqual(['SQL', 'Docker', 'Spring Boot']);
    expect(d.coverage).toBe(25);
    expect(d.priority[0]).toBe('SQL');
  });
});

describe('roadmap generation', () => {
  test('needs a resume, real demand, and something missing (Gemini is not called otherwise)', async () => {
    const { agent, id } = await login();
    expect((await agent.post('/api/skills/roadmap').send({ role: 'BACKEND' })).status).toBe(422); // no resume
    await giveResume(id, ['Java', 'SQL', 'Docker', 'Spring Boot']);
    const done = await agent.post('/api/skills/roadmap').send({ role: 'BACKEND' });
    expect(done.status).toBe(422);
    expect(done.body.message).toMatch(/already hold every skill/);
    FakeInternship.__reset();
    expect((await agent.post('/api/skills/roadmap').send({ role: 'BACKEND' })).body.message).toMatch(/nothing real to base/);
    expect(gemini.generateText).not.toHaveBeenCalled();
  });

  test('rejects unknown role and missing role', async () => {
    const { agent, id } = await login();
    await giveResume(id, ['Java']);
    expect((await agent.post('/api/skills/roadmap').send({ role: 'WIZARD' })).status).toBe(400);
    expect((await agent.post('/api/skills/roadmap').send({})).status).toBe(400);
  });

  test('asks Gemini only about the skills our code found missing, and stores the validated answer', async () => {
    const { agent, id } = await login();
    await giveResume(id, ['Java']);
    gemini.generateText.mockResolvedValue(answer('Docker', 'SQL', 'Spring Boot'));
    const res = await agent.post('/api/skills/roadmap').send({ role: 'BACKEND' });
    expect(res.status).toBe(201);
    const prompt = gemini.generateText.mock.calls[0][0];
    expect(prompt).toContain('- SQL: 2 listings');
    expect(prompt).toContain('Backend Developer');
    expect(prompt).not.toMatch(/React|COBOL/); // not in this role's demand
    const rm = res.body.data.roadmap;
    expect(rm.items.map((i) => i.skill)).toEqual(['Docker', 'SQL', 'Spring Boot']); // Gemini's order is the learning sequence
    expect(rm.totalWeeks).toBe(6); // summed by the backend
    expect(rm.progress).toEqual({ total: 3, completed: 0, percent: 0 });
    expect(rm.basedOn.missingSkills.sort()).toEqual(['Docker', 'SQL', 'Spring Boot']);
    expect((await agent.get('/api/skills/roadmap?role=BACKEND')).body.data.roadmap.items).toHaveLength(3);
  });

  test('a roadmap notification is created per generation; a failed generation creates none', async () => {
    const { agent, id } = await login();
    await giveResume(id, ['Java']);
    gemini.generateText.mockRejectedValueOnce(new ApiError(502, 'down'));
    await agent.post('/api/skills/roadmap').send({ role: 'BACKEND' });
    expect(FakeNotification.__all()).toHaveLength(0);
    gemini.generateText.mockResolvedValue(answer('Docker', 'SQL', 'Spring Boot'));
    await agent.post('/api/skills/roadmap').send({ role: 'BACKEND' });
    expect(FakeNotification.__all()).toHaveLength(1);
    expect(FakeNotification.__all()[0]).toMatchObject({ type: 'ROADMAP_UPDATE', link: '/skills?role=BACKEND' });
    await agent.post('/api/skills/roadmap').send({ role: 'BACKEND' }); // regenerate = a new event
    expect(FakeNotification.__all()).toHaveLength(2);
  });

  test('invalid answer -> one retry; then a clear 502 and nothing is saved', async () => {
    const { agent, id } = await login();
    await giveResume(id, ['Java']);
    gemini.generateText.mockResolvedValueOnce('here is some prose').mockResolvedValueOnce(answer('Docker', 'SQL', 'Spring Boot'));
    expect((await agent.post('/api/skills/roadmap').send({ role: 'BACKEND' })).status).toBe(201);
    expect(gemini.generateText).toHaveBeenCalledTimes(2);

    FakeRoadmap.__reset(); gemini.generateText.mockReset();
    gemini.generateText.mockResolvedValue(answer('Docker')); // always incomplete
    const bad = await agent.post('/api/skills/roadmap').send({ role: 'BACKEND' });
    expect(bad.status).toBe(502);
    expect(bad.body.message).toMatch(/could not use/);
    expect(bad.body.code).toBe('AI_INVALID_ROADMAP');
    expect(gemini.generateText).toHaveBeenCalledTimes(2);
    expect(FakeRoadmap.__all()).toHaveLength(0);
  });

  test('Gemini API failures are passed through gracefully and are not retried as bad answers', async () => {
    const { agent, id } = await login();
    await giveResume(id, ['Java']);
    gemini.generateText.mockRejectedValue(new ApiError(503, 'AI roadmap generation is not available right now. Please try again later.', undefined, 'AI_NOT_CONFIGURED'));
    const res = await agent.post('/api/skills/roadmap').send({ role: 'BACKEND' });
    expect(res.status).toBe(503);
    expect(res.body.code).toBe('AI_NOT_CONFIGURED');
    expect(res.body.message).not.toContain('GEMINI_API_KEY');
    expect(gemini.generateText).toHaveBeenCalledTimes(1);
  });

  test('regenerating replaces the plan and keeps progress for skills that remain', async () => {
    const { agent, id } = await login();
    await giveResume(id, ['Java']);
    gemini.generateText.mockResolvedValue(answer('Docker', 'SQL', 'Spring Boot'));
    const rm = (await agent.post('/api/skills/roadmap').send({ role: 'BACKEND' })).body.data.roadmap;
    await agent.patch(`/api/skills/roadmap/${rm._id}/progress`).send({ skill: 'SQL', completed: true });
    await agent.patch(`/api/skills/roadmap/${rm._id}/progress`).send({ skill: 'Docker', completed: true });
    await giveResume(id, ['Java', 'Docker']); // second active resume in the fake; skills now include Docker (so Docker is no longer missing)
    FakeResume.__all().find((r) => r.skills.length === 1).isActive = false;
    gemini.generateText.mockResolvedValue(answer('SQL', 'Spring Boot'));
    const again = (await agent.post('/api/skills/roadmap').send({ role: 'BACKEND' })).body.data.roadmap;
    expect(FakeRoadmap.__all()).toHaveLength(1); // same record, not a second one
    expect(again.items.map((i) => i.skill)).toEqual(['SQL', 'Spring Boot']);
    expect(again.completedSkills).toEqual(['SQL']); // Docker progress dropped (no longer in the plan), SQL kept
  });
});

describe('progress and ownership', () => {
  let agent; let other; let rm;
  beforeEach(async () => {
    ({ agent, id: global.__uid } = await login('a@example.com'));
    other = (await login('b@example.com')).agent;
    await giveResume(global.__uid, ['Java']);
    gemini.generateText.mockResolvedValue(answer('Docker', 'SQL', 'Spring Boot'));
    rm = (await agent.post('/api/skills/roadmap').send({ role: 'BACKEND' })).body.data.roadmap;
  });

  test('mark done and undo; progress is computed', async () => {
    let r = (await agent.patch(`/api/skills/roadmap/${rm._id}/progress`).send({ skill: 'docker', completed: true })).body.data.roadmap;
    expect(r.completedSkills).toEqual(['Docker']);
    expect(r.progress).toEqual({ total: 3, completed: 1, percent: 33 });
    r = (await agent.patch(`/api/skills/roadmap/${rm._id}/progress`).send({ skill: 'Docker', completed: false })).body.data.roadmap;
    expect(r.progress.completed).toBe(0);
  });
  test('skill not in the roadmap, bad body, bad id', async () => {
    expect((await agent.patch(`/api/skills/roadmap/${rm._id}/progress`).send({ skill: 'COBOL', completed: true })).status).toBe(400);
    expect((await agent.patch(`/api/skills/roadmap/${rm._id}/progress`).send({ skill: 'SQL', completed: 'yes' })).status).toBe(400);
    expect((await agent.patch('/api/skills/roadmap/nope/progress').send({ skill: 'SQL', completed: true })).status).toBe(400);
  });
  test('another student cannot read or change it', async () => {
    expect((await other.patch(`/api/skills/roadmap/${rm._id}/progress`).send({ skill: 'SQL', completed: true })).status).toBe(404);
    expect((await other.get('/api/skills/roadmap?role=BACKEND')).body.data.roadmap).toBeNull();
    expect(FakeRoadmap.__all()[0].completedSkills).toEqual([]);
  });
});

describe('overview and meta', () => {
  test('meta lists roles and whether the AI is configured', async () => {
    const { agent } = await login();
    gemini.isConfigured.mockReturnValue(false);
    const d = (await agent.get('/api/skills/meta')).body.data;
    expect(d.aiConfigured).toBe(false);
    expect(d.roles[0]).toEqual({ key: 'ANY', label: 'All internships' });
    expect(d.roles.map((r) => r.key)).toContain('BACKEND');
  });
  test('overview: no resume -> no coverage; with resume and a roadmap -> coverage, top missing, progress', async () => {
    const { agent, id } = await login();
    expect((await agent.get('/api/skills/overview')).body.data).toMatchObject({ hasResume: false, coverage: null, roadmap: null });
    await giveResume(id, ['Java']);
    let d = (await agent.get('/api/skills/overview')).body.data;
    expect(d.role.key).toBe('ANY');
    expect(d.coverage).toBeGreaterThan(0);
    gemini.generateText.mockResolvedValue(answer('Docker', 'SQL', 'Spring Boot'));
    const rm = (await agent.post('/api/skills/roadmap').send({ role: 'BACKEND' })).body.data.roadmap;
    await agent.patch(`/api/skills/roadmap/${rm._id}/progress`).send({ skill: 'SQL', completed: true });
    d = (await agent.get('/api/skills/overview')).body.data;
    expect(d.role.key).toBe('BACKEND');
    expect(d.roadmap).toEqual({ total: 3, completed: 1, percent: 33 });
    expect(d.topMissing[0]).toEqual({ skill: 'SQL', count: 2 });
    expect(d.coverage).toBe(25);
  });
});
