const router = require('express').Router();
const ctrl = require('../controllers/recommendationController');
const { protect } = require('../middleware/auth');

router.use(protect);
router.get('/', ctrl.list);
router.get('/internship/:id', ctrl.forInternship);

module.exports = router;
