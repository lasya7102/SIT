process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-test-secret-test-secret-123456';
process.env.CLIENT_URL = 'http://localhost:5173';
const os = require('os');
const path = require('path');
process.env.UPLOAD_DIR = path.join(os.tmpdir(), `sit-test-uploads-${process.pid}`);
process.env.MAX_RESUME_MB = '1';
process.env.MAX_RESUME_HISTORY = '2';
// A test that touches a real model without a fake fails immediately instead of waiting 10 seconds for a database.
require('mongoose').set('bufferCommands', false);
