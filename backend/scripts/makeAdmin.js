/**
 * Grant admin rights to an existing, verified account.
 * Usage: node scripts/makeAdmin.js you@example.com
 */
require('dotenv').config({ path: require('path').join(__dirname, '../.env'), quiet: true });
const mongoose = require('mongoose');
const User = require('../models/User');

const run = async () => {
    const email = (process.argv[2] || '').toLowerCase().trim();
    if (!email) {
        console.error('Usage: node scripts/makeAdmin.js <email>');
        process.exit(1);
    }

    await mongoose.connect(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/sarathi');
    const user = await User.findOneAndUpdate({ email }, { role: 'admin' }, { new: true });
    console.log(user ? `${user.email} is now an admin.` : `No user found for ${email}.`);
    await mongoose.disconnect();
};

run().catch(err => {
    console.error(err.message);
    process.exit(1);
});
