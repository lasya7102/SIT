const router = require('express').Router();
const ctrl = require('../controllers/resumeController');
const { protect } = require('../middleware/auth');
const uploadResume = require('../middleware/uploadResume');

router.use(protect); // must run before multer: multer needs req.user to pick the student's folder

router.get('/', ctrl.list);
router.post('/', uploadResume, ctrl.upload);
router.put('/active/skills', ctrl.saveSkills);
router.post('/active/skills/reset', ctrl.resetSkills);
router.get('/:id/file', ctrl.file);
router.post('/:id/activate', ctrl.activate);
router.delete('/:id', ctrl.remove);

module.exports = router;
