import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const amounts = readFileSync(new URL('../src/utils/escrow-amounts.ts', import.meta.url), 'utf8');
const status = readFileSync(new URL('../src/utils/escrow-status.ts', import.meta.url), 'utf8')
  .replace(/^import[^\n]*\r?\n/, '');
const code = ts.transpileModule(amounts + '\n' + status, { compilerOptions: { module: ts.ModuleKind.ESNext } }).outputText;
const { escrowDealStatus, escrowSettlementStatus, escrowStandardStatus } = await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`);
const now = Date.parse('2026-11-30T00:00:00+07:00');
const pending = { status: 'PENDING', availableAt: '2026-11-29T13:06:00+07:00',
  baseCommissionAmount: '42900', dealBonusAmount: '19500', dealBonusStatus: 'PENDING_KPI' };

test('maturity alone never reports that a blocked standard commission was credited', () => {
  assert.equal(escrowSettlementStatus(pending, now), 'Đã đủ 14 ngày · chưa giải tỏa thù lao tiêu chuẩn');
  assert.equal(escrowStandardStatus(pending), '');
  assert.equal(escrowDealStatus(pending, now), 'Deal chờ KPI');
  assert.match(escrowSettlementStatus(pending, Date.parse('2026-11-28T13:06:00+07:00')), /Còn 1 ngày/);
});

test('released standard with held Deal no longer says the entire order is waiting for settlement', () => {
  const released = { ...pending, status: 'APPROVED', baseCommissionAmount: '27500', dealBonusAmount: '17500' };
  assert.equal(escrowStandardStatus(released), 'Đã nhận tiền');
  assert.equal(escrowSettlementStatus(released, now), 'Đã giải tỏa thù lao tiêu chuẩn · Deal chờ KPI');
  assert.equal(escrowSettlementStatus({ ...released, dealBonusStatus: 'NONE', dealBonusAmount: '0' }, now), 'Đã giải tỏa thù lao tiêu chuẩn');
});

test('qualified Deal still requires actual release and reversed income is never labeled released', () => {
  assert.equal(escrowDealStatus({ ...pending, dealBonusStatus: 'QUALIFIED' }, now), 'Đủ KPI · chờ giải tỏa');
  assert.equal(escrowStandardStatus({ ...pending, status: 'REVERSED' }), 'Đã thu hồi');
  assert.equal(escrowSettlementStatus({ ...pending, status: 'REVERSED' }, now), 'Đã thu hồi thù lao');
  assert.equal(escrowSettlementStatus({ ...pending, status: undefined }, now), 'Đã đủ 14 ngày · cần kiểm tra trạng thái giải tỏa');
});
