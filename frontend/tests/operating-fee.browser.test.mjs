import test from 'node:test';
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';

test('KOL preview and manager revenue identify the deduction as an operating fee', {timeout:60000}, async()=>{
 const origin='http://127.0.0.1:5173';
 const browser=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 try {
  for(const role of ['COLLABORATOR','SYSTEM_MANAGER']){
   const page=await browser.newPage();
   page.on('pageerror', e=>{ if(!e.message.includes('WebSocket')) console.error('PAGE_ERROR',e.message); });
   await page.setViewport({width:1440,height:1000});
   await page.evaluateOnNewDocument(role=>{localStorage.setItem('token','fee-ui-fixture');localStorage.setItem('user',JSON.stringify({id:'fee-test-user',role,fullName:'Fee Test'}));localStorage.setItem('scanms-current-role',role==='COLLABORATOR'?'kol':'manager');},role);
   await page.setRequestInterception(true);
   page.on('request',req=>{
    const u=new URL(req.url());
    if(u.pathname==='/src/services/chat-socket.service.ts')return req.respond({status:200,contentType:'application/javascript',body:'const s={on(){return this},off(){return this},emit(){},connect(){return this}};export const getChatSocket=()=>s;export const isChatSocketAuthenticated=()=>false;export const disconnectChatSocket=()=>{};'});
    if(!u.pathname.startsWith('/api/'))return u.origin===origin?req.continue():req.abort();
    const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization,content-type,x-skip-cache','Access-Control-Allow-Credentials':'true'};
    if(req.method()==='OPTIONS')return req.respond({status:204,headers});
    let data={items:[],requests:[],entries:[],total:0,page:1,limit:10};
    if(u.pathname.endsWith('/auth/me'))data={id:'fee-test-user',role,fullName:'Fee Test'};
    if(u.pathname==='/api/wallets/me')data={availableBalance:'500000',pendingBalance:'0',conditionalDealEscrowBalance:'0',lockedPayoutBalance:'0',canWithdraw:true,minimumWithdrawalAmount:'200000',withdrawalTaxPolicy:{threshold:'0',rate:'0.10',policy:'SYSTEM_OPERATING_FEE_10_PERCENT_V1'},kycStatus:'VERIFIED',bankAccount:{bankName:'Test Bank',maskedAccountNumber:'••••1234',accountName:'FEE TEST'},stores:[{storeId:'38b2b124-12d2-47f8-881f-c3107ee71084',storeName:'Test Shop',availableBalance:'500000',pendingBalance:'0',isActive:true}],unallocatedAvailableBalance:'0',unallocatedPendingBalance:'0'};
    if(u.pathname.endsWith('/pending-work'))data={kol:0,customer:0,escrow:0,monthly:{policies:0,grants:0,total:0,months:[]},checkedAt:'2026-12-03T05:00:00Z'};
    if(u.pathname.endsWith('/stats'))data={pending:{count:1,amount:'200000',taxAmount:'20000',netAmount:'180000'},approved:{count:1,amount:'200000',taxAmount:'20000',netAmount:'180000'},processingCount:0,totalRequests:2};
    if(u.pathname==='/api/admin/payouts')data={total:2,requests:[20000000,200000].map((amount,i)=>({id:'fee-payout-'+i,collaboratorId:'kol-'+i,collaboratorName:'KOL '+i,amount:String(amount),taxAmount:String(amount*.1),netAmount:String(amount*.9),taxContext:{policy:'SYSTEM_OPERATING_FEE_10_PERCENT_V1'},status:'APPROVED',kycStatus:'VERIFIED',bankName:'Test Bank',bankAccountNumber:'123456',bankAccountName:'TEST KOL',createdAt:'2026-12-03T05:00:00Z',processedAt:'2026-12-03T05:30:00Z'}))};
    if(u.pathname.endsWith('/gateway'))data={configured:false};
    return req.respond({status:200,headers,contentType:'application/json',body:JSON.stringify({success:true,data})});
   });
   await page.goto(origin+(role==='COLLABORATOR'?'/collaborator/wallet':'/admin/payouts'),{waitUntil:'networkidle0'});
   console.log('Loaded', role, page.url(), (await page.$eval('body',e=>e.textContent)).slice(0,1800));
   if(role==='COLLABORATOR'){
    await page.waitForSelector('#withdrawal-amount');
    await page.click('#withdrawal-amount');await page.keyboard.down('Control');await page.keyboard.press('A');await page.keyboard.up('Control');await page.type('#withdrawal-amount','200000');
    await page.waitForFunction(()=>document.body.innerText.includes('Phí vận hành hệ thống (10%)'));
    assert.match(await page.$eval('[data-testid="withdrawal-tax-preview"]',e=>e.textContent),/20\.000/);
    const body=await page.$eval('body',e=>e.innerText);assert.match(body,/180\.000/);assert.doesNotMatch(body,/Thuế TNCN/);
   }else{
    await page.waitForFunction(()=>document.body.textContent.includes('Doanh thu phí vận hành'));
    const body=await page.$eval('body',e=>e.innerText);assert.match(body,/20\.000/);assert.doesNotMatch(body,/Thuế TNCN/);
    await page.waitForSelector('.payout-settlement');
    const cards=await page.$$eval('.payout-settlement',els=>els.map(e=>({width:e.getBoundingClientRect().width,height:e.getBoundingClientRect().height,overflow:e.scrollWidth>e.clientWidth,text:e.textContent})));
    assert.equal(cards.length,2);assert.equal(cards[0].width,cards[1].width);assert.equal(cards[0].height,cards[1].height);assert.ok(cards.every(c=>!c.overflow));
   }
   await page.screenshot({path:'../.dev-runtime/operating-fee-'+role+'.png',fullPage:false});
   await page.close();
  }
 }finally{await browser.close();}
});
