// Every successful response has the shape { success: true, message, data }.
function sendSuccess(res, data = null, message = 'OK', statusCode = 200) {
  return res.status(statusCode).json({ success: true, message, data });
}

module.exports = { sendSuccess };
