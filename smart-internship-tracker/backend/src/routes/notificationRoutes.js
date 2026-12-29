const router = require('express').Router();
const ctrl = require('../controllers/notificationController');
const { protect } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { preferenceRules } = require('../validators/notificationValidators');

router.use(protect);
router.get('/', ctrl.list);
router.get('/unread-count', ctrl.unreadCount);
router.get('/preferences', ctrl.getPreferences);
router.put('/preferences', preferenceRules, validate, ctrl.updatePreferences);
router.post('/read-all', ctrl.markAllRead);
router.patch('/:id/read', ctrl.markRead);
router.delete('/', ctrl.removeAll);
router.delete('/:id', ctrl.remove);

module.exports = router;
