import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'vite';
import puppeteer from 'puppeteer-core';

test('escrow has a bounded light store menu and ten rows per page without a range counter', {timeout:45000}, async()=>{
  const entry=`import React from 'react';import {createRoot} from 'react-dom/client';import {EscrowFinanceReport} from '/src/components/wallet/FinanceReports.tsx';import api from '/src/services/api.ts';import {apiCache} from '/src/utils/api-cache.utils.ts';import '/src/index.css';
window.calls=[];const rows=Array.from({length:15},(_,i)=>({id:'commission-'+i,status:'PENDING',commissionAmount:'15000',baseCommissionAmount:'15000',pendingStandardAmount:'15000',pendingDealAmount:'0',dealBonusAmount:'0',dealBonusStatus:'NONE',availableAt:'2026-12-21T00:00:00Z',order:{id:'order-'+i,externalOrderSn:'ORDER-'+i,status:'DELIVERED',createdAt:'2026-12-01T00:00:00Z',store:{name:'Aura Activewear & Apparel'},orderItems:[],holdReasons:[]}}));
api.get=async(url,config)=>{if(url.includes('/movements'))return {data:{items:[],total:0,page:1,limit:10,dealMovements:[]}};window.calls.push(config.params);const page=config.params.page;return {data:{items:rows.slice((page-1)*10,page*10),total:15,page,limit:10,summary:{pendingStandardAmount:'225000',pendingDealAmount:'0',waitingCount:15,reviewCount:0,stores:[{id:'aura',name:'Aura Activewear & Apparel'}]}}};};
const root=createRoot(document.getElementById('root'));window.show=()=>root.render(<div id="admin-finance-payouts-page" style={{padding:24}}><EscrowFinanceReport/></div>);window.hide=()=>root.render(null);window.invalidate=()=>apiCache.clear();window.show();`;
  const server=await createServer({cacheDir:'node_modules/.vite-qa-escrow-pagination',server:{host:'127.0.0.1',port:5207,strictPort:true},plugins:[{name:'escrow-pagination-fixture',resolveId(id){if(id==='/qa.tsx')return id;},load(id){if(id==='/qa.tsx')return entry;},configureServer(vite){vite.middlewares.use(async(req,res,next)=>{if(req.url!=='/qa')return next();res.setHeader('Content-Type','text/html');res.end(await vite.transformIndexHtml('/qa','<meta name="viewport" content="width=device-width,initial-scale=1"><div id="root"></div><script type="module" src="/qa.tsx"></script>'));});}}]});
  let browser;
  try{
    await server.listen();browser=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});const page=await browser.newPage();await page.setViewport({width:1600,height:1000});await page.goto('http://127.0.0.1:5207/qa');await page.waitForSelector('.escrow-reconciliation-table tbody tr');
    assert.equal(await page.$$eval('.escrow-reconciliation-table tbody tr',els=>els.length),10);
    assert.doesNotMatch(await page.$eval('.escrow-pagination',el=>el.innerText),/khoản|\/\s*15/);
    await page.click('.escrow-view-button');await page.waitForSelector('.escrow-detail-dialog');
    const compact=await page.$eval('.escrow-detail-dialog',el=>{const r=el.getBoundingClientRect();return {width:r.width,height:r.height};});assert.equal(compact.width,780);assert.ok(compact.height<700);
    await page.click('#escrow-tab-order');assert.deepEqual(await page.$eval('.escrow-detail-dialog',el=>{const r=el.getBoundingClientRect();return {width:r.width,height:r.height};}),compact);await page.keyboard.press('Escape');
    await page.click('[aria-label="Lọc cửa hàng"]');await page.waitForSelector('.escrow-store-menu');
    const menu=await page.$eval('.escrow-store-menu',el=>{const r=el.getBoundingClientRect(),t=document.querySelector('.escrow-store-filter').getBoundingClientRect();return {width:r.width,triggerWidth:t.width,left:r.left,right:r.right,bg:getComputedStyle(el).backgroundColor};});
    assert.ok(Math.abs(menu.width-menu.triggerWidth)<=2,JSON.stringify(menu));assert.equal(menu.bg,'rgb(255, 255, 255)');assert.ok(menu.left>=0&&menu.right<=1600);
    const selected=await page.$eval('.escrow-store-menu [aria-selected=true]',el=>getComputedStyle(el).backgroundColor);assert.equal(selected,'rgb(251, 245, 235)');
    await page.click('.escrow-store-menu [role=option]:last-child');await page.waitForFunction(()=>window.calls.at(-1)?.storeId==='aura');
    assert.equal(await page.$eval('[aria-label="Lọc cửa hàng"]',el=>el.innerText),'Aura Activewear & Apparel');
    await page.click('.escrow-pagination button:last-child');await page.waitForFunction(()=>document.querySelectorAll('.escrow-reconciliation-table tbody tr').length===5);
    assert.match(await page.$eval('.escrow-reconciliation-table tbody tr',el=>el.innerText),/ORDER-10/);assert.equal(await page.$eval('.escrow-pagination button:last-child',el=>el.disabled),true);
    await page.setViewport({width:390,height:844});await page.click('[aria-label="Lọc cửa hàng"]');await page.waitForSelector('.escrow-store-menu');
    assert.equal(await page.$eval('.escrow-store-menu',el=>{const r=el.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth;}),true);
    await page.keyboard.press('Escape');assert.equal(await page.$$eval('.escrow-store-menu',els=>els.length),0);
    const count=await page.evaluate(()=>window.calls.length);
    await page.evaluate(()=>window.hide());await page.waitForFunction(()=>!document.querySelector('.escrow-workspace'));
    await page.evaluate(()=>window.show());await page.waitForSelector('.escrow-reconciliation-table tbody tr');
    assert.equal(await page.evaluate(()=>window.calls.length),count,'A fresh first-page snapshot survives leaving and returning');
    assert.equal(await page.$$eval('.escrow-reconciliation-table tbody tr',els=>els.length),10);
    await page.click('.escrow-store-select');await page.waitForSelector('.escrow-store-menu');assert.equal(await page.$$eval('.escrow-store-menu [role=option]',els=>els.length),2,'Snapshot also restores store options');await page.keyboard.press('Escape');
    await page.evaluate(()=>window.hide());await page.waitForFunction(()=>!document.querySelector('.escrow-workspace'));await page.evaluate(()=>{window.invalidate();window.show();});await page.waitForFunction(expected=>window.calls.length===expected,{},count+1);

  }finally{await browser?.close();await server.close();}
});
