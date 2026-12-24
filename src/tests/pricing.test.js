import test from 'node:test';
import assert from 'node:assert/strict';
import { computeTotals } from '../utils/pricing.js';

const pricing = { shippingFlat: 10, freeShippingOver: 100, giftWrap: 5, taxRate: 0.1 };

test('adds flat shipping under the free shipping threshold', () => {
  const t = computeTotals({ items: [{ unitPrice: 40, qty: 1 }], pricing });
  assert.equal(t.subtotal, 40);
  assert.equal(t.shipping, 10);
  assert.equal(t.tax, 4);
  assert.equal(t.total, 54);
});
test('free shipping over the threshold, gift wrap taxed', () => {
  const t = computeTotals({ items: [{ unitPrice: 60, qty: 2 }], giftWrap: true, pricing });
  assert.equal(t.shipping, 0);
  assert.equal(t.giftWrap, 5);
  assert.equal(t.tax, 12.5);
  assert.equal(t.total, 137.5);
});
test('event delivery has no shipping charge', () => {
  const t = computeTotals({ items: [{ unitPrice: 30, qty: 1 }], ship: false, pricing });
  assert.equal(t.shipping, 0);
});
