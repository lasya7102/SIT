const router = require('express').Router();
const ctrl = require('../controllers/profileController');
const { protect } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { updateProfileRules } = require('../validators/profileValidators');

router.use(protect); // every profile route needs a logged-in user

router.get('/', ctrl.getProfile);
router.put('/', updateProfileRules, validate, ctrl.updateProfile);

module.exports = router;
