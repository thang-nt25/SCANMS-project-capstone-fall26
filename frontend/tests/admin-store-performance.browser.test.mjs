import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'vite';
import puppeteer from 'puppeteer-core';

test('store performance shows five rows, expands all stores and collapses without pagination', {timeout:45000}, async()=>{
 const entry=`import React from 'react';import {createRoot} from 'react-dom/client';import {MemoryRouter} from 'react-router-dom';import AdminAnalyticsHubPage from '/src/pages/admin/AdminAnalyticsHubPage.tsx';import {analyticsService} from '/src/services/analytics.service.ts';import api from '/src/services/api.ts';import '/src/index.css';
 analyticsService.getRealtimeOverview=async(params)=>({metrics:{grossRevenue:8000000,totalCommission:1000000,completedOrders:24,totalOrders:30},storesBreakdown:Array.from({length:params.range==='7d'?2:21},(_,i)=>({id:'store-'+i,name:'Cửa hàng trực thuộc '+(i+1),managerName:'Quản lý '+(i+1),revenue:1000000-i*10000,orders:20-i,growth:i===0?'-12.5%':'+10.0%',status:'Hoạt động'})),operationsSummary:{activeStoresCount:21,activeCollaboratorsCount:30,pendingOrdersCount:0,pendingPayoutsCount:0,pendingDisputesCount:0,unassignedStoresCount:0}});
 analyticsService.getTimeSeries=async()=>[];api.get=async()=>({data:[]});createRoot(document.getElementById('root')).render(<MemoryRouter><AdminAnalyticsHubPage/></MemoryRouter>);`;
 const server=await createServer({cacheDir:'node_modules/.vite-store-performance',server:{host:'127.0.0.1',port:5224,strictPort:true},plugins:[{name:'store-fixture',resolveId(id){if(id==='/qa.tsx')return id;},load(id){if(id==='/qa.tsx')return entry;},configureServer(v){v.middlewares.use(async(req,res,next)=>{if(req.url!=='/qa')return next();res.setHeader('Content-Type','text/html');res.end(await v.transformIndexHtml('/qa','<meta name="viewport" content="width=device-width,initial-scale=1"><div id="root" style="max-width:1440px;padding:16px;margin:auto"></div><script type="module" src="/qa.tsx"></script>'));});}}]});
 let browser;
 try{
  await server.listen();browser=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});const page=await browser.newPage();await page.setViewport({width:1440,height:1000});await page.evaluateOnNewDocument(()=>localStorage.setItem('user',JSON.stringify({id:'qa',role:'SYSTEM_ADMIN'})));await page.goto('http://127.0.0.1:5224/qa');await page.waitForSelector('.analytics-store-table tbody tr');
  assert.equal(await page.$$eval('.analytics-store-table tbody tr',els=>els.length),5);
  const height=await page.$eval('.analytics-store-panel',el=>el.getBoundingClientRect().height);
  assert.equal(await page.$eval('.analytics-store-table tbody tr:first-child td:last-child div',el=>getComputedStyle(el).color),'rgb(220, 38, 38)');
  await page.click('.analytics-store-footer button');
  assert.equal(await page.$$eval('.analytics-store-table tbody tr',els=>els.length),21);
  assert.match(await page.$eval('.analytics-store-table tbody',el=>el.textContent),/Cửa hàng trực thuộc 21/);
  assert.equal(await page.$eval('.analytics-store-footer button',el=>el.getAttribute('aria-expanded')),'true');
  await page.click('.analytics-store-footer button');
  assert.equal(await page.$$eval('.analytics-store-table tbody tr',els=>els.length),5);
  assert.ok(Math.abs(height-await page.$eval('.analytics-store-panel',el=>el.getBoundingClientRect().height))<=1,'collapse must restore the compact panel height');
  assert.equal(await page.$('.analytics-store-pagination'),null);
  await page.click('.analytics-store-footer button');
  await page.click('.analytics-report-toolbar button');await page.evaluate(()=>[...document.querySelectorAll('button')].find(el=>el.textContent.trim()==='7 ngày qua').click());await page.waitForFunction(()=>document.querySelectorAll('.analytics-store-table tbody tr').length===2);
  assert.equal(await page.$('.analytics-store-footer'),null,'short lists do not need an expand control');
  await page.setViewport({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 }finally{await browser?.close();await server.close();}
});
