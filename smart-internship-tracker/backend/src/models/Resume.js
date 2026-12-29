const mongoose = require('mongoose');

const educationSchema = new mongoose.Schema(
  { degree: String, institution: String, years: String, line: String },
  { _id: false }
);

const resumeSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    originalName: { type: String, required: true }, // shown to the user only; never used as a path
    storedName: { type: String, required: true }, // random name on disk (uuid.pdf)
    size: { type: Number, required: true },
    isActive: { type: Boolean, default: false },

    // Skills found by the parser in THIS resume's own text. Never merged with another resume.
    extractedSkills: { type: [String], default: [] },
    // The student's current list: starts equal to extractedSkills, then edited by hand.
    skills: { type: [String], default: [] },
    manuallyEdited: { type: Boolean, default: false },

    education: { type: [educationSchema], default: [] },
    textLength: { type: Number, default: 0 },
    text: { type: String, select: false }, // kept so skills can be re-extracted later; not sent to the client
  },
  { timestamps: true }
);

// Database-level guarantee: at most ONE active resume per student.
resumeSchema.index({ user: 1 }, { unique: true, partialFilterExpression: { isActive: true }, name: 'one_active_resume_per_user' });
resumeSchema.index({ user: 1, createdAt: -1 });

module.exports = mongoose.model('Resume', resumeSchema);
