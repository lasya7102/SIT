const mongoose = require('mongoose');

// One document per synchronization attempt. Lets admins see what happened and why.
const syncRunSchema = new mongoose.Schema(
  {
    trigger: { type: String, enum: ['cron', 'manual', 'startup'], required: true },
    triggeredBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    startedAt: { type: Date, required: true },
    finishedAt: { type: Date, default: null },
    // RUNNING -> SUCCESS | PARTIAL (some search terms failed) | FAILED (nothing could be fetched)
    status: { type: String, enum: ['RUNNING', 'SUCCESS', 'PARTIAL', 'FAILED'], default: 'RUNNING' },
    fetchedCount: { type: Number, default: 0 }, // raw items returned by the API
    keptCount: { type: Number, default: 0 }, // items that were internships and valid
    inserted: { type: Number, default: 0 },
    updated: { type: Number, default: 0 },
    unchanged: { type: Number, default: 0 },
    markedStale: { type: Number, default: 0 },
    markedExpired: { type: Number, default: 0 },
    markedInactive: { type: Number, default: 0 },
    reactivated: { type: Number, default: 0 },
    skippedInvalid: { type: Number, default: 0 },
    missingCheckSkipped: { type: Boolean, default: false }, // true when we did not trust "missing" info
    errorMessages: { type: [String], default: [] },
  },
  { timestamps: true }
);

syncRunSchema.index({ startedAt: -1 });

module.exports = mongoose.model('SyncRun', syncRunSchema);
