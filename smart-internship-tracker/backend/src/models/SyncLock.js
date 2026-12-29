const mongoose = require('mongoose');

// A single document (_id: 'internship-sync') that acts as a lock so two sync jobs never overlap,
// even across several server processes. See services/syncLock.js.
const syncLockSchema = new mongoose.Schema({
  _id: { type: String },
  lockedUntil: { type: Date, default: null },
  lockedAt: { type: Date, default: null },
});

module.exports = mongoose.model('SyncLock', syncLockSchema);
