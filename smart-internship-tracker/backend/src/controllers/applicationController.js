const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const service = require('../services/applicationService');

// The student is always req.user from the login cookie. The client never sends a user id.
const list = asyncHandler(async (req, res) => sendSuccess(res, await service.listApplications(req.user._id, req.query)));
const statuses = asyncHandler(async (req, res) => sendSuccess(res, { statuses: await service.statusMap(req.user._id) }));
const stats = asyncHandler(async (req, res) => sendSuccess(res, await service.getStats(req.user._id)));

const save = asyncHandler(async (req, res) => {
  const { application, created } = await service.saveInternship(req.user._id, req.params.internshipId);
  sendSuccess(res, { application, created }, created ? 'Internship saved' : 'Already in your tracker', created ? 201 : 200);
});
const setStatus = asyncHandler(async (req, res) => {
  const result = await service.setStatus(req.user._id, req.params.internshipId, req.body.status);
  sendSuccess(res, result, result.changed ? 'Status updated' : 'Status unchanged', result.created ? 201 : 200);
});
const update = asyncHandler(async (req, res) => sendSuccess(res, { application: await service.updateDetails(req.user._id, req.params.id, req.body) }, 'Application updated'));
const remove = asyncHandler(async (req, res) => sendSuccess(res, await service.removeApplication(req.user._id, req.params.id), 'Removed'));

module.exports = { list, statuses, stats, save, setStatus, update, remove };
