const mongoose = require('mongoose');

const WORK_MODES = ['REMOTE', 'HYBRID', 'ONSITE'];

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: {
      type: String,
      required: true,
      unique: true, // unique index: one account per email
      lowercase: true,
      trim: true,
    },
    // select:false means the hash is never returned unless we explicitly ask for it.
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ['student', 'admin'], default: 'student' },

    // Personal information
    phone: { type: String, trim: true, default: '' },
    college: { type: String, trim: true, default: '' },
    degree: { type: String, trim: true, default: '' },
    branch: { type: String, trim: true, default: '' },
    graduationYear: { type: Number, min: 2000, max: 2100 },
    cgpa: { type: Number, min: 0, max: 10 },

    // Career preferences
    targetRoles: { type: [String], default: [] },
    preferredLocations: { type: [String], default: [] },
    workMode: { type: String, enum: [...WORK_MODES, ''], default: '' },
    minStipend: { type: Number, min: 0, default: 0 },
  },
  { timestamps: true }
);

// Never leak the hash or internal version key when converting to JSON.
userSchema.set('toJSON', {
  transform: (doc, ret) => {
    delete ret.passwordHash;
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.model('User', userSchema);
module.exports.WORK_MODES = WORK_MODES;
