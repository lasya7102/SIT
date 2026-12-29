// multer configuration for resume uploads.
// Safety rules: PDF only (mime type AND extension, and the file content is checked again in the service),
// size limit, random file names (the client's file name is never used on disk), one folder per student.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const env = require('../config/env');
const ApiError = require('../utils/ApiError');

const storage = multer.diskStorage({
  destination(req, file, cb) {
    // req.user comes from the protect middleware, which always runs before this one
    const dir = path.join(env.resume.uploadDir, String(req.user._id));
    fs.mkdir(dir, { recursive: true }, (err) => cb(err, dir));
  },
  filename(req, file, cb) {
    cb(null, `${crypto.randomUUID()}.pdf`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: env.resume.maxSizeMb * 1024 * 1024, files: 1 },
  fileFilter(req, file, cb) {
    const okType = file.mimetype === 'application/pdf';
    const okExt = path.extname(file.originalname || '').toLowerCase() === '.pdf';
    if (okType && okExt) return cb(null, true);
    cb(new ApiError(400, 'Only PDF files are accepted.'));
  },
});

module.exports = upload.single('resume'); // form field name: "resume"
