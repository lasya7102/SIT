const mongoose = require('mongoose');

// Availability of the LISTING. This is separate from a student's application status (Phase 5):
// an EXPIRED internship can still have an active application.
const STATUSES = ['ACTIVE', 'EXPIRED', 'INACTIVE', 'STALE'];
const WORK_MODES = ['REMOTE', 'HYBRID', 'ONSITE', 'UNKNOWN'];

const internshipSchema = new mongoose.Schema(
  {
    // ---- identity / deduplication ----
    source: { type: String, required: true, default: 'indianapi' },
    externalId: { type: String, default: null }, // the id given by the source, when there is one
    // sourceKey is our unique identity: "indianapi:<id>" or, when the source gives no id,
    // "indianapi:fp:<hash of company+title+location>".
    sourceKey: { type: String, required: true, unique: true },
    fingerprint: { type: String, required: true, index: true }, // company+title+location hash
    contentHash: { type: String, required: true }, // hash of the fields below; changes => listing was updated

    // ---- listing data (normalized) ----
    title: { type: String, required: true, trim: true },
    jobTitle: { type: String, default: '', trim: true }, // IndianAPI's second title field (job_title), kept as given
    company: { type: String, required: true, trim: true },
    location: { type: String, default: '' },
    workMode: { type: String, enum: WORK_MODES, default: 'UNKNOWN' },
    jobType: { type: String, default: '' },
    experience: { type: String, default: '' },
    description: { type: String, default: '' },
    aboutCompany: { type: String, default: '' },
    responsibilities: { type: String, default: '' },
    educationAndSkills: { type: String, default: '' },
    skills: { type: [String], default: [] }, // canonical names, see utils/skills.js
    applyLink: { type: String, default: '' },

    // Stipend per MONTH in INR. null = the listing does not say (NOT the same as unpaid).
    stipendMin: { type: Number, default: null },
    stipendMax: { type: Number, default: null },
    isPaid: { type: Boolean, default: null }, // true / false / null (unknown)
    durationMonths: { type: Number, default: null },

    postedAt: { type: Date, default: null },
    deadline: { type: Date, default: null },

    // ---- freshness tracking ----
    status: { type: String, enum: STATUSES, default: 'ACTIVE', index: true },
    firstSeenAt: { type: Date, required: true },
    lastSeenAt: { type: Date, required: true }, // last time the source returned this listing
    lastSyncedAt: { type: Date, required: true }, // last time a sync run processed/changed this record
    lastVerifiedAt: { type: Date, default: null }, // last time the source confirmed it is open
    missedSyncCount: { type: Number, default: 0 }, // consecutive trusted runs where it was missing
    statusChangedAt: { type: Date, default: null },
    statusReason: { type: String, default: '' },
  },
  { timestamps: true }
);

internshipSchema.index({ status: 1, postedAt: -1 });
internshipSchema.index({ status: 1, company: 1 });
internshipSchema.index({ skills: 1 });

module.exports = mongoose.model('Internship', internshipSchema);
module.exports.STATUSES = STATUSES;
module.exports.WORK_MODES = WORK_MODES;
