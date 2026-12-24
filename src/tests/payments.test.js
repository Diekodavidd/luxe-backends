import test from 'node:test';
import assert from 'node:assert/strict';
import { addBusinessDays, estimateWindows, isUS } from '../utils/shippingPolicy.js';
import { intentPaysOrder } from '../routes/orders.js';

test('business days skip weekends', () => {
  // Monday 2026-12-21 + 3 business days = Thursday 2026-12-24; + 7 = Wednesday 2026-12-30
  assert.equal(addBusinessDays('2026-12-21T12:00:00Z', 3).toISOString().slice(0, 10), '2026-12-24');
  assert.equal(addBusinessDays('2026-12-21T12:00:00Z', 7).toISOString().slice(0, 10), '2026-12-30');
  // Friday + 1 = Monday
  assert.equal(addBusinessDays('2026-12-18T12:00:00Z', 1).toISOString().slice(0, 10), '2026-12-21');
});
test('estimate windows follow the policy (3-7 days to ship, then 3-7 to deliver)', () => {
  const e = estimateWindows(new Date('2026-12-21T12:00:00Z'));
  assert.equal(e.shipFrom, '2026-12-24');
  assert.equal(e.shipTo, '2026-12-30');
  assert.ok(e.deliverFrom > e.shipFrom && e.deliverTo > e.shipTo);
});
test('only U.S. addresses ship', () => {
  for (const c of ['United States', 'usa', 'US', 'U.S.', '', undefined]) assert.equal(isUS(c), true, String(c));
  for (const c of ['Nigeria', 'Canada', 'United Kingdom']) assert.equal(isUS(c), false, c);
});
test('an order is only paid when Stripe says succeeded for the same order and amount', () => {
  const order = { number: 'LG-1', total: 54 };
  const good = { status: 'succeeded', metadata: { number: 'LG-1' }, amount_received: 5400, currency: 'usd' };
  assert.equal(intentPaysOrder(good, order), true);
  assert.equal(intentPaysOrder({ ...good, status: 'processing' }, order), false);
  assert.equal(intentPaysOrder({ ...good, status: 'requires_payment_method' }, order), false);
  assert.equal(intentPaysOrder({ ...good, metadata: { number: 'LG-2' } }, order), false);
  assert.equal(intentPaysOrder({ ...good, amount_received: 100 }, order), false);
  assert.equal(intentPaysOrder(null, order), false);
});
