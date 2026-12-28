import mongoose from 'mongoose';

const gangSchema = new mongoose.Schema(
  {
    show: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Show',
      required: [true, 'Show is required'],
    },
    leader: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Leader is required'],
    },
    seats: {
      type: [String],
      required: [true, 'Seats are required'],
    },
    inviteCode: {
      type: String,
      required: [true, 'Invite code is required'],
      unique: true,
      uppercase: true,
      trim: true,
    },
    ticketCode: {
      type: String,
      required: [true, 'Ticket code is required'],
    },
    ticketKey: {
      type: String,
      required: [true, 'Ticket key is required'],
    },
    status: {
      type: String,
      enum: ['active', 'cancelling', 'cancelled', 'expired'],
      default: 'active',
    },
    expiresAt: {
      type: Date,
      required: [true, 'Expiry time is required'],
    },
  },
  { timestamps: true }
);

const Gang = mongoose.model('Gang', gangSchema);

export default Gang;
