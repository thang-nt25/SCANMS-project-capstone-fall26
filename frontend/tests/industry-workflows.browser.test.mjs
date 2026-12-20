import test from 'node:test';
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
const base=process.env.GHN_UI_TEST_URL;
test('Shop Deal, voucher and monthly reward forms consume the configured industry policy',{skip:!base,timeout:45000},async()=>{
 const origin=new URL(base).origin;assert.ok(['localhost','127.0.0.1'].includes(new URL(origin).hostname));
 const browser=await puppeteer.launch({executablePath:'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',headless:true});
 try{
  const page=await browser.newPage();await page.setViewport({width:1440,height:900});page.setDefaultTimeout(10000);
  const errors=[],writes=[];page.on('pageerror',error=>{if(error.message!=='WebSocket closed without opened.')errors.push(error.message);});
  await page.evaluateOnNewDocument(()=>{localStorage.setItem('token','fixture-only');localStorage.setItem('user',JSON.stringify({id:'owner',role:'SHOP_MANAGER'}));});
  await page.setRequestInterception(true);page.on('request',request=>{
   const url=new URL(request.url());const respond=data=>request.respond({contentType:'application/json',body:JSON.stringify({data})});
   if(url.pathname==='/industry-fixture')return request.respond({contentType:'text/html',body:'<div id="root" style="padding:20px"></div><script type="module">import RefreshRuntime from "/@react-refresh";RefreshRuntime.injectIntoGlobalHook(window);window.$RefreshReg$=()=>{};window.$RefreshSig$=()=>type=>type;window.__vite_plugin_react_preamble_installed__=true;</script><script type="module" src="/tests/fixtures/industry-workflows.tsx"></script>'});
   if(url.pathname.startsWith('/api/')){
    if(request.method()!=='GET'){writes.push({path:url.pathname,body:JSON.parse(request.postData()||'{}')});return respond({id:'saved',conversationId:'conversation',status:'PENDING'});}
    if(url.pathname.includes('collaborator-products'))return respond([{id:'product',title:'Thiết bị QA',price:1000000,storeId:'store-qa',storeName:'Điện tử QA',baseRate:4,standardRate:5,maxRate:10,approvalThreshold:7,maxVoucherRate:5,policyVersion:'industry-v1'}]);
    if(url.pathname.endsWith('/commission-policy'))return respond({baseRate:10,maxRate:25,approvalThreshold:16});
    if(url.pathname.endsWith('/entry-policy'))return respond({version:'industry-v1',pricing:{voucherPercent:5,commissionPercent:10,monthlyBonusPercent:2},actual:{baseRate:4,maxRate:10,approvalThreshold:7}});
    if(url.pathname.endsWith('/recommended-baseline'))return respond({maxMonthlyBonusRate:2,sampleMonth:'2026-11',sampleOrders:50,note:'Gợi ý từ dữ liệu thực tế.',suggestions:[{name:'Khởi động',targetRevenue:25000000,maxReward:500000}]});
    if(url.pathname==='/api/monthly-rewards')return respond({stores:[{id:'store-qa',name:'Điện tử QA'}],policies:[],legacyHistory:[]});
    if(url.pathname.includes('coupon'))return respond({items:[],total:0});
    return respond([]);
   }
   if(url.origin!==origin)return request.abort();return request.continue();
  });
  const set=async(selector,value)=>page.$eval(selector,(el,value)=>{Object.getOwnPropertyDescriptor(el.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype,'value').set.call(el,value);el.dispatchEvent(new Event('input',{bubbles:true}));},value);
  const capture=async name=>{if(process.env.PRODUCT_CAPTURE_DIR){fs.mkdirSync(process.env.PRODUCT_CAPTURE_DIR,{recursive:true});await page.screenshot({path:process.env.PRODUCT_CAPTURE_DIR+'/'+name+'.png',fullPage:true});}};
  await page.goto(origin+'/industry-fixture?view=deal',{waitUntil:'networkidle0'});await page.waitForFunction(()=>document.querySelector('#deal-rate')?.max==='10');
  assert.equal(await page.$eval('#deal-rate',el=>el.min),'5.1');
  await set('#deal-rate','8');await page.waitForSelector('.exclusive-deal-admin-note');await capture('industry-deal');
  await page.goto(origin+'/industry-fixture?view=coupon',{waitUntil:'networkidle0'});await page.waitForSelector('#kol-coupon-issue-form');
  assert.ok(await page.evaluate(()=>[...document.querySelectorAll('input[type=number]')].some(el=>el.max==='5')));await capture('industry-voucher');
  await page.goto(origin+'/industry-fixture?view=reward',{waitUntil:'networkidle0'});
  await page.evaluate(()=>[...document.querySelectorAll('button')].find(el=>el.textContent.includes('Tạo thưởng tháng sau')).click());
  await page.waitForFunction(()=>document.body.textContent.includes('Khởi động:'));
  await page.evaluate(()=>[...document.querySelectorAll('button')].find(el=>el.textContent.includes('Khởi động:')).click());
  const inputs=await page.$$eval('form input[pattern="[1-9][0-9]{0,11}"]',els=>els.map(el=>el.value));assert.deepEqual(inputs,['25000000','500000']);
  // Choose the reward field explicitly; each field sits in a separate label.
  await page.$$eval('form input[pattern="[1-9][0-9]{0,11}"]',els=>{const el=els[1];Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,'600000');el.dispatchEvent(new Event('input',{bubbles:true}));});
  await page.waitForFunction(()=>document.body.textContent.includes('đề nghị sẽ chuyển Admin'));await capture('industry-monthly-reward');
  assert.equal(writes.length,0);assert.deepEqual(errors,[]);
 }finally{await browser.close();}
});
