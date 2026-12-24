import mongoose from 'mongoose';

const venueSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Venue name is required'],
      trim: true,
    },
    city: {
      type: String,
      required: [true, 'City is required'],
      trim: true,
    },
    rows: {
      type: Number,
      required: [true, 'Number of rows is required'],
      min: [1, 'Venue must have at least 1 row'],
    },
    seatsPerRow: {
      type: Number,
      required: [true, 'Seats per row is required'],
      min: [1, 'Venue must have at least 1 seat per row'],
    },
  },
  { timestamps: true }
);

const Venue = mongoose.model('Venue', venueSchema);

export default Venue;
