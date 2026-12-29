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
const service = require('../src/services/applicationService');

let a; let b; let appId; let google;
async function login(email) {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/register').send({ name: 'Asha', email, password: 'Password123' });
  return { agent, id: res.body.data.user._id };
}
const patch = (agent, id, body) => agent.patch(`/api/applications/${id}`).send(body);
const stored = () => FakeApp.__all()[0];

beforeEach(async () => {
  FakeUser.__reset(); FakeApp.__reset(); FakeInternship.__reset(); FakeNotification.__reset();
  google = FakeInternship.__add({ title: 'Backend Intern', company: 'Google', location: 'Bengaluru', durationMonths: 6, skills: ['Java', 'SQL'], deadline: new Date('2027-01-31T18:29:00Z'), stipendMin: null, stipendMax: null, isPaid: null });
  a = await login('a@example.com'); b = await login('b@example.com');
  appId = (await a.agent.put(`/api/applications/internship/${google._id}/status`).send({ status: 'INTERVIEW' })).body.data.application._id;
});

describe('assessment, assignment and interview dates', () => {
  test('add each date (datetime-local values are India time) and see all three in one response with company and role', async () => {
    const res = await patch(a.agent, appId, { assessmentDate: '2027-01-29T10:00', assignmentDate: '2027-01-30T18:00', interviewDate: '2027-01-31T11:00', notes: 'Prepare Java, DSA and backend fundamentals.' });
    expect(res.status).toBe(200);
    const body = res.body.data.application;
    expect(body).toMatchObject({ _id: appId, status: 'INTERVIEW', notes: 'Prepare Java, DSA and backend fundamentals.' });
    expect(body.listing).toMatchObject({ company: 'Google', title: 'Backend Intern', durationMonths: 6, skills: ['Java', 'SQL'] });
    expect(body.assessmentDate).toBe('2027-01-29T04:30:00.000Z');
    expect(body.assignmentDate).toBe('2027-01-30T12:30:00.000Z');
    expect(body.interviewDate).toBe('2027-01-31T05:30:00.000Z');
  });

  test('each date can be edited and cleared on its own; the others stay', async () => {
    await patch(a.agent, appId, { assessmentDate: '2027-01-29T10:00', assignmentDate: '2027-01-30T18:00', interviewDate: '2027-01-31T11:00' });
    await patch(a.agent, appId, { assignmentDate: '2027-02-02T09:15' });
    expect(new Date(stored().assignmentDate).toISOString()).toBe('2027-02-02T03:45:00.000Z');
    expect(new Date(stored().assessmentDate).toISOString()).toBe('2027-01-29T04:30:00.000Z');
    await patch(a.agent, appId, { interviewDate: null });
    expect(stored().interviewDate).toBeNull();
    expect(stored().assignmentDate).toBeTruthy();
    await patch(a.agent, appId, { assessmentDate: null });
    expect(stored().assessmentDate).toBeNull();
    expect(new Date(stored().assignmentDate).toISOString()).toBe('2027-02-02T03:45:00.000Z');
  });

  test('applied date given as a plain date is saved as that day in India (no off-by-one)', async () => {
    await patch(a.agent, appId, { appliedAt: '2027-01-05' });
    expect(new Date(stored().appliedAt).toISOString()).toBe('2027-01-04T18:30:00.000Z');
  });

  test('values that carry a zone are exact instants', async () => {
    await patch(a.agent, appId, { interviewDate: '2027-01-31T05:30:00.000Z' });
    expect(new Date(stored().interviewDate).toISOString()).toBe('2027-01-31T05:30:00.000Z');
  });

  test('bad values are rejected with 400 and nothing is stored', async () => {
    for (const field of ['assessmentDate', 'assignmentDate', 'interviewDate']) {
      expect((await patch(a.agent, appId, { [field]: 'next tuesday' })).status).toBe(400);
    }
    expect(stored().assignmentDate).toBeNull();
  });

  test('an old record without assignmentDate still works (reads as not scheduled, can be edited)', async () => {
    const legacy = FakeApp.__all()[0];
    delete legacy.assignmentDate; // records created before this feature have no such field
    const list = (await a.agent.get('/api/applications')).body.data.items[0];
    expect(list.assignmentDate ?? null).toBeNull();
    expect((await patch(a.agent, appId, { assignmentDate: '2027-01-30T18:00' })).status).toBe(200);
  });

  test('management list carries company, role, status, duration, deadline, skills and the three dates', async () => {
    await patch(a.agent, appId, { interviewDate: '2027-01-31T11:00' });
    const item = (await a.agent.get('/api/applications')).body.data.items[0];
    expect(item).toMatchObject({ _id: appId, status: 'INTERVIEW', listing: { company: 'Google', title: 'Backend Intern', location: 'Bengaluru', durationMonths: 6, skills: ['Java', 'SQL'], stipendMin: null, isPaid: null } });
    expect(item.listing.deadline).toBeTruthy();
    expect(item.internship).toBe(String(google._id)); // a plain id string, never an object
  });

  test('authorization: another student cannot read or change them; invalid and deleted ids', async () => {
    expect((await patch(b.agent, appId, { interviewDate: '2027-01-31T11:00' })).status).toBe(404);
    expect(stored().interviewDate).toBeNull();
    expect((await patch(a.agent, 'not-an-id', { interviewDate: '2027-01-31T11:00' })).status).toBe(400);
    expect((await request(app).patch(`/api/applications/${appId}`).send({})).status).toBe(401);
    await a.agent.delete(`/api/applications/${appId}`);
    expect((await patch(a.agent, appId, { interviewDate: '2027-01-31T11:00' })).status).toBe(404);
    expect((await b.agent.get('/api/applications')).body.data.items).toHaveLength(0);
  });
});

describe('dashboard upcoming events (IST day boundaries)', () => {
  test('includes assessments, assignments and interviews from the start of today in India; excludes yesterday', async () => {
    const now = new Date('2026-12-28T20:00:00Z'); // 29 Dec 01:30 IST (still 28 Dec in UTC)
    const rec = FakeApp.__all()[0];
    rec.assessmentDate = new Date('2026-12-28T18:40:00Z'); // 29 Dec 00:10 IST: today in India
    rec.assignmentDate = new Date('2026-12-28T18:20:00Z'); // 28 Dec 23:50 IST: yesterday in India
    rec.interviewDate = new Date('2026-12-30T05:00:00Z');
    const { upcoming } = await service.getStats(a.id, now);
    expect(upcoming.map((u) => u.type)).toEqual(['ASSESSMENT', 'INTERVIEW']);
    expect(upcoming[0]).toMatchObject({ company: 'Google', title: 'Backend Intern' });
  });
  test('assignment shows up as its own type', async () => {
    FakeApp.__all()[0].assignmentDate = new Date('2027-01-02T05:00:00Z');
    const { upcoming } = await service.getStats(a.id, new Date('2027-01-01T00:00:00Z'));
    expect(upcoming.map((u) => u.type)).toEqual(['ASSIGNMENT']);
  });
});
