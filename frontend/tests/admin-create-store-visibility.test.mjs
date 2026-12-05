import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const source=readFileSync(new URL('../src/pages/admin/AdminPersonnelPage.tsx',import.meta.url),'utf8');
const start=source.indexOf('  const handleCreateStore =');
const handler=source.slice(start,source.indexOf('  // Open Store Detail',start))
  .replace('e: React.FormEvent','e').replace('err: any','err');
function fixture(fail=false){
  const created={id:'new-store',name:'New store'};
  const state={stores:[{id:'old-store'}],query:'old search',status:'ARCHIVED',tab:'ALL',open:true,reloads:0};
  const form={name:'New store',categoryName:'Category',provinceName:'Province',districtName:'District',wardName:'Ward',detailAddress:'Street',contactName:'Contact',contactPhone:'0900000000',description:'',logoUrl:'',warehouseName:''};
  const context={storeSubmitting:false,uploadingLogo:false,storeForm:form,
    personnelService:{createStore:async()=>{if(fail)throw Error('failed');return created;}},
    toast:{success(){},error(){}},setStoreSubmitting(){},
    setStores:update=>{state.stores=update(state.stores);},
    setSearchQuery:value=>{state.query=value;},setStoreStatusFilter:value=>{state.status=value;},
    setRoleFilter:value=>{state.tab=value;},setIsStoreModalOpen:value=>{state.open=value;},
    loadData:()=>{state.reloads++;}, onStoresCreated:()=>{},
  };
  const run=new Function(...Object.keys(context),`let cachedStoresList=[];${handler};return handleCreateStore({preventDefault(){}});`);
  return {state,run:()=>run(...Object.values(context))};
}
test('created store is shown immediately and previous filters are cleared',async()=>{
  const {state,run}=fixture();await run();
  assert.equal(state.tab,'STORES');assert.equal(state.status,'ALL');assert.equal(state.query,'');
  assert.equal(state.stores[0].id,'new-store');assert.equal(state.open,false);assert.equal(state.reloads,1);
});
test('failed creation keeps the form and current view intact',async()=>{
  const {state,run}=fixture(true);await run();
  assert.equal(state.tab,'ALL');assert.equal(state.open,true);assert.equal(state.stores.length,1);assert.equal(state.reloads,0);
});
