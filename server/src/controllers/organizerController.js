import Venue from '../models/Venue.js';
import Show from '../models/Show.js';
import Booking from '../models/Booking.js';

export async function getOrganizerDashboard(req, res, next) {
  try {
    const venues = await Venue.find({ owner: req.user._id }).sort({
      city: 1,
      name: 1,
    });
    const venueIds = venues.map((v) => v._id);

    const shows = await Show.find({ venue: { $in: venueIds } })
      .populate('movie', 'title duration')
      .populate('venue', 'name city')
      .sort({ startTime: 1 })
      .lean();

    const showIds = shows.map((s) => s._id);
    const confirmedBookings =
      showIds.length > 0
        ? await Booking.find({
            show: { $in: showIds },
            status: 'confirmed',
          }).select('show seats amount')
        : [];

    const statsByShow = new Map();
    let totalSeatsSold = 0;
    let totalRevenue = 0;

    for (const b of confirmedBookings) {
      const key = String(b.show);
      const prev = statsByShow.get(key) || { seatsSold: 0, revenue: 0 };
      const seatsCount = b.seats.length;
      prev.seatsSold += seatsCount;
      prev.revenue += b.amount;
      statsByShow.set(key, prev);

      totalSeatsSold += seatsCount;
      totalRevenue += b.amount;
    }

    const enrichedShows = shows.map((s) => {
      const stats = statsByShow.get(String(s._id)) || { seatsSold: 0, revenue: 0 };
      return { ...s, ...stats };
    });

    res.status(200).json({
      venues,
      shows: enrichedShows,
      summary: {
        venuesCount: venues.length,
        showsCount: shows.length,
        seatsSold: totalSeatsSold,
        revenue: totalRevenue,
      },
    });
  } catch (error) {
    next(error);
  }
}
