import nodemailer from 'nodemailer';
import { env } from '../config/env.js';

let transport = null;
function getTransport() {
  if (!env.mail.host) return null;
  if (!transport) {
    transport = nodemailer.createTransport({
      host: env.mail.host,
      port: env.mail.port,
      secure: env.mail.port === 465,
      auth: env.mail.user ? { user: env.mail.user, pass: env.mail.pass } : undefined,
    });
  }
  return transport;
}

/** Sends an email. Without SMTP settings it logs the message so you can see what would be sent. */
export async function sendMail({ to, subject, text }) {
  const t = getTransport();
  if (!t) {
    console.log(`\n[mail:dev] To: ${to}\n[mail:dev] Subject: ${subject}\n${text}\n`);
    return { logged: true };
  }
  try {
    await t.sendMail({ from: env.mail.from, to, subject, text });
    return { sent: true };
  } catch (err) {
    console.error('[mail] failed:', err.message);
    return { error: err.message };
  }
}

const signoff = '\n\nWith love,\nLuxe Gatherings\nHouston, TX';
export const mails = {
  orderConfirmed: (o) => {
    const e = o.estimate || {};
    const when = o.delivery?.method === 'event' ? '\nWe will deliver to your event before it starts and email you the exact time.' : (e.shipFrom ? `\nEstimated to ship between ${e.shipFrom} and ${e.shipTo}, and to arrive between ${e.deliverFrom} and ${e.deliverTo}.` : '');
    return { to: o.email, subject: `Your Luxe Gatherings order ${o.number}`, text: `Hi ${o.name.split(' ')[0]},\n\nThank you for your order ${o.number}. Total paid: $${o.total.toFixed(2)}.\nEach piece is engraved to order and checked by hand before it ships. Please allow 3\u20137 business days for us to prepare it, then 3\u20137 business days for delivery.${when}\nYou will get a tracking number as soon as it ships. Please double-check your address: once an order has shipped we cannot change it.${signoff}` };
  },
  orderShipped: (o) => ({ to: o.email, subject: `Your order ${o.number} is on its way`, text: `Hi ${o.name.split(' ')[0]},\n\nYour order ${o.number} has shipped.${o.tracking ? '\nTracking number: ' + o.tracking : ''}${signoff}` }),
  bookingReceived: (b) => ({ to: b.email, subject: 'We got your Luxe Gatherings enquiry', text: `Hi ${b.name.split(' ')[0]},\n\nThank you for your ${b.kind === 'engraving' ? 'live engraving' : 'champagne cart'} enquiry (${b.number}). We will review the details and send your quote soon.${signoff}` }),
  bookingQuote: (b, q) => ({ to: b.email, subject: `Your Luxe Gatherings quote (${b.number})`, text: `Hi ${b.name.split(' ')[0]},\n\nYour quote for ${b.eventType || 'your event'} on ${b.date} is $${q.total.toFixed(2)}.\nA deposit of $${q.deposit.toFixed(2)} (${q.dep}%) secures your date. We will send a secure payment link separately.${signoff}` }),
  bookingConfirmed: (b) => ({ to: b.email, subject: `Your date is confirmed (${b.number})`, text: `Hi ${b.name.split(' ')[0]},\n\nWe have received your deposit and your ${b.date} date is held. We cannot wait to celebrate with you.${signoff}` }),
  enquiryReply: (e, body) => ({ to: e.email, subject: 'Re: your message to Luxe Gatherings', text: `${body}${signoff}` }),
  studioNotice: (subject, text) => ({ to: env.mail.studio || env.mail.from, subject, text }),
};
