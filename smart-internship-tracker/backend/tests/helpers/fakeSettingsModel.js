const { makeFakeModel } = require('./fakeCollection');
module.exports = makeFakeModel({ unique: ['user'], defaults: () => ({ disabledTypes: [], matchThreshold: null }) });
