jest.mock('../src/models/User', () => require('./helpers/fakeUserModel'));
jest.mock('../src/models/Application', () => require('./helpers/fakeApplicationModel'));
jest.mock('../src/models/Internship', () => require('./helpers/fakeInternshipModel'));
jest.mock('../src/models/Notification', () => require('./helpers/fakeNotificationModel'));
jest.mock('../src/models/NotificationSettings', () => require('./helpers/fakeSettingsModel'));

const request = require('supertest');
const app = require('../src/app');
const FakeUser = require('./helpers/fakeUserModel');
const FakeApp = require('./helpers/fakeApplicationModel');
const FakeInternship = require('./helpers/fakeInternshipModel');
const FakeNotification = require('./helpers/fakeNotificationModel');
const FakeSettings = require('./helpers/fakeSettingsModel');

async function login(email) {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/register').send({ name: 'Asha', email, password: 'Password123' });
  return { agent, id: res.body.data.user._id };
}
let a, b, acme, bolt, cog;
const status = (agent, internshipId, s) => agent.put(`/api/applications/internship/${internshipId}/status`).send({ status: s });
const save = (agent, internshipId) => agent.put(`/api/applications/internship/${internshipId}/save`);

beforeEach(async () => {
  FakeUser.__reset(); FakeApp.__reset(); FakeInternship.__reset(); FakeNotification.__reset(); FakeSettings.__reset();
  acme = FakeInternship.__add({ title: 'Backend Intern', company: 'Acme', location: 'Pune', status: 'ACTIVE' });
  bolt = FakeInternship.__add({ title: 'Frontend Intern', company: 'Bolt', location: 'Remote', status: 'EXPIRED' });
  cog = FakeInternship.__add({ title: 'Ops Intern', company: 'Cog', location: 'Delhi', status: 'ACTIVE' });
  a = await login('a@example.com');
  b = await login('b@example.com');
});

describe('login required', () => {
  test.each([['get', '/api/applications'], ['get', '/api/applications/statuses'], ['get', '/api/applications/stats'],
    ['put', '/api/applications/internship/x/save'], ['put', '/api/applications/internship/x/status'], ['patch', '/api/applications/x'], ['delete', '/api/applications/x']])('%s %s', async (m, url) => {
    expect((await request(app)[m](url)).status).toBe(401);
  });
});

describe('save (bookmark)', () => {
  test('saving creates a SAVED record that is not an application', async () => {
    const res = await save(a.agent, acme._id);
    expect(res.status).toBe(201);
    const rec = res.body.data.application;
    expect(rec).toMatchObject({ status: 'SAVED', appliedAt: null });
    expect(rec.history).toHaveLength(1);
    const stats = (await a.agent.get('/api/applications/stats')).body.data;
    expect(stats.counts.SAVED).toBe(1);
    expect(stats.applied).toBe(0); // saved is NOT applied
  });

  test('saving twice makes one record', async () => {
    await save(a.agent, acme._id);
    const again = await save(a.agent, acme._id);
    expect(again.status).toBe(200);
    expect(again.body.data.created).toBe(false);
    expect(FakeApp.__all()).toHaveLength(1);
  });

  test('saving something already applied does not downgrade it', async () => {
    await status(a.agent, acme._id, 'INTERVIEW');
    await save(a.agent, acme._id);
    expect(FakeApp.__all()[0].status).toBe('INTERVIEW');
  });

  test('unknown or malformed internship ids', async () => {
    expect((await save(a.agent, '0'.repeat(24))).status).toBe(404);
    expect((await save(a.agent, 'nope')).status).toBe(400);
  });
});

describe('direct status actions', () => {
  test('any status can be chosen first (no forced sequence) and creates the record', async () => {
    const res = await status(a.agent, acme._id, 'SHORTLISTED');
    expect(res.status).toBe(201);
    expect(res.body.data.application).toMatchObject({ status: 'SHORTLISTED' });
    expect(res.body.data.application.appliedAt).toBeTruthy();
    expect(res.body.data.application.history.map((h) => [h.from, h.to])).toEqual([[null, 'SHORTLISTED']]);
  });

  test('saved -> applied updates the SAME record, sets appliedAt, adds history', async () => {
    await save(a.agent, acme._id);
    const res = await status(a.agent, acme._id, 'APPLIED');
    expect(res.status).toBe(200);
    expect(FakeApp.__all()).toHaveLength(1);
    const rec = FakeApp.__all()[0];
    expect(rec.status).toBe('APPLIED');
    expect(rec.appliedAt).toBeTruthy();
    expect(rec.history.map((h) => [h.from, h.to])).toEqual([[null, 'SAVED'], ['SAVED', 'APPLIED']]);
  });

  test('moving forward and back keeps the full history; appliedAt stays the first time', async () => {
    await status(a.agent, acme._id, 'APPLIED');
    const first = FakeApp.__all()[0].appliedAt;
    await status(a.agent, acme._id, 'INTERVIEW');
    await status(a.agent, acme._id, 'OA_PENDING');
    const rec = FakeApp.__all()[0];
    expect(rec.history.map((h) => h.to)).toEqual(['APPLIED', 'INTERVIEW', 'OA_PENDING']);
    expect(rec.appliedAt).toBe(first);
  });

  test('choosing the current status again changes nothing (no fake history)', async () => {
    await status(a.agent, acme._id, 'APPLIED');
    const res = await status(a.agent, acme._id, 'APPLIED');
    expect(res.body.data.changed).toBe(false);
    expect(FakeApp.__all()[0].history).toHaveLength(1);
  });

  test('two simultaneous requests for the same internship still make exactly one record', async () => {
    // Called on the service directly so both calls really overlap: both see "no record yet", the second create hits
    // the unique index (E11000) and must recover by loading the first one's record.
    const service = require('../src/services/applicationService');
    const results = await Promise.all([service.setStatus(a.id, acme._id, 'APPLIED'), service.setStatus(a.id, acme._id, 'SELECTED')]);
    expect(results.filter((r) => r.created)).toHaveLength(1);
    expect(FakeApp.__all()).toHaveLength(1);
    expect(['APPLIED', 'SELECTED']).toContain(FakeApp.__all()[0].status);
  });

  test('SAVED is not a valid status for this endpoint, nor are unknown values', async () => {
    expect((await status(a.agent, acme._id, 'SAVED')).status).toBe(400);
    expect((await status(a.agent, acme._id, 'HIRED')).status).toBe(400);
    expect((await a.agent.put(`/api/applications/internship/${acme._id}/status`).send({})).status).toBe(400);
  });

  test('an expired listing can still be applied to and tracked (availability is separate)', async () => {
    expect((await status(a.agent, bolt._id, 'APPLIED')).status).toBe(201);
    const item = (await a.agent.get('/api/applications')).body.data.items[0];
    expect(item.status).toBe('APPLIED');
    expect(item.listing.availability).toBe('EXPIRED');
  });

  test('a user id sent in the body is ignored: the record belongs to the logged-in student', async () => {
    await a.agent.put(`/api/applications/internship/${acme._id}/status`).send({ status: 'APPLIED', user: b.id });
    expect(String(FakeApp.__all()[0].user)).toBe(String(a.id));
  });
});

describe('status update notifications', () => {
  test('each real change creates one notification; repeats and saving do not', async () => {
    await save(a.agent, acme._id);
    expect(FakeNotification.__all()).toHaveLength(0); // a bookmark is not a status update
    await status(a.agent, acme._id, 'APPLIED');
    await status(a.agent, acme._id, 'APPLIED'); // same status again
    await status(a.agent, acme._id, 'SHORTLISTED');
    const n = FakeNotification.__all();
    expect(n.map((x) => x.title)).toEqual(['Status updated: Applied', 'Status updated: Shortlisted']);
    expect(n[0]).toMatchObject({ type: 'STATUS_UPDATE', link: '/management' });
    expect(n[0].message).toBe('Backend Intern at Acme.');
    expect(String(n[0].user)).toBe(String(a.id));
  });
  test('going back and forth to the same status is announced each time (distinct changes)', async () => {
    await status(a.agent, acme._id, 'APPLIED');
    await status(a.agent, acme._id, 'REJECTED');
    await status(a.agent, acme._id, 'APPLIED');
    expect(FakeNotification.__all()).toHaveLength(3);
  });
  test('OA and interview statuses tell the student to add the date', async () => {
    await status(a.agent, acme._id, 'OA_PENDING');
    await status(a.agent, bolt._id, 'INTERVIEW');
    const msgs = FakeNotification.__all().map((n) => n.message);
    expect(msgs[0]).toContain('assessment date');
    expect(msgs[1]).toContain('interview date');
  });
  test('turned off in preferences: the status still changes, no notification', async () => {
    await a.agent.put('/api/notifications/preferences').send({ enabled: { STATUS_UPDATE: false } });
    expect((await status(a.agent, acme._id, 'APPLIED')).status).toBe(201);
    expect(FakeNotification.__all()).toHaveLength(0);
  });
  test('notification trouble never breaks the status change', async () => {
    const spy = jest.spyOn(FakeNotification, 'create').mockRejectedValue(new Error('db down'));
    const err = jest.spyOn(console, 'error').mockImplementation(() => {});
    expect((await status(a.agent, acme._id, 'APPLIED')).status).toBe(201);
    expect(FakeApp.__all()[0].status).toBe('APPLIED');
    spy.mockRestore(); err.mockRestore();
  });
});

describe('details, remove and ownership', () => {
  let appId;
  beforeEach(async () => { appId = (await status(a.agent, acme._id, 'APPLIED')).body.data.application._id; });

  test('edit dates and notes; null clears a date; untouched fields stay', async () => {
    const r1 = await a.agent.patch(`/api/applications/${appId}`).send({ assessmentDate: '2027-01-10', interviewDate: '2027-01-20T10:00:00.000Z', notes: 'Referred by Ravi' });
    expect(r1.status).toBe(200);
    // a date without a time means that day in India: 00:00 IST is 18:30 UTC of the day before
    expect(new Date(FakeApp.__all()[0].assessmentDate).toISOString()).toBe('2027-01-09T18:30:00.000Z');
    await a.agent.patch(`/api/applications/${appId}`).send({ interviewDate: null });
    const rec = FakeApp.__all()[0];
    expect(rec.interviewDate).toBeNull();
    expect(rec.notes).toBe('Referred by Ravi');
    expect(rec.assessmentDate).toBeTruthy();
  });

  test('rejects bad dates and over-long notes', async () => {
    expect((await a.agent.patch(`/api/applications/${appId}`).send({ assessmentDate: 'tomorrow-ish' })).status).toBe(400);
    expect((await a.agent.patch(`/api/applications/${appId}`).send({ notes: 'x'.repeat(2001) })).status).toBe(400);
    expect((await a.agent.patch(`/api/applications/${appId}`).send({ notes: 42 })).status).toBe(400);
  });

  test('another student gets 404 on edit and delete, and nothing changes', async () => {
    expect((await b.agent.patch(`/api/applications/${appId}`).send({ notes: 'hacked' })).status).toBe(404);
    expect((await b.agent.delete(`/api/applications/${appId}`)).status).toBe(404);
    expect(FakeApp.__all()).toHaveLength(1);
    expect(FakeApp.__all()[0].notes).toBe('');
  });

  test('remove deletes only your record; the same internship can be tracked again later', async () => {
    expect((await a.agent.delete(`/api/applications/${appId}`)).status).toBe(200);
    expect(FakeApp.__all()).toHaveLength(0);
    expect((await save(a.agent, acme._id)).status).toBe(201);
  });

  test('malformed id -> 400', async () => {
    expect((await a.agent.delete('/api/applications/abc')).status).toBe(400);
  });
});

describe('list, statuses map and stats', () => {
  beforeEach(async () => {
    await save(a.agent, acme._id);
    await status(a.agent, bolt._id, 'INTERVIEW');
    await status(a.agent, cog._id, 'REJECTED');
    await status(b.agent, acme._id, 'SELECTED'); // another student's data must never show up for `a`
  });

  test('only my records; tab counts; status filter', async () => {
    const d = (await a.agent.get('/api/applications')).body.data;
    expect(d.total).toBe(3);
    expect(d.counts).toMatchObject({ ALL: 3, SAVED: 1, INTERVIEW: 1, REJECTED: 1, SELECTED: 0, APPLIED: 0 });
    expect(d.companies).toEqual(['Acme', 'Bolt', 'Cog']);
    const f = (await a.agent.get('/api/applications?status=INTERVIEW')).body.data;
    expect(f.items.map((i) => i.listing.company)).toEqual(['Bolt']);
    expect(f.counts.ALL).toBe(3); // tab counts stay complete while filtering
  });

  test('search, company, role filters and sorting', async () => {
    const q = async (s) => (await a.agent.get(`/api/applications?${s}`)).body.data.items.map((i) => i.listing.company);
    expect(await q('search=pune')).toEqual(['Acme']);
    expect(await q('company=cog')).toEqual(['Cog']);
    expect(await q('role=front')).toEqual(['Bolt']);
    expect(await q('sort=company')).toEqual(['Acme', 'Bolt', 'Cog']);
    expect((await q('sort=applied'))[2]).toBe('Acme'); // saved (never applied) goes last
  });

  test('statuses map is per student and keyed by internship id', async () => {
    const m = (await a.agent.get('/api/applications/statuses')).body.data.statuses;
    expect(Object.fromEntries(Object.entries(m).map(([k, v]) => [k, v.status]))).toEqual({ [acme._id]: 'SAVED', [bolt._id]: 'INTERVIEW', [cog._id]: 'REJECTED' });
    const mb = (await b.agent.get('/api/applications/statuses')).body.data.statuses;
    expect(Object.keys(mb)).toEqual([acme._id]);
  });

  test('stats: counts, applied excludes saved, upcoming events from dates (past ones excluded, sorted)', async () => {
    const list = (await a.agent.get('/api/applications')).body.data.items;
    const id = (name) => list.find((i) => i.listing.company === name)._id;
    const day = (n) => new Date(Date.now() + n * 86400000).toISOString();
    await a.agent.patch(`/api/applications/${id('Bolt')}`).send({ interviewDate: day(5), assessmentDate: day(-3) });
    await a.agent.patch(`/api/applications/${id('Cog')}`).send({ assessmentDate: day(2) });
    const s = (await a.agent.get('/api/applications/stats')).body.data;
    expect(s.applied).toBe(2);
    expect(s.upcoming.map((e) => [e.company, e.type])).toEqual([['Cog', 'ASSESSMENT'], ['Bolt', 'INTERVIEW']]);
  });

  test('a record whose listing disappeared still lists (listing null) without crashing', async () => {
    FakeApp.__all()[0].internship = '0'.repeat(24);
    const d = (await a.agent.get('/api/applications')).body.data;
    expect(d.items.some((i) => i.listing === null)).toBe(true);
  });
});
