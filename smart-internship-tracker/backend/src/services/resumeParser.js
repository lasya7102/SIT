// Turns a PDF file (as a Buffer) into: plain text, skills, education.
// No database and no HTTP here, so it can be tested with real PDF files.
//
// Skills use the SAME dictionary as internship requirements (utils/skills.js). That is what makes
// matching in Phase 4 reliable: "reactjs" on a resume and "React.js" in a listing are both "React".
// Gemini is intentionally NOT used here: a dictionary is free, instant, deterministic and testable.
const { PDFParse, InvalidPDFException, PasswordException } = require('pdf-parse');
const ApiError = require('../utils/ApiError');
const { matchSkills, matchSkillLists } = require('../utils/skills');

const MAX_TEXT_CHARS = 60000; // stored text is capped; a resume is normally 3-10k characters
const MIN_TEXT_CHARS = 30; // fewer than this means "no readable text" (e.g. a scanned image)

function cleanText(text) {
  return String(text || '')
    .replace(/\r/g, '')
    .replace(/^\s*--\s*\d+\s+of\s+\d+\s*--\s*$/gm, '') // page markers added by the parser
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

async function extractTextFromPdf(buffer) {
  let parser;
  try {
    parser = new PDFParse({ data: new Uint8Array(buffer) });
    const result = await parser.getText();
    return cleanText(result.text);
  } catch (err) {
    if (err instanceof PasswordException || err.name === 'PasswordException') {
      throw new ApiError(422, 'This PDF is password protected. Remove the password and upload it again.');
    }
    if (err instanceof InvalidPDFException || err.name === 'InvalidPDFException' || err.name === 'FormatError') {
      throw new ApiError(422, 'This file is not a valid PDF, or it is corrupted.');
    }
    console.error('PDF parsing failed:', err);
    throw new ApiError(422, 'Could not read this PDF. Try exporting it again from your editor.');
  } finally {
    if (parser) await parser.destroy().catch(() => {});
  }
}

function extractSkills(text) {
  return [...new Set([...matchSkills(text), ...matchSkillLists(text)])].sort((a, b) => a.localeCompare(b));
}

// ---- education ----
// Degree keywords -> a tidy label. Order matters: first match on a line wins.
const DEGREES = [
  [/\bph\.?\s?d\b|\bdoctorate\b/i, 'Ph.D'],
  [/\bm\.?\s?tech\b|\bmaster of technology\b/i, 'M.Tech'],
  [/\bm\.?\s?c\.?\s?a\b(?![a-z])|\bmaster of computer applications?\b/i, 'MCA'],
  [/\bm\.?\s?b\.?\s?a\b(?![a-z])/i, 'MBA'],
  [/\bm\.?\s?sc\b|\bmaster of science\b/i, 'M.Sc'],
  [/\bmaster'?s?\b/i, "Master's"],
  [/\bb\.?\s?tech\b|\bbachelor of technology\b/i, 'B.Tech'],
  [/\bb\.?\s?e\b\.?(?=\s|,|\(|-|$)|\bbachelor of engineering\b/i, 'B.E'],
  [/\bb\.?\s?c\.?\s?a\b(?![a-z])|\bbachelor of computer applications?\b/i, 'BCA'],
  [/\bb\.?\s?sc\b|\bbachelor of science\b/i, 'B.Sc'],
  [/\bbachelor'?s?\b/i, "Bachelor's"],
  [/\bdiploma\b/i, 'Diploma'],
];
const INSTITUTION = /\b(university|college|institute|iit|nit|iiit|bits|school of|academy|polytechnic)\b/i;

function extractEducation(text) {
  const lines = String(text || '').split('\n').map((l) => l.trim()).filter(Boolean);
  const entries = [];
  const seen = new Set();
  lines.forEach((line, i) => {
    if (line.length > 220) return; // paragraph, not an education line
    const match = DEGREES.find(([re]) => re.test(line));
    if (!match) return;
    const near = [line, lines[i - 1], lines[i + 1]].filter(Boolean);
    const instLine = near.find((l) => INSTITUTION.test(l) && l.length <= 160);
    const years = [...new Set((near.join(' ').match(/\b(19|20)\d{2}\b/g) || []))].slice(0, 2).sort();
    // "B.Tech in CSE, Some University" -> keep only the part that names the institution
    const institution = instLine ? (instLine.split(/[,|–—]/).map((p) => p.trim()).find((p) => INSTITUTION.test(p)) || instLine) : '';
    const entry = { degree: match[1], institution, years: years.join(' - '), line: line.slice(0, 200) };
    const key = `${entry.degree}|${entry.institution}`;
    if (seen.has(key)) return;
    seen.add(key);
    entries.push(entry);
  });
  return entries.slice(0, 4);
}

// Full pipeline used by the upload endpoint.
async function parseResumePdf(buffer) {
  const text = await extractTextFromPdf(buffer);
  if (text.length < MIN_TEXT_CHARS) {
    throw new ApiError(422, 'No readable text was found in this PDF. It may be a scanned image: export a text-based PDF from your editor instead.');
  }
  return {
    text: text.slice(0, MAX_TEXT_CHARS),
    skills: extractSkills(text),
    education: extractEducation(text),
  };
}

module.exports = { parseResumePdf, extractTextFromPdf, extractSkills, extractEducation, cleanText, MIN_TEXT_CHARS };
