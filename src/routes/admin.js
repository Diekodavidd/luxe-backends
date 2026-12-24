import { Router } from 'express';
import multer from 'multer';
import { BlockedDate, Booking, Enquiry, Order, Product } from '../models/index.js';
import { requireAdmin } from '../middleware/auth.js';
import { httpError, wrap } from '../middleware/error.js';
import { bookingToAdmin, enquiryToAdmin, orderToAdmin } from '../utils/shapes.js';
import { mails, sendMail } from '../utils/mail.js';
import { cloudinaryReady, destroyAsset, uploadBuffer } from '../utils/cloudinary.js';

const r = Router();
r.use(requireAdmin);

/* ---------- orders ---------- */
r.get('/orders', wrap(async (_req, res) => {
  const orders = await Order.find({ 'payment.status': { $in: ['paid', 'refunded'] } }).sort({ createdAt: -1 }).limit(500);
  res.json(orders.map(orderToAdmin));
}));
r.patch('/orders/:number', wrap(async (req, res) => {
  const order = await Order.findOne({ number: req.params.number });
  if (!order) throw httpError(404, 'Order not found.');
  const { status, tracking } = req.body || {};
  const was = order.status;
  if (order.payment?.status !== 'paid' && (status || tracking)) throw httpError(409, 'This order has not been paid, so it cannot be fulfilled or shipped.');
  if (status) {
    if (!['new', 'eng', 'packed', 'shipped', 'done'].includes(status)) throw httpError(400, 'Unknown status.');
    order.status = status;
    if (status === 'shipped' && was !== 'shipped') order.shippedAt = new Date();
  }
  if (typeof tracking === 'string') order.tracking = tracking.trim().slice(0, 100);
  await order.save();
  if (order.status === 'shipped' && was !== 'shipped') sendMail(mails.orderShipped(order));
  res.json(orderToAdmin(order));
}));

/* ---------- bookings ---------- */
r.get('/bookings', wrap(async (req, res) => {
  const filter = ['engraving', 'champagne'].includes(req.query.kind) ? { kind: req.query.kind } : {};
  res.json((await Booking.find(filter).sort({ date: 1 }).limit(500)).map(bookingToAdmin));
}));
r.patch('/bookings/:number', wrap(async (req, res) => {
  const b = await Booking.findOne({ number: req.params.number });
  if (!b) throw httpError(404, 'Booking not found.');
  const { status, quote } = req.body || {};
  const was = b.status;
  if (quote && typeof quote === 'object') {
    b.quote = {
      pieces: Number(quote.pieces) || 0, rate: Number(quote.rate) || 0, hours: Number(quote.hours) || 0,
      fee: Number(quote.fee) || 0, dep: Math.min(100, Math.max(0, Number(quote.dep) || 50)),
    };
  }
  if (status) {
    if (!['new', 'quote', 'conf', 'done'].includes(status)) throw httpError(400, 'Unknown status.');
    b.status = status;
  }
  await b.save();
  const q = b.quote || {};
  const total = b.kind === 'engraving' ? (q.pieces || 0) * (q.rate || 0) + (q.fee || 0) : (q.hours || 0) * (q.rate || 0) + (q.fee || 0);
  if (b.status === 'quote' && was !== 'quote') sendMail(mails.bookingQuote(b, { total, deposit: (total * (q.dep || 50)) / 100, dep: q.dep || 50 }));
  if (b.status === 'conf' && was !== 'conf') sendMail(mails.bookingConfirmed(b));
  res.json(bookingToAdmin(b));
}));

/* ---------- champagne cart blocked dates ---------- */
r.get('/blocked-dates', wrap(async (_req, res) => res.json((await BlockedDate.find()).map((d) => d.date))));
r.post('/blocked-dates', wrap(async (req, res) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(req.body?.date || '')) throw httpError(400, 'Invalid date.');
  await BlockedDate.updateOne({ date: req.body.date }, { date: req.body.date }, { upsert: true });
  res.status(201).json({ ok: true });
}));
r.delete('/blocked-dates/:date', wrap(async (req, res) => {
  await BlockedDate.deleteOne({ date: req.params.date });
  res.json({ ok: true });
}));

/* ---------- enquiries ---------- */
r.get('/enquiries', wrap(async (_req, res) => res.json((await Enquiry.find().sort({ createdAt: -1 }).limit(500)).map(enquiryToAdmin))));
r.patch('/enquiries/:id', wrap(async (req, res) => {
  const e = await Enquiry.findById(req.params.id);
  if (!e) throw httpError(404, 'Enquiry not found.');
  if (typeof req.body?.read === 'boolean') e.read = req.body.read;
  if (typeof req.body?.done === 'boolean') e.resolved = req.body.done;
  await e.save();
  res.json(enquiryToAdmin(e));
}));
r.post('/enquiries/:id/reply', wrap(async (req, res) => {
  const e = await Enquiry.findById(req.params.id);
  if (!e) throw httpError(404, 'Enquiry not found.');
  const body = String(req.body?.body || '').trim();
  if (!body) throw httpError(400, 'Write a reply first.');
  e.replies.push({ body });
  e.read = true;
  e.resolved = true;
  await e.save();
  await sendMail(mails.enquiryReply(e, body));
  res.json(enquiryToAdmin(e));
}));

/* ---------- dashboard numbers ---------- */
r.get('/stats', wrap(async (_req, res) => {
  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const since = new Date(now.getTime() - 13 * 864e5);
  since.setUTCHours(0, 0, 0, 0);
  const paid = { 'payment.status': 'paid' };
  const [orders, bookings, unread, monthOrders, recentOrders] = await Promise.all([
    Order.find({ ...paid, createdAt: { $gte: since } }).select('createdAt'),
    Booking.find({ status: { $in: ['new', 'quote', 'conf'] } }),
    Enquiry.countDocuments({ read: false, resolved: false }),
    Order.find({ ...paid, createdAt: { $gte: monthStart } }).select('total'),
    Order.find(paid).sort({ createdAt: -1 }).limit(5),
  ]);
  const toHandle = await Order.countDocuments({ ...paid, status: { $in: ['new', 'eng'] } });
  const newOrders = await Order.countDocuments({ ...paid, status: 'new' });
  const spark = Array.from({ length: 14 }, (_, i) => {
    const d = new Date(since.getTime() + i * 864e5).toISOString().slice(0, 10);
    return orders.filter((o) => o.createdAt.toISOString().slice(0, 10) === d).length;
  });
  const awaiting = bookings.filter((b) => b.status === 'new');
  const confirmed = bookings.filter((b) => b.status === 'conf' && b.date >= today).sort((a, b) => a.date.localeCompare(b.date));
  const deposits = bookings.filter((b) => b.status === 'conf').reduce((a, b) => {
    const q = b.quote || {};
    const total = b.kind === 'engraving' ? (q.pieces || 0) * (q.rate || 0) + (q.fee || 0) : (q.hours || 0) * (q.rate || 0) + (q.fee || 0);
    return a + (total * (q.dep || 50)) / 100;
  }, 0);
  const upcoming = bookings.filter((b) => b.date >= today && b.status !== 'new').sort((a, b) => a.date.localeCompare(b.date)).slice(0, 4);
  res.json({
    ordersToHandle: toHandle, newOrders, inEngraving: toHandle - newOrders,
    awaitingQuote: awaiting.length, awaitingEngraving: awaiting.filter((b) => b.kind === 'engraving').length, awaitingChampagne: awaiting.filter((b) => b.kind === 'champagne').length,
    confirmedEvents: confirmed.length, nextEvent: confirmed[0] ? { date: confirmed[0].date, title: confirmed[0].name } : null,
    revenueMonth: Math.round((monthOrders.reduce((a, o) => a + o.total, 0) + deposits) * 100) / 100,
    unreadEnquiries: unread, spark,
    recent: recentOrders.map(orderToAdmin),
    upcoming: upcoming.map((b) => ({ ...bookingToAdmin(b), kind: b.kind })),
  });
}));

/* ---------- products + image uploads (Cloudinary) ---------- */
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 25 * 1024 * 1024 } });
r.post('/uploads', upload.single('file'), wrap(async (req, res) => {
  if (!cloudinaryReady()) throw httpError(503, 'Cloudinary is not configured. Add the CLOUDINARY_* values to server/.env.');
  if (!req.file) throw httpError(400, 'Choose a file to upload.');
  const result = await uploadBuffer(req.file.buffer, { folder: `${process.env.CLOUDINARY_FOLDER || 'luxe-gatherings'}/${req.body?.folder || 'uploads'}` });
  res.status(201).json({ url: result.secure_url, publicId: result.public_id, type: result.resource_type, width: result.width, height: result.height });
}));
r.delete('/uploads', wrap(async (req, res) => {
  if (!cloudinaryReady()) throw httpError(503, 'Cloudinary is not configured.');
  await destroyAsset(String(req.body?.publicId || ''), req.body?.type === 'video' ? 'video' : 'image');
  res.json({ ok: true });
}));

r.get('/products', wrap(async (_req, res) => res.json(await Product.find().sort({ sort: 1, name: 1 }))));
r.post('/products', wrap(async (req, res) => {
  const { name, price } = req.body || {};
  if (!name || !(Number(price) >= 0)) throw httpError(400, 'A product needs a name and a price.');
  const slug = String(req.body.slug || name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  res.status(201).json(await Product.create({ ...req.body, slug, price: Number(price) }));
}));
r.patch('/products/:id', wrap(async (req, res) => {
  const allowed = ['name', 'group', 'category', 'finishes', 'specs', 'glyph', 'price', 'description', 'active', 'sort', 'images'];
  const patch = Object.fromEntries(Object.entries(req.body || {}).filter(([k]) => allowed.includes(k)));
  const p = await Product.findByIdAndUpdate(req.params.id, patch, { new: true, runValidators: true });
  if (!p) throw httpError(404, 'Product not found.');
  res.json(p);
}));
r.delete('/products/:id', wrap(async (req, res) => {
  await Product.findByIdAndDelete(req.params.id);
  res.json({ ok: true });
}));

export default r;
