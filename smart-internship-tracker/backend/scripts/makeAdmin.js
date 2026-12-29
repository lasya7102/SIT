// Usage: npm run make-admin -- student@example.com
// Gives an existing account the admin role (needed for manual sync). Register in the app first.
const mongoose = require('mongoose');
const env = require('../src/config/env');
const User = require('../src/models/User');

(async () => {
  const email = (process.argv[2] || '').trim().toLowerCase();
  if (!email) { console.error('Usage: npm run make-admin -- <email>'); process.exit(1); }
  await mongoose.connect(env.mongoUri);
  const user = await User.findOneAndUpdate({ email }, { role: 'admin' }, { new: true });
  console.log(user ? `${user.email} is now an admin` : `No user found with email ${email}`);
  await mongoose.disconnect();
  process.exit(user ? 0 : 1);
})().catch((e) => { console.error(e.message); process.exit(1); });
