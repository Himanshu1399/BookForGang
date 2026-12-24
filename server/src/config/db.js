import mongoose from 'mongoose';

export async function connectDB() {
  const mongoUri = process.env.MONGO_URI;

  if (!mongoUri) {
    throw new Error('MONGO_URI not found');
  }

  await mongoose.connect(mongoUri);
  console.log('MongoDB connected');
}
