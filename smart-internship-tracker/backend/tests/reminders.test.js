jest.mock('../src/models/User', () => require('./helpers/fakeUserModel'));
jest.mock('../src/models/Notification', () => require('./helpers/fakeNotificationModel'));
jest.mock('../src/models/NotificationSettings', () => require('./helpers/fakeSettingsModel'));
jest.mock('../src/models/Reminder', () => require('./helpers/fakeReminderModel'));
jest.mock('../src/models/Application', () => require('./helpers/fakeApplicationModel'));
jest.mock('../src/models/Internship', () => require('./helpers/fakeInternshipModel'));

const request = require('supertest');
const app = require('../src/app');
const FakeUser = require('./helpers/fakeUserModel');
const FakeNotification = require('./helpers/fakeNotificationModel');
const FakeSettings = require('./helpers/fakeSettingsModel');
const FakeReminder = require('./helpers/fakeReminderModel');
const FakeApplication = require('./helpers/fakeApplicationModel');
const FakeInternship = require('./helpers/fakeInternshipModel');
const { processDue, scanUpcomingEvents } = require('../src/services/reminderService');

async function login(email) {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/register').send({ name: 'Asha', email, password: 'Password123' });
  return { agent, id: res.body.data.user._id };
}
const hours = (n) => new Date(Date.now() + n * 3600 * 1000);
let a; let b;
beforeEach(async () => {
  FakeUser.__reset(); FakeNotification.__reset(); FakeSettings.__reset(); FakeReminder.__reset(); FakeApplication.__reset(); FakeInternship.__reset();
  a = await login('a@example.com'); b = await login('b@example.com');
});

describe('reminder CRUD (HTTP)', () => {
  const body = (over = {}) => ({ title: 'Prepare DSA for OA', type: 'OA', dueAt: hours(5).toISOString(), ...over });

  test('login required', async () => {
    for (const [m, u] of [['get', '/api/reminders'], ['post', '/api/reminders'], ['patch', '/api/reminders/x'], ['delete', '/api/reminders/x']]) expect((await request(app)[m](u)).status).toBe(401);
  });

  test('create, list buckets, edit, complete, reopen, delete', async () => {
    const created = await a.agent.post('/api/reminders').send(body());
    expect(created.status).toBe(201);
    const id = created.body.data.reminder._id;
    await a.agent.post('/api/reminders').send(body({ title: 'Follow up', type: 'FOLLOW_UP', dueAt: hours(-3).toISOString() }));
    let d = (await a.agent.get('/api/reminders')).body.data;
    expect(d.counts).toEqual({ all: 2, upcoming: 1, overdue: 1, completed: 0 });
    expect(d.items.map((r) => r.title)).toEqual(['Follow up', 'Prepare DSA for OA']); // soonest first
    expect((await a.agent.get('/api/reminders?status=overdue')).body.data.items.map((r) => r.state)).toEqual(['overdue']);

    const edited = await a.agent.patch(`/api/reminders/${id}`).send({ title: 'Practice arrays', notes: 'LeetCode easy' });
    expect(edited.body.data.reminder).toMatchObject({ title: 'Practice arrays', notes: 'LeetCode easy' });

    const done = await a.agent.patch(`/api/reminders/${id}`).send({ completed: true });
    expect(done.body.data.reminder.completed).toBe(true);
    expect(done.body.data.reminder.completedAt).toBeTruthy();
    d = (await a.agent.get('/api/reminders')).body.data;
    expect(d.counts).toMatchObject({ upcoming: 0, completed: 1 });
    const reopened = await a.agent.patch(`/api/reminders/${id}`).send({ completed: false });
    expect(reopened.body.data.reminder.completedAt).toBeNull();

    expect((await a.agent.delete(`/api/reminders/${id}`)).status).toBe(200);
    expect((await a.agent.get('/api/reminders')).body.data.counts.all).toBe(1);
  });

  test('validation', async () => {
    for (const bad of [{ title: '' }, { type: 'LUNCH' }, { dueAt: 'soon' }, { notes: 'x'.repeat(501) }, { title: undefined }]) {
      expect((await a.agent.post('/api/reminders').send(body(bad))).status).toBe(400);
    }
    const id = (await a.agent.post('/api/reminders').send(body())).body.data.reminder._id;
    expect((await a.agent.patch(`/api/reminders/${id}`).send({ dueAt: 'x' })).status).toBe(400);
    expect((await a.agent.patch(`/api/reminders/${id}`).send({ completed: 'yes' })).status).toBe(400);
    expect((await a.agent.patch('/api/reminders/nope').send({ title: 'x' })).status).toBe(400);
  });

  test("another student's reminder: 404 for edit and delete, and unchanged", async () => {
    const id = (await a.agent.post('/api/reminders').send(body())).body.data.reminder._id;
    expect((await b.agent.patch(`/api/reminders/${id}`).send({ title: 'hacked' })).status).toBe(404);
    expect((await b.agent.delete(`/api/reminders/${id}`)).status).toBe(404);
    expect(FakeReminder.__all()[0].title).toBe('Prepare DSA for OA');
    expect((await b.agent.get('/api/reminders')).body.data.counts.all).toBe(0);
  });

  test('can only link an application that is yours', async () => {
    const app1 = await FakeApplication.create({ user: b.id, internship: 'x'.padStart(24, '0'), status: 'APPLIED', statusChangedAt: new Date() });
    expect((await a.agent.post('/api/reminders').send(body({ applicationId: String(app1._id) }))).status).toBe(404);
    const mine = await FakeApplication.create({ user: a.id, internship: 'y'.padStart(24, '0'), status: 'APPLIED', statusChangedAt: new Date() });
    expect((await a.agent.post('/api/reminders').send(body({ applicationId: String(mine._id) }))).status).toBe(201);
  });

  test('the user id in the body is ignored', async () => {
    await a.agent.post('/api/reminders').send(body({ user: b.id }));
    expect(String(FakeReminder.__all()[0].user)).toBe(String(a.id));
  });

  test('changing the due time makes it fire again; other edits do not', async () => {
    const id = (await a.agent.post('/api/reminders').send(body())).body.data.reminder._id;
    FakeReminder.__all()[0].notifiedAt = new Date();
    await a.agent.patch(`/api/reminders/${id}`).send({ title: 'new title' });
    expect(FakeReminder.__all()[0].notifiedAt).not.toBeNull();
    await a.agent.patch(`/api/reminders/${id}`).send({ dueAt: hours(10).toISOString() });
    expect(FakeReminder.__all()[0].notifiedAt).toBeNull();
  });
});

describe('processDue (what the cron does)', () => {
  const add = (over = {}) => FakeReminder.__add({ user: a.id, title: 'Call HR', type: 'FOLLOW_UP', dueAt: hours(-1), ...over });

  test('a due reminder becomes one notification, once, and is marked notified', async () => {
    add();
    expect(await processDue()).toEqual({ processed: 1 });
    const n = FakeNotification.__all();
    expect(n).toHaveLength(1);
    expect(n[0]).toMatchObject({ type: 'REMINDER', title: 'Reminder: Call HR', link: '/notifications?tab=reminders' });
    expect(FakeReminder.__all()[0].notifiedAt).toBeTruthy();
    expect(await processDue()).toEqual({ processed: 0 }); // running again does nothing
    expect(FakeNotification.__all()).toHaveLength(1);
  });

  test('not due yet, completed, and already notified reminders are left alone', async () => {
    add({ dueAt: hours(3) }); add({ completed: true }); add({ notifiedAt: new Date() });
    expect(await processDue()).toEqual({ processed: 0 });
    expect(FakeNotification.__all()).toHaveLength(0);
  });

  test('reminder kinds map to notification kinds', async () => {
    add({ type: 'OA' }); add({ type: 'INTERVIEW' }); add({ type: 'DEADLINE' }); add({ type: 'PREPARATION' });
    await processDue();
    expect(FakeNotification.__all().map((n) => n.type).sort()).toEqual(['DEADLINE', 'INTERVIEW_REMINDER', 'OA_REMINDER', 'REMINDER']);
  });

  test('the same notification key is not reused after the time is edited (it is a new event)', async () => {
    const r = add();
    await processDue();
    r.dueAt = hours(-0.5); r.notifiedAt = null; // what editing the time does
    await processDue();
    expect(FakeNotification.__all()).toHaveLength(2);
  });

  test('a student who turned reminders off gets nothing, and it is not retried forever', async () => {
    FakeSettings.__add({ user: a.id, disabledTypes: ['REMINDER'] });
    add();
    await processDue();
    expect(FakeNotification.__all()).toHaveLength(0);
    expect(FakeReminder.__all()[0].notifiedAt).toBeTruthy();
  });

  test('a crash after the notification but before marking does not create a second one next time', async () => {
    const r = add();
    await processDue(new Date(), { markNotified: async () => { throw new Error('db hiccup'); } }).catch(() => {});
    expect(FakeNotification.__all()).toHaveLength(1);
    expect(r.notifiedAt).toBeNull();
    await processDue();
    expect(FakeNotification.__all()).toHaveLength(1); // dedupe key held
    expect(r.notifiedAt).toBeTruthy();
  });
});

describe('scanUpcomingEvents', () => {
  const sent = [];
  const send = async (userId, n) => { sent.push({ userId, ...n }); };
  const items = { i1: { _id: 'i1', title: 'Backend Intern', company: 'Acme', status: 'ACTIVE', deadline: hours(30) } };
  // A loader that really applies the filter it is given, so a wrong deadline window would show up here.
  const loadInternships = async (ids, filter) => Object.values(items).filter((i) => ids.includes(i._id)
    && (!filter.status || i.status === filter.status)
    && (!filter.deadline || (i.deadline > filter.deadline.$gt && i.deadline <= filter.deadline.$lte)));
  beforeEach(() => { sent.length = 0; });

  test('saved internships with a deadline inside the window get one deadline alert; later deadlines do not', async () => {
    items.i2 = { _id: 'i2', title: 'Far Intern', company: 'Zed', status: 'ACTIVE', deadline: hours(200) };
    items.i3 = { _id: 'i3', title: 'Closed Intern', company: 'Yak', status: 'EXPIRED', deadline: hours(10) };
    const saved = [{ _id: 's1', user: 'u1', internship: 'i1' }, { _id: 's2', user: 'u1', internship: 'i2' }, { _id: 's3', user: 'u1', internship: 'i3' }];
    await scanUpcomingEvents(new Date(), { notify: send, loadSaved: async () => saved, loadInternships });
    expect(sent.map((s) => s.dedupeKey)).toEqual(['deadline:i1']);
    delete items.i2; delete items.i3;
  });

  test('default loaders: only SAVED applications are considered for deadlines (applied ones are not nagged)', async () => {
    await FakeApplication.create({ user: a.id, internship: 'i1', status: 'SAVED', statusChangedAt: new Date() });
    await FakeApplication.create({ user: b.id, internship: 'i1', status: 'APPLIED', statusChangedAt: new Date() });
    await scanUpcomingEvents(new Date(), { notify: send, loadInternships });
    expect(sent.map((s) => String(s.userId))).toEqual([String(a.id)]);
  });

  test('running the deadline scan twice for real makes one notification per saved internship', async () => {
    const saved = [{ _id: 's1', user: a.id, internship: 'i1' }];
    const deps = { loadSaved: async () => saved, loadInternships };
    await scanUpcomingEvents(new Date(), deps);
    await scanUpcomingEvents(new Date(), deps);
    expect(FakeNotification.__all()).toHaveLength(1);
  });
});
