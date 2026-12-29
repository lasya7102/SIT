jest.mock('../src/models/User', () => require('./helpers/fakeUserModel'));
jest.mock('../src/models/Resume', () => require('./helpers/fakeResumeModel'));
jest.mock('../src/models/Notification', () => require('./helpers/fakeNotificationModel'));
jest.mock('../src/models/NotificationSettings', () => require('./helpers/fakeSettingsModel'));
jest.mock('../src/models/Internship', () => {
  let store = [];
  const chain = (v) => { const p = Promise.resolve(v); ['select', 'limit', 'sort'].forEach((m) => { p[m] = () => p; }); p.lean = () => p; return p; };
  return { __reset: () => { store = []; }, __add: (d) => store.push({ status: 'ACTIVE', ...d }), find: (f = {}) => chain(store.filter((d) => !f.status || d.status === f.status).map((d) => ({ ...d }))) };
});
jest.mock('../src/models/Application', () => {
  let store = [];
  const chain = (v) => { const p = Promise.resolve(v); ['select', 'limit', 'sort'].forEach((m) => { p[m] = () => p; }); p.lean = () => p; return p; };
  return { __reset: () => { store = []; }, __add: (d) => store.push(d), find: (f = {}) => chain(store.filter((d) => !f.user || String(d.user) === String(f.user)).map((d) => ({ ...d }))) };
});

const request = require('supertest');
const app = require('../src/app');
const FakeUser = require('./helpers/fakeUserModel');
const FakeResume = require('./helpers/fakeResumeModel');
const FakeInternship = require('../src/models/Internship');
const FakeApplication = require('../src/models/Application');
const engine = require('../src/services/analyticsEngine');
const { getAnalytics } = require('../src/services/analyticsService');

const NOW = new Date('2026-12-20T10:00:00Z');

describe('statusCounts', () => {
  test('counts every status, zero when none', () => {
    const c = engine.statusCounts([{ status: 'SAVED' }, { status: 'APPLIED' }, { status: 'APPLIED' }, { status: 'SELECTED' }]);
    expect(c).toEqual({ SAVED: 1, APPLIED: 2, OA_PENDING: 0, SHORTLISTED: 0, INTERVIEW: 0, SELECTED: 1, REJECTED: 0 });
  });
  test('empty input gives all zeros (no invented data)', () => {
    expect(Object.values(engine.statusCounts([])).every((n) => n === 0)).toBe(true);
  });
});

describe('monthlyActivity', () => {
  test('returns 6 months oldest first ending at the current month, all zero when empty', () => {
    const m = engine.monthlyActivity([], NOW);
    expect(m.map((b) => b.key)).toEqual(['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12']);
    expect(m.every((b) => b.applications === 0 && b.updates === 0)).toBe(true);
  });
  test('crosses a year boundary correctly', () => {
    const m = engine.monthlyActivity([], new Date('2026-02-10T00:00:00Z'));
    expect(m.map((b) => b.key)).toEqual(['2025-09', '2025-10', '2025-11', '2025-12', '2026-01', '2026-02']);
  });
  test('applications use appliedAt; saved records are not applications', () => {
    const m = engine.monthlyActivity([
      { status: 'APPLIED', appliedAt: '2026-11-05T00:00:00Z', history: [] },
      { status: 'INTERVIEW', appliedAt: '2026-11-20T00:00:00Z', history: [] },
      { status: 'SAVED', appliedAt: '2026-12-01T00:00:00Z', history: [] },
      { status: 'APPLIED', appliedAt: null, history: [] },
    ], NOW);
    expect(m.find((b) => b.key === '2026-11').applications).toBe(2);
    expect(m.find((b) => b.key === '2026-12').applications).toBe(0);
  });
  test('updates count history changes, not the first entry; old months are ignored', () => {
    const m = engine.monthlyActivity([{ status: 'INTERVIEW', appliedAt: '2026-10-01T00:00:00Z', history: [
      { from: null, to: 'APPLIED', at: '2026-10-01T00:00:00Z' },
      { from: 'APPLIED', to: 'OA_PENDING', at: '2026-10-09T00:00:00Z' },
      { from: 'OA_PENDING', to: 'INTERVIEW', at: '2026-12-02T00:00:00Z' },
      { from: 'X', to: 'Y', at: '2020-01-01T00:00:00Z' },
    ] }], NOW);
    expect(m.find((b) => b.key === '2026-10')).toMatchObject({ applications: 1, updates: 1 });
    expect(m.find((b) => b.key === '2026-12').updates).toBe(1);
    expect(m.reduce((n, b) => n + b.updates, 0)).toBe(2);
  });
  test('month boundaries use UTC', () => {
    const m = engine.monthlyActivity([{ status: 'APPLIED', appliedAt: '2026-11-30T23:59:59Z', history: [] }, { status: 'APPLIED', appliedAt: '2026-12-01T00:00:00Z', history: [] }], NOW);
    expect(m.find((b) => b.key === '2026-11').applications).toBe(1);
    expect(m.find((b) => b.key === '2026-12').applications).toBe(1);
  });
});

describe('skillDistribution / recommendationSummary / topDemand', () => {
  test('groups by category and omits empty categories', () => {
    const d = engine.skillDistribution(['Java', 'Python', 'React', 'MySQL']);
    expect(d.map((x) => [x.category, x.count])).toEqual([['Programming Languages', 2], ['Frontend', 1], ['Databases', 1]]);
    expect(engine.skillDistribution([])).toEqual([]);
  });
  test('recommended counts only listings with requirements at or above the threshold', () => {
    const ranked = [50, 49, 100].map((percent) => ({ match: { percent, hasRequirements: true } })).concat([{ match: { percent: 0, hasRequirements: false } }]);
    const s = engine.recommendationSummary(ranked);
    expect(s.recommended).toBe(2);
    expect(s.distribution.unknown).toBe(1);
  });
  test('top demand is capped and sorted', () => {
    const items = Array.from({ length: 12 }, (_, i) => ({ skills: ['Java', ...(i < 5 ? ['SQL'] : [])] }));
    const d = engine.topDemand(items, 1);
    expect(d.skills).toHaveLength(1);
    expect(d.skills[0]).toMatchObject({ skill: 'Java', count: 12 });
  });
});

async function login(email = 'a@example.com') {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/register').send({ name: 'Asha', email, password: 'Password123' });
  return { agent, id: res.body.data.user._id };
}
const giveResume = (user, skills) => FakeResume.create({ user, isActive: true, skills, extractedSkills: skills, originalName: 'cv.pdf', storedName: 'x.pdf', size: 1 });

beforeEach(() => { FakeUser.__reset(); FakeResume.__reset(); FakeInternship.__reset(); FakeApplication.__reset(); });

describe('GET /api/analytics', () => {
  test('requires login', async () => { expect((await request(app).get('/api/analytics')).status).toBe(401); });

  test('brand new student, empty database: honest zeros and nulls, nothing invented', async () => {
    const { agent } = await login();
    const res = await agent.get('/api/analytics');
    expect(res.status).toBe(200);
    const d = res.body.data;
    expect(d.hasResume).toBe(false);
    expect(d.summary).toMatchObject({ available: 0, recommended: null, saved: 0, applied: 0 });
    expect(d.matchDistribution).toBeNull();
    expect(d.skillDistribution).toEqual([]);
    expect(d.demandedSkills.skills).toEqual([]);
    expect(d.statusDistribution).toHaveLength(7);
    expect(d.monthlyActivity).toHaveLength(6);
  });

  test('real data produces matching numbers', async () => {
    const { agent, id } = await login();
    await giveResume(id, ['Java', 'SQL']);
    FakeInternship.__add({ title: 'A', skills: ['Java', 'SQL'] });          // 100
    FakeInternship.__add({ title: 'B', skills: ['Java', 'Docker'] });       // 50
    FakeInternship.__add({ title: 'C', skills: ['Docker', 'Kubernetes'] }); // 0
    FakeInternship.__add({ title: 'D', skills: [] });                       // unknown
    FakeInternship.__add({ title: 'Old', skills: ['Java'], status: 'EXPIRED' });
    FakeApplication.__add({ user: id, status: 'SAVED', appliedAt: null, history: [{ from: null, to: 'SAVED', at: new Date() }] });
    FakeApplication.__add({ user: id, status: 'APPLIED', appliedAt: new Date(), history: [{ from: null, to: 'APPLIED', at: new Date() }] });
    FakeApplication.__add({ user: id, status: 'SELECTED', appliedAt: new Date(), history: [{ from: null, to: 'APPLIED', at: new Date() }, { from: 'APPLIED', to: 'SELECTED', at: new Date() }] });
    const d = (await agent.get('/api/analytics')).body.data;
    expect(d.summary).toMatchObject({ available: 4, recommended: 2, saved: 1, applied: 2 });
    expect(d.summary.counts).toMatchObject({ SAVED: 1, APPLIED: 1, SELECTED: 1, REJECTED: 0 });
    expect(d.matchDistribution).toMatchObject({ '75-100': 1, '50-74': 1, '0': 1, unknown: 1 });
    expect(d.skillDistribution.map((x) => x.category)).toEqual(['Programming Languages', 'Databases']);
    expect(d.demandedSkills.skills.find((x) => x.skill === 'Java').count).toBe(2); // the EXPIRED listing is not counted (would be 3)
    const thisMonth = d.monthlyActivity[5];
    expect(thisMonth).toMatchObject({ applications: 2, updates: 1 });
  });

  test("never includes another student's applications", async () => {
    const a = await login('a@example.com');
    const b = await login('b@example.com');
    FakeApplication.__add({ user: b.id, status: 'APPLIED', appliedAt: new Date(), history: [] });
    const d = (await a.agent.get('/api/analytics')).body.data;
    expect(d.summary.applied).toBe(0);
    expect(d.statusDistribution.every((s) => s.count === 0)).toBe(true);
  });

  test('a user id sent by the client is ignored', async () => {
    const a = await login('a@example.com');
    const b = await login('b@example.com');
    FakeApplication.__add({ user: b.id, status: 'APPLIED', appliedAt: new Date(), history: [] });
    const d = (await a.agent.get(`/api/analytics?user=${b.id}&userId=${b.id}`)).body.data;
    expect(d.summary.applied).toBe(0);
  });

  test('service accepts an injected clock', async () => {
    const deps = { loadActiveResume: async () => null, loadActiveInternships: async () => [], loadApplications: async () => [] };
    const d = await getAnalytics('u', new Date('2027-01-15T00:00:00Z'), deps);
    expect(d.monthlyActivity[5].key).toBe('2027-01');
  });
});
