const mongoose = require('mongoose');
const { ALL_STATUSES } = require('../utils/applicationStatus');

// One row per status change. `from` is null for the very first entry.
const historySchema = new mongoose.Schema(
  { from: { type: String, enum: [...ALL_STATUSES, null], default: null }, to: { type: String, enum: ALL_STATUSES, required: true }, at: { type: Date, required: true } },
  { _id: false }
);

// A student's relationship with one internship: either just saved (status SAVED) or a real application.
// This is separate from Internship.status (ACTIVE / EXPIRED ...): an expired listing can still have a live application.
const applicationSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    internship: { type: mongoose.Schema.Types.ObjectId, ref: 'Internship', required: true },
    status: { type: String, enum: ALL_STATUSES, required: true },
    statusChangedAt: { type: Date, required: true },
    appliedAt: { type: Date, default: null }, // set the first time the student leaves SAVED; editable
    assessmentDate: { type: Date, default: null },
    assignmentDate: { type: Date, default: null }, // added later: old records simply have no value, which reads as "not scheduled"
    interviewDate: { type: Date, default: null },
    notes: { type: String, default: '', maxlength: 2000 },
    history: { type: [historySchema], default: [] },
  },
  { timestamps: true }
);

// Database-level guarantee: a student can never have two records for the same internship.
applicationSchema.index({ user: 1, internship: 1 }, { unique: true });
applicationSchema.index({ user: 1, status: 1 });
// The reminder job looks for applications that have an event soon; sparse-style partial indexes keep these small.
for (const field of ['assessmentDate', 'assignmentDate', 'interviewDate']) {
  applicationSchema.index({ [field]: 1 }, { partialFilterExpression: { [field]: { $type: 'date' } } });
}

module.exports = mongoose.model('Application', applicationSchema);
