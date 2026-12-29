// Uses the REAL Roadmap schema (no database needed): the in-memory fake used elsewhere does not cast types.
const mongoose = require('mongoose');
const Roadmap = require('../src/models/Roadmap');

test('resources are stored as { title, type } objects, not strings', () => {
  const doc = new Roadmap({
    user: new mongoose.Types.ObjectId(),
    role: 'BACKEND',
    generatedAt: new Date(),
    items: [{ skill: 'SQL', resources: [{ title: 'Official docs', type: 'docs' }] }],
  });
  expect(doc.validateSync()).toBeUndefined();
  expect(doc.toObject().items[0].resources).toEqual([{ title: 'Official docs', type: 'docs' }]);
});