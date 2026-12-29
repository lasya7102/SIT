const Internship = require('../models/Internship');
const SyncRun = require('../models/SyncRun');
const SyncLock = require('../models/SyncLock');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const { startSync } = require('../services/syncService');
const { LOCK_ID } = require('../services/syncLock');
const env = require('../config/env');

// Starts a sync in the background and answers immediately (a sync can take a while).
const triggerSync = asyncHandler(async (req, res) => {
  if (!env.indianApi.apiKey) throw new ApiError(400, 'INDIANAPI_KEY is not set in backend/.env');
  const { done } = await startSync({ trigger: 'manual', triggeredBy: req.user._id }); // throws 409 if already running
  done
    .then(({ run }) => console.log(`[sync:manual] ${run.status} inserted=${run.inserted} updated=${run.updated}`))
    .catch((err) => console.error('[sync:manual]', err.message));
  sendSuccess(res, null, 'Synchronization started', 202);
});

const syncStatus = asyncHandler(async (req, res) => {
  const [lock, runs] = await Promise.all([SyncLock.findById(LOCK_ID).lean(), SyncRun.find().sort({ startedAt: -1 }).limit(10).lean()]);
  const running = Boolean(lock && lock.lockedUntil && lock.lockedUntil > new Date());
  sendSuccess(res, { running, runs, config: { cron: env.sync.cron, searchTerms: env.sync.searchTerms, staleAfterDays: env.sync.staleAfterDays, enabled: env.sync.enabled } });
});

// Admin can mark a listing INACTIVE (e.g. the apply link is dead) or bring it back to ACTIVE.
const setInternshipStatus = asyncHandler(async (req, res) => {
  const { status } = req.body;
  if (!['ACTIVE', 'INACTIVE'].includes(status)) throw new ApiError(400, 'status must be ACTIVE or INACTIVE');
  const now = new Date();
  const internship = await Internship.findByIdAndUpdate(
    req.params.id,
    { status, statusReason: `Set to ${status} by admin`, statusChangedAt: now, lastSyncedAt: now },
    { new: true }
  );
  if (!internship) throw new ApiError(404, 'Internship not found');
  sendSuccess(res, { internship }, 'Status updated');
});

// Admin-only diagnostic: one tiny real request to Gemini. Tells the admin WHICH thing is wrong (key, model, quota, network).
const testGemini = asyncHandler(async (req, res) => sendSuccess(res, await require('../services/geminiClient').ping()));

module.exports = { triggerSync, syncStatus, setInternshipStatus, testGemini };
