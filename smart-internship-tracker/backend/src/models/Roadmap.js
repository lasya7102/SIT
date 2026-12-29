const mongoose = require('mongoose');

const itemSchema = new mongoose.Schema(
  {
    skill: { type: String, required: true },
    why: String,
    topics: [String],
    exercises: [String],
    project: String,
    weeks: Number,
    resources: [{ _id: false, title: String, type: { type: String } }],
  },
  { _id: false }
);

// One roadmap per student and role (role key such as BACKEND, or ANY). Regenerating replaces `items`
// and keeps the progress of skills that are still in the new roadmap.
const roadmapSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    role: { type: String, required: true },
    summary: { type: String, default: '' },
    items: { type: [itemSchema], default: [] }, // in learning order
    totalWeeks: { type: Number, default: 0 }, // computed by the backend (sum of item weeks), not by Gemini
    completedSkills: { type: [String], default: [] },
    // what the roadmap was based on, so the page can say "generated for 3 missing skills from 24 internships"
    basedOn: { existingSkills: [String], missingSkills: [String], internshipCount: Number },
    model: String,
    generatedAt: { type: Date, required: true },
  },
  { timestamps: true }
);

roadmapSchema.index({ user: 1, role: 1 }, { unique: true });

module.exports = mongoose.model('Roadmap', roadmapSchema);