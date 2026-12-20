import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'vite';
import puppeteer from 'puppeteer-core';
import {mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';

test('exception workspace keeps columns aligned and preserves filters, tab scope and review dialogs', {timeout:45000}, async()=>{
 const entry=`import React from 'react';import {createRoot} from 'react-dom/client';import {QueryClient,QueryClientProvider} from '@tanstack/react-query';import VipExceptionsPage from '/src/pages/admin/VipExceptionsPage.tsx';import {personnelService} from '/src/services/personnel.service.ts';import api from '/src/services/api.ts';import '/src/index.css';import '/src/components/layout/admin-workspace-geometry.css';
 window.writes=0;personnelService.getAdminStores=async()=>[{id:'sora',name:'Sora Skincare & Cosmetics'}];
 const row=(id,rate,status)=>({id,scopeType:'PRODUCT',status,proposedCommissionRate:rate,approvedCommissionRate:status==='APPROVED'?rate:null,targetOrders:30,targetRevenue:0,createdAt:'2026-12-07T09:00:00Z',collaborator:{id:'k'+id,fullName:id==='a'?'Hoàng Thảo Nhi':'Trần Mai Anh'},store:{id:'sora',name:'Sora Skincare & Cosmetics'},product:{id:'p'+id,title:'Serum Vitamin C dưỡng sáng và phục hồi da',imageUrl:'/assets/product-placeholder.svg'}});
 api.get=async(url,config)=>{if(url!=='/affiliate-deals/exceptions')throw Error('Unexpected read');const tab=config.params.tab;const items=tab==='approved'?[row('a',18,'APPROVED'),row('b',22,'APPROVED')]:tab==='pending'?[row('p',20,'PENDING_ADMIN_APPROVAL')]:[];return {data:{items,total:items.length,stats:{approvedCount:2,pendingCount:1,rejectedCount:0,totalTargetOrders:items.length*30,totalTargetRevenue:0,avgRate:items.length?20:0}}};};api.post=api.patch=()=>{window.writes++;throw Error('Unexpected mutation');};
 createRoot(document.getElementById('root')).render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}><div data-admin-workspace="true"><VipExceptionsPage/></div></QueryClientProvider>);`;
 const server=await createServer({cacheDir:'node_modules/.vite-exception-layout',server:{host:'127.0.0.1',port:5226,strictPort:true},plugins:[{name:'exception-fixture',resolveId(id){if(id==='/qa.tsx')return id;},load(id){if(id==='/qa.tsx')return entry;},configureServer(v){v.middlewares.use(async(req,res,next)=>{if(req.url!=='/qa')return next();res.setHeader('Content-Type','text/html');res.end(await v.transformIndexHtml('/qa','<meta name="viewport" content="width=device-width,initial-scale=1"><div id="root" style="max-width:1440px;padding:16px;margin:auto"></div><script type="module" src="/qa.tsx"></script>'));});}}]});
 let browser;
 try{
  await server.listen();browser=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});const page=await browser.newPage();await page.setViewport({width:1440,height:960});await page.goto('http://127.0.0.1:5226/qa');await page.waitForSelector('.exception-table-row');
  assert.equal(await page.$$eval('.exception-summary>div',els=>els.length),2);
  assert.deepEqual(await page.$$eval('#vip-exceptions-workspace > *',els=>els.slice(0,3).map(el=>el.className)),['exception-status-tabs','exception-summary','exception-workspace']);
  assert.equal(await page.$$eval('.exception-summary>div',els=>Math.abs(els[0].getBoundingClientRect().width-els[1].getBoundingClientRect().width)<1),true);
  assert.equal(await page.$eval('.exception-summary',el=>el.textContent.includes('Đã phê duyệt')),false);
  const columns=await page.evaluate(()=>['.exception-table-heading','.exception-table-row'].map(selector=>[...document.querySelector(selector).children].map((el,i)=>{const r=el.getBoundingClientRect();return Math.round(i===5?r.left+r.width/2:r.left);})));assert.deepEqual(columns[0],columns[1]);
  assert.equal(await page.$eval('.exception-status-tabs button',el=>el.getBoundingClientRect().height),44);
  const tabWidths=await page.$$eval('.exception-status-tabs button',buttons=>buttons.map(el=>el.getBoundingClientRect().width));
  assert.ok(Math.max(...tabWidths)-Math.min(...tabWidths)<1,'three tabs have equal widths');
  assert.equal(await page.$eval('input[type="search"]',el=>el.getBoundingClientRect().height),42);
  const output=resolve('../.tmp/vip-exceptions-review');await mkdir(output,{recursive:true});await page.screenshot({path:resolve(output,'desktop.png'),fullPage:true});
  await page.click('.exception-table-row>button');await page.waitForSelector('[role="dialog"]');assert.match(await page.$eval('[role="dialog"]',el=>el.textContent),/Hồ sơ thỏa thuận/);await page.keyboard.press('Escape');
  await page.type('input[type="search"]','Hoang Thao');await page.waitForFunction(()=>document.querySelectorAll('.exception-table-row').length===1);await page.$eval('input[type="search"]',input=>{const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;set.call(input,'');input.dispatchEvent(new Event('input',{bubbles:true}));});await page.waitForFunction(()=>document.querySelectorAll('.exception-table-row').length===2);
  await page.click('#exception-tab-pending');await page.waitForFunction(()=>document.querySelector('.exception-summary').textContent.includes('Tổng KPI chờ thẩm định'));await page.waitForSelector('.exception-table-row');assert.match(await page.$eval('.exception-table-row>button',el=>el.textContent),/Thẩm định/);
  await page.click('.exception-table-row>button');await page.waitForSelector('[role="dialog"]');assert.match(await page.$eval('[role="dialog"]',el=>el.textContent),/Phê duyệt/);await page.keyboard.press('Escape');
  assert.deepEqual(await page.$$eval('.exception-status-tabs button',buttons=>buttons.map(el=>el.getBoundingClientRect().width)),tabWidths,'selection does not resize tabs');
  await page.click('#exception-tab-rejected');await page.waitForFunction(()=>document.querySelector('#exception-results').textContent.includes('Chưa có đề xuất bị từ chối'));assert.doesNotMatch(await page.$eval('.exception-summary',el=>el.textContent),/NaN|Infinity/);
  await page.click('#exception-tab-approved');await page.waitForSelector('.exception-table-row');await page.setViewport({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  assert.equal(await page.$$eval('.exception-status-tabs button',buttons=>buttons.every(button=>{const box=button.getBoundingClientRect(),badge=button.querySelector('.exception-status-count').getBoundingClientRect();return badge.top>=box.top&&badge.bottom<=box.bottom+1;})),true,'status badges must remain inside mobile tab borders');
  await page.screenshot({path:resolve(output,'mobile.png'),fullPage:true});assert.equal(await page.evaluate(()=>window.writes),0);
 }finally{await browser?.close();await server.close();}
});
