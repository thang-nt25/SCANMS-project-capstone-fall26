import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'vite';
import puppeteer from 'puppeteer-core';

const entry = `
import React from 'react';
import {createRoot} from 'react-dom/client';
import {aiFraudService} from '@/services/ai-fraud.service';
import {AuditLogsPage} from '@/pages/admin/AuditLogsPage';
import {auditService} from '@/services/audit.service';
import Page from '@/pages/admin/AiFraudSentinelPage';
import '@/index.css';
import '@/components/layout/admin-workspace-geometry.css';
auditService.getAuditStats=async()=>({totalEvents:1});
auditService.getAuditLogs=async()=>({items:[{id:'afb3b5e2-4ac0-474b-a465-dca1e28cae9a',actor:{name:'Hệ thống tự động',role:'SYSTEM',email:''},
  eventId:'c85a9eb1-d116-4d5e-b5ee-e853995e85c0',ipAddress:'127.0.0.1',details:{outcome:'SUCCESS', input:{event:'page_view',eventId:'7873615a-d62e-4919-a504-ca1522544e33',metadata:{sku:'SP-16108',storeName:'Vela Store'}},method:'POST',route:'/api/public/products/analytics/events',outcome:'SUCCESS',durationMs:58,statusCode:200},action:'HTTP_POST_PublicProductsController_trackAnalytics',severity:'INFO',category:'PRODUCT',createdAt:new Date().toISOString()}],
  pagination:{total:1,totalPages:1}});
aiFraudService.scanTraffic=async()=>({
  totalScannedLinks:168,totalScannedClicks:0,totalIncidents:0,criticalCount:0,suspiciousCount:0,
  lowRiskCount:168,cleanCount:0,potentialSavedAmount:0,scanTimestamp:new Date().toISOString(),
  incidents:Array.from({length:168},(_,i)=>({
    id:String(i),incidentCode:'FRD-2026-BEAUTY',collaboratorName:'Nguyễn An',collaboratorTier:'Đồng',
    collaboratorEmail:'test@example.test',storeName:'Sora Skincare & Cosmetics',productName:'Serum Dưỡng Trắng Mờ Thâm Vitamin C 15%',
    referralLinkCode:'ref_sora',riskScore:15,riskLevel:'LOW_RISK',anomalyTypes:[],totalClicks:0,totalOrders:0,conversionRate:0,
    pendingCommissionAmount:0,aiReasoning:'Chưa khớp các quy tắc đang kiểm tra trong kỳ. Đây không phải xác nhận toàn bộ traffic là tự nhiên.',
    evidences:[{metric:'Traffic Organic',value:'Bình thường',description:'Chưa khớp quy tắc bất thường trong dữ liệu được kiểm tra. IP và bot chỉ phân tích tối đa 100 lượt nhấp gần nhất.'}],
    status:'ACTIVE',detectedAt:new Date().toISOString()
  }))
});
createRoot(document.querySelector('#root')).render(<div data-admin-workspace="true">{location.search.includes("audit")?<AuditLogsPage actions={null}/>:<Page actions={null}/>}</div>);`;

test('traffic alerts keep navigation and a compact detail dialog', {skip:!process.env.QA_BROWSER,timeout:90000}, async()=>{
 const server=await createServer({cacheDir:'node_modules/.vite-alert-test',server:{host:'127.0.0.1',port:5198,strictPort:true,hmr:{clientPort:5198}},plugins:[{
   name:'alert-fixture',
   resolveId(id){if(id==='/qa.tsx')return id;},
   load(id){if(id==='/qa.tsx')return entry;},
   configureServer(s){s.middlewares.use(async(req,res,next)=>{
     if(!req.url.startsWith('/qa?') && req.url!=='/qa')return next();
     res.setHeader('Content-Type','text/html');
     res.end(await s.transformIndexHtml('/qa','<!doctype html><div id="root"></div><script type="module" src="/qa.tsx"></script>'));
   });}
 }]});
 let browser;
 try{
   await server.listen();
   browser=await puppeteer.launch({executablePath:process.env.QA_BROWSER,headless:true,pipe:true,timeout:10000});
   const page=await browser.newPage();
   const errors=[];
   page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
   await page.goto(server.resolvedUrls.local[0]+'qa');
   await page.waitForSelector('.fraud-view',{timeout:10000});
   assert.equal(await page.$('.ops-pager > span'),null);
   await page.click('.ops-pager button[aria-label="Trang sau"]');
   assert.equal(await page.$eval('.ops-pager [aria-current]',el=>el.textContent),'2');
   const sizes=new Map();
   for(const width of [1440,1024,390]){
     await page.setViewport({width,height:768});
     await page.evaluate(()=>window.scrollTo(0,0));
     if(width>=1024) assert.deepEqual(await page.evaluate(()=>['.ops-tools input','table th','tbody tr','.fraud-view'].map(s=>document.querySelector(s).offsetHeight)),[42,46,76,36]);
     if(process.env.ALERT_PREVIEW) await page.screenshot({path:'../.tmp/alert-list-'+width+'.png'});
     await page.click('.fraud-view');
     await page.waitForSelector('.fraud-detail-dialog');
     assert.deepEqual(await page.$$eval('.fraud-actions button',buttons=>buttons.map(b=>getComputedStyle(b).borderRadius)),['0px']);
     assert.equal(await page.$eval('.fraud-actions button',el=>el.textContent.trim()),'Lưu xử lý');
     const bounds=()=>page.$eval('.fraud-detail-dialog',el=>el.getBoundingClientRect().toJSON());
     const initial=await bounds();
     sizes.set(width,[initial.width,initial.height]);
     assert.equal(initial.height,620);
     const info='.fraud-evidence-heading button';
     assert.equal(await page.$eval('#fraud-evidence-info',el=>el.hidden),true);
     await page.click(info);
     assert.deepEqual(await bounds(),initial);
     const explanation=await page.$eval('#fraud-evidence-info',el=>el.innerText);
     assert.match(explanation,/100 lượt nhấp/);
     assert.doesNotMatch(explanation,/Căn cứ đánh giá/);
     if(width>=1024) assert.equal(await page.$eval('.fraud-detail-body',el=>el.scrollHeight-el.clientHeight),0);
     await page.click(info);
     assert.deepEqual(await bounds(),initial);
     await page.$eval('.fraud-detail-body',el=>el.scrollTop=0);
     const layout=await page.evaluate(()=>{
       const dialog=document.querySelector('.fraud-detail-dialog');
       const body=document.querySelector('.fraud-detail-body');
       return [dialog.offsetWidth,dialog.offsetHeight,body.scrollHeight-body.clientHeight,body.scrollWidth-body.clientWidth,document.documentElement.scrollWidth-innerWidth];
     });
     console.log(width,layout);
     if(process.env.ALERT_PREVIEW) await page.screenshot({path:'../.tmp/alert-'+width+'.png'});
     assert.ok(layout[0]<=Math.min(width-24,900) && layout[1]<=736);
     assert.equal(layout[3],0);
     assert.equal(layout[4],0);
     if(width>=1024) assert.equal(layout[2],0);
     await page.keyboard.press('Escape');
     await page.waitForSelector('.fraud-detail-dialog',{hidden:true});
   }
   await page.goto(server.resolvedUrls.local[0]+'qa?audit');
   await page.waitForSelector('.audit-action-name',{timeout:10000});
   await page.click('.audit-action-name');
   await page.waitForSelector('.audit-facts',{visible:true,timeout:5000});
   assert.equal(await page.$('.audit-record summary'),null);
   const content=await page.$eval('.audit-record',el=>el.innerText);
   assert.match(content,/Vela Store/);
   assert.match(content,/Thành công/);
   assert.doesNotMatch(content,/HTTP_|POST|JSON|127\.0|page_view|E28CAE9A|api\//i);
   assert.equal(await page.$eval('.audit-record a',el=>el.getAttribute('href')),'/products/SP-16108');
   await page.setViewport({width:1280,height:768});
   assert.ok(await page.$('.audit-record .modal-footer'));
   assert.equal(await page.$('.audit-record .modal-footer button'),null);
   assert.ok(await page.$('.audit-record [aria-label="Đóng cửa sổ"]'));
   assert.equal(content.split('SP-16108').length,2);
   assert.equal(content.split('Vela Store').length,2);
   const bounds=()=>page.$eval('.audit-record',el=>[el.offsetWidth,el.offsetHeight]);
   for(const [width,size] of sizes){
     await page.setViewport({width,height:768});
     await page.waitForFunction(([w,h])=>{
       const dialog=document.querySelector('.audit-record');
       return dialog.offsetWidth===w && dialog.offsetHeight===h;
     },{timeout:2000},size);
     assert.deepEqual(await bounds(),size);
   }
   await page.setViewport({width:1280,height:768});
   assert.deepEqual(await bounds(),[900,620]);
   assert.equal(await page.$eval('.audit-record .pd-content',el=>el.scrollHeight>el.clientHeight),false);
   if(process.env.ALERT_PREVIEW) await (await page.$('.audit-record')).screenshot({path:'../.tmp/audit-record.png'});
   await page.click('.audit-record .pd-tabs button:last-child');
   await page.waitForFunction(()=>document.querySelector('.audit-record').innerText.includes('Chưa có hoạt động khác'));
   assert.deepEqual(await bounds(),[900,620]);
   await page.click('.audit-record .pd-tabs button:first-child');
   await page.setViewport({width:390,height:768});
   assert.equal(await page.$eval('.audit-record',el=>el.scrollWidth>el.clientWidth),false);
   await page.keyboard.press('Escape');
   assert.equal(await page.$eval('.audit-action-name',el=>el.textContent),'Xem trang sản phẩm');
   for(const width of [1440,1024,390]){
     await page.setViewport({width,height:768});
     const dims=await page.evaluate(()=>['.ops-tools input','table th','tbody tr','td button'].map(s=>document.querySelector(s).offsetHeight));
     assert.equal(await page.evaluate(()=>document.querySelector('.security-list').getBoundingClientRect().top-document.querySelector('.audit-summary-grid').getBoundingClientRect().bottom),12);
     if(process.env.ALERT_PREVIEW) await page.screenshot({path:'../.tmp/audit-list-'+width+'.png'});
     if(width>=1024) assert.deepEqual(dims,[42,46,76,36]);
     assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   }
   assert.deepEqual(errors,[]);
 }finally{await browser?.close();await server.close();}
});
