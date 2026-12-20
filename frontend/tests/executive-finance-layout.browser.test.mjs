import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'vite';
import puppeteer from 'puppeteer-core';
import {mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';

test('executive finance aligns period metrics with balances and retains definitions and month filtering', {timeout:45000}, async()=>{
 const entry=`import React from 'react';import {createRoot} from 'react-dom/client';import {MemoryRouter} from 'react-router-dom';import {ExecutiveFinanceReport} from '/src/components/wallet/FinanceReports.tsx';import api from '/src/services/api.ts';import '/src/index.css';
 window.months=[];api.get=async(url,config)=>{window.months.push(config.params.yearMonth);return {data:{yearMonth:config.params.yearMonth,asOf:'2026-12-12T03:11:18Z',gmv:'3690000',netRevenue:'3390000',affiliateExpense:'514800',affiliateExpenseRatio:'15.19',unrecognizedCommissions:'352200',availableEarnings:'79634804',escrowPending:'2070000',netPaid:'19440000',grossPaid:'21600000',taxWithheld:'2160000',operatingFeeRevenue:'2160000',holdDays:14,ordersCount:12}}};createRoot(document.getElementById('root')).render(<MemoryRouter><ExecutiveFinanceReport/></MemoryRouter>);`;
 const server=await createServer({cacheDir:'node_modules/.vite-executive-layout',server:{host:'127.0.0.1',port:5225,strictPort:true},plugins:[{name:'executive-fixture',resolveId(id){if(id==='/qa.tsx')return id;},load(id){if(id==='/qa.tsx')return entry;},configureServer(v){v.middlewares.use(async(req,res,next)=>{if(req.url!=='/qa')return next();res.setHeader('Content-Type','text/html');res.end(await v.transformIndexHtml('/qa','<meta name="viewport" content="width=device-width,initial-scale=1"><div id="root" style="max-width:1440px;margin:auto;padding:16px"></div><script type="module" src="/qa.tsx"></script>'));});}}]});
 let browser;
 try{
  await server.listen();browser=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});const page=await browser.newPage();await page.setViewport({width:1440,height:1000});await page.goto('http://127.0.0.1:5225/qa');await page.waitForSelector('.finance-report-details');
  const layout=await page.evaluate(()=>{const metrics=[...document.querySelectorAll('.finance-period-grid>.finance-metric,.finance-balances-grid>.finance-metric')].map(el=>{const r=el.getBoundingClientRect();return{top:r.top,height:r.height}});return{metrics,height:document.querySelector('.executive-finance-report').getBoundingClientRect().height,primary:[...document.querySelectorAll('.finance-report-highlights>.finance-metric')].map(el=>el.getBoundingClientRect().height)};});
  assert.ok(layout.height<=550,'desktop report should remain compact: '+layout.height);assert.equal(new Set(layout.primary).size,1);
  assert.equal(await page.evaluate(()=>document.querySelector('.finance-overview').getBoundingClientRect().top-document.querySelector('.executive-report-toolbar').getBoundingClientRect().bottom),16,'toolbar is a separate card with a 16px gap above the data card');
  assert.equal(layout.metrics[0].top,layout.metrics[1].top);assert.equal(layout.metrics[0].top,layout.metrics[4].top);assert.equal(layout.metrics[2].top,layout.metrics[5].top);
  assert.equal(new Set(layout.metrics.map(x=>x.height)).size,1);
  assert.match(await page.$eval('[data-metric="netRevenue"] dd',el=>el.textContent),/3.390.000/);
  assert.match(await page.$eval('[data-metric="availableEarnings"] dd',el=>el.textContent),/79.634.804/);
  await page.click('[aria-label="Xem định nghĩa GMV đơn hoàn tất"]');await page.waitForSelector('[role="dialog"]');await page.keyboard.press('Escape');
  await page.evaluate(()=>[...document.querySelectorAll('.executive-report-footer button')].find(el=>el.textContent==='Cách tính').click());await page.waitForSelector('[role="dialog"]');await page.keyboard.press('Escape');
  const output=resolve('../.tmp/executive-finance-review');await mkdir(output,{recursive:true});await page.screenshot({path:resolve(output,'desktop.png'),fullPage:true});
  await page.click('[aria-label="Chọn kỳ báo cáo"]');await page.waitForSelector('[aria-label^="Các tháng năm"]');await page.evaluate(()=>{const buttons=[...document.querySelectorAll('[aria-label^="Các tháng năm"] button')];buttons.find(el=>!el.querySelector('svg'))?.click();});await page.waitForFunction(()=>window.months.length===2);
  for(const width of [820,390]){await page.setViewport({width,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);}
  await page.screenshot({path:resolve(output,'mobile.png'),fullPage:true});
 }finally{await browser?.close();await server.close();}
});
