import test from 'node:test';
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { createServer } from 'vite';

test('KOL invitation acceptance, normal chat and live sample lifecycle stay available', {timeout:60000}, async()=>{
  const server=await createServer({server:{host:'127.0.0.1',port:5202,hmr:{clientPort:5202}}});
  await server.listen();
  const browser=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
  const user={id:'11111111-1111-4111-8111-111111111111',fullName:'QA KOL',role:'COLLABORATOR'};
  const store={id:'22222222-2222-4222-8222-222222222222',name:'QA Store',slug:'qa-store'};
  const conversationId='33333333-3333-4333-8333-333333333333';
  const product={id:'44444444-4444-4444-8444-444444444444',storeId:store.id,title:'QA sample product',price:235000,stockQuantity:100,sampleEnabled:true,sampleQuota:20,sampleGrantedCount:0,variants:[]};
  const invitation={id:'55555555-5555-4555-8555-555555555555',storeId:store.id,status:'PENDING',requestedByKol:false,store};
  let sampleRows=[];let failSamples=false;
  const text='Tin nhắn thường\nDòng thứ hai '+ 'https://example.test/'.repeat(12);
  const messages=[{id:'qa-received',conversationId,senderId:'shop-owner',sender:{id:'shop-owner',fullName:store.name,role:'SHOP_MANAGER'},createdAt:'2026-12-01T12:00:00Z',messageText:text,isRead:true},
    {id:'qa-own',conversationId,senderId:user.id,sender:user,createdAt:'2026-12-01T12:01:00Z',messageText:'Tin nhắn của KOL',isRead:true}];
  const conversation={id:conversationId,storeId:store.id,store,collaboratorId:user.id,collaborator:user,messageCount:2,chatMessages:[messages[1]],_count:{chatMessages:0}};
  const errors=[];
  try{
    const page=await browser.newPage();page.on('pageerror',e=>errors.push(e.message));
    await page.setViewport({width:1440,height:950});
    await page.evaluateOnNewDocument(user=>{localStorage.setItem('token','qa-mock-only');localStorage.setItem('user',JSON.stringify(user));localStorage.setItem('scanms_privacy_consent','essential_only');},user);
    await page.setRequestInterception(true);
    page.on('request',req=>{
      const url=new URL(req.url());
      if(url.pathname==='/src/services/chat-socket.service.ts')return req.respond({contentType:'application/javascript',body:'const s={connected:false,on(){return this},off(){return this},emit(){},connect(){return this}};export const getChatSocket=()=>s;export const isChatSocketAuthenticated=()=>false;export const disconnectChatSocket=()=>{};'});
      if(!url.pathname.startsWith('/api/'))return req.continue();
      let data=[];let status=200;
      if(url.pathname==='/api/auth/me')data=user;
      if(url.pathname==='/api/kyc/profile')data={kycStatus:'VERIFIED'};
      if(url.pathname==='/api/sample-requests/my/eligibility')data={canRequest:true};
      if(url.pathname==='/api/store-collaborators/my-invitations')data=[invitation];
      if(url.pathname.endsWith('/accept')&&req.method()==='PATCH'){invitation.status='APPROVED';data=invitation;}
      if(url.pathname==='/api/chat/conversations')data=[conversation];
      if(url.pathname.endsWith('/messages'))data=messages;
      if(url.pathname==='/api/products')data={items:[product],pagination:{total:1,totalPages:1}};
      if(url.pathname==='/api/sample-requests/my'){data=sampleRows;if(failSamples)status=503;}
      if(url.pathname.endsWith('/unread-count'))data={unreadCount:0};
      return req.respond({status,contentType:'application/json',body:JSON.stringify({success:status===200,data})});
    });
    const route='http://127.0.0.1:5202/collaborator/collaboration?shop='+store.id;
    await page.goto(route+'&tab=messages',{waitUntil:'domcontentloaded'});
    await page.waitForSelector('.collaboration-heading-invitation button');
    await page.click('.collaboration-directory-filters [data-filter=INVITATIONS]');
    await page.waitForFunction(()=>document.querySelector('.collaboration-heading-invitation')?.innerText.includes('Chấp nhận lời mời'));
    await page.$$eval('.collaboration-heading-invitation button',buttons=>buttons.find(b=>b.textContent.includes('Chấp nhận')).click());
    await page.waitForSelector('.collaboration-heading-actions[data-cooperation-locked=false]');
    assert.equal(await page.$eval('.collaboration-directory-filters [data-filter=ALL]',e=>e.getAttribute('aria-pressed')),'true');
    assert.ok(await page.$('#shop-item-'+store.id));
    await page.waitForSelector('#chat-message-qa-received .chat-message-bubble');
    assert.equal(await page.$eval('#chat-message-qa-received .chat-message-bubble p',e=>e.textContent),text);
    assert.ok(await page.$('#chat-message-qa-own .chat-message-own'));
    await page.click('#subtab-samples');
    await page.waitForFunction(()=>document.querySelector('.collaboration-tab-scroll')?.innerText.includes('Chưa có đơn xin mẫu'));
    sampleRows=[{id:'qa-sample',productId:product.id,product:{...product,imageUrl:'/assets/product-placeholder.svg'},storeId:store.id,status:'SHIPPED',carrier:'GHN',trackingNumber:'QA123',createdAt:'2026-12-01T12:00:00Z',shippingCharges:[],recipientName:'QA recipient',recipientPhone:'0901234567',shippingAddress:'123 QA street, QA ward, QA district, QA province',contentType:'Video review 60s',socialPlatformSnapshot:'TIKTOK',socialChannelNameSnapshot:'qa.creator',acceptedTermsAt:'2026-12-01T12:00:00Z'}];
    await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
    await page.waitForSelector('.collaboration-sample-card[data-status=shipped]');
    assert.match(await page.$eval('.collaboration-sample-card',e=>e.innerText),/QA123/);
    assert.equal(await page.$eval('#subtab-samples',e=>e.textContent.includes('1')),true);
    sampleRows=[{...sampleRows[0],status:'RECEIVED',receivedAt:'2026-12-01T12:30:00Z',deadlineAt:'2026-12-15T12:30:00Z',events:Array.from({length:20},(_,i)=>({id:'qa-event-'+i,action:'SAMPLE_REQUEST_CREATED',createdAt:new Date(Date.UTC(2026,11,1,12,i)).toISOString()}))}];
    await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
    await page.waitForSelector('.collaboration-sample-card[data-status=received]');
    assert.match(await page.$eval('.collaboration-sample-card',e=>e.innerText),/Nộp.*Video/i);
    await page.click('.collaboration-sample-primary-actions button');
    await page.waitForSelector('.sample-detail-summary');
    assert.ok(await page.$('.sample-detail-product img'));
    const summary=await page.$eval('.sample-detail-summary',e=>e.innerText);
    assert.ok(await page.$eval('.sample-request-history-scroll',e=>e.scrollHeight<=e.clientHeight+1));
    for(const expected of ['QA recipient','0901234567','123 QA street','Video review 60s','@qa.creator','QA123'])assert.ok(summary.includes(expected),expected);
    assert.equal(await page.$eval('.collaboration-sample-details',e=>Math.round(e.getBoundingClientRect().width)),896);
    await page.screenshot({path:'../.dev-runtime/sample-request-details-desktop.png'});
    await page.setViewport({width:390,height:844});
    assert.ok(await page.$eval('.collaboration-sample-details',e=>e.scrollWidth<=e.clientWidth));
    await page.screenshot({path:'../.dev-runtime/sample-request-details-mobile.png'});
    await page.keyboard.press('Escape');
    await page.waitForSelector('.sample-detail-summary',{hidden:true});
    await page.setViewport({width:390,height:844});
    assert.ok(await page.$eval('.collaboration-sample-card',e=>e.scrollWidth<=e.clientWidth));
    failSamples=true;
    await page.reload({waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>[...document.querySelectorAll('[role=alert]')].some(e=>e.textContent.includes('Chưa tải được yêu cầu hàng mẫu')));
    failSamples=false;
    await page.$$eval('[role=alert] button',buttons=>buttons.find(b=>b.textContent.includes('Thử lại'))?.click());
    await page.waitForSelector('.collaboration-sample-card[data-status=received]');
    assert.deepEqual(errors,[]);
  }finally{await browser.close();await server.close();}
});
