import test from 'node:test';
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
const base = process.env.GHN_UI_TEST_URL;
test('Admin edits actual base and tier policies with validation, conflict protection and scheduled history', { skip: !base, timeout: 45000 }, async () => {
  const origin = new URL(base).origin; assert.ok(['localhost','127.0.0.1'].includes(new URL(origin).hostname));
  const browser = await puppeteer.launch({ executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', headless: true });
  try {
    const page = await browser.newPage(); await page.setViewport({ width: 1440, height: 1000 }); await page.emulateTimezone('UTC'); page.setDefaultTimeout(10000);
    const errors=[], writes=[]; page.on('pageerror',err=>{if(err.message!=='WebSocket closed without opened.')errors.push(err.message)});
    await page.evaluateOnNewDocument(()=>localStorage.setItem('token','fixture-only'));
    const current = { baseRate:10,approvalThreshold:16,maxRate:25,tierBonuses:{bronze:0,silver:1,gold:2,diamond:3},version:'default',effectiveAt:null };
    let state={current,version:'default',history:[]};
    await page.setRequestInterception(true);page.on('request',req=>{
      const url=new URL(req.url());
      if(url.pathname==='/commission-fixture')return req.respond({contentType:'text/html',body:'<div id="root" style="padding:24px"></div><script type="module">import RefreshRuntime from "/@react-refresh";RefreshRuntime.injectIntoGlobalHook(window);window.$RefreshReg$=()=>{};window.$RefreshSig$=()=>type=>type;window.__vite_plugin_react_preamble_installed__=true;</script><script type="module" src="/tests/fixtures/commission-policy.tsx"></script>'});
      if(url.pathname.startsWith('/api/')){
        if(req.method()==='PUT'){
          assert.equal(url.pathname,'/api/products/commission-policy');const body=JSON.parse(req.postData());writes.push(body);
          if(body.expectedVersion!==state.version)return req.respond({status:409,contentType:'application/json',body:JSON.stringify({message:'Chính sách vừa được thay đổi. Tải lại trước khi lưu.'})});
          state={...state,version:'saved',history:[{id:'saved',effectiveAt:body.effectiveAt,publishedAt:new Date().toISOString(),reason:body.reason,after:body}]};
          return req.respond({contentType:'application/json',body:JSON.stringify({message:'Saved fixture'})});
        }
        assert.equal(url.pathname,'/api/products/commission-policy/admin');return req.respond({contentType:'application/json',body:JSON.stringify({data:state})});
      }
      if(url.origin!==origin)return req.abort();return req.continue();
    });
    const set=async(selector,value)=>page.$eval(selector,(el,value)=>{Object.getOwnPropertyDescriptor(el instanceof HTMLTextAreaElement?HTMLTextAreaElement.prototype:HTMLInputElement.prototype,'value').set.call(el,value);el.dispatchEvent(new Event('input',{bubbles:true}));},value);
    await page.goto(origin+'/commission-fixture',{waitUntil:'networkidle0'});await page.waitForSelector('#bonus-diamond');
    await page.evaluate(()=>[...document.querySelectorAll('button')].find(e=>e.textContent==='Xem lịch sử').click());
    await page.waitForSelector('.policy-history-placeholder');
    assert.equal(await page.$('.policy-history-list-footer nav'),null);assert.equal(await page.$('[role=dialog]'),null);
    if(process.env.PRODUCT_CAPTURE_DIR){fs.mkdirSync(process.env.PRODUCT_CAPTURE_DIR,{recursive:true});await page.screenshot({path:process.env.PRODUCT_CAPTURE_DIR+'/policy-history-empty.png'});}
    await page.keyboard.press('Escape');await page.waitForSelector('.policy-history-screen',{hidden:true});
    await set('input[aria-label="Thù lao cơ sở"]','12');await set('#bonus-diamond','6');await set('.commission-publish textarea','Điều chỉnh chính sách quý mới');
    await set('input[aria-label="Trần tổng thù lao"]','17');assert.equal(await page.$eval('button[type=submit]',e=>e.disabled),true);assert.equal(writes.length,0);
    await set('input[aria-label="Trần tổng thù lao"]','30');await set('input[aria-label="Ngưỡng Shop tự duyệt Deal"]','20');await set('#bonus-silver','2');await set('#bonus-gold','4');
    assert.equal(await page.$eval('button[type=submit]',e=>e.disabled),false);
    assert.deepEqual(await page.$$eval('.commission-tier-row strong',els=>els.map(e=>e.textContent)),['12%','14%','16%','18%']);
    state={...state,version:'other-admin'};await page.click('button[type=submit]');await page.waitForSelector('[role=alert]');
    assert.equal(await page.$eval('input[aria-label="Thù lao cơ sở"]',e=>e.value),'12');
    await page.click('button[aria-label="Tải lại chính sách"]');
    await page.waitForFunction(()=>document.querySelector('input[aria-label="Thù lao cơ sở"]')?.value==='10');
    await set('input[aria-label="Thù lao cơ sở"]','12');await set('input[aria-label="Trần tổng thù lao"]','30');await set('input[aria-label="Ngưỡng Shop tự duyệt Deal"]','20');await set('#bonus-silver','2');await set('#bonus-gold','4');await set('#bonus-diamond','6');
    assert.equal(await page.$('input[type=datetime-local]'),null);
    assert.equal(await page.$('.commission-settings h2'),null);
    await page.evaluate(()=>[...document.querySelectorAll('.commission-schedule-mode button')].find(e=>e.textContent==='Lên lịch').click());
    await page.click('#commission-effective-date');await page.waitForSelector('.commission-calendar-popover');
    assert.equal(await page.$eval('.commission-calendar-popover',e=>getComputedStyle(e).backgroundColor),'rgb(255, 255, 255)');
    assert.match(await page.$eval('.commission-calendar-popover',e=>e.textContent),/Tháng/);
    assert.doesNotMatch(await page.$eval('.commission-calendar-popover',e=>e.textContent),/December|January|AM|PM/);
    const vnNow=new Date(new Date().toLocaleString('en-US',{timeZone:'Asia/Ho_Chi_Minh',hourCycle:'h23'}));
    const scheduled=new Date(vnNow);scheduled.setDate(scheduled.getDate()+1);
    const pad=n=>String(n).padStart(2,'0');
    if(scheduled.getMonth()!==vnNow.getMonth())await page.click('.commission-calendar-popover button[title="Tháng sau"]');
    await page.click(`.commission-calendar-popover button[aria-label="${pad(scheduled.getDate())}/${pad(scheduled.getMonth()+1)}/${scheduled.getFullYear()}"]`);
    await page.click('.commission-calendar-popover button[aria-label="23 giờ"]');
    await new Promise(resolve=>setTimeout(resolve,100));
    await page.click('.commission-calendar-popover button[aria-label="15 phút"]');
    if(process.env.PRODUCT_CAPTURE_DIR){fs.mkdirSync(process.env.PRODUCT_CAPTURE_DIR,{recursive:true});await page.screenshot({path:process.env.PRODUCT_CAPTURE_DIR+'/commission-calendar.png'});}
    await page.evaluate(()=>[...document.querySelectorAll('.commission-calendar-popover button')].find(e=>e.textContent.trim()==='Xong').click());
    const expectedDate=new Date(`${scheduled.getFullYear()}-${pad(scheduled.getMonth()+1)}-${pad(scheduled.getDate())}T23:15:00+07:00`).toISOString();
    if(process.env.PRODUCT_CAPTURE_DIR){fs.mkdirSync(process.env.PRODUCT_CAPTURE_DIR,{recursive:true});await page.screenshot({path:process.env.PRODUCT_CAPTURE_DIR+'/commission-compact.png',fullPage:true});}
    await page.click('button[type=submit]');await page.waitForSelector('[role=status]');
    assert.equal(writes.length,2);assert.equal(writes[1].expectedVersion,'other-admin');assert.equal(writes[1].baseRate,12);assert.equal(writes[1].tierBonuses.diamond,6);assert.ok(Date.parse(writes[1].effectiveAt)>Date.now());
    assert.equal(writes[1].effectiveAt,expectedDate);
    await page.waitForSelector('[data-sonner-toast][data-type=success]');
    assert.match(await page.$eval('[data-sonner-toast][data-type=success]',el=>el.textContent),/Đã lưu lịch áp dụng chính sách/);
    state={...state,history:[...state.history,...Array.from({length:6},(_,index)=>({...state.history[0],id:'old-'+index,effectiveAt:new Date(Date.now()-(index+1)*86400000).toISOString()}))]};
    await page.click('button[aria-label="Tải lại chính sách"]');
    await page.waitForFunction(()=>document.querySelector('.commission-history-bar strong')?.textContent.includes('7'));
    const pageHeight=await page.evaluate(()=>document.documentElement.scrollHeight);
    await page.evaluate(()=>[...document.querySelectorAll('button')].find(e=>e.textContent==='Xem lịch sử').click());
    await page.waitForSelector('.policy-history-screen');
    assert.equal(await page.$$eval('.policy-history-table tbody tr',els=>els.length),3);
    assert.match(await page.$eval('.policy-history-screen',e=>e.textContent),/Chờ áp dụng/);
    await page.click('.policy-history-screen button[aria-label="Trang sau"]');
    assert.match(await page.$eval('.policy-history-list-footer nav',e=>e.textContent),/2\/3/);
    assert.equal(await page.$$eval('.policy-history-table tbody tr',els=>els.length),3);
    if(process.env.PRODUCT_CAPTURE_DIR)await page.screenshot({path:process.env.PRODUCT_CAPTURE_DIR+'/commission-history.png'});
    await page.keyboard.press('Escape');await page.waitForSelector('.policy-history-screen',{hidden:true});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollHeight),pageHeight);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    if(process.env.PRODUCT_CAPTURE_DIR){fs.mkdirSync(process.env.PRODUCT_CAPTURE_DIR,{recursive:true});await page.screenshot({path:process.env.PRODUCT_CAPTURE_DIR+'/commission-policy.png',fullPage:true});}
    await page.setViewport({width:390,height:844});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
});
