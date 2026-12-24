import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { Booking, Enquiry, Product, nextNumber } from '../models/index.js';
import { env } from '../config/env.js';
import { httpError, wrap } from '../middleware/error.js';
import { mails, sendMail } from '../utils/mail.js';

const r = Router();
const EMAIL = /^\S+@\S+\.\S+$/;
const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false });
const str = (v, max = 2000) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

/** Catalogue and pricing rules used by the shop and the cart. */
r.get('/config', (_req, res) => {
  res.json({ pricing: env.pricing, stripe: !!env.stripe.secretKey });
});

r.get('/products', wrap(async (_req, res) => {
  const products = await Product.find({ active: true }).sort({ sort: 1, name: 1 });
  res.json({ products, pricing: env.pricing });
}));

/** Contact form. */
r.post('/enquiries', limiter, wrap(async (req, res) => {
  const b = req.body || {};
  const email = str(b.email, 200);
  if (!str(b.name)) throw httpError(400, 'Please enter your name.');
  if (!EMAIL.test(email)) throw httpError(400, 'Enter a valid email address.');
  if (!str(b.message)) throw httpError(400, 'Tell us a little more.');
  const topic = ['event', 'order', 'other'].includes(b.topic) ? b.topic : 'other';
  const e = await Enquiry.create({
    name: str(b.name, 120), email, phone: str(b.phone, 40), topic, message: str(b.message, 5000),
    subject: topic === 'event' ? `${str(b.eventType, 40) || 'Event'} enquiry${b.guests ? ', ' + str(b.guests, 20) + ' guests' : ''}` : topic === 'order' ? `Order help${b.orderNumber ? ' · ' + str(b.orderNumber, 30) : ''}` : 'Message',
    eventDate: str(b.eventDate, 20), guests: str(b.guests, 20), budget: str(b.budget, 40), location: str(b.location, 200),
    orderNumber: str(b.orderNumber, 30), eventType: str(b.eventType, 40), heard: str(b.heard, 40),
  });
  sendMail(mails.studioNotice(`New enquiry from ${e.name}`, `${e.subject}\n\n${e.message}\n\n${e.email} ${e.phone}`));
  res.status(201).json({ ok: true, id: e._id });
}));

/** Live engraving and champagne cart booking enquiries. */
r.post('/bookings', limiter, wrap(async (req, res) => {
  const b = req.body || {};
  const kind = b.kind === 'champagne' ? 'champagne' : b.kind === 'engraving' ? 'engraving' : null;
  if (!kind) throw httpError(400, 'Unknown booking type.');
  const email = str(b.email, 200);
  if (!str(b.name)) throw httpError(400, 'Please enter your name.');
  if (!EMAIL.test(email)) throw httpError(400, 'Enter a valid email address.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str(b.date, 10))) throw httpError(400, 'Pick your event date.');
  const number = await nextNumber(`booking-${kind}`, kind === 'engraving' ? 223 : 115, kind === 'engraving' ? 'E-' : 'C-');
  const booking = await Booking.create({
    number, kind, name: str(b.name, 120), email, phone: str(b.phone, 40), eventType: str(b.eventType, 40), date: str(b.date, 10),
    guests: str(b.guests, 20), location: str(b.location, 200), zip: str(b.zip, 60), items: str(b.items, 20),
    pieces: Array.isArray(b.pieces) ? b.pieces.slice(0, 20).map((x) => str(x, 40)) : [],
    styles: Array.isArray(b.styles) ? b.styles.slice(0, 20).map((x) => str(x, 40)) : [],
    flutes: Number(b.flutes) || 0, floral: !!b.floral, notes: str(b.notes, 5000),
  });
  sendMail(mails.bookingReceived(booking));
  sendMail(mails.studioNotice(`New ${kind} enquiry ${number}`, `${booking.name} · ${booking.eventType} · ${booking.date} · ${booking.guests} guests\n${booking.email} ${booking.phone}\n${booking.notes}`));
  res.status(201).json({ ok: true, number });
}));

/** Dates the studio has blocked for the champagne cart, so the booking form can warn people. */
r.get('/blocked-dates', wrap(async (_req, res) => {
  const { BlockedDate } = await import('../models/index.js');
  res.json({ dates: (await BlockedDate.find()).map((d) => d.date) });
}));

export default r;
