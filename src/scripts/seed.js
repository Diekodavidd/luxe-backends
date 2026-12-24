import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';
import { Booking, Enquiry, Order, Product, User, nextNumber } from '../models/index.js';
import { products, retired } from '../data/products.js';
import { computeTotals } from '../utils/pricing.js';

const demo = process.argv.includes('--demo');
await mongoose.connect(env.mongoUri);

// admin
const admin = await User.findOne({ email: env.admin.email.toLowerCase() });
if (!admin) {
  await User.create({ name: 'Studio Admin', email: env.admin.email, role: 'admin', passwordHash: await bcrypt.hash(env.admin.password, 11) });
  console.log(`Admin created: ${env.admin.email} / ${env.admin.password}  (change this password!)`);
} else {
  console.log(`Admin already exists: ${env.admin.email}`);
}

// products: insert missing pieces; for existing ones refresh the catalogue STRUCTURE (name, collection, category,
// finishes, photos, order) but never the prices you may have edited in the admin, nor measurements you filled in.
for (const p of products) {
  const { price, specs, ...structure } = p;
  await Product.updateOne({ slug: p.slug }, { $set: { ...structure, active: p.active !== false }, $setOnInsert: { price, specs } }, { upsert: true });
}
await Product.updateMany({ slug: { $in: retired } }, { $set: { active: false } });
console.log(`Products ready: ${products.length}`);

if (demo) {
  const bySlug = Object.fromEntries((await Product.find()).map((p) => [p.slug, p]));
  const mk = async (name, email, guest, status, lines, daysAgo, method = 'ship', addr = {}) => {
    const items = lines.map(([slug, text, qty, icon, font, date]) => ({ slug, name: bySlug[slug].name, glyph: bySlug[slug].glyph, text, qty, icon, font, date: date || '', unitPrice: bySlug[slug].price }));
    const t = computeTotals({ items, ship: method === 'ship' });
    const createdAt = new Date(Date.now() - daysAgo * 864e5);
    await Order.create({ number: await nextNumber('order', 1044, 'LG-'), guest, name, email, items, delivery: { method, address: { country: 'United States', ...addr } }, ...t, status, payment: { status: 'paid', provider: 'demo', paidAt: createdAt }, createdAt });
  };
  await mk('Imani Walker', 'imani.w@example.com', true, 'new', [['keychain', 'Mama', 1, 'none', 'script'], ['dog-tag', 'Isaiah 41:10', 1, 'cross', 'classic']], 0, 'ship', { street: '12 Oak St', city: 'Katy', region: 'TX', zip: '77494' });
  await mk('Olivia Miller', 'olivia@example.com', false, 'new', [['disc-necklace', 'Lucas & Olivia', 1, 'heart', 'script', '06.14.2026'], ['bar-bracelet', 'Grace', 2, 'star', 'modern']], 1, 'ship', { street: '2210 Rosewood Ln', city: 'Houston', region: 'TX', zip: '77004' });
  await mk('Daniel Reyes', 'd.reyes@example.com', true, 'eng', [['dog-tag', 'Semper Fi 1998', 1, 'cross', 'classic']], 2, 'ship', { street: '9 Pine Ct', city: 'Sugar Land', region: 'TX', zip: '77479' });
  await mk('Priya Nair', 'priya.n@example.com', false, 'packed', [['twist-ring', 'Priya', 1, 'star', 'script']], 4, 'event');
  await mk('Jordan Ellis', 'jordan.e@example.com', true, 'shipped', [['keychain', 'J + M 09.12', 1, 'heart', 'modern']], 7, 'ship', { street: '5 Bay Rd', city: 'Pearland', region: 'TX', zip: '77584' });
  await mk('Chloe Martin', 'chloe.m@example.com', false, 'done', [['bar-bracelet', 'Psalm 23:1', 1, 'cross', 'classic']], 12, 'ship', { street: '88 Elm Ave', city: 'Houston', region: 'TX', zip: '77019' });

  const day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  const bk = async (kind, name, email, eventType, date, guests, location, status, extra = {}) => Booking.create({ number: await nextNumber(`booking-${kind}`, kind === 'engraving' ? 223 : 115, kind === 'engraving' ? 'E-' : 'C-'), kind, name, email, eventType, date, guests, location, status, ...extra });
  await bk('engraving', 'Kemi A.', 'kemi.a@example.com', '30th birthday', day(38), '40', 'Houston Heights', 'new', { items: '40', notes: 'Names and a short phrase on bracelets for every guest.' });
  await bk('engraving', 'Naomi & Chris', 'naomi.c@example.com', 'Wedding', day(73), '120', 'Katy, TX', 'new', { items: '100', notes: 'Wedding favours: necklaces and keychains with our date.' });
  await bk('engraving', 'Houston Realty Group', 'events@hrg.example.com', 'Corporate', day(16), '60', 'The Woodlands', 'quote', { items: '60', notes: 'Holiday client party.', quote: { pieces: 60, rate: 20, hours: 3, fee: 50, dep: 50 } });
  await bk('engraving', 'Tiana M.', 'tiana.m@example.com', 'Bridal shower', day(10), '30', 'Sugar Land, TX', 'conf', { items: '30', notes: 'Bible verses on bracelets.', quote: { pieces: 30, rate: 20, hours: 3, fee: 50, dep: 50 } });
  await bk('champagne', 'Simone D.', 'simone.d@example.com', 'Wedding', day(45), '90', 'Houston', 'new', { zip: 'Houston 77002', notes: 'Cart for the cocktail hour.' });
  await bk('champagne', 'Nova Events', 'hello@novaevents.example.com', "New Year's Eve", day(29), '150', 'Galleria area', 'quote', { zip: 'Houston 77056', notes: 'Corporate NYE party.', quote: { hours: 5, rate: 150, fee: 75, dep: 50 } });
  await bk('champagne', 'Danielle P.', 'danielle.p@example.com', 'Holiday party', day(17), '60', 'Memorial, TX', 'conf', { zip: 'Houston 77024', quote: { hours: 4, rate: 150, fee: 75, dep: 50 } });

  await Enquiry.create({ name: 'Kemi A.', email: 'kemi.a@example.com', topic: 'event', message: 'Hi! I am turning 30 and would love live engraving for my guests. What does it cost for 40 pieces?', subject: '30th birthday, 40 guests' });
  await Enquiry.create({ name: 'Imani Walker', email: 'imani.w@example.com', topic: 'order', message: 'I spelled Mama with one m on the keychain. Can you fix it before you engrave?', subject: 'Order help' });
  await Enquiry.create({ name: 'Brooke H.', email: 'brooke.h@example.com', topic: 'event', message: 'Can guests choose between necklaces and compact mirrors?', subject: 'Bridal shower pieces' });
  console.log('Demo orders, bookings and enquiries added.');
}
await mongoose.disconnect();
