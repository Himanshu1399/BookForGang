import 'dotenv/config';
import crypto from 'crypto';
import { jest } from '@jest/globals';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import request from 'supertest';

const mockCreateTurrantPePayment = jest.fn(async ({ orderId }) => ({
  paymentRequest: {
    id: `pr_${orderId}`,
    expires_at: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
  },
  checkoutUrl: `http://localhost:4000/checkout/pr_${orderId}`,
}));

const mockGetTurrantPePaymentStatus = jest.fn(async () => ({
  paymentRequest: { status: 'PENDING' },
}));

const mockRefundTurrantPePayment = jest.fn(async () => ({
  paymentRequest: { status: 'REFUNDED' },
}));

jest.unstable_mockModule('../src/services/turrantpeService.js', () => ({
  createTurrantPePayment: mockCreateTurrantPePayment,
  getTurrantPePaymentStatus: mockGetTurrantPePaymentStatus,
  refundTurrantPePayment: mockRefundTurrantPePayment,
}));

const { default: app } = await import('../src/app.js');
const { default: User } = await import('../src/models/User.js');
const { default: Movie } = await import('../src/models/Movie.js');
const { default: Venue } = await import('../src/models/Venue.js');
const { default: Show } = await import('../src/models/Show.js');
const { default: SeatClaim } = await import('../src/models/SeatClaim.js');
const { default: Booking } = await import('../src/models/Booking.js');
const { default: Gang } = await import('../src/models/Gang.js');

function getTestMongoUri() {
  if (process.env.MONGO_URI_TEST) {
    return process.env.MONGO_URI_TEST;
  }
  const baseUri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/bookforgang';
  const parsed = new URL(baseUri);
  parsed.pathname = '/bookforgang_test';
  return parsed.toString();
}

function signWebhook(secret, timestamp, payload) {
  const rawBody = JSON.stringify(payload);
  const signature = crypto
    .createHmac('sha256', secret)
    .update(`${timestamp}.${rawBody}`)
    .digest('hex');
  return { rawBody, signature };
}

describe('Security, Booking, Webhook, and Gang Flows', () => {
  let userA;
  let userB;
  let tokenA;
  let tokenB;
  let movie;
  let venue;
  let show;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.PAYMENT_MODE = 'turrantpe';
    process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_jwt_secret';
    process.env.TURRANTPE_WEBHOOK_SECRET = 'whsec_test_secret';

    const testUri = getTestMongoUri();
    await mongoose.connect(testUri);

    if (!mongoose.connection.name.endsWith('_test')) {
      await mongoose.disconnect();
      throw new Error(
        `Refusing to run tests on non-test database: ${mongoose.connection.name}`
      );
    }

    await Promise.all([
      User.deleteMany({}),
      Movie.deleteMany({}),
      Venue.deleteMany({}),
      Show.deleteMany({}),
      SeatClaim.deleteMany({}),
      Booking.deleteMany({}),
      Gang.deleteMany({}),
    ]);

    await Promise.all([
      SeatClaim.syncIndexes(),
      Booking.syncIndexes(),
      Gang.syncIndexes(),
    ]);

    [userA, userB] = await User.create([
      { name: 'Alice', email: 'alice_test@example.com', password: 'password123' },
      { name: 'Bob', email: 'bob_test@example.com', password: 'password123' },
    ]);

    tokenA = jwt.sign({ id: userA._id }, process.env.JWT_SECRET, { expiresIn: '1d' });
    tokenB = jwt.sign({ id: userB._id }, process.env.JWT_SECRET, { expiresIn: '1d' });

    movie = await Movie.create({
      title: 'Test Movie',
      description: 'Test description',
      genre: 'Action',
      language: 'English',
      duration: 120,
    });

    venue = await Venue.create({
      name: 'Test Cinema',
      city: 'Mumbai',
      rows: 5,
      seatsPerRow: 5,
      owner: userA._id,
    });

    show = await Show.create({
      movie: movie._id,
      venue: venue._id,
      startTime: new Date(Date.now() + 5 * 60 * 60 * 1000),
      price: 200,
    });
  });

  beforeEach(async () => {
    await Promise.all([
      SeatClaim.deleteMany({}),
      Booking.deleteMany({}),
      Gang.deleteMany({}),
    ]);
    jest.clearAllMocks();
  });

  afterAll(async () => {
    if (mongoose.connection.name.endsWith('_test')) {
      await Promise.all([
        User.deleteMany({}),
        Movie.deleteMany({}),
        Venue.deleteMany({}),
        Show.deleteMany({}),
        SeatClaim.deleteMany({}),
        Booking.deleteMany({}),
        Gang.deleteMany({}),
      ]);
    }
    await mongoose.disconnect();
  });

  test('two users holding the same seat in parallel: one succeeds, one gets 409', async () => {
    const [resA, resB] = await Promise.all([
      request(app)
        .post(`/api/shows/${show._id}/hold`)
        .set('Cookie', `token=${tokenA}`)
        .send({ seats: ['A1'] }),
      request(app)
        .post(`/api/shows/${show._id}/hold`)
        .set('Cookie', `token=${tokenB}`)
        .send({ seats: ['A1'] }),
    ]);

    const statuses = [resA.status, resB.status].sort();
    expect(statuses).toEqual([201, 409]);
  });

  test('rejects wrongly signed or wrong-amount webhooks, and handles duplicate webhooks once', async () => {
    await request(app)
      .post(`/api/shows/${show._id}/hold`)
      .set('Cookie', `token=${tokenA}`)
      .send({ seats: ['B1', 'B2'] });

    const bookingRes = await request(app)
      .post('/api/bookings')
      .set('Cookie', `token=${tokenA}`)
      .send({ showId: String(show._id) });

    expect(bookingRes.status).toBe(201);
    const bookingId = bookingRes.body.booking._id;

    const validPayload = {
      type: 'payment.succeeded',
      data: {
        orderId: bookingId,
        amountPaise: 40000,
        paymentId: 'pay_123',
      },
    };
    const timestamp = String(Math.floor(Date.now() / 1000));

    // Wrong signature -> 401
    const badSigRes = await request(app)
      .post('/api/payments/webhook')
      .set('x-turrantpe-timestamp', timestamp)
      .set('x-turrantpe-signature', 'invalid_signature')
      .send(validPayload);
    expect(badSigRes.status).toBe(401);

    // Wrong amount -> 400
    const badAmountPayload = {
      ...validPayload,
      data: { ...validPayload.data, amountPaise: 100 },
    };
    const badAmountSigned = signWebhook(
      process.env.TURRANTPE_WEBHOOK_SECRET,
      timestamp,
      badAmountPayload
    );
    const badAmountRes = await request(app)
      .post('/api/payments/webhook')
      .set('Content-Type', 'application/json')
      .set('x-turrantpe-timestamp', timestamp)
      .set('x-turrantpe-signature', badAmountSigned.signature)
      .send(badAmountSigned.rawBody);
    expect(badAmountRes.status).toBe(400);

    // Valid webhook -> 200 and confirmed
    const goodSigned = signWebhook(
      process.env.TURRANTPE_WEBHOOK_SECRET,
      timestamp,
      validPayload
    );
    const firstWebhook = await request(app)
      .post('/api/payments/webhook')
      .set('Content-Type', 'application/json')
      .set('x-turrantpe-timestamp', timestamp)
      .set('x-turrantpe-signature', goodSigned.signature)
      .send(goodSigned.rawBody);
    expect(firstWebhook.status).toBe(200);

    // Duplicate webhook -> 200 harmlessly, still only 1 confirmed booking in DB
    const duplicateWebhook = await request(app)
      .post('/api/payments/webhook')
      .set('Content-Type', 'application/json')
      .set('x-turrantpe-timestamp', timestamp)
      .set('x-turrantpe-signature', goodSigned.signature)
      .send(goodSigned.rawBody);
    expect(duplicateWebhook.status).toBe(200);

    const confirmedCount = await Booking.countDocuments({
      _id: bookingId,
      status: 'confirmed',
    });
    expect(confirmedCount).toBe(1);
  });

  test('gang shares cannot be oversold under parallel payment requests', async () => {
    const gangRes = await request(app)
      .post('/api/gangs')
      .set('Cookie', `token=${tokenA}`)
      .send({ showId: String(show._id), seats: ['C1', 'C2'] });

    expect(gangRes.status).toBe(201);
    const inviteCode = gangRes.body.gang.inviteCode;

    const [pay1, pay2] = await Promise.all([
      request(app)
        .post(`/api/gangs/${inviteCode}/pay`)
        .send({ payerName: 'Payer 1', shares: 2 }),
      request(app)
        .post(`/api/gangs/${inviteCode}/pay`)
        .send({ payerName: 'Payer 2', shares: 2 }),
    ]);

    const statuses = [pay1.status, pay2.status].sort();
    expect(statuses).toEqual([201, 409]);
  });

  test('only the gang leader can cancel', async () => {
    const gangRes = await request(app)
      .post('/api/gangs')
      .set('Cookie', `token=${tokenA}`)
      .send({ showId: String(show._id), seats: ['D1', 'D2'] });

    const inviteCode = gangRes.body.gang.inviteCode;

    const nonLeaderRes = await request(app)
      .post(`/api/gangs/${inviteCode}/cancel`)
      .set('Cookie', `token=${tokenB}`);
    expect(nonLeaderRes.status).toBe(403);

    const leaderRes = await request(app)
      .post(`/api/gangs/${inviteCode}/cancel`)
      .set('Cookie', `token=${tokenA}`);
    expect(leaderRes.status).toBe(200);
    expect(leaderRes.body.gang.status).toBe('cancelled');
  });

  test('cancelling refunds each payment once, and retry succeeds without double refund', async () => {
    const gangRes = await request(app)
      .post('/api/gangs')
      .set('Cookie', `token=${tokenA}`)
      .send({ showId: String(show._id), seats: ['E1', 'E2'] });
    const inviteCode = gangRes.body.gang.inviteCode;

    const pay1 = await request(app)
      .post(`/api/gangs/${inviteCode}/pay`)
      .send({ payerName: 'Payer 1', shares: 1 });
    const pay2 = await request(app)
      .post(`/api/gangs/${inviteCode}/pay`)
      .send({ payerName: 'Payer 2', shares: 1 });

    const b1Id = pay1.body.booking._id;
    const b2Id = pay2.body.booking._id;
    const ts = String(Math.floor(Date.now() / 1000));

    for (const bId of [b1Id, b2Id]) {
      const payload = {
        type: 'payment.succeeded',
        data: { orderId: bId, amountPaise: 20000, paymentId: `pay_${bId}` },
      };
      const signed = signWebhook(process.env.TURRANTPE_WEBHOOK_SECRET, ts, payload);
      await request(app)
        .post('/api/payments/webhook')
        .set('Content-Type', 'application/json')
        .set('x-turrantpe-timestamp', ts)
        .set('x-turrantpe-signature', signed.signature)
        .send(signed.rawBody);
    }

    // First refund succeeds, second fails -> 502, gang stays cancelling
    mockRefundTurrantPePayment
      .mockResolvedValueOnce({ paymentRequest: { status: 'REFUNDED' } })
      .mockRejectedValueOnce(new Error('TurrantPe temporary failure'));

    const firstCancel = await request(app)
      .post(`/api/gangs/${inviteCode}/cancel`)
      .set('Cookie', `token=${tokenA}`);
    expect(firstCancel.status).toBe(502);
    expect(mockRefundTurrantPePayment).toHaveBeenCalledTimes(2);

    // Retry succeeds -> only the remaining confirmed booking is refunded
    mockRefundTurrantPePayment.mockResolvedValueOnce({
      paymentRequest: { status: 'REFUNDED' },
    });

    const retryCancel = await request(app)
      .post(`/api/gangs/${inviteCode}/cancel`)
      .set('Cookie', `token=${tokenA}`);
    expect(retryCancel.status).toBe(200);
    expect(retryCancel.body.gang.status).toBe('cancelled');
    expect(mockRefundTurrantPePayment).toHaveBeenCalledTimes(3);

    const remainingClaims = await SeatClaim.countDocuments({
      gang: gangRes.body.gang._id,
    });
    expect(remainingClaims).toBe(0);
  });

  test('a user cannot release another payer reservation without releaseSecret', async () => {
    const gangRes = await request(app)
      .post('/api/gangs')
      .set('Cookie', `token=${tokenA}`)
      .send({ showId: String(show._id), seats: ['A3', 'A4'] });
    const inviteCode = gangRes.body.gang.inviteCode;

    const payRes = await request(app)
      .post(`/api/gangs/${inviteCode}/pay`)
      .send({ payerName: 'Payer 1', shares: 1 });
    expect(payRes.status).toBe(201);

    const bookingId = payRes.body.booking._id;
    const releaseSecret = payRes.body.releaseSecret;

    const badRelease = await request(app)
      .post(`/api/gangs/${inviteCode}/release/${bookingId}`)
      .send({ releaseSecret: 'wrong_secret' });
    expect(badRelease.status).toBe(403);

    const goodRelease = await request(app)
      .post(`/api/gangs/${inviteCode}/release/${bookingId}`)
      .send({ releaseSecret });
    expect(goodRelease.status).toBe(200);
  });

  test('an organizer cannot change another organizer venue or show', async () => {
    const [admin, org1, org2] = await User.create([
      { name: 'Admin', email: 'admin_orgtest@example.com', password: 'password123', role: 'admin' },
      { name: 'Org1', email: 'org1_test@example.com', password: 'password123', role: 'user' },
      { name: 'Org2', email: 'org2_test@example.com', password: 'password123', role: 'organizer' },
    ]);

    const adminToken = jwt.sign({ id: admin._id }, process.env.JWT_SECRET, { expiresIn: '1d' });
    const org1Token = jwt.sign({ id: org1._id }, process.env.JWT_SECRET, { expiresIn: '1d' });
    const org2Token = jwt.sign({ id: org2._id }, process.env.JWT_SECRET, { expiresIn: '1d' });

    // org1 requests organizer access and admin approves; takes effect immediately
    const reqOrg = await request(app)
      .post('/api/auth/request-organizer')
      .set('Cookie', `token=${org1Token}`);
    expect(reqOrg.status).toBe(200);

    const approveRes = await request(app)
      .post(`/api/auth/organizer-requests/${org1._id}`)
      .set('Cookie', `token=${adminToken}`)
      .send({ action: 'approve' });
    expect(approveRes.status).toBe(200);

    const vRes = await request(app)
      .post('/api/venues')
      .set('Cookie', `token=${org1Token}`)
      .send({ name: 'Org1 Screen', city: 'Pune', rows: 4, seatsPerRow: 4 });
    expect(vRes.status).toBe(201);
    const org1VenueId = vRes.body.venue._id;

    const sRes = await request(app)
      .post('/api/shows')
      .set('Cookie', `token=${org1Token}`)
      .send({
        movie: String(movie._id),
        venue: org1VenueId,
        startTime: new Date(Date.now() + 6 * 60 * 60 * 1000).toISOString(),
        price: 250,
      });
    expect(sRes.status).toBe(201);
    const org1ShowId = sRes.body.show._id;

    // org2 cannot edit/delete org1's venue or create/edit/delete shows in it
    const editVenue = await request(app)
      .put(`/api/venues/${org1VenueId}`)
      .set('Cookie', `token=${org2Token}`)
      .send({ name: 'Hacked' });
    expect(editVenue.status).toBe(403);

    const delVenue = await request(app)
      .delete(`/api/venues/${org1VenueId}`)
      .set('Cookie', `token=${org2Token}`);
    expect(delVenue.status).toBe(403);

    const createShowOther = await request(app)
      .post('/api/shows')
      .set('Cookie', `token=${org2Token}`)
      .send({
        movie: String(movie._id),
        venue: org1VenueId,
        startTime: new Date(Date.now() + 10 * 60 * 60 * 1000).toISOString(),
        price: 250,
      });
    expect(createShowOther.status).toBe(403);

    const editShowOther = await request(app)
      .put(`/api/shows/${org1ShowId}`)
      .set('Cookie', `token=${org2Token}`)
      .send({ price: 999 });
    expect(editShowOther.status).toBe(403);

    const delShowOther = await request(app)
      .delete(`/api/shows/${org1ShowId}`)
      .set('Cookie', `token=${org2Token}`);
    expect(delShowOther.status).toBe(403);

    // Block editing/deleting a show with active holds
    await request(app)
      .post(`/api/shows/${org1ShowId}/hold`)
      .set('Cookie', `token=${tokenA}`)
      .send({ seats: ['A1'] });

    const editWithHold = await request(app)
      .put(`/api/shows/${org1ShowId}`)
      .set('Cookie', `token=${org1Token}`)
      .send({ price: 300 });
    expect(editWithHold.status).toBe(409);

    const delWithHold = await request(app)
      .delete(`/api/shows/${org1ShowId}`)
      .set('Cookie', `token=${org1Token}`);
    expect(delWithHold.status).toBe(409);

    await Show.findByIdAndDelete(org1ShowId);
    await Venue.findByIdAndDelete(org1VenueId);
    await User.deleteMany({ _id: { $in: [admin._id, org1._id, org2._id] } });
  });
});
