import { Router } from 'express';
import Stripe from 'stripe';
import { Order, Product, nextNumber } from '../models/index.js';
import { env } from '../config/env.js';
import { optionalAuth, requireAuth } from '../middleware/auth.js';
import { httpError, wrap } from '../middleware/error.js';
import { computeTotals } from '../utils/pricing.js';
import { orderToCustomer } from '../utils/shapes.js';
import { mails, sendMail } from '../utils/mail.js';

const r = Router();
const EMAIL = /^\S+@\S+\.\S+$/;
const str = (v, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const stripe = env.stripe.secretKey ? new Stripe(env.stripe.secretKey) : null;

async function markPaid(order, sessionId) {
  if (order.payment.status === 'paid') return order;
  order.payment.status = 'paid';
  order.payment.paidAt = new Date();
  if (sessionId) order.payment.sessionId = sessionId;
  await order.save();
  sendMail(mails.orderConfirmed(order));
  sendMail(mails.studioNotice(`New order ${order.number}`, `${order.name} paid $${order.total.toFixed(2)}.`));
  return order;
}
export { markPaid };

/** Create an order, then either hand off to Stripe Checkout or (demo mode) mark it paid. */
r.post('/', optionalAuth, wrap(async (req, res) => {
  const b = req.body || {};
  const c = b.contact || {};
  const email = str(c.email);
  if (!str(c.name)) throw httpError(400, 'Please enter your full name.');
  if (!EMAIL.test(email)) throw httpError(400, 'Enter a valid email address.');
  if (!Array.isArray(b.items) || !b.items.length || b.items.length > 50) throw httpError(400, 'Your cart is empty.');
  const method = b.delivery?.method === 'event' ? 'event' : 'ship';
  const a = b.delivery?.address || {};
  if (method === 'ship' && (!str(a.street) || !str(a.city) || !str(a.zip))) throw httpError(400, 'Add your shipping address.');

  const products = await Product.find({ slug: { $in: b.items.map((i) => str(i.slug, 80)) }, active: true });
  const bySlug = new Map(products.map((p) => [p.slug, p]));
  const items = b.items.map((i) => {
    const p = bySlug.get(str(i.slug, 80));
    if (!p) throw httpError(400, 'One of the pieces in your cart is no longer available.');
    const qty = Math.max(1, Math.min(99, parseInt(i.qty, 10) || 1));
    return { slug: p.slug, name: p.name, glyph: p.glyph, finish: (p.finishes || []).includes(str(i.finish, 30)) ? str(i.finish, 30) : '', text: str(i.text, 80), date: str(i.date, 30), icon: str(i.icon, 20) || 'none', font: str(i.font, 20) || 'script', qty, unitPrice: p.price };
  });
  const totals = computeTotals({ items, ship: method === 'ship', giftWrap: !!b.giftWrap });
  const number = await nextNumber('order', 1044, 'LG-');
  const order = await Order.create({
    number, user: req.user?._id || null, guest: !req.user, name: str(c.name, 120), email, phone: str(c.phone, 40), items,
    delivery: {
      method,
      address: { street: str(a.street), city: str(a.city), region: str(a.region), zip: str(a.zip, 20), country: str(a.country, 60) || 'United States' },
      event: { date: str(b.delivery?.event?.date, 30), venue: str(b.delivery?.event?.venue), onsite: str(b.delivery?.event?.onsite) },
    },
    giftWrap: !!b.giftWrap, note: str(b.note, 1000), ...totals,
  });

  if (!stripe) {
    await markPaid(order, 'demo');
    return res.status(201).json({ order: orderToCustomer(order), url: null, demo: true });
  }
  const cents = (n) => Math.round(n * 100);
  const line = (name, amount, description) => ({ quantity: 1, price_data: { currency: 'usd', unit_amount: cents(amount), product_data: { name, ...(description ? { description } : {}) } } });
  const line_items = items.map((i) => ({ quantity: i.qty, price_data: { currency: 'usd', unit_amount: cents(i.unitPrice), product_data: { name: i.name, description: `Engraving: ${i.text}${i.date ? ' · ' + i.date : ''}` } } }));
  if (totals.giftWrap) line_items.push(line('Gift wrap', totals.giftWrap));
  if (totals.shipping) line_items.push(line('Shipping', totals.shipping));
  if (totals.tax) line_items.push(line('Sales tax', totals.tax));
  const session = await stripe.checkout.sessions.create({
    mode: 'payment', customer_email: email, line_items, metadata: { number },
    success_url: `${env.clientUrl}/checkout/confirmed?order=${number}&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${env.clientUrl}/checkout/payment`,
  });
  order.payment.sessionId = session.id;
  await order.save();
  res.status(201).json({ order: orderToCustomer(order), url: session.url });
}));

/** Called by the confirmation page after Stripe redirects back. */
r.post('/confirm', wrap(async (req, res) => {
  const number = str(req.body?.number, 30);
  const order = await Order.findOne({ number });
  // Only the browser that was sent back from Stripe holds the matching session id, so order numbers alone reveal nothing.
  if (!order || !req.body?.sessionId || order.payment.sessionId !== String(req.body.sessionId)) throw httpError(404, 'Order not found.');
  if (stripe && req.body?.sessionId && order.payment.status !== 'paid') {
    const session = await stripe.checkout.sessions.retrieve(String(req.body.sessionId));
    if (session.metadata?.number === number && session.payment_status === 'paid') await markPaid(order, session.id);
  }
  res.json({ order: orderToCustomer(order) });
}));

r.get('/mine', requireAuth, wrap(async (req, res) => {
  const orders = await Order.find({ $or: [{ user: req.user._id }, { email: req.user.email }], 'payment.status': 'paid' }).sort({ createdAt: -1 });
  res.json({ orders: orders.map(orderToCustomer) });
}));

/** Guests (and signed-in customers) can look up one order with its number + email. */
r.get('/lookup', wrap(async (req, res) => {
  const order = await Order.findOne({ number: str(req.query.number, 30), email: str(req.query.email, 200).toLowerCase() });
  if (!order) throw httpError(404, 'We could not find an order with those details.');
  res.json({ order: orderToCustomer(order) });
}));

export default r;
