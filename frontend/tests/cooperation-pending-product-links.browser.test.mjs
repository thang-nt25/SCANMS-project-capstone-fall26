import test from 'node:test';
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
const base=process.env.GHN_UI_TEST_URL;
test('pending cooperation automatically provisions standard links and opens the product link without approving partnership',{skip:!base,timeout:45000},async()=>{
const origin=new URL(base).origin;assert.ok(['localhost','127.0.0.1'].includes(new URL(base).hostname));
const browser=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
const user={id:'11111111-1111-4111-8111-111111111111',role:'COLLABORATOR',fullName:'QA KOL'};
const store={id:'44444444-4444-4444-8444-444444444440',name:'QA Pending Shop',defaultCommissionRate:10};
let syncs=0;const mutations=[];
try{const page=await browser.newPage();page.setDefaultTimeout(10000);await page.setViewport({width:1440,height:950});
await page.evaluateOnNewDocument(user=>{localStorage.setItem('token','qa-no-server-mutations');localStorage.setItem('user',JSON.stringify(user));},user);
await page.setRequestInterception(true);page.on('request',req=>{
const url=new URL(req.url());
if(url.pathname==='/src/services/chat-socket.service.ts')return req.respond({contentType:'application/javascript',body:'const s={connected:false,active:false,on(){return this},off(){return this},emit(){},connect(){return this}};export const getChatSocket=()=>s;export const isChatSocketAuthenticated=()=>false;export const disconnectChatSocket=()=>{};'});
if(!url.pathname.startsWith('/api/'))return url.origin===origin?req.continue():req.abort();
let data=[];
if(req.method()!=='GET')mutations.push(url.pathname);
if(url.pathname==='/api/auth/me')data=user;
if(url.pathname==='/api/store-collaborators/my-invitations')data=[{id:'relation',storeId:store.id,status:'PENDING',requestedByKol:true,store}];
if(url.pathname==='/api/stores/marketplace')data=[store];
if(url.pathname.includes('/stores/public/id/'))data=store;
if(url.pathname==='/api/kyc/profile')data={kycStatus:'VERIFIED'};
if(url.pathname==='/api/products')data={items:[{id:'product-1',storeId:store.id,title:'QA Product Pending',price:100000,sku:'SKU-1',stockQuantity:10,variants:[]}],pagination:{total:1}};
if(url.pathname.endsWith('/sync-cooperation')){syncs++;assert.equal(url.searchParams.get('storeId'),store.id);data={created:syncs===1?1:0};}
if(url.pathname==='/api/collaborator/referral-links')data={data:syncs?[{id:'link-1',productId:'product-1',shortCode:'pending1',isActive:true}]:[],meta:{totalPages:1}};
if(url.pathname==='/api/notifications')data={items:[],total:0};
if(url.pathname.endsWith('/unread-count'))data={unreadCount:0};
return req.respond({status:200,contentType:'application/json',body:JSON.stringify({success:true,data})});});
await page.goto(`${origin}/collaborator/collaboration?shop=${store.id}&tab=products`,{waitUntil:'domcontentloaded'});
await page.waitForFunction(()=>document.querySelector('.collaboration-product-library')?.innerText.includes('QA Product Pending'));
await page.waitForFunction(()=>document.querySelector('.collaboration-product-actions'));
await new Promise(r=>setTimeout(r,150));assert.ok(syncs>=1,'auto sync when product tab opens');
await page.$$eval('.collaboration-product-actions button',bs=>bs.find(b=>b.innerText.includes('Lấy link')).click());
await page.waitForFunction(()=>[...document.querySelectorAll('input')].some(e=>e.value.includes('/r/pending1')));
assert.ok(syncs>=2,'link dialog retries idempotent provisioning');
assert.ok(!mutations.some(path=>/store-collaborators.*(accept|approve)|affiliate-deals|sample-requests/.test(path)),JSON.stringify(mutations));
assert.match(await page.$eval('#shop-item-'+store.id,e=>e.innerText),/chờ Shop/i);
}finally{await browser.close();}
});

