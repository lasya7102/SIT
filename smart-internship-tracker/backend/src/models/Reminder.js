const mongoose = require('mongoose');
const { REMINDER_TYPES } = require('../utils/notificationTypes');

const reminderSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    type: { type: String, enum: REMINDER_TYPES, required: true },
    dueAt: { type: Date, required: true },
    notes: { type: String, default: '', maxlength: 500 },
    application: { type: mongoose.Schema.Types.ObjectId, ref: 'Application', default: null }, // optional link
    completed: { type: Boolean, default: false },
    completedAt: { type: Date, default: null },
    notifiedAt: { type: Date, default: null }, // set when the "it is due" notification was created
  },
  { timestamps: true }
);

reminderSchema.index({ user: 1, dueAt: 1 });
reminderSchema.index({ completed: 1, notifiedAt: 1, dueAt: 1 }); // the cron query

module.exports = mongoose.model('Reminder', reminderSchema);
