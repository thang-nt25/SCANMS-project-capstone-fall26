import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
const source = readFileSync(new URL('../src/utils/ghn-claim-amount.ts', import.meta.url), 'utf8');
const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext } }).outputText;
const { ghnClaimAmount } = await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`);
test('reads raw and Vietnamese grouped whole dong exactly', () => {
  for (const value of ['411001', '411.001', ' 411.001 ']) assert.equal(ghnClaimAmount(value), 411001);
  assert.equal(ghnClaimAmount('1.000.000.000'), 1000000000);
});
test('rejects fractional, malformed, negative and excessive values', () => {
  for (const value of ['', '0', '-100', '411.5', '411,001', '4.11.001', '1e6', 'abc', '1.000.000.001']) assert.equal(ghnClaimAmount(value), undefined, value);
  assert.equal(ghnClaimAmount('411.002', 411001), undefined);
  assert.equal(ghnClaimAmount('411.001', 411001), 411001);
});
