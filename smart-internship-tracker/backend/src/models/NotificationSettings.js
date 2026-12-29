const mongoose = require('mongoose');
const { TYPE_KEYS } = require('../utils/notificationTypes');

// One row per student, created only when they change something. No row = everything on, default threshold.
const settingsSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    disabledTypes: { type: [{ type: String, enum: TYPE_KEYS }], default: [] },
    matchThreshold: { type: Number, min: 25, max: 100, default: null }, // null = use the server default
  },
  { timestamps: true }
);

module.exports = mongoose.model('NotificationSettings', settingsSchema);
