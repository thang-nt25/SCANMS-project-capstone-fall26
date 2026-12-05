import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';

const source = readFileSync(new URL('../src/utils/product-variant-attributes.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext } }).outputText;
const { normalizeVariantAttributes } = await import(`data:text/javascript,${encodeURIComponent(compiled)}`);

test('keeps both classification levels and preserves additional attributes', () => {
  assert.deepEqual(normalizeVariantAttributes({
    name: 'Nâu, XL',
    tier1Value: ' Nâu ',
    tier2Value: ' XL ',
    attributes: { color: 'Be', style: ' Cổ tròn ', empty: ' ' },
  }, 'color', 'size'), { color: 'Nâu', size: 'XL', style: 'Cổ tròn' });
});

test('recovers the primary classification on legacy rows with missing or invalid attributes', () => {
  assert.deepEqual(normalizeVariantAttributes({
    name: ' Phiên bản tiêu chuẩn ', attributes: { model: 1 },
  }, 'model', 'color'), { model: 'Phiên bản tiêu chuẩn' });
});
