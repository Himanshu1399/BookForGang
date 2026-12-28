import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDB } from './config/db.js';
import User from './models/User.js';
import Movie from './models/Movie.js';
import Venue from './models/Venue.js';
import Show from './models/Show.js';
import { getISTDateString, parseISTDateTime } from './utils/istDate.js';

async function seed() {
  try {
    await connectDB();

    await Promise.all([Show.deleteMany(), Movie.deleteMany(), Venue.deleteMany()]);

    const adminEmail = 'admin@bookforgang.com';
    let admin = await User.findOne({ email: adminEmail });
    if (!admin) {
      admin = await User.create({
        name: 'Admin User',
        email: adminEmail,
        password: 'password123',
        role: 'admin',
      });
    }

    const movies = await Movie.insertMany([
      {
        title: 'Inception',
        description: 'A thief who steals corporate secrets through dream-sharing technology.',
        genre: 'Sci-Fi',
        language: 'English',
        duration: 148,
        posterUrl: 'https://placehold.co/300x450?text=Inception',
      },
      {
        title: '3 Idiots',
        description: 'Two friends search for their long-lost college companion.',
        genre: 'Comedy',
        language: 'Hindi',
        duration: 170,
        posterUrl: 'https://placehold.co/300x450?text=3+Idiots',
      },
      {
        title: 'Vikram',
        description: 'A special investigator discovers a case involving a masked syndicate.',
        genre: 'Action',
        language: 'Tamil',
        duration: 175,
        posterUrl: 'https://placehold.co/300x450?text=Vikram',
      },
    ]);

    const venues = await Venue.insertMany([
      {
        name: 'PVR Phoenix',
        city: 'Mumbai',
        rows: 10,
        seatsPerRow: 12,
        owner: admin._id,
      },
      {
        name: 'INOX Garuda',
        city: 'Bengaluru',
        rows: 8,
        seatsPerRow: 10,
        owner: admin._id,
      },
    ]);

    const tomorrow = getISTDateString(1);
    const dayAfter = getISTDateString(2);

    await Show.insertMany([
      {
        movie: movies[0]._id,
        venue: venues[0]._id,
        startTime: parseISTDateTime(`${tomorrow}T14:00:00`),
        price: 350,
      },
      {
        movie: movies[0]._id,
        venue: venues[0]._id,
        startTime: parseISTDateTime(`${tomorrow}T18:30:00`),
        price: 420,
      },
      {
        movie: movies[1]._id,
        venue: venues[1]._id,
        startTime: parseISTDateTime(`${tomorrow}T19:00:00`),
        price: 280,
      },
      {
        movie: movies[2]._id,
        venue: venues[0]._id,
        startTime: parseISTDateTime(`${dayAfter}T20:00:00`),
        price: 320,
      },
    ]);

    console.log('Seed data inserted successfully');
    console.log('Sample admin: admin@bookforgang.com / password123');
  } catch (error) {
    console.error('Seed failed:', error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

seed();
