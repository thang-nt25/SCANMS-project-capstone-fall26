import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';

test('escrow keeps the previous table while refreshing and reports stale data on failure', {skip: !process.env.QA_BROWSER, timeout: 60000}, async () => {
  const entry='/qa-escrow-refresh.tsx';
  const fixture=`import React from 'react';import {createRoot} from 'react-dom/client';
import {EscrowFinanceReport} from '/src/components/wallet/FinanceReports.tsx';
import api from '/src/services/api.ts';import '/src/index.css';
window.qaCalls=0; window.qaResolve=null; window.qaReject=null;
api.get=()=>{window.qaCalls++;return new Promise((resolve,reject)=>{window.qaResolve=resolve;window.qaReject=reject;});};
window.qaComplete=()=>window.qaResolve({data:{items:[],total:0,page:1,limit:10}});
createRoot(document.getElementById('root')).render(<EscrowFinanceReport/>);`;
  const server=await createServer({server:{host:'127.0.0.1',port:5296,strictPort:true},plugins:[{
    name:'escrow-refresh-fixture',resolveId(id){if(id===entry)return id;},load(id){if(id===entry)return fixture;},
    configureServer(vite){vite.middlewares.use(async(req,res,next)=>{if(req.url!=='/qa-escrow-refresh')return next();res.setHeader('Content-Type','text/html');res.end(await vite.transformIndexHtml('/qa-escrow-refresh','<div id="root"></div><script type="module" src="'+entry+'"></script>'));});}
  }]});
  let browser;
  try{
    await server.listen();browser=await puppeteer.launch({executablePath:process.env.QA_BROWSER,headless:true});const page=await browser.newPage();
    await page.goto('http://127.0.0.1:5296/qa-escrow-refresh');
    await page.waitForFunction(()=>window.qaCalls===1);
    assert.match(await page.$eval('.finance-escrow',el=>el.innerText),/Đang tải/);
    await page.evaluate(()=>window.qaComplete());
    await page.waitForFunction(()=>document.querySelector('.finance-escrow').getAttribute('aria-busy')==='false');
    await page.evaluate(()=>{window.dispatchEvent(new Event('focus'));document.dispatchEvent(new Event('visibilitychange'));});
    await new Promise(resolve=>setTimeout(resolve,250));
    assert.equal(await page.evaluate(()=>window.qaCalls),1,'Fresh data should not reload on repeated focus events');
    await page.evaluate(()=>{const realNow=Date.now;Date.now=()=>realNow()+11000;window.dispatchEvent(new Event('focus'));});
    await page.waitForFunction(()=>window.qaCalls===2);
    assert.doesNotMatch(await page.$eval('.finance-escrow',el=>el.innerText),/Đang tải/);
    await page.evaluate(()=>window.qaReject(new Error('offline')));
    await page.waitForSelector('[role="alert"]');
    assert.match(await page.$eval('.finance-escrow',el=>el.innerText),/lần tải thành công gần nhất/);
    assert.doesNotMatch(await page.$eval('.finance-escrow',el=>el.innerText),/Đang tải/);
  }finally{await browser?.close();await server.close();}
});
