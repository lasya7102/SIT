const { body } = require('express-validator');
const { WORK_MODES } = require('../models/User');

// All fields are optional; only the ones sent are validated and updated.
const updateProfileRules = [
  body('name').optional().trim().notEmpty().withMessage('Name cannot be empty').isLength({ max: 80 }),
  body('phone').optional({ values: 'falsy' }).trim().matches(/^[0-9+\-\s()]{7,20}$/).withMessage('Phone number looks invalid'),
  body('college').optional().trim().isLength({ max: 120 }),
  body('degree').optional().trim().isLength({ max: 80 }),
  body('branch').optional().trim().isLength({ max: 80 }),
  body('graduationYear').optional({ values: 'null' }).isInt({ min: 2000, max: 2100 }).withMessage('Graduation year must be between 2000 and 2100').toInt(),
  body('cgpa').optional({ values: 'null' }).isFloat({ min: 0, max: 10 }).withMessage('CGPA must be between 0 and 10').toFloat(),
  body('targetRoles').optional().isArray({ max: 10 }).withMessage('Target roles must be a list'),
  body('targetRoles.*').optional().isString().trim().isLength({ min: 1, max: 60 }),
  body('preferredLocations').optional().isArray({ max: 15 }).withMessage('Preferred locations must be a list'),
  body('preferredLocations.*').optional().isString().trim().isLength({ min: 1, max: 60 }),
  body('workMode').optional().isIn([...WORK_MODES, '']).withMessage(`Work mode must be one of ${WORK_MODES.join(', ')}`),
  body('minStipend').optional().isInt({ min: 0, max: 1000000 }).withMessage('Minimum stipend must be 0 or more').toInt(),
];

module.exports = { updateProfileRules };
