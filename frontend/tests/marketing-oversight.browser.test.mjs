import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'vite';
import puppeteer from 'puppeteer-core';

const entry = `
import React from 'react';
import {createRoot} from 'react-dom/client';
import {BrowserRouter} from 'react-router-dom';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {authService} from '@/services/auth.service';
import api from '@/services/api';
import {couponService} from '@/services/coupon.service';
import {sponsorshipService} from '@/services/sponsorship.service';
import Hub from '@/pages/admin/AdminOversightHubPage';
import {referralLinksService} from '@/services/referral-links.service';
import {auditService} from '@/services/audit.service';
import {KolCouponManagement} from '@/components/coupons/KolCouponManagement';
import {SponsoredPlacementsPanel} from '@/components/stores/SponsoredPlacementsPanel';
import '@/index.css';
import '@/pages/admin/admin-oversight-layout.css';
import '@/components/layout/admin-workspace-geometry.css';
authService.getCurrentUser=()=>({id:'qa',role:'SYSTEM_ADMIN'});
const items=[1,2].map(id=>({id:String(id),store:{id:'shop',name:'Sora Skincare & Cosmetics'},
 headline:'Sale '+id,amount:700000,status:'REQUESTED',startsAt:'2026-12-12T03:00:00Z',endsAt:'2026-12-20T03:00:00Z'}));
sponsorshipService.list=async(page,status)=>window.emptySchedule && status==='APPROVED' ? {items:[],total:0,totalPages:0} : ({items:status==='APPROVED'?items.map(item=>({...item,status,startsAt:'2099-12-12T03:00:00Z',endsAt:'2099-12-20T03:00:00Z'})):items,total:2,totalPages:1,counts:[2,0,0,0]});
auditService.getAuditLogs=async({reviewScope})=>reviewScope==='sponsorship' ? {
  items:[{id:'1',action:'SPONSORSHIP_REVIEWED',details:{headline:'Sale tháng 12',storeName:'Sora',decision:'REJECT'},actor:{name:'Lê Thu Trang'},createdAt:'2026-12-07T02:25:00Z'}],
  pagination:{total:1}
} : ({items:Array.from({length:10},(_,i)=>({id:String(i),action:i===2?'COUPON_REJECTED':'COUPON_APPROVED',details:{displayCode:'PUN'+(i+1)},actor:{name:'Lê Thu Trang'},createdAt:'2026-12-07T02:25:00Z'})),pagination:{total:55}});
const reportRows=Array.from({length:168},(_,i)=>({id:String(i+1),shortCode:'link'+(i+1),createdAt:items[0].startsAt,product:{title:'Nồi chiên thông minh Tech Lab 6.5L'},store:{name:'SCANMS Tech Lab'},collaborator:{fullName:'Lê Hoàng Yến Nhi'},status:i===1?'BLOCKED':'ACTIVE',totalClicks:0,totalOrders:0}));
referralLinksService.getAdminLinkReport=async({page})=>{
 window.reportCalls=(window.reportCalls||0)+1;
 if(window.pauseReport) await new Promise(resolve=>window.resumeReport=resolve);
 return reportRows.slice((page-1)*500,page*500);
};
referralLinksService.getAdminReferralLinks=async({page,limit})=>{
 if(location.search.includes('paging')){
   return {data:reportRows.slice((page-1)*limit,page*limit),meta:{total:168,totalPages:Math.ceil(168/limit),channels:[{channel:null,count:168,clicks:0,orders:0}]}};
 }
 window.linkRequests=(window.linkRequests||0)+1;
 if(limit===100 && window.pauseReport) await new Promise(resolve=>window.resumeReport=resolve);
 return ({data:items.map(i=>({...i,shortCode:'link'+i.id,createdAt:i.startsAt,product:{title:'Kem dưỡng da'},collaborator:{fullName:'Pun Hi'},channel:i.id==='1'?'TIKTOK':null,totalClicks:i.id==='1'?27:9156,totalOrders:i.id==='1'?21:4,status:'ACTIVE'})),meta:{total:location.search.includes('legacy')?2:168,totalPages:location.search.includes('legacy')?1:17,totalClicks:9183,totalOrders:25,channels:location.search.includes('legacy')?undefined:[{channel:'TIKTOK',count:40,clicks:27,orders:21},{channel:null,count:128,clicks:9156,orders:4}]}});};
sponsorshipService.pricing=async()=>({});
couponService.getAdminCoupons=async params=>{
 (window.couponCalls ??= []).push(params.limit);
 if(location.search==='?coupons'){
   const rows=Array.from({length:55},(_,i)=>({...items[0],id:String(i),displayCode:'PUN'+(i+1),status:i===0?'PENDING_BLOCK_APPROVAL':'ACTIVE',discountValue:10,discountType:'PERCENTAGE',usageCount:2,budgetUsed:30000}));
   return {data:rows.slice((params.page-1)*params.limit,params.page*params.limit),summary:{active:54,total:55,uses:110,pending:1,stores:[]},meta:{total:55,totalPages:Math.ceil(55/params.limit)}};
 }
 if (location.search === '?invalid') throw Object.assign(new Error('Bad request'), {status:400});
 if ('summary' in params || params.limit === 1) throw Error('Unexpected coupon summary request');
 return ({data:items.map(i=>({...i,status:location.search==='?pending'?'PENDING_BLOCK_APPROVAL':'ACTIVE',displayCode:'PUN'+i.id,
 collaborator:{fullName:'Pun Hi'},pendingPolicy:i.id==='2'?{}:null,discountValue:10,discountType:'PERCENTAGE',
 maximumDiscountAmount:50000,usageCount:2,budgetUsed:30000})),summary:location.search === "?legacy" ? undefined : {active:2,total:2,uses:4,pending:1,stores:[items[0].store]},meta:{total:2,totalPages:1}});};
const originalGet=api.get.bind(api);
api.get=async (url,...args)=>{
 if(url==='/products'){
   window.catalogCalls=(window.catalogCalls||0)+1;
   return {data:[{id:'pan',title:'Nồi chiên thông minh Tech Lab 6.5L',price:1890000,moderationStatus:'APPROVED'}]};
 }
 if(url==='/ai/recommend-kols/pan'){
   window.scans=(window.scans||0)+1;
   return {data:{targetProduct:{productId:'pan'},recommendedKols:[]}};
 }
 if(!url.endsWith('/oversight')) return originalGet(url,...args);
 window.detailCalls=(window.detailCalls||0)+1;
 if(window.pauseDetails) await new Promise(resolve=>window.resumeDetails=resolve);
 return {data:{
 coupon:{...(await couponService.getAdminCoupons({limit:5})).data[0],scopeType:'STORE_WIDE',usageLimitPerCustomer:1,
 ...(location.search==='?pending'?{status:'PENDING_BLOCK_APPROVAL',blockedReason:'Không còn phù hợp',displayCode:'SORA2',collaborator:{fullName:'Lê Hoàng Yến Nhi'}}:{}),store:{name:'Sora Skincare & Cosmetics'},approvedAt:'2026-12-07T02:25:00Z',approver:{fullName:'Lê Thu Trang'},expiresAt:'2026-12-21T02:24:00Z'},
 history:[1,2,3,4,5,6,7,8,9].map(id=>({orderId:id,orderCode:'ĐH-2026-86A20'+id,status:id===1?'REFUNDED':'USED',discountAmount:id===1?0:15000,createdAt:'2026-12-12T03:00:00Z'})),meta:{total:9,totalPages:1}
}}; };
function Fixture(){
 const [actions,setActions]=React.useState(null);
 return <div data-admin-workspace="true"><div id="admin-oversight-hub"><div className="marketing-actions" ref={setActions}/><KolCouponManagement actions={actions} shop={false}/><SponsoredPlacementsPanel admin/></div></div>
}
createRoot(document.querySelector('#root')).render(<BrowserRouter><QueryClientProvider client={new QueryClient()}>
 {location.search.includes("hub")?<div data-admin-workspace="true"><Hub/></div>:<Fixture/>}
</QueryClientProvider></BrowserRouter>);`;

test('admin coupon cards and always visible independent campaign reviews', {skip:!process.env.QA_BROWSER,timeout:90000}, async()=>{
 const server=await createServer({cacheDir:'node_modules/.vite-marketing-test',server:{host:'127.0.0.1',port:5197,strictPort:true,hmr:{clientPort:5197}},plugins:[{
   name:'marketing-fixture',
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
   const selector='.campaign-list article';
   await page.waitForSelector(selector,{timeout:12000});
   await page.waitForSelector('.kol-coupon-card');
   await page.evaluate(()=>window.pauseDetails=true);
   await page.hover('.coupon-detail-action');
   await page.waitForFunction(()=>!!window.resumeDetails);
   await page.click('.kol-coupon-card .kol-coupon-card-actions button');
   await page.waitForSelector('.coupon-inspection-columns',{timeout:1500});
   assert.equal(await page.$('.coupon-inspection-dialog .coupon-close'),null);
   assert.equal(await page.evaluate(()=>window.detailCalls),1);
   await page.evaluate(()=>{window.pauseDetails=false;window.resumeDetails();});
   await page.waitForSelector('.coupon-approval',{timeout:5000});
   for(const width of [1280,390]){
     await page.setViewport({width,height:800});
     assert.equal(await page.$eval('.coupon-oversight-details',el=>el.scrollWidth>el.clientWidth),false);
   }
   await page.setViewport({width:1200,height:760});
   const dialogHeight=()=>page.$eval('.coupon-inspection-dialog',el=>el.offsetHeight);
   const before=await dialogHeight();
   assert.ok(await page.$eval('.coupon-block-action',el=>el.getBoundingClientRect().left-el.closest('[role=dialog]').getBoundingClientRect().left<30));
   assert.ok(await page.$eval('.coupon-view',el=>el.scrollHeight<=el.clientHeight));
   if(process.env.CHANNEL_PREVIEW) await (await page.$('.coupon-inspection-dialog')).screenshot({path:'../.tmp/coupon-overview.png'});
   await page.click('.coupon-views button:last-child');
   await page.waitForSelector('.coupon-uses');
   assert.equal(await dialogHeight(),before);
   if(process.env.CHANNEL_PREVIEW) await (await page.$('.coupon-inspection-dialog')).screenshot({path:'../.tmp/coupon-history.png'});
   await page.click('.coupon-inspection-dialog > header button');
   await page.setViewport({width:1280,height:800});
   await page.click('#marketing-store');
   await page.waitForSelector('#marketing-store-options',{visible:true});
   assert.equal(await page.$eval('#marketing-store-options',el=>el.innerText.split('Tất cả cửa hàng').length-1),1);
   await page.click('#marketing-store-options [role=option]');
   await page.click('#kol-coupon-status-filter');
   await page.waitForSelector('#kol-coupon-status-filter-options',{visible:true});
   const statuses=await page.$$eval('#kol-coupon-status-filter-options [role=option]',els=>els.map(el=>el.innerText.trim()));
   assert.ok(!statuses.includes('Chờ duyệt ngừng mã'));
   assert.ok(statuses.includes('Đã xóa'));
   await page.click('#kol-coupon-status-filter-options [role=option]');
   const placementSize=()=>page.$eval('.placement-dialog',el=>[el.offsetWidth,el.offsetHeight]);
   await page.click('.sponsored-review-detail footer button');
   await page.waitForSelector('.placement-notes');
   const referenceSize=await placementSize();
   assert.deepEqual(referenceSize,[680,570]);
   for(const panel of ['note','payment']){
     assert.deepEqual(await placementSize(),referenceSize);
     assert.ok(await page.$eval('.placement-dialog .modal-scroll-body',el=>el.scrollHeight<=el.clientHeight));
     if(process.env.CHANNEL_PREVIEW) await (await page.$('.placement-dialog')).screenshot({path:'../.tmp/placement-'+panel+'.png'});
     if(panel==='note') await page.click('.placement-actions button');
   }
   await page.setViewport({width:320,height:680});
   assert.equal(await page.$eval('.placement-dialog .modal-scroll-body',el=>el.scrollWidth>el.clientWidth),false);
   await page.keyboard.press('Escape');
   await page.setViewport({width:1200,height:760});
   const toggle='.marketing-actions button:last-child';
   await page.click(toggle);
   assert.equal(await page.$eval(toggle,b=>b.getAttribute('aria-pressed')),'true');
   assert.match(await page.$eval('#kol-coupon-status-filter',el=>el.textContent),/Chờ duyệt ngừng mã/);
   await page.click(toggle);
   assert.equal((await page.$$(selector+' details')).length,0);
   assert.equal(await page.$$eval(selector+' textarea',els=>els.filter(e=>e.offsetHeight).length),2);
   await page.click(selector+' input[value=REJECT]');
   assert.deepEqual(await page.$$eval(selector+' input:checked',els=>els.map(e=>e.value)),['REJECT','APPROVE']);
   for(const width of [1440,1024,768,390,320]){
     await page.setViewport({width,height:900});
     const result=await page.evaluate(()=>{
       const rect=s=>document.querySelector(s).getBoundingClientRect();
       return {width:innerWidth,overflow:document.documentElement.scrollWidth-innerWidth,
         cards:[...document.querySelectorAll('.kol-coupon-card')].map(c=>c.offsetHeight),
         review:rect('.campaign-list article').height,
         aligned:['.sp-banner-preview','.campaign-decision','[aria-label="Sản phẩm quảng bá"]'].map(s=>rect(s).x),
         filters:[rect('.coupon-filter-toolbar').height,rect('.sp-admin-toolbar').height]};
     });

     console.log(result);
     assert.equal(result.overflow,0);
     if(width>=1024){
       assert.ok(result.review<420);
       assert.equal(result.aligned[0],result.aligned[2]);
       assert.ok(result.aligned[1]>result.aligned[0]);
       assert.equal(...result.cards);
       assert.equal(...result.filters);
     }
   }
   await page.setViewport({width:1440,height:850});
   await page.goto(server.resolvedUrls.local[0]+'qa?hub');
   await page.waitForSelector('#admin-referral-links tbody tr');
   for(const [i,label] of ['Hiệu suất kênh','Lịch sử duyệt','Nhật ký xét duyệt'].entries()){
     const tabs=await page.$$('.ops-head [role=tab]');
     await tabs[i].click();
     await page.waitForFunction(label=>document.querySelector('.marketing-actions')?.textContent.includes(label),{},label);
     assert.equal((await page.$$('.marketing-actions button')).length,2);
     await page.waitForSelector('.marketing-actions button:first-child:enabled');
     await page.waitForFunction(()=>[...document.querySelectorAll('.ops-metrics[aria-busy=false]')].some(el=>el.offsetHeight));
     const spacing=await page.evaluate(()=>{
       const panel=[...document.querySelectorAll('.ops-metrics')].find(el=>el.offsetHeight);
       return panel.nextElementSibling.getBoundingClientRect().top-panel.getBoundingClientRect().bottom;
     });
     assert.equal(spacing,12);
     if(process.env.MARKETING_PREVIEW) await page.screenshot({path:'../.tmp/market-tab-'+i+'.png'});
     if(i===0) await page.evaluate(()=>{window.pauseReport=false;window.linkRequests=0;});
     await page.click('.marketing-actions button:first-child');
     if(i===0){
       assert.equal(await page.evaluate(()=>window.linkRequests),0);
       assert.ok(await page.$('.marketing-actions button:last-child:enabled[aria-busy=false]'));
       assert.equal(await page.$('.marketing-actions button:last-child .animate-spin'),null);
       await page.waitForSelector('.channel-report',{timeout:1500});
       await page.keyboard.press('Escape');
       await page.waitForSelector('[role=dialog]',{hidden:true});
       await page.click('.marketing-actions button:first-child');
       await page.waitForSelector('.channel-report',{timeout:1500});
       assert.equal(await page.evaluate(()=>window.linkRequests),0);
     }
     await page.waitForSelector('[role=dialog]',{visible:true});
     if(i===2){
       await page.waitForSelector('.ad-records article');
       assert.deepEqual(await placementSize(),referenceSize);
       assert.match(await page.$eval('[role=dialog]',el=>el.textContent),/Sale tháng 12.*Từ chối quảng bá/);
       await page.keyboard.press('Escape');
       await page.waitForSelector('[role=dialog]',{hidden:true});
       await page.click('.marketing-actions button:last-child');
       await page.waitForSelector('.ad-records article');
       assert.deepEqual(await placementSize(),referenceSize);
       assert.ok(await page.$eval('.ad-records .modal-scroll-body',el=>el.scrollHeight<=el.clientHeight));
       assert.match(await page.$eval('[role=dialog]',el=>el.textContent),/Sắp hiển thị.*10:00/);
       for(const width of [390,1440]){
         await page.setViewport({width,height:850});
         assert.ok(await page.$eval('[role=dialog]',el=>el.scrollWidth<=el.clientWidth));
       }
       await page.keyboard.press('Escape');
       await page.waitForSelector('[role=dialog]',{hidden:true});
       await page.evaluate(()=>{window.emptySchedule=true;});
       await page.click('.marketing-actions button:last-child');
       await page.waitForSelector('.ad-records-empty strong');
       assert.deepEqual(await placementSize(),referenceSize);
     }
     if(i===0){
       assert.equal(await page.$eval('.channel-overview strong',el=>el.textContent),'0,27%');
       assert.equal(await page.$eval('.channel-ring',el=>el.textContent),'84%');
       assert.equal(await page.$eval('.channel-lead p',el=>el.textContent),'21 trên 25 đơn hàng');
       assert.deepEqual(await page.$$eval('.channel-report td strong',els=>els.map(el=>el.textContent)),['77,78%','0,04%']);
       for (const width of [1440,1024,390,320]){
         await page.setViewport({width,height:800});
         if(width>=1024) assert.deepEqual(await page.$eval('.channel-dialog',el=>[el.offsetWidth,el.offsetHeight]),referenceSize);
         assert.equal(await page.$eval('.channel-report',el=>el.scrollWidth>el.clientWidth),false);
         if(process.env.CHANNEL_PREVIEW) await (await page.$('.channel-dialog')).screenshot({path:'../.tmp/channel-'+width+'.png'});
       }
       await page.setViewport({width:1440,height:850});
     }
     await page.keyboard.press('Escape');
     await page.waitForSelector('[role=dialog]',{hidden:true});
     if(i===0){
       await page.click('.marketing-actions button:last-child');
       assert.equal(await page.evaluate(()=>window.linkRequests),0);
       await page.waitForSelector('.marketing-actions button:last-child:enabled');
     }
     for(const width of [1024,390,1440]){
       await page.setViewport({width,height:850});
       assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
     }
   }
   await page.hover('#hub-tab-ai-matching');
   await page.waitForFunction(()=>window.catalogCalls===1);
   await page.click('#hub-tab-ai-matching');
   await page.waitForFunction(()=>window.scans===1);
   await page.waitForSelector('.marketing-actions button:last-child:enabled');
   for(const width of [1440,1024,390]){
     await page.setViewport({width,height:850});
     const dimensions=await page.evaluate(()=>{
       const bar=document.querySelector('.radar-product-toolbar');
       const title=bar.querySelector('label');
       const select=bar.querySelector('[aria-haspopup=listbox]');
       return [getComputedStyle(title).fontSize,select.offsetWidth,bar.scrollWidth-bar.clientWidth];
     });
     assert.equal(dimensions[0],'19px');
     assert.ok(dimensions[1]<=440);
     assert.equal(dimensions[2],0);
   }
   await page.setViewport({width:1440,height:850});
   await page.click('#hub-tab-sponsorship');
   await page.click('#hub-tab-ai-matching');
   await new Promise(resolve=>setTimeout(resolve,400));
   assert.deepEqual(await page.evaluate(()=>[window.scans,window.catalogCalls]),[1,1]);
   await page.click('.marketing-actions button:last-child');
   await page.waitForFunction(()=>window.scans===2);
   await page.goto(server.resolvedUrls.local[0]+'qa?pending');
   await page.setViewport({width:868,height:540});
   await page.waitForSelector('.coupon-detail-action');
   await page.click('.coupon-detail-action');
   await page.waitForSelector('.coupon-reason',{timeout:3000});
   const verifyFit=async()=>assert.deepEqual(await page.$$eval('.coupon-inspection-dialog,.coupon-oversight-details,.coupon-view',els=>els.map(el=>el.scrollHeight-el.clientHeight)),[0,0,0]);
   if(process.env.CHANNEL_PREVIEW) await (await page.$('.coupon-inspection-dialog')).screenshot({path:'../.tmp/coupon-pending.png'});
   await verifyFit();
   await page.click('.coupon-views button:last-child');
   await verifyFit();
   await page.click('.coupon-history-pagination button:last-child');
   assert.equal((await page.$$('.coupon-uses tbody tr')).length,4);
   await verifyFit();
   await page.setViewport({width:1280,height:800});
   assert.deepEqual(await page.$eval('.coupon-inspection-dialog',el=>[el.offsetWidth,el.offsetHeight]),referenceSize);
   await page.goto(server.resolvedUrls.local[0]+'qa?coupons');
   await page.waitForSelector('.kol-coupon-card');
   assert.equal((await page.$$('.kol-coupon-card')).length,10);
   assert.equal(await page.$('.coupon-card-request'),null);
   assert.equal(await page.$('.ops-pager > span'),null);
   await page.click('.ops-pager [aria-label="Trang sau"]');
   await page.waitForFunction(()=>document.querySelector('.kol-coupon-code strong')?.textContent==='PUN11',{timeout:3000});
   await page.click('.marketing-actions button:first-child');
   await page.waitForSelector('.coupon-history tbody tr');
   assert.deepEqual(await page.$eval('.coupon-history',el=>[el.offsetWidth,el.offsetHeight]),referenceSize);
   if(process.env.CHANNEL_PREVIEW) await (await page.$('.coupon-history')).screenshot({path:'../.tmp/coupon-log.png'});
   await page.setViewport({width:390,height:800});
   assert.equal(await page.$eval('.coupon-history .modal-scroll-body',el=>el.scrollWidth>el.clientWidth),false);
   await page.goto(server.resolvedUrls.local[0]+'qa?legacy');
   await page.waitForFunction(()=>document.querySelector('.ops-metrics > div:nth-child(4) strong')?.textContent==='4');
   assert.deepEqual(await page.evaluate(()=>window.couponCalls),[10,100]);
   await page.goto(server.resolvedUrls.local[0]+'qa?invalid');
   await page.waitForSelector('.coupon-filter-toolbar ~ [role=alert]');
   await new Promise(resolve=>setTimeout(resolve,5500));
   assert.deepEqual(await page.evaluate(()=>window.couponCalls),[10]);
   assert.deepEqual(errors,[]);
   await page.goto(server.resolvedUrls.local[0]+'qa?hub&paging');
   await page.setViewport({width:1440,height:850});
   const periodButton='#admin-referral-links .period-button';
   for(const height of [620,850]){
     await page.setViewport({width:1440,height});
     await page.waitForSelector(periodButton);
     await page.click(periodButton);
     await page.waitForSelector('.period-menu:popover-open');
     const fit=await page.$eval(periodButton,button=>{
       const r=button.getBoundingClientRect();
       const menu=document.getElementById(button.getAttribute('popovertarget'));
       const m=menu.getBoundingClientRect();
       return {below:m.top>=r.bottom, aligned:Math.abs(m.width-r.width)<1, fits:m.bottom<=innerHeight && m.height<=236, count:menu.querySelectorAll('button').length};
     });
     assert.deepEqual(fit,{below:true,aligned:true,fits:true,count:7});
     await page.keyboard.press('Escape');
   }
   for(const [index,label,title] of [[0,'Khóa liên kết','Khóa liên kết tiếp thị'],[1,'Mở khóa','Mở khóa liên kết']]){
     const action=(await page.$$('.referral-lock-action'))[index];
     assert.equal(await action.evaluate(el=>el.textContent.trim()),label);
     await action.click();
     await page.waitForSelector('[role=dialog]');
     assert.ok(await page.$eval('[role=dialog]',(el,title)=>el.textContent.includes(title),title));
     if(index===0){
       assert.deepEqual(await page.$eval('.link-lock-dialog',el=>[el.offsetWidth,el.offsetHeight]),referenceSize);
       for(const width of [1440,390,320]){
         await page.setViewport({width,height:800});
         assert.equal(await page.$eval('.link-lock-dialog .modal-scroll-body',el=>el.scrollWidth>el.clientWidth),false);
         if(process.env.CHANNEL_PREVIEW) await (await page.$('.link-lock-dialog')).screenshot({path:'../.tmp/link-lock-'+width+'.png'});
       }
       await page.setViewport({width:1440,height:850});
       assert.ok(await page.$('[form=block-referral-form]:disabled'));
       await page.type('#admin-referral-block-reason','abcde');
       assert.ok(await page.$('[form=block-referral-form]:enabled'));
     }
     await page.keyboard.press('Escape');
     await page.waitForSelector('[role=dialog]',{hidden:true,timeout:2000});
   }
   const pager='#admin-referral-links .ops-pager';
   const codes=()=>page.$$eval('#admin-referral-links tbody tr td:first-child',cells=>cells.map(cell=>cell.innerText.match(/link[0-9]+/)?.[0]));
   await page.waitForSelector(pager);
   assert.equal(await page.$(pager+' > span'),null);
   assert.deepEqual(await codes(),Array.from({length:10},(_,i)=>'link'+(i+1)));
   assert.equal(await page.$eval(pager+' nav span:last-of-type button',el=>el.textContent),'17');
   await page.click(pager+' [aria-label="Trang sau"]');
   await page.waitForFunction(()=>document.querySelector('#admin-referral-links tbody td')?.innerText.includes('link11'));
   assert.deepEqual(await codes(),Array.from({length:10},(_,i)=>'link'+(i+11)));
   await page.evaluate(()=>{
     window.pauseReport=true;
     window.exports=[];
     URL.createObjectURL=blob=>{blob.text().then(text=>window.exports.push(text));return 'blob:qa';};
     HTMLAnchorElement.prototype.click=function(){};
   });
   const exportButton='.marketing-actions button:last-child';
   await page.hover(exportButton);
   await page.waitForFunction(()=>!!window.resumeReport);
   await page.click(exportButton);
   assert.ok(await page.$('.marketing-actions button:first-child:enabled[aria-busy=false]'));
   assert.equal(await page.$('.marketing-actions button .animate-spin'),null);
   await page.evaluate(()=>window.resumeReport());
   await page.waitForFunction(()=>window.exports.length===1);
   await page.click(exportButton);
   await page.waitForFunction(()=>window.exports.length===2);
   assert.equal(await page.evaluate(()=>window.reportCalls),1);
   assert.deepEqual(await page.evaluate(()=>window.exports.map(csv=>csv.split(String.fromCharCode(10)).length)),[169,169]);
   await page.goto(server.resolvedUrls.local[0]+'qa?hub&legacy');
   await page.waitForSelector('#admin-referral-links tbody tr');
   await page.evaluate(()=>{window.pauseReport=false;window.linkRequests=0;});
   await page.click('.marketing-actions button:first-child');
   await page.waitForSelector('.channel-report',{timeout:2000});
   assert.equal(await page.$eval('.channel-overview strong',el=>el.textContent),'0,27%');
   await page.keyboard.press('Escape');
   await page.waitForSelector('[role=dialog]',{hidden:true});
   await page.click('.marketing-actions button:first-child');
   await page.waitForSelector('.channel-report',{timeout:2000});
   assert.equal(await page.evaluate(()=>window.linkRequests),0);
 }finally{await browser?.close();await server.close();}
});
