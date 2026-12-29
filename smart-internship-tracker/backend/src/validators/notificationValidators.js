const { body } = require('express-validator');
const { REMINDER_TYPES } = require('../utils/notificationTypes');

const preferenceRules = [
  body('enabled').optional().isObject().withMessage('enabled must be an object like { "NEW_MATCH": false }'),
  body('enabled.*').optional().isBoolean().withMessage('Each notification type must be true or false'),
  body('matchThreshold').optional({ values: 'null' }).isInt({ min: 25, max: 100 }).withMessage('Match threshold must be between 25 and 100').toInt(),
];

const reminderFields = (required) => {
  const opt = (chain) => (required ? chain : chain.optional());
  return [
    opt(body('title')).trim().isLength({ min: 1, max: 120 }).withMessage('Title is required (max 120 characters)'),
    opt(body('type')).isIn(REMINDER_TYPES).withMessage(`Type must be one of ${REMINDER_TYPES.join(', ')}`),
    opt(body('dueAt')).isISO8601().withMessage('Due date and time must be a valid date'),
    body('notes').optional().isString().withMessage('Notes must be text').bail().isLength({ max: 500 }).withMessage('Notes can be at most 500 characters'),
    body('applicationId').optional({ values: 'null' }).isString().withMessage('applicationId must be an id'),
  ];
};
const createReminderRules = reminderFields(true);
const updateReminderRules = [...reminderFields(false), body('completed').optional().isBoolean().withMessage('completed must be true or false')];

module.exports = { preferenceRules, createReminderRules, updateReminderRules };
