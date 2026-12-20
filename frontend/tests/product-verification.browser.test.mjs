import test from 'node:test';import assert from 'node:assert/strict';import puppeteer from 'puppeteer-core';
const base=process.env.GHN_UI_TEST_URL;
test('reviewer compares all fields and records independent conclusions without inventing unread facts',{skip:!base,timeout:30000},async()=>{
 const origin=new URL(base).origin;const browser=await puppeteer.launch({executablePath:'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',headless:true});
 try{const page=await browser.newPage();await page.setViewport({width:1200,height:900});const errors=[];page.on('pageerror',error=>{if(error.message!=='WebSocket closed without opened.')errors.push(error.message);});
 await page.setRequestInterception(true);page.on('request',request=>{const url=new URL(request.url());if(url.pathname==='/verification-fixture')return request.respond({contentType:'text/html',body:'<div id="root"></div><script type="module">import RefreshRuntime from "/@react-refresh";RefreshRuntime.injectIntoGlobalHook(window);window.$RefreshReg$=()=>{};window.$RefreshSig$=()=>type=>type;window.__vite_plugin_react_preamble_installed__=true;</script><script type="module" src="/tests/fixtures/product-verification.tsx"></script>'});if(url.pathname.startsWith('/api/'))return request.respond({contentType:'application/json',body:JSON.stringify({data:[]})});if(url.origin!==origin)return request.abort();request.continue();});
 await page.goto(origin+'/verification-fixture',{waitUntil:'networkidle0'});assert.equal(await page.$$eval('.verification-side-by-side article',els=>els.length),6);
 assert.match(await page.$eval('.verification-side-by-side',el=>el.textContent),/Không đọc được/);
 await page.$$eval('.verification-checklist select',els=>els.forEach(el=>{Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(el,'CONFIRMED');el.dispatchEvent(new Event('change',{bubbles:true}));}));
 // Fill each item separately so controlled state has committed between events.
 for(let i=0;i<6;i++){await page.$$eval('.verification-checklist select',(els,i)=>{els[i].value='CONFIRMED';els[i].dispatchEvent(new Event('change',{bubbles:true}));},i);await page.$$eval('.verification-checklist input',(els,i)=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(els[i],'Đối chiếu nhãn phụ gốc');els[i].dispatchEvent(new Event('input',{bubbles:true}));},i);}
 const checks=await page.$eval('output',el=>JSON.parse(el.dataset.checks));assert.equal(checks.length,6);assert.ok(checks.every(item=>item.result==='CONFIRMED'&&item.note));
 await page.click('.verification-history summary');assert.match(await page.$eval('.verification-history',el=>el.textContent),/Chưa có xác nhận/);
 await page.setViewport({width:390,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.deepEqual(errors,[]);
 }finally{await browser.close();}
});
