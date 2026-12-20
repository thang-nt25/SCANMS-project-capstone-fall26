import test from 'node:test';
import assert from 'node:assert/strict';
import * as frontend from '../src/utils/pricing-math.ts';
import * as backend from '../../backend/src/modules/pricing/pricing-math.ts';

test('voucher and KOL commission both use the price before the voucher', () => {
  for (const math of [frontend, backend]) {
    assert.equal(math.estimateWorstCaseNet(200000, 0.1, 0.25), 130000);
    assert.equal(math.calculateMinSafePrice(100000), 181819);
    assert.equal(math.estimateMaxLossPerUnit(148149, 100000), 18518);
  }
});

test('each reserve protects the floor after markdown, voucher and commission', () => {
  for (const reserve of [0, 0.2, 0.3]) {
    const price = frontend.calculateMinSafePrice(100000, 0.1, 0.25, reserve);
    assert.equal(price, backend.calculateMinSafePrice(100000, 0.1, 0.25, reserve));
    const retained = (amount) => amount * (1 - reserve) * (1 - 0.1 - 0.25);
    assert.ok(retained(price) >= 100000);
    assert.ok(retained(price - 1) < 100000);
  }
});

test('missing floors cannot produce a suggested price', () => {
  assert.equal(frontend.calculateMinSafePrice(0), 0);
  assert.equal(backend.calculateMinSafePrice(-1), 0);
});
