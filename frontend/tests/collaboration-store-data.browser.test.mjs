import test from 'node:test';
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
const base=process.env.GHN_UI_TEST_URL;
test('store switching restores the right cached products and ignores late responses', {skip:!base,timeout:90000},async()=>{
  const origin=new URL(base).origin;
  assert.ok(['localhost','127.0.0.1'].includes(new URL(base).hostname));
  const browser=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
  const user={id:'11111111-1111-4111-8111-111111111111',role:'COLLABORATOR',fullName:'QA KOL'};
  const shops=['A','B','C'].map((letter,i)=>({id:`44444444-4444-4444-8444-44444444444${i}`,name:`QA Shop ${letter}`,letter}));
  const conversations=shops.map((store,i)=>({id:`22222222-2222-4222-8222-22222222222${i}`,storeId:store.id,store,collaboratorId:user.id,collaborator:user,messageCount:1,_count:{chatMessages:0},chatMessages:[]}));
  const product=store=>({id:`product-${store.letter}`,storeId:store.id,title:`QA Product ${store.letter}`,price:'100000',sku:`SKU-${store.letter}`,stockQuantity:10,variants:[],commissionRate:10});
  let slowC=false,failB=false;const held=[];const calls=[];const errors=[];
  try{
    const page=await browser.newPage();page.setDefaultTimeout(10000);await page.setViewport({width:1440,height:950});
    page.on('pageerror',e=>errors.push(e.message));
    await page.evaluateOnNewDocument(user=>{localStorage.setItem('token','qa-no-server-mutations');localStorage.setItem('user',JSON.stringify(user));},user);
    await page.setRequestInterception(true);
    page.on('request',req=>{
      const url=new URL(req.url());
      if(url.pathname==='/src/services/chat-socket.service.ts')return req.respond({contentType:'application/javascript',body:'const s={connected:false,active:false,on(){return this},off(){return this},emit(){},connect(){return this}};export const getChatSocket=()=>s;export const isChatSocketAuthenticated=()=>false;export const disconnectChatSocket=()=>{};'});
      if(!url.pathname.startsWith('/api/'))return req.continue();
      const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Credentials':'true','Access-Control-Allow-Headers':'authorization,content-type,x-skip-cache','Access-Control-Allow-Methods':'GET,POST,PATCH,OPTIONS'};
      const respond=(data,status=200)=>req.respond({status,headers,contentType:'application/json',body:JSON.stringify({success:status===200,data})});
      if(req.method()==='OPTIONS')return req.respond({status:204,headers});
      let data=[];
      if(url.pathname==='/api/auth/me')data=user;
      if(url.pathname==='/api/chat/conversations')data=conversations;
      if(url.pathname.endsWith('/messages')){
        const conv=conversations.find(c=>url.pathname.includes(c.id));
        data=conv?[{id:`message-${conv.store.letter}`,conversationId:conv.id,senderId:'shop-owner',sender:{id:'shop-owner',fullName:conv.store.name,role:'SHOP_MANAGER'},messageText:`QA message ${conv.store.letter}\nDòng hai: ${'https://example.com/'.repeat(15)}`,createdAt:'2026-12-01T00:00:00Z',isRead:true}]:[];
      }
      if(url.pathname==='/api/stores/marketplace')data=shops;
      if(url.pathname.includes('/stores/public/id/'))data=shops.find(s=>url.pathname.includes(s.id))||shops[0];
      if(url.pathname==='/api/kyc/profile')data={kycStatus:'VERIFIED'};
      if(url.pathname==='/api/products'){
        const store=shops.find(s=>s.id===url.searchParams.get('storeId'));
        data={items:store?[product(store)]:[],pagination:{total:store?1:0}};
        if(url.searchParams.get('limit')==='50'){
          calls.push(store?.letter);
          if(store?.letter==='C'&&slowC){held.push(()=>respond(data));return;}
          if(store?.letter==='B'&&failB)return respond(null,503);
        }
      }
      if(url.pathname==='/api/notifications')data={items:[],total:0};
      if(url.pathname.endsWith('/unread-count'))data={unreadCount:0};
      return respond(data);
    });
    await page.goto(`${origin}/collaborator/collaboration?shop=${shops[0].id}&tab=products`,{waitUntil:'domcontentloaded'});
    const hasProduct=letter=>page.waitForFunction(letter=>document.querySelector('.collaboration-product-library')?.innerText.includes(`QA Product ${letter}`),{},letter);
    const choose=letter=>page.click(`#shop-item-${shops.find(s=>s.letter===letter).id} button[aria-pressed]`);
    await hasProduct('A');await choose('B');await hasProduct('B');await choose('A');await hasProduct('A');
    failB=true;await choose('B');await hasProduct('B');assert.equal(await page.$eval('.collaboration-product-library',el=>el.innerText.includes('QA Product A')),false);
    failB=false;slowC=true;await choose('C');await page.waitForFunction(()=>!document.querySelector('.collaboration-product-library')?.innerText.includes('QA Product B'));
    await page.waitForFunction(()=>document.querySelector('.collaboration-product-library [role=status]'));
    while(!held.length)await new Promise(resolve=>setTimeout(resolve,20));
    await choose('A');await hasProduct('A');slowC=false;await Promise.all(held.splice(0).map(release=>release()));
    await new Promise(resolve=>setTimeout(resolve,200));assert.equal(await page.$eval('.collaboration-product-library',el=>el.innerText.includes('QA Product C')),false);
    await choose('C');await hasProduct('C');
    await page.click('#subtab-messages');await page.waitForFunction(()=>document.querySelector('.chat-message-list')?.innerText.includes('QA message C'));
    await choose('A');await page.waitForFunction(()=>document.querySelector('.chat-message-list')?.innerText.includes('QA message A'));
    assert.equal(await page.$eval('.chat-message-list',el=>el.innerText.includes('QA message C')),false);
    await page.setViewport({width:390,height:844});
    assert.ok(await page.$eval('.chat-message-list',el=>el.scrollWidth<=el.clientWidth));
    assert.ok(await page.$eval('.chat-message-bubble p',el=>getComputedStyle(el).whiteSpace==='pre-wrap'));
    assert.ok(calls.includes('A')&&calls.includes('B')&&calls.includes('C'));assert.deepEqual(errors,[]);
  }finally{await browser.close();}
});
