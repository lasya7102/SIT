const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const notifications = require('../services/notificationService');
const reminders = require('../services/reminderService');

// Everything is scoped to req.user (login cookie). No user id is ever read from the request.
const list = asyncHandler(async (req, res) => sendSuccess(res, await notifications.list(req.user._id, req.query)));
const unreadCount = asyncHandler(async (req, res) => sendSuccess(res, await notifications.unreadCount(req.user._id)));
const markRead = asyncHandler(async (req, res) => sendSuccess(res, { notification: await notifications.markRead(req.user._id, req.params.id) }));
const markAllRead = asyncHandler(async (req, res) => sendSuccess(res, await notifications.markAllRead(req.user._id)));
const remove = asyncHandler(async (req, res) => sendSuccess(res, await notifications.remove(req.user._id, req.params.id), 'Deleted'));
const removeAll = asyncHandler(async (req, res) => sendSuccess(res, await notifications.removeAll(req.user._id), 'Deleted'));
const getPreferences = asyncHandler(async (req, res) => sendSuccess(res, await notifications.getPreferences(req.user._id)));
const updatePreferences = asyncHandler(async (req, res) => sendSuccess(res, await notifications.updatePreferences(req.user._id, req.body), 'Preferences saved'));

const listReminders = asyncHandler(async (req, res) => sendSuccess(res, await reminders.listReminders(req.user._id, req.query)));
const createReminder = asyncHandler(async (req, res) => sendSuccess(res, { reminder: await reminders.createReminder(req.user._id, req.body) }, 'Reminder created', 201));
const updateReminder = asyncHandler(async (req, res) => sendSuccess(res, { reminder: await reminders.updateReminder(req.user._id, req.params.id, req.body) }, 'Reminder updated'));
const removeReminder = asyncHandler(async (req, res) => sendSuccess(res, await reminders.removeReminder(req.user._id, req.params.id), 'Deleted'));

module.exports = { list, unreadCount, markRead, markAllRead, remove, removeAll, getPreferences, updatePreferences, listReminders, createReminder, updateReminder, removeReminder };
