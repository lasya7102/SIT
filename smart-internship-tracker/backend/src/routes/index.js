const router = require('express').Router();

router.get('/health', (req, res) => res.json({ success: true, message: 'API is running' }));
router.use('/auth', require('./authRoutes'));
router.use('/profile', require('./profileRoutes'));
router.use('/resumes', require('./resumeRoutes'));
router.use('/recommendations', require('./recommendationRoutes'));
router.use('/applications', require('./applicationRoutes'));
router.use('/skills', require('./skillRoutes'));
router.use('/analytics', require('./analyticsRoutes'));
router.use('/notifications', require('./notificationRoutes'));
router.use('/reminders', require('./reminderRoutes'));
router.use('/internships', require('./internshipRoutes'));
router.use('/admin', require('./adminRoutes'));

module.exports = router;
