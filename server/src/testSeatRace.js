import 'dotenv/config';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import app from './app.js';
import { connectDB } from './config/db.js';
import User from './models/User.js';
import Movie from './models/Movie.js';
import Venue from './models/Venue.js';
import Show from './models/Show.js';
import SeatClaim from './models/SeatClaim.js';

async function runRaceTest() {
  let server;
  const createdIds = {};

  try {
    await connectDB();
    await SeatClaim.syncIndexes();

    const [user1, user2] = await User.create([
      { name: 'Race User 1', email: `race1_${Date.now()}@example.com`, password: 'password123' },
      { name: 'Race User 2', email: `race2_${Date.now()}@example.com`, password: 'password123' },
    ]);
    createdIds.users = [user1._id, user2._id];

    const movie = await Movie.create({
      title: 'Race Test Movie',
      description: 'Temp movie for concurrency test',
      genre: 'Action',
      language: 'English',
      duration: 120,
    });
    createdIds.movie = movie._id;

    const venue = await Venue.create({
      name: 'Race Test Venue',
      city: 'Mumbai',
      rows: 5,
      seatsPerRow: 5,
    });
    createdIds.venue = venue._id;

    const show = await Show.create({
      movie: movie._id,
      venue: venue._id,
      startTime: new Date(Date.now() + 24 * 60 * 60 * 1000),
      price: 250,
    });
    createdIds.show = show._id;

    const token1 = jwt.sign({ id: user1._id }, process.env.JWT_SECRET, { expiresIn: '1d' });
    const token2 = jwt.sign({ id: user2._id }, process.env.JWT_SECRET, { expiresIn: '1d' });

    server = app.listen(0);
    const baseUrl = `http://127.0.0.1:${server.address().port}`;

    const requestHold = (token) =>
      fetch(`${baseUrl}/api/shows/${show._id}/hold`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: `token=${token}`,
        },
        body: JSON.stringify({ seats: ['A1'] }),
      }).then(async (res) => ({ status: res.status, body: await res.json() }));

    const [res1, res2] = await Promise.all([requestHold(token1), requestHold(token2)]);

    console.log('User 1 response:', res1.status, res1.body);
    console.log('User 2 response:', res2.status, res2.body);
  } catch (error) {
    console.error('Race test failed:', error.message);
    process.exitCode = 1;
  } finally {
    if (createdIds.show) await SeatClaim.deleteMany({ show: createdIds.show });
    if (createdIds.show) await Show.findByIdAndDelete(createdIds.show);
    if (createdIds.movie) await Movie.findByIdAndDelete(createdIds.movie);
    if (createdIds.venue) await Venue.findByIdAndDelete(createdIds.venue);
    if (createdIds.users) await User.deleteMany({ _id: { $in: createdIds.users } });
    if (server) server.close();
    await mongoose.disconnect();
  }
}

runRaceTest();
