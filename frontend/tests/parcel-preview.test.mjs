import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';

const compiled = ts.transpileModule(readFileSync(new URL('../src/utils/parcel-preview.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.ESNext },
}).outputText;
const { parcelPreviewGeometry, positiveParcelNumber } = await import(`data:text/javascript,${encodeURIComponent(compiled)}`);

test('changing each dimension changes the parcel shape', () => {
  const original = parcelPreviewGeometry(20, 10, 5);
  assert.notEqual(parcelPreviewGeometry(40, 10, 5).top, original.top);
  assert.notEqual(parcelPreviewGeometry(20, 30, 5).top, original.top);
  assert.notEqual(parcelPreviewGeometry(20, 10, 30).right, original.right);
  assert.deepEqual(parcelPreviewGeometry(40, 20, 10), original, 'uniform scaling preserves proportions');
});

test('extreme and missing dimensions stay finite and inside the fixed illustration', () => {
  for (const dimensions of [[0, 0, 0], [NaN, Infinity, -1], [1000000, 1, 1], [1, 1000000, 1], [1, 1, 1000000]]) {
    const shape = parcelPreviewGeometry(...dimensions);
    for (const name of ['top', 'left', 'right']) {
      assert.doesNotMatch(shape[name], /NaN|Infinity/);
      const points = [...shape[name].matchAll(/(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g)];
      assert.equal(points.length, 4);
      for (const [, x, y] of points) {
        assert.ok(Number(x) >= 40 && Number(x) <= 200);
        assert.ok(Number(y) >= 18 && Number(y) <= 118);
      }
    }
  }
});

test('blank and invalid inputs do not produce invented dimension or weight labels', () => {
  for (const value of ['', undefined, NaN, Infinity, -1, 0]) assert.equal(positiveParcelNumber(value), 0);
  assert.equal(positiveParcelNumber(300), 300);
  assert.equal(positiveParcelNumber(15.5), 15.5);
});
