/**
 * Maps database documents to the compact shapes used by the admin screens.
 * Keeping them identical to the original design data means the UI needs no changes.
 */
const iso = (d) => new Date(d).toISOString().slice(0, 10);
const shortDate = (d) => new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

export function orderToAdmin(o) {
  const a = o.delivery?.address || {};
  const addr = o.delivery?.method === 'event'
    ? `Delivery to event${o.delivery.event?.date ? ' · ' + o.delivery.event.date : ''}${o.delivery.event?.venue ? ', ' + o.delivery.event.venue : ''}`
    : [a.street, a.city, [a.region, a.zip].filter(Boolean).join(' ')].filter(Boolean).join(', ');
  return {
    id: o.number,
    name: o.name,
    tag: o.guest ? 'GUEST' : 'ACCOUNT',
    email: o.email,
    date: iso(o.createdAt),
    total: o.total,
    addr: addr || '—',
    method: o.delivery?.method === 'event' ? 'EVENT DELIVERY' : 'SHIP TO',
    lines: (o.items || []).map((i) => [i.name, i.text, i.qty, i.icon || 'none', i.font || 'script']),
    status: o.status,
    tracking: o.tracking || '',
    paid: o.payment?.status === 'paid',
  };
}

export function bookingToAdmin(b) {
  const q = b.quote || {};
  const est = b.kind === 'engraving' ? Number(b.items) || 0 : 4;
  const msg = (b.notes || '').trim() || (b.kind === 'engraving' ? `Pieces: ${(b.pieces || []).join(', ') || 'to be decided'}.` : 'No extra notes.');
  return {
    id: b.number,
    title: b.name,
    type: b.eventType || 'Event',
    date: b.date,
    guests: Number(b.guests) || 0,
    place: b.location || b.zip || '—',
    pieces: est,
    email: b.email,
    msg,
    status: b.status,
    quote: q && q.rate ? { pieces: q.pieces, rate: q.rate, hours: q.hours, fee: q.fee, dep: q.dep } : null,
  };
}

export function enquiryToAdmin(e) {
  const extra = [
    e.eventType && `Event type: ${e.eventType}`, e.eventDate && `Date: ${e.eventDate}`, e.guests && `Guests: ${e.guests}`,
    e.budget && `Budget: ${e.budget}`, e.location && `Location: ${e.location}`, e.orderNumber && `Order: ${e.orderNumber}`,
  ].filter(Boolean).join(' · ');
  return {
    id: String(e._id),
    name: e.name,
    email: e.email,
    topic: e.topic,
    subject: e.subject || (e.message || '').slice(0, 60),
    date: shortDate(e.createdAt),
    body: e.message + (extra ? `\n\n${extra}` : ''),
    read: !!e.read,
    done: !!e.resolved,
  };
}

export function orderToCustomer(o) {
  return {
    number: o.number,
    status: o.status,
    date: iso(o.createdAt),
    items: (o.items || []).map((i) => ({ name: i.name, text: i.text, date: i.date, icon: i.icon, font: i.font, qty: i.qty, unitPrice: i.unitPrice, glyph: i.glyph, finish: i.finish })),
    subtotal: o.subtotal, shipping: o.shipping, tax: o.tax, total: o.total,
    giftWrap: o.giftWrap, tracking: o.payment?.status === 'paid' && ['shipped', 'done'].includes(o.status) ? (o.tracking || '') : '',
    estimate: o.payment?.status === 'paid' && o.delivery?.method !== 'event' ? (o.estimate?.toObject ? o.estimate.toObject() : o.estimate) || null : null,
    method: o.delivery?.method, delivery: o.delivery, name: o.name, email: o.email,
    paid: o.payment?.status === 'paid',
  };
}
