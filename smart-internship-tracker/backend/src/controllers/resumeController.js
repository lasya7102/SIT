const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const service = require('../services/resumeService');

const upload = asyncHandler(async (req, res) => {
  const resume = await service.uploadResume(req.user._id, req.file);
  const warning = resume.skillCount === 0 ? 'Resume uploaded, but no known technical skills were detected. Add your skills manually.' : null;
  sendSuccess(res, { resume, warning }, 'Resume uploaded and analysed', 201);
});

const list = asyncHandler(async (req, res) => sendSuccess(res, await service.listResumes(req.user._id)));

const saveSkills = asyncHandler(async (req, res) => sendSuccess(res, { resume: await service.updateActiveSkills(req.user._id, req.body.skills) }, 'Skills updated'));
const resetSkills = asyncHandler(async (req, res) => sendSuccess(res, { resume: await service.resetActiveSkills(req.user._id) }, 'Skills reset to the extracted list'));
const activate = asyncHandler(async (req, res) => sendSuccess(res, { resume: await service.activateResume(req.user._id, req.params.id) }, 'Resume is now active'));
const remove = asyncHandler(async (req, res) => { await service.deleteResume(req.user._id, req.params.id); sendSuccess(res, null, 'Resume deleted'); });

const file = asyncHandler(async (req, res) => {
  const { filePath, name } = await service.getFileForDownload(req.user._id, req.params.id);
  const disposition = req.query.download === '1' ? 'attachment' : 'inline';
  // filename* handles non-ASCII names; the plain filename is an ASCII-only fallback
  const ascii = name.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `${disposition}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, no-store');
  res.sendFile(filePath);
});

module.exports = { upload, list, saveSkills, resetSkills, activate, remove, file };
