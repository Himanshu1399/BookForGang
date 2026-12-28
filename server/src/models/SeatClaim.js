import mongoose from 'mongoose';

const seatClaimSchema = new mongoose.Schema(
  {
    show: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Show',
      required: [true, 'Show is required'],
    },
    seat: {
      type: String,
      required: [true, 'Seat is required'],
      trim: true,
      uppercase: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User is required'],
    },
    holdId: {
      type: String,
      required: [true, 'Hold ID is required'],
    },
    status: {
      type: String,
      enum: ['held', 'booked'],
      default: 'held',
    },
    expiresAt: {
      type: Date,
    },
    gang: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Gang',
      default: null,
    },
    payerName: {
      type: String,
      trim: true,
      default: '',
    },
    reservationExpiresAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

// Prevent two users from claiming the same seat in the same show.
seatClaimSchema.index({ show: 1, seat: 1 }, { unique: true });

// Automatically remove expired holds; booked seats omit expiresAt so they are never removed.
seatClaimSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const SeatClaim = mongoose.model('SeatClaim', seatClaimSchema);

export default SeatClaim;
