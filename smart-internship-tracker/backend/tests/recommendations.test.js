jest.mock('../src/models/User', () => require('./helpers/fakeUserModel'));
jest.mock('../src/models/Resume', () => require('./helpers/fakeResumeModel'));
jest.mock('../src/models/Internship', () => require('./helpers/fakeInternshipModel'));

const request = require('supertest');
const app = require('../src/app');
const FakeUser = require('./helpers/fakeUserModel');
const FakeResume = require('./helpers/fakeResumeModel');
const FakeInternship = require('./helpers/fakeInternshipModel');
const { getRecommendations } = require('../src/services/recommendationService');

async function login(email = 'asha@example.com') {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/register').send({ name: 'Asha', email, password: 'Password123' });
  return { agent, id: res.body.data.user._id };
}
const giveResume = (userId, skills) => FakeResume.create({ user: userId, isActive: true, skills, extractedSkills: skills, originalName: 'cv.pdf', storedName: 'x.pdf', size: 1 });

beforeEach(() => {
  FakeUser.__reset(); FakeResume.__reset(); FakeInternship.__reset();
  FakeInternship.__add({ title: 'Backend Intern', company: 'Acme', skills: ['Java', 'Spring Boot', 'SQL', 'Docker', 'REST API'], postedAt: new Date('2026-12-01') }); // 40%
  FakeInternship.__add({ title: 'Frontend Intern', company: 'Bolt', skills: ['React', 'JavaScript'], postedAt: new Date('2026-12-02') }); // 100%
  FakeInternship.__add({ title: 'Ops Intern', company: 'Cog', skills: ['Kubernetes', 'AWS'], postedAt: new Date('2026-12-03') }); // 0%
  FakeInternship.__add({ title: 'General Intern', company: 'Dyn', skills: [], postedAt: new Date('2026-12-04') }); // unknown
});

describe('GET /api/recommendations', () => {
  test('requires login', async () => {
    expect((await request(app).get('/api/recommendations')).status).toBe(401);
    expect((await request(app).get('/api/recommendations/internship/abc')).status).toBe(401);
  });

  test('no resume -> hasResume:false and an empty list (not an error)', async () => {
    const { agent } = await login();
    const res = await agent.get('/api/recommendations');
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ hasResume: false, skillCount: 0, items: [], total: 0 });
  });

  test('ranks by match with the numbers from the brief', async () => {
    const { agent, id } = await login();
    await giveResume(id, ['Java', 'SQL', 'React', 'Node.js']);
    const d = (await agent.get('/api/recommendations')).body.data;
    expect(d.hasResume).toBe(true);
    expect(d.skillCount).toBe(4);
    expect(d.items.map((i) => [i.company, i.match.percent])).toEqual([['Bolt', 50], ['Acme', 40], ['Cog', 0], ['Dyn', null]]);
    const acme = d.items.find((i) => i.company === 'Acme').match;
    expect(acme).toMatchObject({ percent: 40, gapPercent: 60, matched: ['Java', 'SQL'], missing: ['Spring Boot', 'Docker', 'REST API'] });
    expect(d.distribution).toEqual({ '75-100': 0, '50-74': 1, '25-49': 1, '1-24': 0, '0': 1, unknown: 1 });
  });

  test('minMatch hides lower matches and unknown-fit listings; counts in distribution stay complete', async () => {
    const { agent, id } = await login();
    await giveResume(id, ['Java', 'SQL', 'React', 'Node.js']);
    const d = (await agent.get('/api/recommendations?minMatch=40')).body.data;
    expect(d.items.map((i) => i.company)).toEqual(['Bolt', 'Acme']);
    expect(d.total).toBe(2);
    expect(d.distribution.unknown).toBe(1); // chips still show what was filtered out
    expect((await agent.get('/api/recommendations?minMatch=1')).body.data.total).toBe(2);
    expect((await agent.get('/api/recommendations?minMatch=0')).body.data.total).toBe(4); // lower matches stay explorable
  });

  test('sorting and pagination', async () => {
    const { agent, id } = await login();
    await giveResume(id, ['Java', 'SQL', 'React', 'Node.js']);
    const byCompany = (await agent.get('/api/recommendations?sort=company&limit=2&page=2')).body.data;
    expect(byCompany.items.map((i) => i.company)).toEqual(['Cog', 'Dyn']);
    expect(byCompany).toMatchObject({ total: 4, page: 2, limit: 2, totalPages: 2 });
    expect((await agent.get('/api/recommendations?sort=recent')).body.data.items[0].company).toBe('Dyn');
    expect((await agent.get('/api/recommendations?limit=9999')).body.data.limit).toBe(50); // capped
  });

  test('recalculates immediately after the skills are edited (nothing is cached)', async () => {
    const { agent, id } = await login();
    const resume = await giveResume(id, ['Java']);
    expect((await agent.get('/api/recommendations')).body.data.items[0].company).toBe('Acme'); // 20% beats 0%
    resume.skills = ['Kubernetes', 'AWS'];
    expect((await agent.get('/api/recommendations')).body.data.items[0]).toMatchObject({ company: 'Cog', match: { percent: 100 } });
  });

  test('uses only the logged-in student\'s resume; a student without one sees nothing', async () => {
    const a = await login('a@example.com');
    const b = await login('b@example.com');
    await giveResume(a.id, ['Java']);
    expect((await a.agent.get('/api/recommendations')).body.data.hasResume).toBe(true);
    expect((await b.agent.get('/api/recommendations')).body.data.hasResume).toBe(false);
    // a client-supplied user id is ignored
    expect((await b.agent.get(`/api/recommendations?user=${a.id}&userId=${a.id}`)).body.data.hasResume).toBe(false);
  });

  test('an inactive (previous) resume is not used', async () => {
    const { agent, id } = await login();
    const old = await giveResume(id, ['Kubernetes']);
    old.isActive = false;
    expect((await agent.get('/api/recommendations')).body.data.hasResume).toBe(false);
  });
});

describe('GET /api/recommendations/internship/:id', () => {
  test('returns the match for one internship', async () => {
    const { agent, id } = await login();
    await giveResume(id, ['Java', 'SQL']);
    const acme = (await FakeInternship.find()).find((i) => i.company === 'Acme');
    const res = await agent.get(`/api/recommendations/internship/${acme._id}`);
    expect(res.status).toBe(200);
    expect(res.body.data.match).toMatchObject({ percent: 40, matched: ['Java', 'SQL'] });
  });
  test('no resume -> hasResume:false; unknown id -> 404; malformed id -> 400', async () => {
    const { agent } = await login();
    const any = (await FakeInternship.find())[0];
    expect((await agent.get(`/api/recommendations/internship/${any._id}`)).body.data).toEqual({ hasResume: false, match: null });
    expect((await agent.get('/api/recommendations/internship/' + 'f'.repeat(24))).status).toBe(404);
    expect((await agent.get('/api/recommendations/internship/not-an-id')).status).toBe(400);
  });
});

describe('service with injected loaders', () => {
  test('passes the built filter to the loader (so search/filters reach the database query)', async () => {
    let seen;
    const deps = { loadActiveResume: async () => ({ skills: ['Java'] }), loadInternships: async (f) => { seen = f; return []; } };
    await getRecommendations('u1', { search: 'java', workMode: 'REMOTE' }, deps);
    expect(JSON.stringify(seen)).toMatch(/REMOTE/);
    expect(JSON.stringify(seen)).toMatch(/status/);
  });
});
