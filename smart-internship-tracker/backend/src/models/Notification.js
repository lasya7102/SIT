const mongoose = require('mongoose');
const { TYPE_KEYS } = require('../utils/notificationTypes');

const NINETY_DAYS = 90 * 24 * 60 * 60;

const notificationSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    type: { type: String, enum: TYPE_KEYS, required: true },
    title: { type: String, required: true, maxlength: 140 },
    message: { type: String, default: '', maxlength: 400 },
    link: { type: String, default: '', maxlength: 200 }, // an in-app path such as /internships/<id>, never an external URL
    readAt: { type: Date, default: null }, // null = unread
    // Same event -> same key -> only one notification (see the unique index). Example: "match:<internshipId>".
    dedupeKey: { type: String, required: true },
    // Only for application-event notifications (assessment / assignment / interview). It lets the app show the exact
    // event and lets the reminder job retire a notification when the event is rescheduled, cleared or deleted.
    meta: {
      type: new mongoose.Schema({
        applicationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Application' },
        eventType: { type: String, enum: ['ASSESSMENT', 'ASSIGNMENT', 'INTERVIEW'] },
        eventAt: Date, // the scheduled instant; shown in IST
        period: { type: String, enum: ['today', 'tomorrow'] },
        company: String,
        role: String,
      }, { _id: false }),
      default: undefined,
    },
  },
  { timestamps: true }
);

notificationSchema.index({ user: 1, dedupeKey: 1 }, { unique: true });
notificationSchema.index({ user: 1, createdAt: -1 });
notificationSchema.index({ user: 1, readAt: 1 });
notificationSchema.index({ user: 1, 'meta.applicationId': 1 }, { partialFilterExpression: { 'meta.applicationId': { $exists: true } } });
notificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: NINETY_DAYS }); // old notifications clean themselves up

module.exports = mongoose.model('Notification', notificationSchema);
