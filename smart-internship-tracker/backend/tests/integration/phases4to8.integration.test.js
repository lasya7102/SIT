// Needs a REAL MongoDB: MONGO_TEST_URI=mongodb://127.0.0.1:27017/sit-test npm test
// WARNING: deletes users, internships, applications, notifications, reminders and resumes in that database.
//
// The other test files use in-memory fakes that IGNORE query filters. This file checks the parts that only a
// real database can prove: the filters we build, the unique indexes, duplicate handling and analytics queries.
// (Written in Phase 9 but NOT yet executed by the author: no MongoDB was available in the build sandbox.)
const mongoose = require('mongoose');
const uri = process.env.MONGO_TEST_URI;
const maybe = uri ? describe : describe.skip;

maybe('Phases 4-8 against real MongoDB', () => {
  let Internship, Application, Notification, Reminder, Resume, User;
  let appService, listInternships, notify, analytics, reminders;
  let user;

  const listing = (n, extra = {}) => ({
    source: 'indianapi', sourceKey: `t:${n}`, fingerprint: `fp${n}`, contentHash: `h${n}`,
    title: `Intern ${n}`, company: `Company ${n}`, status: 'ACTIVE', skills: [], ...extra,
  });

  beforeAll(async () => {
    await mongoose.connect(uri);
    ({ Internship, Application, Notification, Reminder, Resume, User } = {
      Internship: require('../../src/models/Internship'), Application: require('../../src/models/Application'),
      Notification: require('../../src/models/Notification'), Reminder: require('../../src/models/Reminder'),
      Resume: require('../../src/models/Resume'), User: require('../../src/models/User'),
    });
    appService = require('../../src/services/applicationService');
    ({ listInternships } = require('../../src/services/internshipQueryService'));
    ({ notify } = require('../../src/services/notificationService'));
    analytics = require('../../src/services/analyticsService');
    reminders = require('../../src/services/reminderService');
    await Promise.all([Internship, Application, Notification, Reminder, Resume, User].map((m) => m.init()));
  });
  beforeEach(async () => {
    await Promise.all([Internship, Application, Notification, Reminder, Resume, User].map((m) => m.deleteMany({})));
    user = await User.create({ name: 'T', email: 't@example.com', passwordHash: 'x' });
  });
  afterAll(async () => { await mongoose.disconnect(); });

  test('listing filters: status, search, skills ($all), stipend overlap, sort, paging', async () => {
    await Internship.create([
      listing(1, { title: 'Java Backend Intern', skills: ['Java', 'SQL'], stipendMin: 10000, stipendMax: 20000 }),
      listing(2, { title: 'React Intern', skills: ['React'], stipendMin: 5000, stipendMax: 8000 }),
      listing(3, { title: 'Old Java', skills: ['Java'], status: 'EXPIRED' }),
      listing(4, { title: 'Stale Java', skills: ['Java'], status: 'STALE' }),
    ]);
    expect((await listInternships({})).total).toBe(2); // ACTIVE only by default
    expect((await listInternships({ includeStale: 'true' })).total).toBe(3);
    expect((await listInternships({ search: 'java' })).items.map((i) => i.title)).toEqual(['Java Backend Intern']);
    expect((await listInternships({ search: '.*' })).total).toBe(0); // regex characters are escaped
    expect((await listInternships({ skills: 'Java,SQL' })).total).toBe(1);
    expect((await listInternships({ minStipend: '15000' })).total).toBe(1);
    expect((await listInternships({ sort: 'stipendLow' })).items[0].title).toBe('React Intern');
    expect((await listInternships({ limit: '1', page: '2' })).items).toHaveLength(1);
  });

  test('unique index: one application per student and internship; race gives one record', async () => {
    const [a] = await Internship.create([listing(1)]);
    await Promise.all([appService.setStatus(user._id, a._id, 'APPLIED'), appService.setStatus(user._id, a._id, 'APPLIED'), appService.saveInternship(user._id, a._id)]);
    expect(await Application.countDocuments({ user: user._id })).toBe(1);
    await expect(Application.create({ user: user._id, internship: a._id, status: 'SAVED', statusChangedAt: new Date() })).rejects.toThrow(/duplicate key/);
  });

  test('status flow keeps history and appliedAt', async () => {
    const [a] = await Internship.create([listing(1)]);
    await appService.saveInternship(user._id, a._id);
    await appService.setStatus(user._id, a._id, 'APPLIED');
    await appService.setStatus(user._id, a._id, 'INTERVIEW');
    const app = await Application.findOne({ user: user._id }).lean();
    expect(app.history.map((h) => h.to)).toEqual(['SAVED', 'APPLIED', 'INTERVIEW']);
    expect(app.appliedAt).toBeTruthy();
  });

  test('notifications: same dedupeKey is stored once; status notifications are per change', async () => {
    await notify(user._id, { type: 'RESUME_ANALYZED', title: 'a', dedupeKey: 'k1' });
    await notify(user._id, { type: 'RESUME_ANALYZED', title: 'a', dedupeKey: 'k1' });
    expect(await Notification.countDocuments({ user: user._id })).toBe(1);
    const [a] = await Internship.create([listing(1)]);
    await appService.setStatus(user._id, a._id, 'APPLIED');
    await appService.setStatus(user._id, a._id, 'APPLIED');
    await appService.setStatus(user._id, a._id, 'SHORTLISTED');
    expect(await Notification.countDocuments({ user: user._id, type: 'STATUS_UPDATE' })).toBe(2);
  });

  test('notification TTL index exists (90 days)', async () => {
    const idx = await Notification.collection.indexes();
    expect(idx.some((i) => i.expireAfterSeconds === 90 * 24 * 3600)).toBe(true);
  });

  test('reminders: due reminder notifies once and is marked sent', async () => {
    await Reminder.create({ user: user._id, title: 'Follow up', type: 'FOLLOW_UP', dueAt: new Date(Date.now() - 60000) });
    await reminders.processDue();
    await reminders.processDue();
    expect(await Notification.countDocuments({ user: user._id, type: 'REMINDER' })).toBe(1);
  });

  test('analytics: numbers match what was stored', async () => {
    const docs = await Internship.create([listing(1, { skills: ['Java', 'SQL'] }), listing(2, { skills: ['Docker'] }), listing(3, { status: 'EXPIRED', skills: ['Java'] })]);
    await Resume.create({ user: user._id, isActive: true, skills: ['Java', 'SQL'], extractedSkills: ['Java', 'SQL'], originalName: 'a.pdf', storedName: 's.pdf', size: 1 });
    await appService.saveInternship(user._id, docs[0]._id);
    await appService.setStatus(user._id, docs[1]._id, 'APPLIED');
    const d = await analytics.getAnalytics(user._id);
    expect(d.summary).toMatchObject({ available: 2, recommended: 1, saved: 1, applied: 1 });
    expect(d.monthlyActivity[5].applications).toBe(1);
  });
});
