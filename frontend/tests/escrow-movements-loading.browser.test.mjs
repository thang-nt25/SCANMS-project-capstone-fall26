import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';

test('detail prefetch shares its request, reopens immediately, and refreshes expired or invalidated money data', {timeout:45000}, async () => {
  const entry = `import React,{useState} from 'react';import {createRoot} from 'react-dom/client';
import {EscrowMovements} from '/src/components/wallet/EscrowMovements.tsx';
import {prefetchEscrowMovements} from '/src/services/escrow-movements.service.ts';
import {apiCache} from '/src/utils/api-cache.utils.ts';import api from '/src/services/api.ts';import '/src/index.css';
window.calls=0;window.invalidate=()=>apiCache.clear();
api.get=()=>{window.calls++;return new Promise((resolve,reject)=>{window.complete=()=>resolve({data:{items:[{id:'entry',amount:'15000',balanceBefore:'0',balanceAfter:'15000',balanceBucket:'PENDING',transactionType:'COMMISSION_PENDING',createdAt:'2026-12-07T00:00:00Z'}],total:1,page:1,limit:10,dealMovements:[]}});window.fail=()=>reject(new Error('offline'));});};
function App(){const [open,setOpen]=useState(false);return <><button id="open" onPointerEnter={()=>prefetchEscrowMovements('commission')} onClick={()=>setOpen(true)}>Open</button><button id="close" onClick={()=>setOpen(false)}>Close</button>{open&&<EscrowMovements commissionId="commission"/>}</>;}createRoot(document.getElementById('root')).render(<App/>);`;
  const server = await createServer({cacheDir:'node_modules/.vite-qa-escrow-loading',server:{host:'127.0.0.1',port:5206,strictPort:true},plugins:[{
    name:'escrow-loading-fixture',resolveId(id){if(id==='/qa.tsx')return id;},load(id){if(id==='/qa.tsx')return entry;},
    configureServer(vite){vite.middlewares.use(async(req,res,next)=>{if(req.url!=='/qa')return next();res.setHeader('Content-Type','text/html');res.end(await vite.transformIndexHtml('/qa','<div id="root"></div><script type="module" src="/qa.tsx"></script>'));});},
  }]});
  let browser;
  try {
    await server.listen();browser=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
    const page=await browser.newPage();await page.goto('http://127.0.0.1:5206/qa');await page.waitForSelector('#open');
    await page.hover('#open');await page.waitForFunction(()=>window.calls===1);await page.click('#open');
    assert.equal(await page.evaluate(()=>window.calls),1,'hover and click share the pending read');
    await page.evaluate(()=>window.complete());await page.waitForSelector('article');
    await page.click('#close');await page.click('#open');
    assert.equal(await page.evaluate(()=>window.calls),1,'reopening a fresh report does not refetch');
    assert.equal(await page.$eval('article',el=>el.innerText.includes('15.000')),true);
    assert.equal(await page.$$eval('[role="status"]',els=>els.length),0);
    await page.click('#close');await page.evaluate(()=>{const now=Date.now;Date.now=()=>now()+11000;});await page.click('#open');
    await page.waitForFunction(()=>window.calls===2);assert.equal(await page.$$eval('article',els=>els.length),0,'expired data must not be shown as fresh');
    await page.evaluate(()=>window.complete());await page.waitForSelector('article');
    await page.click('#close');await page.evaluate(()=>window.invalidate());await page.click('#open');await page.waitForFunction(()=>window.calls===3);
    await page.evaluate(()=>window.fail());await page.waitForSelector('[role="alert"]');
    await page.click('[role="alert"] button');await page.waitForFunction(()=>window.calls===4);await page.evaluate(()=>window.complete());await page.waitForSelector('article');
    await page.click('#close');await page.evaluate(()=>localStorage.setItem('token','another-account'));await page.click('#open');await page.waitForFunction(()=>window.calls===5);
    assert.equal(await page.$$eval('article',els=>els.length),0,'another account cannot see the previous snapshot');
    await page.evaluate(()=>window.complete());await page.waitForSelector('article');
  } finally {await browser?.close();await server.close();}
});
