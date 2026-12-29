// A database lock so two sync runs can never overlap (cron + manual click, or two server processes).
// How it works: we try to "take" the single lock document. The update only matches if the lock is free
// or has expired. If it is held, the upsert tries to insert a second document with the same _id and
// MongoDB throws a duplicate-key error (E11000), which we read as "someone else has the lock".
const SyncLock = require('../models/SyncLock');

const LOCK_ID = 'internship-sync';

async function acquireLock(timeoutMinutes, now = new Date()) {
  const lockedUntil = new Date(now.getTime() + timeoutMinutes * 60 * 1000);
  try {
    const doc = await SyncLock.findOneAndUpdate(
      { _id: LOCK_ID, $or: [{ lockedUntil: null }, { lockedUntil: { $lt: now } }] },
      { $set: { lockedUntil, lockedAt: now } },
      { upsert: true, new: true }
    );
    return Boolean(doc);
  } catch (err) {
    if (err.code === 11000) return false;
    throw err;
  }
}

async function releaseLock() {
  await SyncLock.updateOne({ _id: LOCK_ID }, { $set: { lockedUntil: null } });
}

module.exports = { acquireLock, releaseLock, LOCK_ID };
