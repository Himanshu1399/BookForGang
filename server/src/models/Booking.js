import mongoose from 'mongoose';

const bookingSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    payerName: {
      type: String,
      trim: true,
      default: '',
    },
    gang: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Gang',
      default: null,
    },
    show: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Show',
      required: [true, 'Show is required'],
    },
    seats: {
      type: [String],
      required: [true, 'Seats are required'],
    },
    amount: {
      type: Number,
      required: [true, 'Amount is required'],
      min: [0, 'Amount cannot be negative'],
    },
    holdId: {
      type: String,
      required: [true, 'Hold ID is required'],
      unique: true,
    },
    status: {
      type: String,
      enum: [
        'pending',
        'processing',
        'confirmed',
        'cancelling',
        'cancelled',
        'failed',
        'expired',
        'refund_required',
      ],
      default: 'pending',
    },
    paymentRef: {
      type: String,
      default: '',
    },
    checkoutUrl: {
      type: String,
      default: '',
    },
    paymentExpiresAt: {
      type: Date,
      default: null,
    },
    ticketCode: {
      type: String,
      default: '',
    },
    releaseSecret: {
      type: String,
      default: '',
      select: false,
    },
  },
  { timestamps: true }
);

const Booking = mongoose.model('Booking', bookingSchema);

export default Booking;
