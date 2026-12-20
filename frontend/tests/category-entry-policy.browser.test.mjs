import fs from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
const base=process.env.GHN_UI_TEST_URL;
test('Admin previews suggested category values without saving, then saves with version protection',{skip:!base,timeout:45000},async()=>{
 const origin=new URL(base).origin;assert.ok(['localhost','127.0.0.1'].includes(new URL(origin).hostname));
 const browser=await puppeteer.launch({executablePath:'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',headless:true});
 try{
  const page=await browser.newPage();await page.setViewport({width:1440,height:1000});page.setDefaultTimeout(10000);
  const writes=[],errors=[],consoleErrors=[];page.on('console',message=>{if(message.type()==='error'&&/NaN|non-finite/i.test(message.text()))consoleErrors.push(message.text());});page.on('pageerror',error=>{if(error.message!=='WebSocket closed without opened.')errors.push(error.message);});
  const values={baseRate:12,shopApprovalMaxRate:18,adminCeilingRate:25,maxVoucherRate:10,maxMonthlyBonusRate:5,tierMultipliers:{bronze:1,silver:1.08,gold:1.16,diamond:1.25}};
  const rows=[{code:'COSMETICS',name:'Mỹ phẩm',current:null,suggested:{...values,code:'COSMETICS',name:'Mỹ phẩm'}},{code:'ELECTRONICS',name:'Điện tử',current:null,suggested:{...values,baseRate:4,shopApprovalMaxRate:7,adminCeilingRate:10,maxVoucherRate:5,maxMonthlyBonusRate:2}}];
  await page.setRequestInterception(true);page.on('request',request=>{
   const url=new URL(request.url());
   if(url.pathname==='/category-entry-fixture')return request.respond({contentType:'text/html',body:'<div id="root" style="padding:24px"></div><script type="module">import RefreshRuntime from "/@react-refresh";RefreshRuntime.injectIntoGlobalHook(window);window.$RefreshReg$=()=>{};window.$RefreshSig$=()=>type=>type;window.__vite_plugin_react_preamble_installed__=true;</script><script type="module" src="/tests/fixtures/category-entry-policy.tsx"></script>'});
   if(url.pathname.startsWith('/api/')){
    assert.ok(url.pathname.startsWith('/api/products/category-entry-policies'));
    if(url.pathname.endsWith('/history')){
     const category=url.pathname.split('/').at(-2),p=Number(url.searchParams.get('page')||1),v=rows.find(row=>row.code===category)?.current??values;
     const count=category==='COSMETICS'?12:0;
     return request.respond({contentType:'application/json',body:JSON.stringify({data:{total:count,page:p,pageSize:10,rows:Array.from({length:count?Math.min(10,count-(p-1)*10):0},(_,i)=>({id:'history-'+p+'-'+i,publishedAt:'2026-12-10T06:00:00Z',reason:'Điều chỉnh ngân sách mỹ phẩm',actorName:'Nguyễn Văn An',after:v,before:{...v,baseRate:8},isCurrent:p===1&&i===0}))}})});
    }
    if(request.method()==='PUT'){
     const body=JSON.parse(request.postData()),row=rows.find(row=>url.pathname.endsWith(row.code));
     const allowed=['baseRate','shopApprovalMaxRate','adminCeilingRate','maxVoucherRate','maxMonthlyBonusRate','tierMultipliers','expectedVersion','reason'];
     const unknown=Object.keys(body).filter(key=>!allowed.includes(key));
     if(unknown.length)return request.respond({status:400,contentType:'application/json',body:JSON.stringify({message:unknown.map(key=>`property ${key} should not exist`)})});
     writes.push(body);
     if(body.expectedVersion!==(row.current?.version??'unconfigured'))return request.respond({status:409,contentType:'application/json',body:JSON.stringify({message:'Khung ngành vừa thay đổi. Tải lại trước khi lưu.'})});
     row.current={...body,version:'saved-'+row.code,updatedAt:'2026-12-10T06:00:00Z'};
    }
    return request.respond({contentType:'application/json',body:JSON.stringify({data:request.method()==='GET'?rows:{message:'Saved fixture'}})});
   }
   if(url.origin!==origin)return request.abort();return request.continue();
  });
  const click=async text=>page.evaluate(text=>{const button=[...document.querySelectorAll('button')].find(el=>el.textContent.trim()===text);if(!button)throw Error('Missing '+text);button.click();},text);
  const set=async(selector,value)=>page.$eval(selector,(el,value)=>{Object.getOwnPropertyDescriptor(el.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype,'value').set.call(el,value);el.dispatchEvent(new Event('input',{bubbles:true}));},value);
  await page.goto(origin+'/category-entry-fixture',{waitUntil:'networkidle0'});await page.waitForSelector('.category-entry-selector button');
  assert.equal(await page.$$('.category-entry-fields input').then(rows=>rows.length),9);assert.equal(writes.length,0);
  await page.waitForSelector('.category-entry-fields input');
  assert.equal(await page.$eval('.category-entry-fields input',el=>el.value),'12');
  assert.equal(await page.$eval('button[type=submit]',el=>el.disabled),true);
  await set('#category-rate-silver','12.3');
  assert.equal(await page.$eval('#category-rate-silver',el=>el.value),'12.3');
  await set('.category-entry-settings textarea','Đối chiếu ngân sách và biên lợi nhuận ngành.');await page.click('button[type=submit]');
  await page.waitForSelector('.category-entry-context.is-published');
  await page.waitForSelector('[data-sonner-toast][data-type=success]');
  assert.match(await page.$eval('[data-sonner-toast][data-type=success]',el=>el.textContent),/Đã lưu chính sách ngành/);
  assert.equal(await page.$eval('.category-policy-updated time',el=>el.getAttribute('datetime')),'2026-12-10T06:00:00Z');
  if(process.env.PRODUCT_CAPTURE_DIR){fs.mkdirSync(process.env.PRODUCT_CAPTURE_DIR,{recursive:true});await page.screenshot({path:process.env.PRODUCT_CAPTURE_DIR+'/published-policy-desktop.png'});}
  await page.click('.category-policy-version summary');
  assert.equal(await page.$eval('.category-policy-saved-reason',el=>el.textContent),'Đối chiếu ngân sách và biên lợi nhuận ngành.');
  assert.doesNotMatch(await page.$eval('.category-policy-version-content',el=>el.textContent),/saved-COSMETICS|Mã phiên bản/);
  assert.match(await page.$eval('.category-policy-version-content',el=>el.textContent),/Chính sách đã lưu và có hiệu lực/);
  await page.setViewport({width:390,height:844});
  assert.ok(await page.$eval('.category-policy-version-content',el=>{const r=el.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth;}));
  if(process.env.PRODUCT_CAPTURE_DIR)await page.screenshot({path:process.env.PRODUCT_CAPTURE_DIR+'/published-policy-mobile.png'});
  await page.click('.category-policy-version summary');
  await page.setViewport({width:1440,height:1000});
  assert.equal(writes[0].expectedVersion,'unconfigured');assert.equal(writes[0].baseRate,12);assert.equal(writes[0].tierMultipliers.silver,1.025);
  // Editing a saved policy must not send its version/update metadata back as editable values.
  const rateFields='.category-entry-rates .category-entry-fields input';
  await page.$$eval(rateFields,els=>{const el=els[0];Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,'');el.dispatchEvent(new Event('input',{bubbles:true}));});
  assert.equal(await page.$eval('#category-rate-silver',el=>el.hasAttribute('min')),false);
  assert.equal(await page.$eval('#category-rate-silver',el=>el.hasAttribute('max')),false);
  assert.equal(await page.$eval('button[type=submit]',el=>el.disabled),true);
  await page.$$eval(rateFields,els=>{const el=els[0];Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,'9');el.dispatchEvent(new Event('input',{bubbles:true}));});
  await page.$$eval(rateFields,els=>{const el=els[2];Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,'');el.dispatchEvent(new Event('input',{bubbles:true}));});
  assert.equal(await page.$eval('#category-rate-silver',el=>el.hasAttribute('max')),false);
  for(const [index,value] of [[1,'17'],[2,'25'],[3,'9'],[4,'4']])await page.$$eval(rateFields,(els,{index,value})=>{const el=els[index];Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,value);el.dispatchEvent(new Event('input',{bubbles:true}));},{index,value});
  for(const [key,value] of [['bronze','9'],['silver','10'],['gold','11'],['diamond','12']])await set('#category-rate-'+key,value);
  await set('.category-entry-settings textarea','Điều chỉnh thông tin chính sách ngành.');await page.click('button[type=submit]');
  await page.waitForFunction(()=>document.querySelector('.category-entry-settings [role=status]')?.textContent.includes('Đã lưu'));
  assert.equal(writes.length,2);assert.equal(writes[1].expectedVersion,'saved-COSMETICS');assert.equal(writes[1].baseRate,9);
  assert.deepEqual(Object.keys(writes[1]).sort(),['baseRate','shopApprovalMaxRate','adminCeilingRate','maxVoucherRate','maxMonthlyBonusRate','tierMultipliers','expectedVersion','reason'].sort());
  assert.equal(Math.round(writes[1].baseRate*writes[1].tierMultipliers.silver*10)/10,10);
  assert.deepEqual(consoleErrors,[]);
  await set('.category-entry-publish textarea','Bản nháp vẫn giữ khi xem lịch sử.');
  await page.click('.category-policy-history-bar button');await page.waitForSelector('.policy-history-table tbody tr');
  assert.equal(await page.$('[role=dialog]'),null);
  assert.equal(await page.$eval('.category-entry-editor',el=>el.checkVisibility()),false);
  assert.equal(await page.$('input[placeholder="Tìm người sửa hoặc lý do"]'),null);
  assert.equal(await page.$$eval('.policy-history-table tbody tr',els=>els.length),10);
  assert.match(await page.$eval('.policy-history-screen',el=>el.textContent),/Nguyễn Văn An/);
  await page.click('.policy-history-change-filter input');
  assert.match(await page.$eval('.policy-history-diff.is-active',el=>el.textContent),/8%/);
  // Every cell and its padding selects the row, not only the timestamp button.
  for(const column of [2,3,4]){
   await page.click('.policy-history-table tbody tr:first-child .policy-history-row-select');
   await page.click(`.policy-history-table tbody tr:nth-child(2) td:nth-child(${column})`);
   assert.equal(await page.$eval('.policy-history-table tbody tr:nth-child(2) .policy-history-row-select',el=>el.getAttribute('aria-pressed')),'true');
  }
  await page.click('.policy-history-table tbody tr:first-child .policy-history-row-select');
  const rowPadding=await page.$eval('.policy-history-table tbody tr:nth-child(2) td:first-child',el=>{const r=el.getBoundingClientRect();return{x:r.left+3,y:r.bottom-3};});
  await page.mouse.click(rowPadding.x,rowPadding.y);
  assert.equal(await page.$eval('.policy-history-table tbody tr:nth-child(2) .policy-history-row-select',el=>el.getAttribute('aria-pressed')),'true');
  await page.click('.policy-history-detail-tabs button[data-group="tiers"]');
  await page.click('.policy-history-table tbody tr:nth-child(2) td:last-child');
  assert.equal(await page.$eval('.policy-history-detail-tabs button[data-group="tiers"]',el=>el.getAttribute('aria-selected')),'true');
  await page.waitForFunction(()=>document.querySelector('.policy-history-detail-scope')?.textContent.includes('Đã thay thế'));
  await page.click('button[aria-label="Đóng chi tiết lần lưu"]');
  assert.equal(await page.$('.policy-history-diff.is-active'),null);
  await page.click('.policy-history-table tbody tr:first-child .policy-history-row-select');
  await page.waitForSelector('.policy-history-diff.is-active');
  if(process.env.PRODUCT_CAPTURE_DIR)await page.screenshot({path:process.env.PRODUCT_CAPTURE_DIR+'/category-history-desktop.png'});
  await page.click('.policy-history-list-footer button[aria-label="Trang sau"]');
  await page.waitForFunction(()=>document.querySelectorAll('.policy-history-table tbody tr').length===2);
  assert.doesNotMatch(await page.$eval('.policy-history-screen',el=>el.textContent),/Đang áp dụng/);
  await page.setViewport({width:390,height:844});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  if(process.env.PRODUCT_CAPTURE_DIR)await page.screenshot({path:process.env.PRODUCT_CAPTURE_DIR+'/category-history-mobile.png'});
  await page.keyboard.press('Escape');await page.waitForSelector('.policy-history-screen',{hidden:true});
  await page.setViewport({width:1440,height:1000});


  await page.evaluate(()=>[...document.querySelectorAll('.category-entry-selector button')].find(el=>el.textContent.includes('Điện tử')).click());
  assert.equal(await page.$eval('.category-entry-fields input',el=>el.value),'4');
  rows[1].current={...rows[1].suggested,version:'another-admin',updatedAt:'2026-12-10T06:00:00Z'};
  await set('.category-entry-settings textarea','Cấu hình dự phòng theo ngân sách điện tử.');await page.click('button[type=submit]');
  await page.waitForFunction(()=>document.querySelector('[role=alert]')?.textContent.includes('vừa thay đổi'));
  assert.equal(writes[2].expectedVersion,'unconfigured');
  await page.waitForSelector('[data-sonner-toast][data-type=error]');
  assert.match(await page.$eval('[data-sonner-toast][data-type=error]',el=>el.textContent),/vừa thay đổi/);
  await page.setViewport({width:390,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  assert.deepEqual(errors,[]);
 }finally{await browser.close();}
});
