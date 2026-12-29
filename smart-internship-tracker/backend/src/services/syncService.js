// Orchestrates one synchronization run:
//   take lock -> fetch from IndianAPI -> normalize -> plan -> write to MongoDB -> record the run -> release lock
// Business decisions live in syncPlanner.js; this file only connects the pieces.
const env = require('../config/env');
const Internship = require('../models/Internship');
const SyncRun = require('../models/SyncRun');
const ApiError = require('../utils/ApiError');
const { fetchJobs } = require('./indianApiClient');
const { normalizeIndianApiItem, SOURCE } = require('./internshipNormalizer');
const { planSync } = require('./syncPlanner');
const { acquireLock, releaseLock } = require('./syncLock');
const { notifyNewInternships } = require('./notificationService');

// Everything that touches the outside world is listed here, so tests can replace it.
const defaultDeps = {
  fetchJobs,
  acquireLock,
  releaseLock,
  createRun: (data) => SyncRun.create(data),
  saveRun: (run) => run.save(),
  loadExisting: () =>
    Internship.find({ source: SOURCE })
      .select('sourceKey status contentHash lastSeenAt deadline missedSyncCount')
      .lean(),
  applyPlan: applyPlanToDatabase,
  // smart alerts for the internships this run inserted (errors are logged, never fail the sync)
  afterInsert: (ids) => notifyNewInternships(ids),
};

async function applyPlanToDatabase(plan) {
  const ops = [];
  [...plan.updates, ...plan.touches, ...plan.statusChanges].forEach(({ _id, set }) => ops.push({ updateOne: { filter: { _id }, update: { $set: set } } }));
  if (ops.length) await Internship.bulkWrite(ops, { ordered: false });

  const insertedIds = [];
  if (plan.inserts.length) {
    try {
      const docs = await Internship.insertMany(plan.inserts, { ordered: false });
      docs.forEach((d) => insertedIds.push(d._id));
    } catch (err) {
      // If another process inserted the same sourceKey meanwhile, the unique index rejects it: that is fine.
      if (err.code !== 11000 && !err.writeErrors) throw err;
      (err.insertedDocs || []).forEach((d) => insertedIds.push(d._id));
    }
  }
  return { insertedIds };
}

// Fetch every search term. A failure of one term does not stop the others.
async function fetchAll(deps, run) {
  const rawItems = [];
  let failedTerms = 0;
  for (const term of env.sync.searchTerms) {
    try {
      const list = await deps.fetchJobs({ title: term });
      rawItems.push(...list);
    } catch (err) {
      failedTerms++;
      run.errorMessages.push(`Search "${term}": ${err.message}`);
    }
  }
  return { rawItems, failedTerms, totalTerms: env.sync.searchTerms.length };
}

// Takes the lock (throws 409 if another sync is running) and returns { done }, a promise for the finished run.
// Cron awaits `done`; the admin endpoint answers immediately and lets it finish in the background.
async function startSync(options = {}, deps = defaultDeps) {
  const now = options.now || new Date();
  const got = await deps.acquireLock(env.sync.lockTimeoutMinutes, now);
  if (!got) throw new ApiError(409, 'A synchronization is already running. Try again in a few minutes.');
  const done = executeRun({ trigger: options.trigger || 'manual', triggeredBy: options.triggeredBy || null, now }, deps);
  done.catch(() => {}); // avoid "unhandled rejection" if the caller never awaits; callers that await still see the error
  return { done };
}

async function runSync(options = {}, deps = defaultDeps) {
  const { done } = await startSync(options, deps);
  return done;
}

// Assumes the lock is already held; always releases it at the end.
async function executeRun({ trigger, triggeredBy, now }, deps) {
  const run = await deps.createRun({ trigger, triggeredBy, startedAt: now, status: 'RUNNING' });
  try {
    const { rawItems, failedTerms, totalTerms } = await fetchAll(deps, run);
    run.fetchedCount = rawItems.length;

    // normalize; anything that is not a usable internship is skipped
    const incoming = [];
    for (const raw of rawItems) {
      const item = normalizeIndianApiItem(raw);
      if (item) incoming.push(item);
      else run.skippedInvalid++;
    }
    run.keptCount = incoming.length;

    // When is "not returned" real information? Only when every request worked and results are non-empty.
    const allFetched = failedTerms === 0;
    const nonEmpty = incoming.length > 0 || env.sync.trustEmptyResults;
    const trustMissing = allFetched && nonEmpty;
    run.missingCheckSkipped = !trustMissing;
    if (allFetched && !nonEmpty) run.errorMessages.push('API returned no internships; existing listings were left untouched (set SYNC_TRUST_EMPTY_RESULTS=true to override).');

    const existing = await deps.loadExisting();
    const plan = planSync({ existing, incoming, now, staleAfterDays: env.sync.staleAfterDays, trustMissing });
    const { insertedIds } = await deps.applyPlan(plan);

    Object.assign(run, plan.stats);
    run.status = failedTerms === 0 ? 'SUCCESS' : failedTerms === totalTerms ? 'FAILED' : 'PARTIAL';
    run.finishedAt = new Date();
    await deps.saveRun(run);
    // alerts are best effort: the sync is already saved and must not fail because of them
    if (deps.afterInsert && insertedIds.length) {
      try {
        const alerts = await deps.afterInsert(insertedIds);
        if (alerts) console.log(`[alerts] students=${alerts.students} notifications=${alerts.created}`);
      } catch (err) {
        console.error(`[alerts] could not create alerts: ${err.message}`);
      }
    }
    return { run, insertedIds };
  } catch (err) {
    run.status = 'FAILED';
    run.errorMessages.push(err.message);
    run.finishedAt = new Date();
    await deps.saveRun(run).catch(() => {});
    throw err;
  } finally {
    await deps.releaseLock().catch((e) => console.error('Failed to release sync lock:', e.message));
  }
}

module.exports = { runSync, startSync, applyPlanToDatabase, __defaults: defaultDeps };
