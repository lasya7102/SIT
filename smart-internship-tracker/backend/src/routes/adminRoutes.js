const router = require('express').Router();
const ctrl = require('../controllers/adminController');
const { protect, restrictTo } = require('../middleware/auth');

router.use(protect, restrictTo('admin'));
router.post('/sync', ctrl.triggerSync);
router.get('/sync/status', ctrl.syncStatus);
router.post('/gemini/test', ctrl.testGemini);
router.patch('/internships/:id/status', ctrl.setInternshipStatus);

module.exports = router;
