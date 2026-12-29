const { makeFakeModel } = require('./fakeCollection');
module.exports = makeFakeModel({ unique: ['user', 'dedupeKey'], defaults: () => ({ readAt: null, message: '', link: '' }) });
