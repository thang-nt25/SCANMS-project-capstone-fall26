import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';
const compiled = ts.transpileModule(readFileSync(new URL('../src/utils/store-dispatch-warehouse.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext } }).outputText;
const { storeDispatchWarehouse } = await import(`data:text/javascript,${encodeURIComponent(compiled)}`);

test('shows the warehouse configured by Admin instead of an empty top-level property', () => {
  assert.deepEqual(storeDispatchWarehouse({name:'Sora',returnWarehouse:{address:'12 Đường A, Phường B, Quận 12, TP. Hồ Chí Minh',districtName:'Quận 12',provinceName:'TP. Hồ Chí Minh'}}), {
    address:'12 Đường A, Phường B, Quận 12, TP. Hồ Chí Minh',summary:'Quận 12 · TP. Hồ Chí Minh',
  });
});
test('matches GHN pickup-address priority and does not borrow stale location names', () => {
  assert.deepEqual(storeDispatchWarehouse({onboardingData:{warehouseAddress:'Kho mới, Quận 7, TP. Hồ Chí Minh'},returnWarehouse:{address:'Kho cũ',districtName:'Quận 12',provinceName:'TP. Hồ Chí Minh'}}),{
    address:'Kho mới, Quận 7, TP. Hồ Chí Minh',summary:'Quận 7 · TP. Hồ Chí Minh',
  });
});
test('supports top-level and structured legacy warehouse addresses', () => {
  assert.equal(storeDispatchWarehouse({warehouseAddress:'Lô A, Quận 1, TP. Hồ Chí Minh'}).summary,'Quận 1 · TP. Hồ Chí Minh');
  assert.equal(storeDispatchWarehouse({returnWarehouse:{detailAddress:'12 Đường A',wardName:'Phường B',districtName:'Quận 12',provinceName:'TP. Hồ Chí Minh'}}).address,'12 Đường A, Phường B, Quận 12, TP. Hồ Chí Minh');
});
test('does not invent a warehouse from a company business address', () => {
  for (const value of [null,{}, {businessAddress:'Địa chỉ công ty'}, {returnWarehouse:null,onboardingData:[]}]) assert.deepEqual(storeDispatchWarehouse(value),{address:'',summary:''});
});
