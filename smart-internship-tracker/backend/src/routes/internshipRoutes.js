const router = require('express').Router();
const ctrl = require('../controllers/internshipController');
const { protect } = require('../middleware/auth');

router.use(protect);
router.get('/meta', ctrl.meta); // must be before '/:id'
router.get('/', ctrl.list);
router.get('/:id', ctrl.getOne);

module.exports = router;
