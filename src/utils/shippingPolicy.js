/**
 * Luxe Gatherings Shipping Policy, as rules the code can enforce.
 *  - 3-7 business days to prepare (personalized items are engraved to order)
 *  - flat $10 per U.S. order (the amount lives in env.pricing.shippingFlat)
 *  - 3-7 business days delivery after it ships (an estimate, carriers can be late)
 *  - U.S. addresses only; the address cannot change once the order has shipped
 */
export const POLICY = {
  processing: { min: 3, max: 7 },
  delivery: { min: 3, max: 7 },
  country: 'United States',
};

const US = /^(us|usa|u\.s\.?|u\.s\.a\.?|united states( of america)?)$/i;
export const isUS = (country) => !country || US.test(String(country).trim());

export function addBusinessDays(from, n) {
  const d = new Date(from);
  let left = n;
  while (left > 0) {
    d.setUTCDate(d.getUTCDate() + 1);
    const day = d.getUTCDay();
    if (day !== 0 && day !== 6) left -= 1;
  }
  return d;
}
const iso = (d) => d.toISOString().slice(0, 10);

/** Estimated "ships between" and "arrives between" windows, counted from the moment of payment. */
export function estimateWindows(paidAt = new Date()) {
  const shipFrom = addBusinessDays(paidAt, POLICY.processing.min);
  const shipTo = addBusinessDays(paidAt, POLICY.processing.max);
  return {
    shipFrom: iso(shipFrom),
    shipTo: iso(shipTo),
    deliverFrom: iso(addBusinessDays(shipFrom, POLICY.delivery.min)),
    deliverTo: iso(addBusinessDays(shipTo, POLICY.delivery.max)),
  };
}

export const policyLines = (flat) => [
  `Please allow ${POLICY.processing.min}\u2013${POLICY.processing.max} business days for us to prepare your order before it ships. Personalized items are engraved to order.`,
  `U.S. orders ship for a flat rate of $${Number(flat).toFixed(2)} per order. Delivery typically takes ${POLICY.delivery.min}\u2013${POLICY.delivery.max} business days after your order ships.`,
  'Once your order ships, you will receive a confirmation email with a tracking number.',
  'Please double-check your shipping address, including any apartment or unit number. Once your order has shipped, we are unable to change the address.',
];
