const { makeFakeModel } = require('./fakeCollection');
module.exports = makeFakeModel({ defaults: () => ({ completed: false, completedAt: null, notifiedAt: null, notes: '', application: null }) });
