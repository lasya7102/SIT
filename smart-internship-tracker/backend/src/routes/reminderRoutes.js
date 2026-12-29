const router = require('express').Router();
const ctrl = require('../controllers/notificationController');
const { protect } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { createReminderRules, updateReminderRules } = require('../validators/notificationValidators');

router.use(protect);
router.get('/', ctrl.listReminders);
router.post('/', createReminderRules, validate, ctrl.createReminder);
router.patch('/:id', updateReminderRules, validate, ctrl.updateReminder);
router.delete('/:id', ctrl.removeReminder);

module.exports = router;
