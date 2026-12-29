jest.mock('../src/models/User', () => require('./helpers/fakeUserModel'));
jest.mock('../src/models/Notification', () => require('./helpers/fakeNotificationModel'));
jest.mock('../src/models/NotificationSettings', () => require('./helpers/fakeSettingsModel'));

const request = require('supertest');
const app = require('../src/app');
const env = require('../src/config/env');
const FakeUser = require('./helpers/fakeUserModel');
const FakeNotification = require('./helpers/fakeNotificationModel');
const FakeSettings = require('./helpers/fakeSettingsModel');
const { notify, notifyNewInternships } = require('../src/services/notificationService');

async function login(email) {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/register').send({ name: 'Asha', email, password: 'Password123' });
  return { agent, id: res.body.data.user._id };
}
const U = (n) => String(n).padStart(24, '0'); // fake student ids for the alert tests
let a; let b;
beforeEach(async () => {
  FakeUser.__reset(); FakeNotification.__reset(); FakeSettings.__reset();
  a = await login('a@example.com'); b = await login('b@example.com');
});

describe('notify()', () => {
  const base = { type: 'STATUS_UPDATE', title: 'T', message: 'M', link: '/management', dedupeKey: 'k1' };
  test('creates one notification; the same event twice makes only one', async () => {
    expect(await notify(a.id, base)).toBeTruthy();
    expect(await notify(a.id, base)).toBeNull();
    expect(FakeNotification.__all()).toHaveLength(1);
    expect(await notify(b.id, base)).toBeTruthy(); // same key for another student is fine
  });
  test('a type the student turned off is skipped', async () => {
    await a.agent.put('/api/notifications/preferences').send({ enabled: { STATUS_UPDATE: false } });
    expect(await notify(a.id, base)).toBeNull();
    expect(FakeNotification.__all()).toHaveLength(0);
  });
  test('never throws: unknown type is logged and skipped', async () => {
    const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
    await expect(notify(a.id, { ...base, type: 'NOPE' })).resolves.toBeNull();
    spy.mockRestore();
  });
  test('external links are dropped (only in-app paths are stored)', async () => {
    const n = await notify(a.id, { ...base, link: 'https://evil.example/x' });
    expect(n.link).toBe('');
  });
  test('long text is clipped to the limits', async () => {
    const n = await notify(a.id, { ...base, title: 'x'.repeat(500), message: 'y'.repeat(900) });
    expect(n.title).toHaveLength(140);
    expect(n.message).toHaveLength(400);
  });
});

describe('smart alerts for new internships', () => {
  const ids = ['i1', 'i2'];
  const mk = (over = {}) => ({
    internships: async (wanted) => [
      { _id: 'i1', title: 'Backend Intern', company: 'Acme', skills: ['Java', 'SQL'] },
      { _id: 'i2', title: 'Mystery Intern', company: 'Dyn', skills: [] },
      { _id: 'i3', title: 'Not new', company: 'Old', skills: ['Java'] },
    ].filter((i) => wanted.includes(i._id)),
    resumes: async () => [
      { user: U(1), skills: ['Java', 'SQL'] }, // 100% -> high match
      { user: U(2), skills: ['Java'] }, // 50% -> below default 60
      { user: U(3), skills: [] }, // 0%
    ],
    insert: (docs) => FakeNotification.insertMany(docs),
    ...over,
  });

  test('high match for the 100% student; nobody else; unknown-fit internship never alerts', async () => {
    const r = await notifyNewInternships(ids, mk());
    expect(r).toEqual({ students: 3, created: 1 });
    const n = FakeNotification.__all()[0];
    expect(n).toMatchObject({ type: 'HIGH_MATCH', link: '/internships/i1', dedupeKey: 'match:i1' });
    expect(String(n.user)).toBe(U(1));
    expect(n.message).toBe('100% match at Acme');
  });

  test("a student's own threshold decides: 50% passes when they set 40", async () => {
    const r = await notifyNewInternships(ids, mk({ settings: async () => [{ user: U(2), matchThreshold: 40 }] }));
    expect(r.created).toBe(2);
    expect(FakeNotification.__all().find((n) => String(n.user) === U(2)).type).toBe('NEW_MATCH');
  });

  test('a match exactly at the threshold alerts (boundary is inclusive)', async () => {
    const r = await notifyNewInternships(ids, mk({ settings: async () => [{ user: U(2), matchThreshold: 50 }] }));
    expect(FakeNotification.__all().some((n) => String(n.user) === U(2))).toBe(true);
    expect(r.created).toBe(2);
  });

  test('running the same sync result twice does not duplicate', async () => {
    await notifyNewInternships(ids, mk());
    const again = await notifyNewInternships(ids, mk());
    expect(again.created).toBe(0);
    expect(FakeNotification.__all()).toHaveLength(1);
  });

  test('high-match switched off but new-match on -> still notified as NEW_MATCH; both off -> nothing', async () => {
    await notifyNewInternships(ids, mk({ settings: async () => [{ user: U(1), disabledTypes: ['HIGH_MATCH'] }] }));
    expect(FakeNotification.__all()[0].type).toBe('NEW_MATCH');
    FakeNotification.__reset();
    await notifyNewInternships(ids, mk({ settings: async () => [{ user: U(1), disabledTypes: ['HIGH_MATCH', 'NEW_MATCH'] }] }));
    expect(FakeNotification.__all()).toHaveLength(0);
  });

  test('a first big sync cannot flood: at most ALERT_MAX_PER_RUN per student, best first', async () => {
    const many = Array.from({ length: 15 }, (_, i) => ({ _id: `m${i}`, title: `Intern ${i}`, company: 'C', skills: i < 5 ? ['Java'] : ['Java', 'Docker'] })); // 100% for the first 5, 50% for the rest
    const loose = mk({
      internships: async () => many,
      resumes: async () => [{ user: U(1), skills: ['Java'] }],
      settings: async () => [{ user: U(1), matchThreshold: 25 }],
    });
    const r = await notifyNewInternships(many.map((m) => m._id), loose);
    expect(r.created).toBe(env.alerts.maxPerRun);
    const keys = FakeNotification.__all().map((n) => n.dedupeKey);
    ['m0', 'm1', 'm2', 'm3', 'm4'].forEach((id) => expect(keys).toContain(`match:${id}`)); // all the 100% ones made it
  });

  test('nothing inserted -> nothing loaded', async () => {
    const resumes = jest.fn();
    expect(await notifyNewInternships([], mk({ resumes }))).toEqual({ students: 0, created: 0 });
    expect(resumes).not.toHaveBeenCalled();
  });
});

describe('HTTP: bell and notification list', () => {
  const add = (user, over = {}) => FakeNotification.__add({ user, type: 'NEW_MATCH', title: 'T', dedupeKey: `k${Math.random()}`, ...over });

  test('login required', async () => {
    for (const [m, u] of [['get', '/api/notifications'], ['get', '/api/notifications/unread-count'], ['post', '/api/notifications/read-all'], ['patch', '/api/notifications/x/read'], ['delete', '/api/notifications/x'], ['delete', '/api/notifications'], ['get', '/api/notifications/preferences'], ['put', '/api/notifications/preferences']]) {
      expect((await request(app)[m](u)).status).toBe(401);
    }
  });

  test('lists only my notifications, newest first, with unread count and paging', async () => {
    for (let i = 0; i < 5; i += 1) add(a.id, { title: `n${i}`, createdAt: new Date(2026, 0, 1 + i) });
    add(b.id, { title: 'secret' });
    const d = (await a.agent.get('/api/notifications?limit=2')).body.data;
    expect(d.items.map((n) => n.title)).toEqual(['n4', 'n3']);
    expect(d).toMatchObject({ total: 5, unreadCount: 5, totalPages: 3 });
    expect((await a.agent.get('/api/notifications/unread-count')).body.data.unreadCount).toBe(5);
    expect(JSON.stringify(d)).not.toContain('secret');
  });

  test('mark one read, unread filter, mark all read', async () => {
    const n1 = add(a.id, { title: 'one' }); add(a.id, { title: 'two' });
    await a.agent.patch(`/api/notifications/${n1._id}/read`);
    expect((await a.agent.get('/api/notifications?unread=true')).body.data.items.map((n) => n.title)).toEqual(['two']);
    expect((await a.agent.post('/api/notifications/read-all')).body.data.updated).toBe(1);
    expect((await a.agent.get('/api/notifications/unread-count')).body.data.unreadCount).toBe(0);
  });

  test("other students' notifications cannot be read, changed or deleted (404) and stay untouched", async () => {
    const theirs = add(b.id, { title: 'theirs' });
    expect((await a.agent.patch(`/api/notifications/${theirs._id}/read`)).status).toBe(404);
    expect((await a.agent.delete(`/api/notifications/${theirs._id}`)).status).toBe(404);
    expect(FakeNotification.__all()[0].readAt).toBeNull();
    expect(FakeNotification.__all()).toHaveLength(1);
    await a.agent.post('/api/notifications/read-all');
    expect(FakeNotification.__all()[0].readAt).toBeNull(); // read-all is scoped too
  });

  test('delete one and delete all (only mine)', async () => {
    const mine = add(a.id); add(a.id); add(b.id);
    expect((await a.agent.delete(`/api/notifications/${mine._id}`)).status).toBe(200);
    expect((await a.agent.delete('/api/notifications')).body.data.deleted).toBe(1);
    expect(FakeNotification.__all()).toHaveLength(1);
    expect(String(FakeNotification.__all()[0].user)).toBe(String(b.id));
  });

  test('bad id -> 400', async () => {
    expect((await a.agent.patch('/api/notifications/nope/read')).status).toBe(400);
    expect((await a.agent.delete('/api/notifications/nope')).status).toBe(400);
  });
});

describe('HTTP: preferences', () => {
  test('defaults: every type on, server threshold', async () => {
    const d = (await a.agent.get('/api/notifications/preferences')).body.data;
    expect(d.types.every((t) => t.enabled)).toBe(true);
    expect(d.types.map((t) => t.type)).toContain('HIGH_MATCH');
    expect(d.matchThreshold).toBe(env.alerts.matchThreshold);
  });
  test('turn types off/on and set a threshold; per student', async () => {
    await a.agent.put('/api/notifications/preferences').send({ enabled: { NEW_MATCH: false, DEADLINE: false }, matchThreshold: 40 });
    let d = (await a.agent.get('/api/notifications/preferences')).body.data;
    expect(d.types.filter((t) => !t.enabled).map((t) => t.type).sort()).toEqual(['DEADLINE', 'NEW_MATCH']);
    expect(d.matchThreshold).toBe(40);
    await a.agent.put('/api/notifications/preferences').send({ enabled: { NEW_MATCH: true } });
    d = (await a.agent.get('/api/notifications/preferences')).body.data;
    expect(d.types.filter((t) => !t.enabled).map((t) => t.type)).toEqual(['DEADLINE']);
    expect((await b.agent.get('/api/notifications/preferences')).body.data.types.every((t) => t.enabled)).toBe(true);
  });
  test('validation: threshold range, non-boolean values; unknown types ignored', async () => {
    expect((await a.agent.put('/api/notifications/preferences').send({ matchThreshold: 5 })).status).toBe(400);
    expect((await a.agent.put('/api/notifications/preferences').send({ matchThreshold: 101 })).status).toBe(400);
    expect((await a.agent.put('/api/notifications/preferences').send({ enabled: { NEW_MATCH: 'maybe' } })).status).toBe(400);
    const ok = await a.agent.put('/api/notifications/preferences').send({ enabled: { MADE_UP: false } });
    expect(ok.status).toBe(200);
    expect(ok.body.data.types.every((t) => t.enabled)).toBe(true);
  });
  test('matchThreshold null returns to the default', async () => {
    await a.agent.put('/api/notifications/preferences').send({ matchThreshold: 90 });
    const d = (await a.agent.put('/api/notifications/preferences').send({ matchThreshold: null })).body.data;
    expect(d.matchThreshold).toBe(env.alerts.matchThreshold);
  });
});
