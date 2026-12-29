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
const { planEvents, scanEvents } = require('../src/services/eventNotificationService');

const ist = (s) => new Date(`${s}+05:30`);
const NOW = ist('2026-12-28T09:00:00');
let a; let b; let google;

async function login(email) {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/register').send({ name: 'Asha', email, password: 'Password123' });
  return { agent, id: res.body.data.user._id };
}
const addApp = (user, over = {}) => FakeApp.create({ user, internship: google._id, status: 'INTERVIEW', statusChangedAt: NOW, ...over });
const all = () => FakeNotification.__all().map((n) => (n.toObject ? n.toObject() : n));
const messages = () => all().map((n) => n.message).sort();

beforeEach(async () => {
  FakeUser.__reset(); FakeApp.__reset(); FakeInternship.__reset(); FakeNotification.__reset(); FakeSettings.__reset();
  google = FakeInternship.__add({ title: 'Backend Intern', company: 'Google' });
  a = await login('a@example.com'); b = await login('b@example.com');
});

describe('automatic today / tomorrow event notifications', () => {
  test.each([
    ['assessmentDate', 'tomorrow', '2026-12-29T10:00:00', 'Tomorrow you have an online assessment for Backend Intern at Google.', 'OA_REMINDER'],
    ['assessmentDate', 'today', '2026-12-28T15:00:00', 'Today you have an online assessment for Backend Intern at Google.', 'OA_REMINDER'],
    ['assignmentDate', 'tomorrow', '2026-12-29T18:00:00', 'Tomorrow you have an assignment for Backend Intern at Google.', 'ASSIGNMENT_REMINDER'],
    ['assignmentDate', 'today', '2026-12-28T20:00:00', 'Today you have an assignment for Backend Intern at Google.', 'ASSIGNMENT_REMINDER'],
    ['interviewDate', 'tomorrow', '2026-12-29T11:00:00', 'Tomorrow you have an interview for Backend Intern at Google.', 'INTERVIEW_REMINDER'],
    ['interviewDate', 'today', '2026-12-28T11:00:00', 'Today you have an interview for Backend Intern at Google.', 'INTERVIEW_REMINDER'],
  ])('%s %s', async (field, period, when, message, type) => {
    const application = await addApp(a.id, { [field]: ist(when) });
    expect(await scanEvents(NOW)).toMatchObject({ created: 1 });
    const [n] = all();
    expect(n).toMatchObject({ message, type, readAt: null, link: '/management' });
    expect(String(n.user)).toBe(String(a.id));
    expect(n.meta).toMatchObject({ company: 'Google', role: 'Backend Intern', period, applicationId: application._id });
    expect(new Date(n.meta.eventAt).toISOString()).toBe(ist(when).toISOString());
    expect(n.dedupeKey).toBe(`${n.meta.eventType}:${application._id}:${when.slice(0, 10)}:${period}`);
    expect(n.createdAt).toBeInstanceOf(Date);
  });

  test('three events on one application give three distinct notifications', async () => {
    await addApp(a.id, { assessmentDate: ist('2026-12-29T10:00:00'), assignmentDate: ist('2026-12-29T18:00:00'), interviewDate: ist('2026-12-28T17:00:00') });
    await scanEvents(NOW);
    expect(all().map((n) => n.meta.eventType).sort()).toEqual(['ASSESSMENT', 'ASSIGNMENT', 'INTERVIEW']);
  });

  test('null dates, past events and events beyond tomorrow create nothing', async () => {
    await addApp(a.id, { assessmentDate: null, assignmentDate: ist('2026-12-28T08:00:00'), interviewDate: ist('2026-12-30T00:00:00') });
    expect(await scanEvents(NOW)).toMatchObject({ created: 0, scanned: 0 });
    expect(all()).toHaveLength(0);
  });

  test('calendar day, not 24 hours: 23:59 IST the evening before still says tomorrow for a 00:30 event; no earlier "tomorrow" for the day after', async () => {
    await addApp(a.id, { interviewDate: ist('2026-12-29T00:30:00') });
    await scanEvents(ist('2026-12-28T23:59:00'));
    expect(messages()).toEqual(['Tomorrow you have an interview for Backend Intern at Google.']);
    await scanEvents(ist('2026-12-29T00:01:00')); // after midnight: the unread "tomorrow" is replaced by "today"
    expect(messages()).toEqual(['Today you have an interview for Backend Intern at Google.']);
    await scanEvents(ist('2026-12-29T00:45:00')); // event is over: nothing misleading remains unread
    expect(all()).toHaveLength(0);
  });

  test('an event 47 hours away that is on tomorrow\'s date is announced; one 25 hours away on the day after is not', async () => {
    await addApp(a.id, { interviewDate: ist('2026-12-29T23:30:00') });
    await scanEvents(ist('2026-12-28T00:30:00'));
    expect(all()).toHaveLength(1);
    FakeNotification.__reset();
    await scanEvents(ist('2026-12-28T23:00:00'));
    expect(all()[0].meta.period).toBe('tomorrow');
    FakeNotification.__reset(); FakeApp.__reset();
    await addApp(a.id, { interviewDate: ist('2026-12-30T00:30:00') });
    await scanEvents(ist('2026-12-28T23:00:00'));
    expect(all()).toHaveLength(0);
  });

  test('repeated job runs and a "restart" (same database, new run) never duplicate', async () => {
    await addApp(a.id, { assessmentDate: ist('2026-12-29T10:00:00') });
    expect(await scanEvents(NOW)).toMatchObject({ created: 1 });
    for (let i = 0; i < 4; i += 1) expect(await scanEvents(new Date(NOW.getTime() + i * 3600e3))).toMatchObject({ created: 0 });
    expect(all()).toHaveLength(1);
  });

  test('the unique index is the backstop: a raw duplicate insert is rejected', async () => {
    await addApp(a.id, { assessmentDate: ist('2026-12-29T10:00:00') });
    await scanEvents(NOW);
    await expect(FakeNotification.create({ ...all()[0], _id: undefined })).rejects.toMatchObject({ code: 11000 });
  });

  test('rescheduling: unread old notification disappears, new date is announced', async () => {
    const application = await addApp(a.id, { assessmentDate: ist('2026-12-29T10:00:00') });
    await scanEvents(NOW);
    application.assessmentDate = ist('2026-12-28T16:00:00'); // moved to today
    expect(await scanEvents(NOW)).toMatchObject({ created: 1, removed: 1 });
    expect(messages()).toEqual(['Today you have an online assessment for Backend Intern at Google.']);
    application.assessmentDate = ist('2027-01-15T10:00:00'); // moved far away
    await scanEvents(NOW);
    expect(all()).toHaveLength(0);
  });

  test('same day, new time: the unread notification is refreshed, not duplicated', async () => {
    const application = await addApp(a.id, { interviewDate: ist('2026-12-29T10:00:00') });
    await scanEvents(NOW);
    application.interviewDate = ist('2026-12-29T15:30:00');
    expect(await scanEvents(NOW)).toMatchObject({ created: 0, updated: 1 });
    expect(all()).toHaveLength(1);
    expect(all()[0].title).toContain('3:30 PM');
    expect(new Date(all()[0].meta.eventAt).toISOString()).toBe(ist('2026-12-29T15:30:00').toISOString());
  });

  test('cancelled event (date cleared) removes the unread notification', async () => {
    const application = await addApp(a.id, { interviewDate: ist('2026-12-29T10:00:00') });
    await scanEvents(NOW);
    application.interviewDate = null;
    await scanEvents(NOW);
    expect(all()).toHaveLength(0);
  });

  test('a READ notification is kept as history when the event is rescheduled', async () => {
    const application = await addApp(a.id, { interviewDate: ist('2026-12-29T10:00:00') });
    await scanEvents(NOW);
    await a.agent.patch(`/api/notifications/${all()[0]._id}/read`);
    application.interviewDate = ist('2026-12-28T20:00:00');
    await scanEvents(NOW);
    expect(all()).toHaveLength(2);
    expect(all().filter((n) => !n.readAt).map((n) => n.meta.period)).toEqual(['today']);
  });

  test('deleted application: the cron sweep removes its unread notifications', async () => {
    const application = await addApp(a.id, { interviewDate: ist('2026-12-29T10:00:00') });
    await scanEvents(NOW);
    await FakeApp.deleteOne({ _id: application._id });
    await scanEvents(NOW);
    expect(all()).toHaveLength(0);
  });

  test('finished processes (rejected / selected) get no reminders', async () => {
    await addApp(a.id, { status: 'REJECTED', interviewDate: ist('2026-12-29T10:00:00') });
    expect(await scanEvents(NOW)).toMatchObject({ created: 0 });
  });

  test('a listing that no longer exists cannot be described, so nothing is created', async () => {
    await FakeApp.create({ user: a.id, internship: 'f'.repeat(24), status: 'INTERVIEW', statusChangedAt: NOW, interviewDate: ist('2026-12-29T10:00:00') });
    expect(await scanEvents(NOW)).toMatchObject({ created: 0 });
  });

  test('multiple users: each only gets, and sees, their own', async () => {
    await addApp(a.id, { interviewDate: ist('2026-12-29T10:00:00') });
    const other = FakeInternship.__add({ title: 'Data Intern', company: 'Zoho' });
    await FakeApp.create({ user: b.id, internship: other._id, status: 'APPLIED', statusChangedAt: NOW, assessmentDate: ist('2026-12-28T18:00:00') });
    await scanEvents(NOW);
    const mine = (await a.agent.get('/api/notifications')).body.data;
    const theirs = (await b.agent.get('/api/notifications')).body.data;
    expect(mine.items.map((n) => n.message)).toEqual(['Tomorrow you have an interview for Backend Intern at Google.']);
    expect(theirs.items.map((n) => n.message)).toEqual(['Today you have an online assessment for Data Intern at Zoho.']);
    expect((await b.agent.patch(`/api/notifications/${mine.items[0]._id}/read`)).status).toBe(404);
  });

  test('preferences: a turned-off type is not created, the others are', async () => {
    await a.agent.put('/api/notifications/preferences').send({ enabled: { ASSIGNMENT_REMINDER: false } });
    await addApp(a.id, { assignmentDate: ist('2026-12-29T10:00:00'), interviewDate: ist('2026-12-29T12:00:00') });
    await scanEvents(NOW);
    expect(all().map((n) => n.type)).toEqual(['INTERVIEW_REMINDER']);
  });

  test('read status and unread count', async () => {
    await addApp(a.id, { assessmentDate: ist('2026-12-29T10:00:00'), interviewDate: ist('2026-12-29T12:00:00') });
    await scanEvents(NOW);
    expect((await a.agent.get('/api/notifications/unread-count')).body.data.unreadCount).toBe(2);
    await a.agent.patch(`/api/notifications/${all()[0]._id}/read`);
    expect((await a.agent.get('/api/notifications/unread-count')).body.data.unreadCount).toBe(1);
    await scanEvents(NOW); // job again: the read one is not resurrected as unread
    expect((await a.agent.get('/api/notifications/unread-count')).body.data.unreadCount).toBe(1);
  });

  test('manual reminders and other notification kinds are untouched by the sweep', async () => {
    await FakeNotification.create({ user: a.id, type: 'REMINDER', title: 'Follow up', dedupeKey: 'reminder:1' });
    await FakeNotification.create({ user: a.id, type: 'NEW_MATCH', title: 'Match', dedupeKey: 'match:1' });
    await scanEvents(NOW);
    expect(all()).toHaveLength(2);
  });
});

describe('planEvents (pure)', () => {
  test('returns nothing without a listing and is stable for the same input', () => {
    const application = { _id: 'x1', status: 'APPLIED', interviewDate: ist('2026-12-29T10:00:00') };
    expect(planEvents(application, null, NOW)).toEqual([]);
    const listing = { title: 'Backend Intern', company: 'Google' };
    expect(planEvents(application, listing, NOW)).toEqual(planEvents(application, listing, NOW));
    expect(planEvents(application, listing, NOW)[0].key).toBe('INTERVIEW:x1:2026-12-29:tomorrow');
  });
});

describe('automatic sync when dates are saved through the API (no waiting for the cron)', () => {
  const tomorrowAt = (h) => { const { istDayKey, addDays } = require('../src/utils/istTime'); return `${addDays(istDayKey(new Date()), 1)}T${h}:00`; };

  test('saving, rescheduling, clearing and deleting keep notifications in step', async () => {
    const application = await addApp(a.id, { status: 'INTERVIEW' });
    const id = application._id;
    const saved = await a.agent.patch(`/api/applications/${id}`).send({ assignmentDate: tomorrowAt('18:00') });
    expect(saved.status).toBe(200);
    expect(messages()).toEqual(['Tomorrow you have an assignment for Backend Intern at Google.']);

    await a.agent.patch(`/api/applications/${id}`).send({ assignmentDate: tomorrowAt('19:30') });
    expect(all()).toHaveLength(1);
    expect(all()[0].title).toContain('7:30 PM');

    await a.agent.patch(`/api/applications/${id}`).send({ assignmentDate: null });
    expect(all()).toHaveLength(0);

    await a.agent.patch(`/api/applications/${id}`).send({ interviewDate: tomorrowAt('11:00') });
    expect(all()).toHaveLength(1);
    expect((await a.agent.delete(`/api/applications/${id}`)).status).toBe(200);
    expect(all()).toHaveLength(0);
  });

  test('editing only notes does not touch notifications', async () => {
    const application = await addApp(a.id, { interviewDate: ist('2026-12-29T10:00:00') });
    await a.agent.patch(`/api/applications/${application._id}`).send({ notes: 'Revise Java' });
    expect(all()).toHaveLength(0); // no event field changed -> no sync (and the date is not "tomorrow" relative to the real clock)
  });
});
