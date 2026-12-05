import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
const source = await readFile(new URL('../src/utils/reward-member-order.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const mod = { exports: {} };new Function('module','exports',compiled)(mod,mod.exports);
const {sortRewardMembers} = mod.exports;
test('paid KOL precede eligible KOL and the remaining members, without changing source data',()=>{
  const rows=[
    {name:'Tracking',validRevenue:'900',eligible:false,grant:null},
    {name:'Eligible',validRevenue:'600',eligible:true,grant:null},
    {name:'Paid',validRevenue:'500',eligible:true,grant:{status:'PAID'}},
    {name:'Error',validRevenue:'9000',eligible:true,error:'Not reconciled',grant:null},
    {name:'Higher eligible',validRevenue:'800',eligible:true,grant:{status:'PENDING'}},
  ];
  const before=JSON.stringify(rows);
  assert.deepEqual(sortRewardMembers(rows).map(r=>r.name),['Paid','Higher eligible','Eligible','Error','Tracking']);
  assert.equal(JSON.stringify(rows),before);
});
test('historical paid rewards also come before unsettled members',()=>{
  assert.equal(sortRewardMembers([{name:'Unsettled',validRevenue:'999',status:'NOT_SETTLED'}, {name:'Paid',validRevenue:'100',status:'PAID'}])[0].name,'Paid');
});
