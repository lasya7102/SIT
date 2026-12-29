// Builds REAL PDF files for tests (so tests exercise the real parser, not a mock).
// pdfkit runs in a child process, see pdfWorker.js.
const { execFile } = require('child_process');
const path = require('path');

const cache = new Map();

// lines: strings, one per line. No lines => a valid PDF page with no text. password => encrypted PDF.
function makePdf(lines = [], { password } = {}) {
  const arg = JSON.stringify({ lines, password });
  if (cache.has(arg)) return Promise.resolve(cache.get(arg));
  return new Promise((resolve, reject) => {
    execFile(process.execPath, [path.join(__dirname, 'pdfWorker.js'), arg], { maxBuffer: 10 * 1024 * 1024 }, (err, stdout) => {
      if (err) return reject(err);
      const buf = Buffer.from(stdout, 'base64');
      cache.set(arg, buf);
      resolve(buf);
    });
  });
}

module.exports = { makePdf };
