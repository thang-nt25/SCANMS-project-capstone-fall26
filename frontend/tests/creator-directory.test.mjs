import test from 'node:test';
import assert from 'node:assert/strict';
import { isNewCreator, newestCreatorsFirst } from '../src/utils/creator-directory.ts';

test('new creators use approval time including the 30-day boundary, never account creation', () => {
  const now = Date.parse('2026-12-01T12:00:00+07:00');
  assert.equal(isNewCreator({ createdAt: '2020-01-01', collaboratorJoinedAt: '2026-12-01T11:00:00+07:00' }, now), true);
  assert.equal(isNewCreator({ collaboratorJoinedAt: '2026-11-01T12:00:00+07:00' }, now), true);
  assert.equal(isNewCreator({ collaboratorJoinedAt: '2026-11-01T11:59:59+07:00' }, now), false);
  for (const value of [null, undefined, 'invalid', '2026-12-02T00:00:00Z']) assert.equal(isNewCreator({ collaboratorJoinedAt: value }, now), false);
  assert.equal(isNewCreator({ createdAt: '2026-12-01T00:00:00Z' }, now), false);
});

test('latest approved creator appears first without mutating the full directory', () => {
  const rows = [{ collaboratorJoinedAt: '2026-11-01', id: 'old' }, { id: 'unknown' }, { collaboratorJoinedAt: '2026-12-01', id: 'new' }];
  assert.deepEqual(newestCreatorsFirst(rows).map(row => row.id), ['new', 'old', 'unknown']);
  assert.equal(rows[0].id, 'old');
});
