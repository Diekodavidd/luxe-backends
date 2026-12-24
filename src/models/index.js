import mongoose from 'mongoose';
const { Schema, model } = mongoose;

/* ------- counters for human friendly numbers (LG-1043, E-222, C-114) ------- */
const Counter = model('Counter', new Schema({ _id: String, seq: { type: Number, default: 0 } }));
export async function nextNumber(key, start, prefix) {
  const c = await Counter.findOneAndUpdate({ _id: key }, { $inc: { seq: 1 } }, { new: true, upsert: true, setDefaultsOnInsert: true });
  // first call returns 1; offset so numbers begin at `start`
  return `${prefix}${start + c.seq - 1}`;
}

/* ------- users ------- */
const userSchema = new Schema(
  {
    name: { type: String, trim: true, default: '' },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ['customer', 'admin'], default: 'customer' },
    phone: { type: String, default: '' },
    savedDesigns: [{ piece: String, text: String, date: String, icon: String, font: String, createdAt: { type: Date, default: Date.now } }],
  },
  { timestamps: true }
);
export const User = model('User', userSchema);

/* ------- products (the shop catalogue) ------- */
const productSchema = new Schema(
  {
    slug: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    group: { type: String, enum: ['jewelry', 'leather', 'accessories'], default: 'jewelry' }, // top-level group in the shop
    category: { type: String, default: 'bracelets' }, // sub-category slug: necklaces, bracelets, rings, dog-tags (jewelry); luggage-tags, keychains (leather)
    finishes: [{ type: String }], // e.g. ['Gold', 'Silver'] or leather colours
    specs: [{ label: String, value: String }], // measurements: Chain length, Pendant size, Width...
    glyph: { type: String, default: 'bracelet' }, // which preview shape the design studio uses
    price: { type: Number, required: true, min: 0 },
    description: { type: String, default: '' },
    active: { type: Boolean, default: true },
    sort: { type: Number, default: 0 },
    images: [{ url: String, publicId: String, finish: String }], // finish matches an entry in `finishes`; no finish = shown for every option
  },
  { timestamps: true }
);
export const Product = model('Product', productSchema);

/* ------- orders (shop checkout) ------- */
const orderSchema = new Schema(
  {
    number: { type: String, unique: true, index: true },
    user: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    guest: { type: Boolean, default: false },
    name: String,
    email: { type: String, lowercase: true, trim: true, index: true },
    phone: String,
    items: [
      {
        slug: String, name: String, glyph: String, finish: String, text: String, date: String, icon: String, font: String,
        qty: { type: Number, min: 1 }, unitPrice: Number,
      },
    ],
    delivery: {
      method: { type: String, enum: ['ship', 'event'], default: 'ship' },
      address: { street: String, city: String, region: String, zip: String, country: String },
      event: { date: String, venue: String, onsite: String },
    },
    giftWrap: { type: Boolean, default: false },
    note: String,
    subtotal: Number, shipping: Number, tax: Number, total: Number,
    status: { type: String, enum: ['new', 'eng', 'packed', 'shipped', 'done'], default: 'new' },
    tracking: { type: String, default: '' },
    payment: {
      status: { type: String, enum: ['pending', 'paid', 'refunded'], default: 'pending' },
      provider: { type: String, default: 'stripe' },
      intentId: { type: String, index: true },     // Stripe PaymentIntent id
      resumeToken: { type: String, select: false }, // lets the same browser retry payment without creating a second order
      failure: String,
      sessionId: String,
      paidAt: Date,
    },
    policyAcceptedAt: Date,                          // customer agreed to the Shipping Policy at payment
    estimate: { shipFrom: String, shipTo: String, deliverFrom: String, deliverTo: String },
    shippedAt: Date,
  },
  { timestamps: true }
);
export const Order = model('Order', orderSchema);

/* ------- bookings (live engraving + champagne cart enquiries) ------- */
const bookingSchema = new Schema(
  {
    number: { type: String, unique: true, index: true },
    kind: { type: String, enum: ['engraving', 'champagne'], required: true, index: true },
    name: String, email: { type: String, lowercase: true, trim: true }, phone: String,
    eventType: String,
    date: String, // YYYY-MM-DD
    guests: String,
    location: String, zip: String,
    items: String, // engraving: expected number of items
    pieces: [String], styles: [String], // engraving: kinds of pieces and styles asked for
    flutes: Number, floral: Boolean, // champagne options
    notes: String,
    status: { type: String, enum: ['new', 'quote', 'conf', 'done'], default: 'new' },
    quote: { pieces: Number, rate: Number, hours: Number, fee: Number, dep: { type: Number, default: 50 } },
  },
  { timestamps: true }
);
export const Booking = model('Booking', bookingSchema);

/* ------- enquiries (contact form) ------- */
const enquirySchema = new Schema(
  {
    name: String, email: { type: String, lowercase: true, trim: true }, phone: String,
    topic: { type: String, enum: ['event', 'order', 'other'], default: 'other' },
    subject: String, message: String,
    eventDate: String, guests: String, budget: String, location: String, orderNumber: String, eventType: String, heard: String,
    read: { type: Boolean, default: false },
    resolved: { type: Boolean, default: false },
    replies: [{ body: String, at: { type: Date, default: Date.now } }],
  },
  { timestamps: true }
);
export const Enquiry = model('Enquiry', enquirySchema);

/* ------- champagne cart dates the studio has blocked ------- */
export const BlockedDate = model('BlockedDate', new Schema({ date: { type: String, unique: true } }));
