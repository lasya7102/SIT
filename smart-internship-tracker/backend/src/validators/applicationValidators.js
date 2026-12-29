const { body } = require('express-validator');
const { APPLICATION_STATUSES } = require('../utils/applicationStatus');

const statusRules = [
  body('status').isIn(APPLICATION_STATUSES).withMessage(`Status must be one of ${APPLICATION_STATUSES.join(', ')}`),
];

// Every field optional; a date may be null to clear it.
const dateField = (name) => body(name).optional({ values: 'null' }).isISO8601().withMessage(`${name} must be a valid date`);
const detailsRules = [
  dateField('assessmentDate'),
  dateField('assignmentDate'),
  dateField('interviewDate'),
  dateField('appliedAt'),
  body('notes').optional().isString().withMessage('Notes must be text').bail().isLength({ max: 2000 }).withMessage('Notes can be at most 2000 characters'),
];

module.exports = { statusRules, detailsRules };
