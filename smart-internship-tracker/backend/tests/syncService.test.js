process.env.SYNC_SEARCH_TERMS = 'intern,internship';
jest.resetModules();
const { runSync, startSync } = require('../src/services/syncService');

const raw = (id, extra = {}) => ({ id, title: `Dev Intern ${id}`, company: 'Acme', location: 'Pune', job_type: 'Internship', ...extra });

// Fake "outside world": a stored list, a fake lock, and a fetcher we control.
function makeDeps({ stored = [], fetchImpl, lockFree = true } = {}) {
  const calls = { applyPlan: [], saved: [], released: 0 };
  const deps = {
    fetchJobs: fetchImpl,
    acquireLock: async () => lockFree,
    releaseLock: async () => { calls.released++; },
    createRun: async (d) => ({ ...d, errorMessages: [], fetchedCount: 0, keptCount: 0, skippedInvalid: 0, save() {} }),
    saveRun: async (run) => { calls.saved.push(run.status); },
    loadExisting: async () => stored,
    applyPlan: async (plan) => { calls.applyPlan.push(plan); return { insertedIds: plan.inserts.map((_, i) => `new${i}`) }; },
  };
  return { deps, calls };
}
const oldStored = { _id: 'old', sourceKey: 'indianapi:99', status: 'ACTIVE', contentHash: 'x', lastSeenAt: new Date(Date.now() - 40 * 86400000), deadline: null, missedSyncCount: 0 };

describe('runSync orchestration', () => {
  test('success: normalizes, skips non-internships, inserts, records SUCCESS and returns new ids', async () => {
    const { deps, calls } = makeDeps({ fetchImpl: async ({ title }) => (title === 'intern' ? [raw(1), raw(2), { id: 3, title: 'Senior Engineer', company: 'X' }] : [raw(2), raw(4)]) });
    const { run, insertedIds } = await runSync({}, deps);
    expect(run.status).toBe('SUCCESS');
    expect(run.fetchedCount).toBe(5);
    expect(run.keptCount).toBe(4);
    expect(run.skippedInvalid).toBe(1);
    expect(calls.applyPlan[0].inserts.map((i) => i.sourceKey).sort()).toEqual(['indianapi:1', 'indianapi:2', 'indianapi:4']); // id 2 deduplicated
    expect(insertedIds).toHaveLength(3);
    expect(calls.released).toBe(1);
  });

  test('API completely fails: run FAILED, existing listings untouched, lock released', async () => {
    const { deps, calls } = makeDeps({ stored: [oldStored], fetchImpl: async () => { throw new Error('boom'); } });
    const { run } = await runSync({}, deps);
    expect(run.status).toBe('FAILED');
    expect(run.missingCheckSkipped).toBe(true);
    const plan = calls.applyPlan[0];
    expect(plan.touches).toHaveLength(0);
    expect(plan.statusChanges).toHaveLength(0); // old listing is NOT staled/deactivated
    expect(run.errorMessages.join(' ')).toMatch(/boom/);
    expect(calls.released).toBe(1);
  });

  test('one search term fails: PARTIAL, new data saved, missing listings NOT marked', async () => {
    const { deps, calls } = makeDeps({ stored: [oldStored], fetchImpl: async ({ title }) => { if (title === 'internship') throw new Error('timeout'); return [raw(1)]; } });
    const { run } = await runSync({}, deps);
    expect(run.status).toBe('PARTIAL');
    expect(calls.applyPlan[0].inserts).toHaveLength(1);
    expect(calls.applyPlan[0].touches).toHaveLength(0);
  });

  test('"successful" but empty response does not wipe the catalogue', async () => {
    const { deps, calls } = makeDeps({ stored: [oldStored], fetchImpl: async () => [] });
    const { run } = await runSync({}, deps);
    expect(run.status).toBe('SUCCESS');
    expect(run.missingCheckSkipped).toBe(true);
    expect(calls.applyPlan[0].touches).toHaveLength(0);
    expect(run.errorMessages.join(' ')).toMatch(/no internships/i);
  });

  test('full successful run that no longer contains an old listing marks it STALE', async () => {
    const { deps, calls } = makeDeps({ stored: [oldStored], fetchImpl: async () => [raw(1)] });
    await runSync({}, deps);
    expect(calls.applyPlan[0].touches[0].set.status).toBe('STALE');
  });

  test('overlapping run is rejected with 409 and does not touch the data', async () => {
    const { deps, calls } = makeDeps({ lockFree: false, fetchImpl: async () => [raw(1)] });
    await expect(runSync({}, deps)).rejects.toMatchObject({ statusCode: 409 });
    expect(calls.applyPlan).toHaveLength(0);
    expect(calls.released).toBe(0); // we never owned the lock, so we must not release someone else's
  });

  test('startSync reports the lock failure immediately (used by the admin endpoint)', async () => {
    const { deps } = makeDeps({ lockFree: false, fetchImpl: async () => [] });
    await expect(startSync({}, deps)).rejects.toMatchObject({ statusCode: 409 });
  });

  test('unexpected error while writing: run FAILED and lock still released', async () => {
    const { deps, calls } = makeDeps({ fetchImpl: async () => [raw(1)] });
    deps.applyPlan = async () => { throw new Error('db down'); };
    await expect(runSync({}, deps)).rejects.toThrow('db down');
    expect(calls.saved).toContain('FAILED');
    expect(calls.released).toBe(1);
  });
});

describe('alerts after a sync', () => {
  test('afterInsert receives exactly the inserted ids', async () => {
    const afterInsert = jest.fn().mockResolvedValue({ students: 2, created: 3 });
    const { deps } = makeDeps({ fetchImpl: async () => [raw(1), raw(2)] });
    const logSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
    await runSync({}, { ...deps, afterInsert });
    logSpy.mockRestore();
    expect(afterInsert).toHaveBeenCalledWith(['new0', 'new1']);
  });
  test('not called when nothing new was inserted', async () => {
    const afterInsert = jest.fn();
    const { deps } = makeDeps({ stored: [], fetchImpl: async () => [] });
    await runSync({}, { ...deps, afterInsert });
    expect(afterInsert).not.toHaveBeenCalled();
  });
  test('an alert failure never fails the sync (run stays SUCCESS, lock released)', async () => {
    const { deps, calls } = makeDeps({ fetchImpl: async () => [raw(1)] });
    const errSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    const { run } = await runSync({}, { ...deps, afterInsert: async () => { throw new Error('alerts broke'); } });
    errSpy.mockRestore();
    expect(run.status).toBe('SUCCESS');
    expect(calls.released).toBe(1);
  });
});
