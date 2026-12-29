const router = require('express').Router();
const ctrl = require('../controllers/applicationController');
const { protect } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { statusRules, detailsRules } = require('../validators/applicationValidators');

router.use(protect);
router.get('/', ctrl.list);
router.get('/statuses', ctrl.statuses);
router.get('/stats', ctrl.stats);
router.put('/internship/:internshipId/save', ctrl.save);
router.put('/internship/:internshipId/status', statusRules, validate, ctrl.setStatus);
router.patch('/:id', detailsRules, validate, ctrl.update);
router.delete('/:id', ctrl.remove);

module.exports = router;
