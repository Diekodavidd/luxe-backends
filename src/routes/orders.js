import crypto from 'crypto';
import { Router } from 'express';
import Stripe from 'stripe';
import rateLimit from 'express-rate-limit';
import { Order, Product, nextNumber } from '../models/index.js';
import { env } from '../config/env.js';
import { optionalAuth, requireAuth } from '../middleware/auth.js';
import { httpError, wrap } from '../middleware/error.js';
import { computeTotals } from '../utils/pricing.js';
import { estimateWindows, isUS } from '../utils/shippingPolicy.js';
import { orderToCustomer } from '../utils/shapes.js';
import { mails, sendMail } from '../utils/mail.js';

const r = Router();
const EMAIL = /^\S+@\S+\.\S+$/;
const str = (v, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
export const stripe = env.stripe.secretKey ? new Stripe(env.stripe.secretKey) : null;
const cents = (n) => Math.round(n * 100);
const limiter = rateLimit({ windowMs: 10 * 60 * 1000, limit: 60, standardHeaders: true, legacyHeaders: false });

/** The ONLY place an order becomes "paid". Callers must already have proof from Stripe (or be in explicit demo mode). */
export async function markPaid(order, intentId) {
  if (order.payment.status === 'paid') return order;
  const now = new Date();
  order.payment.status = 'paid';
  order.payment.paidAt = now;
  order.payment.failure = '';
  if (intentId) order.payment.intentId = intentId;
  if (order.delivery?.method !== 'event') order.estimate = estimateWindows(now);
  await order.save();
  sendMail(mails.orderConfirmed(order));
  sendMail(mails.studioNotice(`New order ${order.number}`, `${order.name} paid $${order.total.toFixed(2)}.`));
  return order;
}

/** A PaymentIntent counts as paid only when Stripe says "succeeded" for exactly this order and amount. */
export function intentPaysOrder(pi, order) {
  return !!pi && pi.status === 'succeeded' && pi.metadata?.number === order.number && pi.amount_received >= cents(order.total) && pi.currency === 'usd';
}

/** Public config the payment page needs (the publishable key is safe to expose). */
r.get('/config', (_req, res) => {
  res.json({ enabled: !!(stripe && env.stripe.publishableKey), publishableKey: env.stripe.publishableKey || '', demo: env.demoPayments, shippingFlat: env.pricing.shippingFlat });
});

/** Validate the cart + customer details and work out the authoritative order data. */
async function parseCheckout(b) {
  const c = b.contact || {};
  const email = str(c.email).toLowerCase();
  if (!str(c.name)) throw httpError(400, 'Please enter your full name.');
  if (!EMAIL.test(email)) throw httpError(400, 'Enter a valid email address.');
  if (!Array.isArray(b.items) || !b.items.length || b.items.length > 50) throw httpError(400, 'Your cart is empty.');
  const method = b.delivery?.method === 'event' ? 'event' : 'ship';
  const a = b.delivery?.address || {};
  if (method === 'ship') {
    if (!str(a.street) || !str(a.city) || !str(a.zip)) throw httpError(400, 'Add your shipping address.');
    if (!isUS(a.country)) throw httpError(400, 'We currently ship within the United States only. For delivery elsewhere, please contact us.');
    if (b.policyAccepted !== true) throw httpError(400, 'Please confirm you have checked your shipping address and agree to the Shipping Policy.');
  } else if (!str(b.delivery?.event?.date) || !str(b.delivery?.event?.venue)) {
    throw httpError(400, 'Add your event date and venue.');
  }
  const products = await Product.find({ slug: { $in: b.items.map((i) => str(i.slug, 80)) }, active: true });
  const bySlug = new Map(products.map((p) => [p.slug, p]));
  const items = b.items.map((i) => {
    const p = bySlug.get(str(i.slug, 80));
    if (!p) throw httpError(400, 'One of the pieces in your cart is no longer available.');
    const qty = Math.max(1, Math.min(99, parseInt(i.qty, 10) || 1));
    return { slug: p.slug, name: p.name, glyph: p.glyph, finish: (p.finishes || []).includes(str(i.finish, 30)) ? str(i.finish, 30) : '', text: str(i.text, 80), date: str(i.date, 30), icon: str(i.icon, 20) || 'none', font: str(i.font, 20) || 'script', qty, unitPrice: p.price };
  });
  const totals = computeTotals({ items, ship: method === 'ship', giftWrap: !!b.giftWrap });
  return {
    items, totals, method, email,
    fields: {
      name: str(c.name, 120), email, phone: str(c.phone, 40), items,
      delivery: {
        method,
        address: { street: str(a.street), city: str(a.city), region: str(a.region), zip: str(a.zip, 20), country: 'United States' },
        event: { date: str(b.delivery?.event?.date, 30), venue: str(b.delivery?.event?.venue), onsite: str(b.delivery?.event?.onsite) },
      },
      giftWrap: !!b.giftWrap, note: str(b.note, 1000), ...totals,
    },
  };
}

const intentShipping = (f) => (f.delivery.method === 'ship'
  ? { name: f.name, address: { line1: f.delivery.address.street, city: f.delivery.address.city, state: f.delivery.address.region, postal_code: f.delivery.address.zip, country: 'US' } }
  : undefined);

/**
 * Create (or resume) an unpaid order and its Stripe PaymentIntent. The browser then confirms the payment with Stripe
 * (card, Apple Pay, Google Pay, Link ...). Nothing is marked paid here.
 */
r.post('/', limiter, optionalAuth, wrap(async (req, res) => {
  if (!stripe && !env.demoPayments) throw httpError(503, 'Online payments are not set up yet. Please try again soon or contact us.');
  const b = req.body || {};
  const { items, totals, method, email, fields } = await parseCheckout(b);

  // Retrying after a failed payment? Reuse the same unpaid order instead of creating another one.
  let order = null;
  if (b.resume?.number && b.resume?.token) {
    const found = await Order.findOne({ number: str(b.resume.number, 30) }).select('+payment.resumeToken');
    const ok = found && found.payment.status === 'pending' && found.payment.resumeToken && found.payment.resumeToken.length === String(b.resume.token).length
      && crypto.timingSafeEqual(Buffer.from(found.payment.resumeToken), Buffer.from(String(b.resume.token)));
    if (ok) order = found;
  }
  if (order) {
    Object.assign(order, fields);
    order.user = req.user?._id || order.user;
  } else {
    const number = await nextNumber('order', 1044, 'LG-');
    order = new Order({ number, user: req.user?._id || null, guest: !req.user, ...fields, payment: { status: 'pending', provider: 'stripe', resumeToken: crypto.randomBytes(24).toString('hex') } });
  }
  order.policyAcceptedAt = method === 'ship' ? new Date() : order.policyAcceptedAt;
  if (!order.payment.resumeToken) order.payment.resumeToken = crypto.randomBytes(24).toString('hex');

  if (!stripe) { // DEMO_PAYMENTS=true, development only
    await order.save();
    await markPaid(order, 'demo');
    return res.status(201).json({ order: orderToCustomer(order), demo: true, paid: true });
  }

  const amount = cents(totals.total);
  const common = { amount, currency: 'usd', receipt_email: email, description: `Luxe Gatherings order ${order.number}`, metadata: { number: order.number }, shipping: intentShipping(fields) };
  let pi = null;
  if (order.payment.intentId) {
    try { pi = await stripe.paymentIntents.retrieve(order.payment.intentId); } catch { pi = null; }
    if (pi && pi.status === 'succeeded') { await markPaid(order, pi.id); return res.json({ order: orderToCustomer(order), paid: true }); }
    if (pi && ['requires_payment_method', 'requires_confirmation', 'requires_action'].includes(pi.status)) {
      pi = await stripe.paymentIntents.update(pi.id, { amount, receipt_email: email, shipping: intentShipping(fields) });
    } else pi = null;
  }
  if (!pi) pi = await stripe.paymentIntents.create({ ...common, automatic_payment_methods: { enabled: true } });
  order.payment.intentId = pi.id;
  await order.save();
  res.status(201).json({
    order: orderToCustomer(order), paid: false, clientSecret: pi.client_secret, paymentIntentId: pi.id,
    resume: { number: order.number, token: order.payment.resumeToken },
  });
}));

/**
 * Called after the customer pays (and again after Stripe redirects back). It asks Stripe what really happened;
 * the answer is never taken from the browser.
 */
r.post('/confirm', limiter, wrap(async (req, res) => {
  const number = str(req.body?.number, 30);
  const intentId = str(req.body?.paymentIntentId, 100);
  const order = await Order.findOne({ number });
  if (!order || !intentId || order.payment.intentId !== intentId) throw httpError(404, 'We could not find that order.');
  if (order.payment.status === 'paid') return res.json({ order: orderToCustomer(order), paid: true, status: 'succeeded' });
  if (!stripe) {
    if (env.demoPayments && intentId === 'demo') { await markPaid(order, 'demo'); return res.json({ order: orderToCustomer(order), paid: true, status: 'succeeded' }); }
    throw httpError(503, 'Online payments are not set up yet.');
  }
  const pi = await stripe.paymentIntents.retrieve(intentId);
  if (intentPaysOrder(pi, order)) {
    await markPaid(order, pi.id);
    return res.json({ order: orderToCustomer(order), paid: true, status: 'succeeded' });
  }
  const msg = pi.last_payment_error?.message || '';
  if (msg && pi.status === 'requires_payment_method') { order.payment.failure = msg.slice(0, 300); await order.save(); }
  // not paid (yet): 'processing' means keep waiting, 'requires_payment_method' means the payment failed or was never made
  res.json({ order: orderToCustomer(order), paid: false, status: pi.status, message: msg });
}));

r.get('/mine', requireAuth, wrap(async (req, res) => {
  const orders = await Order.find({ $or: [{ user: req.user._id }, { email: req.user.email }], 'payment.status': 'paid' }).sort({ createdAt: -1 });
  res.json({ orders: orders.map(orderToCustomer) });
}));

/** Guests (and signed-in customers) can look up one paid order with its number + email. */
r.get('/lookup', limiter, wrap(async (req, res) => {
  const order = await Order.findOne({ number: str(req.query.number, 30), email: str(req.query.email, 200).toLowerCase(), 'payment.status': 'paid' });
  if (!order) throw httpError(404, 'We could not find an order with those details.');
  res.json({ order: orderToCustomer(order) });
}));

export default r;
