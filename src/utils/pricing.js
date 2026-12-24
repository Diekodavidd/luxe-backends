import { env } from '../config/env.js';

const round2 = (n) => Math.round(n * 100) / 100;

/** Authoritative order maths. The client mirrors this for display only. */
export function computeTotals({ items, ship = true, giftWrap = false, pricing = env.pricing }) {
  const subtotal = round2(items.reduce((a, i) => a + i.unitPrice * i.qty, 0));
  const wrap = giftWrap ? pricing.giftWrap : 0;
  const shipping = !ship || subtotal === 0 || (pricing.freeShippingOver > 0 && subtotal >= pricing.freeShippingOver) ? 0 : pricing.shippingFlat;
  const tax = round2((subtotal + wrap) * pricing.taxRate);
  const total = round2(subtotal + wrap + shipping + tax);
  return { subtotal, giftWrap: wrap, shipping, tax, total };
}
