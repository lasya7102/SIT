// Needs a REAL MongoDB: MONGO_TEST_URI=mongodb://127.0.0.1:27017/sit-test npm test
// WARNING: deletes all internships, sync runs and locks in that database.
const mongoose = require('mongoose');
const uri = process.env.MONGO_TEST_URI;
const maybe = uri ? describe : describe.skip;

maybe('sync against real MongoDB', () => {
  let Internship, SyncLock, SyncRun, syncService, lock;
  const raw = (id, extra = {}) => ({ id, title: `Dev Intern ${id}`, company: 'Acme', location: 'Pune', job_type: 'Internship', education_and_skills: 'Java, SQL', ...extra });

  beforeAll(async () => {
    process.env.SYNC_SEARCH_TERMS = 'intern';
    await mongoose.connect(uri);
    Internship = require('../../src/models/Internship');
    SyncLock = require('../../src/models/SyncLock');
    SyncRun = require('../../src/models/SyncRun');
    syncService = require('../../src/services/syncService');
    lock = require('../../src/services/syncLock');
    await Internship.init();
  });
  beforeEach(async () => { await Promise.all([Internship.deleteMany({}), SyncLock.deleteMany({}), SyncRun.deleteMany({})]); });
  afterAll(async () => { await mongoose.disconnect(); });


  test('lock: second acquire fails until released, and an expired lock can be taken', async () => {
    expect(await lock.acquireLock(30)).toBe(true);
    expect(await lock.acquireLock(30)).toBe(false);
    await lock.releaseLock();
    expect(await lock.acquireLock(30)).toBe(true);
    await SyncLock.updateOne({ _id: lock.LOCK_ID }, { lockedUntil: new Date(Date.now() - 1000) });
    expect(await lock.acquireLock(30)).toBe(true);
  });

  test('insert, then re-sync is idempotent (no duplicates), then update, then stale', async () => {
    const { runSync } = syncService;
    const deps = (list) => ({ fetchJobs: async () => list, acquireLock: lock.acquireLock, releaseLock: lock.releaseLock, createRun: (d) => SyncRun.create(d), saveRun: (r) => r.save(),
      loadExisting: () => Internship.find({ source: 'indianapi' }).select('sourceKey status contentHash lastSeenAt deadline missedSyncCount').lean(), applyPlan: syncService.applyPlanToDatabase });

    await runSync({}, deps([raw(1), raw(2)]));
    expect(await Internship.countDocuments()).toBe(2);
    await runSync({}, deps([raw(1), raw(2)]));
    expect(await Internship.countDocuments()).toBe(2);

    await runSync({}, deps([raw(1, { job_description: 'changed' }), raw(2)]));
    expect((await Internship.findOne({ sourceKey: 'indianapi:1' })).description).toBe('changed');

    await Internship.updateOne({ sourceKey: 'indianapi:2' }, { lastSeenAt: new Date(Date.now() - 10 * 86400000) });
    await runSync({}, deps([raw(1)]));
    expect((await Internship.findOne({ sourceKey: 'indianapi:2' })).status).toBe('STALE');
    expect(await Internship.countDocuments()).toBe(2); // nothing deleted
  });
});
