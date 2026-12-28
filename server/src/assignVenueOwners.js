import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDB } from './config/db.js';
import User from './models/User.js';
import Venue from './models/Venue.js';

async function assignVenueOwners() {
  try {
    await connectDB();

    const admin = await User.findOne({ role: 'admin' });
    if (!admin) {
      throw new Error('No admin user found to assign existing venues');
    }

    const result = await Venue.updateMany(
      { $or: [{ owner: null }, { owner: { $exists: false } }] },
      { $set: { owner: admin._id } }
    );

    console.log(`Assigned ${result.modifiedCount} existing venue(s) to admin ${admin.email}`);
  } catch (error) {
    console.error('Migration failed:', error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

assignVenueOwners();
