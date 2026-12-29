const router = require('express').Router();
const { body } = require('express-validator');
const { rateLimit } = require('express-rate-limit');
const ctrl = require('../controllers/skillController');
const { protect } = require('../middleware/auth');
const validate = require('../middleware/validate');
const env = require('../config/env');

// Each roadmap costs a Gemini call: limit how often one student can generate (keyed by user, not IP).
const generateLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: env.gemini.maxRoadmapsPerHour,
  keyGenerator: (req) => String(req.user._id),
  skip: () => env.isTest,
  message: { success: false, message: 'You have generated many roadmaps this hour. Please try again later' },
});

router.use(protect);
router.get('/meta', ctrl.meta);
router.get('/overview', ctrl.overview);
router.get('/demand', ctrl.demand);
router.get('/gap', ctrl.gap);
router.get('/roadmap', ctrl.getRoadmap);
router.post('/roadmap', generateLimiter, body('role').isString().withMessage('Choose a role'), validate, ctrl.generate);
router.patch('/roadmap/:id/progress', body('skill').isString().notEmpty().withMessage('Skill is required'), body('completed').isBoolean().withMessage('completed must be true or false'), validate, ctrl.progress);

module.exports = router;
