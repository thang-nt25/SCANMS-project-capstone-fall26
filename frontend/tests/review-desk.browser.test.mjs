import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'vite';
import puppeteer from 'puppeteer-core';
import {mkdir} from 'node:fs/promises';

test('review tabs, timeline, independent filters and CSV exports',{timeout:60000},async()=>{
 const entry=`
 import React from 'react';
 import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
 import {createRoot} from 'react-dom/client';
 import {MemoryRouter} from 'react-router-dom';
 import Page from '/src/pages/admin/CustomerReviewModerationPage.tsx';
 import api from '/src/services/api.ts';
 import '/src/index.css';
 const reviews=Array.from({length:102},(_,i)=>({id:String(i),customerName:'Khách '+i,createdAt:'2026-12-01T05:00:00Z',rating:5,status:i?'APPROVED':'HIDDEN',comment:'Đánh giá '+i,product:{id:String(i),title:'Kem dưỡng '+i}}));
 let latest;
 api.post=async(url,body)=>{
   if(!url.endsWith('/resolve')||body.decision!=='HIDE') throw Error('unexpected decision');
   latest={id:'new',action:'PRODUCT_REVIEW_REPORT_RESOLVED',createdAt:new Date().toISOString(),review:reviews[1],productTitle:reviews[1].product.title,...body};
   return {data:{message:'OK'}};
 };
 api.get=async(url,config)=>{
   if(!url.endsWith('/history'))return {data:config.params.page===1?reviews.slice(0,100):reviews.slice(100)};
   const first=config.params.page===1;
   return {data:{items:[...(first&&latest?[latest]:[]),...reviews.slice(first?0:6,first?6:12).map(r=>({id:r.id,action:r.id==='0'?'PRODUCT_REVIEW_HIDDEN':'PRODUCT_REVIEW_APPROVED',createdAt:r.createdAt,review:r,productId:r.id,productTitle:r.product.title,actorName:'Lê Thu Trang',reason:'Lý do '+r.id}))],hasMore:first}};
 };
 HTMLAnchorElement.prototype.click=async function(){window.csv=await (await fetch(this.href)).text()};
 createRoot(document.getElementById('root')).render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{staleTime:180000}}})}><MemoryRouter><Page/></MemoryRouter></QueryClientProvider>);
 `;
  const server=await createServer({cacheDir:'node_modules/.vite-reviews-desk',server:{hmr:false,host:'127.0.0.1',port:5243,strictPort:true},plugins:[{name:'reviews-fixture',resolveId(id){if(id==='/qa.tsx')return id;},load(id){if(id==='/qa.tsx')return entry;},configureServer(v){v.middlewares.use(async(req,res,next)=>{if(req.url?.split('?')[0]!=='/qa')return next();res.setHeader('Content-Type','text/html');res.end(await v.transformIndexHtml('/qa','<meta name="viewport" content="width=device-width,initial-scale=1"><div id="root" style="max-width:1440px;margin:auto;padding:16px"></div><script type="module" src="/qa.tsx"></script>'));});}}]});
 let browser;
 try {
 await server.listen();
 browser=await puppeteer.launch({executablePath:process.env.QA_BROWSER||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 const page=await browser.newPage();
 page.on('pageerror',err=>console.error(err));
 await page.setViewport({width:1440,height:900});
 await page.goto(server.resolvedUrls.local[0]+'qa');
 await page.waitForSelector('.ops-review-row button',{timeout:12000});
 await mkdir('../.tmp',{recursive:true});
 await page.screenshot({path:'../.tmp/review-list.png'});
 const height=()=>page.$eval('.ops-review-list',el=>el.offsetHeight);
 const before=await height();
 await (await page.$$('.ops-review-row button'))[1].click();
 await page.waitForSelector('.admin-review-detail',{visible:true,timeout:2500});
 assert.equal(await height(),before);
 await new Promise(resolve=>setTimeout(resolve,250));
 await (await page.$('.admin-review-detail')).screenshot({path:'../.tmp/review-detail.png'});
 await page.click('.admin-review-detail .review-actions button:last-child');
 await page.waitForSelector('.product-review-action-dialog:not(.admin-review-detail)',{timeout:2500});
 await page.keyboard.press('Escape');
 await page.waitForSelector('.product-review-action-dialog:not(.admin-review-detail)',{hidden:true,timeout:2500});
 assert.ok(await page.$('.admin-review-detail'));
 await page.keyboard.press('Escape');
 await page.waitForSelector('.admin-review-detail',{hidden:true,timeout:2500});

 const csv=async text=>{
   await page.evaluate(()=>window.csv=null);
   await page.click('.review-export');
   await page.waitForFunction(()=>window.csv,{timeout:2500});
   assert.ok((await page.evaluate(()=>window.csv)).includes(text));
 };
 await csv('Đánh giá 101');
 await page.click('.ops-head [role=tab]:last-child');
 await page.waitForSelector('.rd-line button',{timeout:4000});
 await page.click('.rd-line button[aria-pressed=false]');
 assert.match(await page.$eval('.rd-detail',el=>el.textContent),/Lý do 1/);
 await page.screenshot({path:'../.tmp/review-history.png'});
 await csv('Lý do 11');
 await page.type('.rd-tools input','Kem dưỡng 8');
 await csv('Lý do 8');
 assert.ok(!(await page.evaluate(()=>window.csv)).includes('Lý do 11'));
 await page.click('.rd-actions .period-button');
 await page.click('.period-menu button');
 await page.waitForSelector('.rd-empty',{timeout:2000});
 await page.click('.ops-head [role=tab]:first-child');
 assert.match(await page.$eval('.period-button',el=>el.textContent),/Tất cả thời gian/);
 await page.click('.ops-head [role=tab]:last-child');
 await page.click('.ops-head [role=tab]:first-child');
 await (await page.$$('.ops-review-row button'))[1].click();
 await page.click('.admin-review-detail .review-actions button:last-child');
 await page.type('.review-action-form textarea','Nội dung vừa xử lý');
 await page.click('.review-action-form button[type=submit]');
 await page.waitForSelector('.admin-review-detail',{hidden:true,timeout:3000});
 await page.click('.ops-head [role=tab]:last-child');
 await page.waitForFunction(()=>document.querySelector('.rd-detail')?.textContent.includes('Nội dung vừa xử lý'),{timeout:3000});
 await page.setViewport({width:390,height:844});
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await page.click('.ops-head [role=tab]:first-child');
 await page.waitForSelector('.ops-review-row button',{visible:true,timeout:3000});
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 } finally {await browser?.close();await server.close()}
});
