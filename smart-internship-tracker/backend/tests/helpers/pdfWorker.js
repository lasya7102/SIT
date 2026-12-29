// Runs in a separate plain-Node process (pdfkit uses ES modules that Jest's CommonJS mode cannot load).
// Usage: node pdfWorker.js '<json {lines:[], password?:string}>'  -> writes the PDF to stdout as base64
const PDFDocument = require('pdfkit');
const { lines = [], password } = JSON.parse(process.argv[2]);
const doc = new PDFDocument({ size: 'A4', margin: 50, ...(password ? { userPassword: password, ownerPassword: `${password}-owner` } : {}) });
const chunks = [];
doc.on('data', (c) => chunks.push(c));
doc.on('end', () => process.stdout.write(Buffer.concat(chunks).toString('base64')));
doc.fontSize(11);
if (lines.length === 0) doc.rect(50, 50, 100, 100).stroke(); // drawing only, no text (like a scanned page)
lines.forEach((l) => doc.text(l));
doc.end();
