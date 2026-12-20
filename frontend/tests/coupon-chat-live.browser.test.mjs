import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
const entry=`import React from 'react';import{createRoot}from'react-dom/client';import{MemoryRouter}from'react-router-dom';import{CouponProposalCardBubble}from'/src/components/chat/CouponProposalCardBubble.tsx';import'/src/index.css';const card={type:'COUPON_PROPOSAL',couponId:'11111111-1111-4111-8111-111111111111',code:'SORA4',status:'PENDING_APPROVAL',storeName:'Vela Shop'};createRoot(document.getElementById('root')).render(<MemoryRouter><div id="shop"><CouponProposalCardBubble card={card} isShop/></div><div id="kol"><CouponProposalCardBubble card={card} isShop={false}/></div></MemoryRouter>);`;
test('historical coupon cards refresh Shop and KOL approval state without reload', { skip: process.env.RUN_BROWSER_TESTS !== 'true', timeout: 45000 }, async () => {
const {createServer} = await import('../node_modules/vite/dist/node/index.js');
const require=createRequire(import.meta.url), puppeteer=require('../node_modules/puppeteer-core');
const server=await createServer({root:fileURLToPath(new URL('../',import.meta.url)),server:{host:'127.0.0.1',port:5239,strictPort:true},plugins:[{name:'coupon-fixture',resolveId(id){if(id==='/coupon-fixture.tsx')return id;},load(id){if(id==='/coupon-fixture.tsx')return entry;},configureServer(s){s.middlewares.use(async(req,res,next)=>{if(req.url!=='/coupon-fixture')return next();res.setHeader('Content-Type','text/html');res.end(await s.transformIndexHtml('/coupon-fixture','<div id="root"></div><script type="module" src="/coupon-fixture.tsx"></script>'));});}}]});
await server.listen();let browser;try{
 browser=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});const page=await browser.newPage();let status='PENDING_APPROVAL',reads=0;
 await page.evaluateOnNewDocument(()=>{localStorage.setItem('token','fixture-only');window.fixtureDocument='unchanged'});
 await page.setRequestInterception(true);page.on('request',r=>{if(r.url().includes('/chat-status')){reads++;return r.respond({status:200,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'},body:JSON.stringify({data:{status,code:'SORA4',discountValue:10,discountType:'PERCENTAGE'}})});}if(r.url().includes('/api/'))return r.respond({status:200,contentType:'application/json',body:'{"data":{}}'});return r.continue()});
 await page.goto('http://127.0.0.1:5239/coupon-fixture');await page.waitForFunction(()=>document.querySelector('#shop')?.textContent.includes('Thiết lập & gửi duyệt'));
 status='PENDING_ADMIN_APPROVAL';await page.waitForFunction(()=>Array.from(document.querySelectorAll('.coupon-chat-proposal-status')).every(e=>e.textContent==='Chờ Manager'),{timeout:8500});if(await page.$('#shop footer button'))throw Error('Old configure button remains');
 status='ACTIVE';await page.waitForFunction(()=>Array.from(document.querySelectorAll('.coupon-chat-proposal-status')).every(e=>e.textContent==='Đã duyệt'),{timeout:8500});if(await page.$('#kol footer'))throw Error('Old waiting footer remains');
 status='PAUSED';await page.waitForFunction(()=>Array.from(document.querySelectorAll('.coupon-chat-proposal-status')).every(e=>e.textContent==='Tạm ngừng'),{timeout:8500});
 if(await page.evaluate(()=>window.fixtureDocument)!=='unchanged')throw Error('Page reloaded');console.log(JSON.stringify({passed:true,reads,transitions:['Chờ Shop','Chờ Manager','Đã duyệt','Tạm ngừng'],reload:false}));
}finally{await browser?.close();await server.close();}

});
