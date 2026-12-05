import test from 'node:test';
import assert from 'node:assert/strict';
import { newestProductsFirst } from '../src/utils/product-moderation-order.ts';

test('newest submissions appear first without changing the source list', () => {
  const products = [
    { id: 'old', createdAt: '2026-11-13T10:00:00+07:00', title: 'Cream' },
    { id: 'middle', createdAt: '2026-11-24T10:00:00+07:00', title: 'Accessory' },
    { id: 'new', createdAt: '2026-12-01T19:00:00+07:00', title: 'Cleanser' },
  ];
  const sorted = newestProductsFirst(products);
  assert.deepEqual(sorted.map(p => p.id), ['new', 'middle', 'old']);
  assert.equal(products[0].id, 'old');
  assert.deepEqual(sorted.filter(p => p.title.includes('e')).map(p => p.id), ['new', 'middle', 'old']);
});

test('ties are stable and missing or invalid dates appear last', () => {
  assert.deepEqual(newestProductsFirst([
    { id: 'missing' }, { id: 'a', createdAt: '2026-12-01T12:00:00Z' },
    { id: 'bad', createdAt: 'invalid' }, { id: 'b', createdAt: '2026-12-01T12:00:00Z' },
  ]).map(p => p.id), ['b', 'a', 'missing', 'bad']);
});
