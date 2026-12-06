import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'vite';
import puppeteer from 'puppeteer-core';
const entry=`import React from 'react';import {createRoot} from 'react-dom/client';import {EscrowMovements} from '/src/components/wallet/EscrowMovements.tsx';import api from '/src/services/api.ts';import '/src/index.css';
api.get=async()=>({data:{items:[{id:'base-entry',createdAt:'2026-12-03T05:00:00Z',transactionType:'COMMISSION_PENDING',balanceBucket:'PENDING',amount:'25000',balanceBefore:'30800',balanceAfter:'55800'}],total:1,page:1,limit:10,dealHold:{amount:'15000',status:'PENDING_KPI',isHeld:true},dealMovements:location.search.includes('legacy')?[]:[{id:'deal-entry',createdAt:'2026-12-03T05:00:00Z',kind:'HELD',amount:'15000',balanceBefore:'10000',balanceAfter:'25000'}]}});
createRoot(document.getElementById('root')).render(<main style={{maxWidth:780,margin:'24px auto',padding:16}}><EscrowMovements commissionId="commission"/></main>);`;
test('Deal history shows held balance changes separately and never invents old before/after balances', {timeout:45000}, async()=>{
  const server=await createServer({cacheDir:'node_modules/.vite-qa-escrow-deal',server:{host:'127.0.0.1',port:5205,strictPort:true},plugins:[{name:'escrow-fixture',resolveId(id){if(id==='/qa.tsx')return id;},load(id){if(id==='/qa.tsx')return entry;},configureServer(s){s.middlewares.use(async(req,res,next)=>{if(!req.url?.startsWith('/qa?'))return next();res.setHeader('Content-Type','text/html');res.end(await s.transformIndexHtml('/qa','<meta name="viewport" content="width=device-width,initial-scale=1"><div id="root"></div><script type="module" src="/qa.tsx"></script>'));});}}]});
  await server.listen();let browser;
  try{
    browser=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
    const page=await browser.newPage();const errors=[];page.on('pageerror',e=>{if(!e.message.includes('WebSocket closed without opened'))errors.push(e.message);});
    for(const width of [1100,390]){
      await page.setViewport({width,height:850});await page.goto('http://127.0.0.1:5205/qa?new');
      await page.waitForSelector('[aria-label="Biến động Deal đang giữ"]');
      const text=await page.$eval('[aria-label="Biến động Deal đang giữ"]',e=>e.innerText);
      assert.match(text,/Ghi nhận chênh lệch Deal/);assert.match(text,/\+15\.000/);assert.match(text,/10\.000.*25\.000/);
      assert.match(text,/Chưa khả dụng để rút/);
      assert.ok(await page.$eval('[aria-label="Biến động tiền"]',e=>e.innerText.includes('30.800')&&e.innerText.includes('55.800')));
      assert.ok(await page.$eval('main',e=>e.scrollWidth<=e.clientWidth));
      await page.screenshot({path:'../.dev-runtime/escrow-deal-'+width+'.png'});
    }
    await page.goto('http://127.0.0.1:5205/qa?legacy');await page.waitForSelector('[aria-label="Biến động Deal đang giữ"]');
    assert.match(await page.$eval('[aria-label="Biến động Deal đang giữ"]',e=>e.innerText),/Khoản cũ chưa lưu/);
    assert.equal(await page.$$eval('[aria-label="Biến động Deal đang giữ"] article',e=>e.length),0);
    assert.deepEqual(errors,[]);
  }finally{await browser?.close();await server.close();}
});
