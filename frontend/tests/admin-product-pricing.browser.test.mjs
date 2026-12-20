import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import puppeteer from 'puppeteer-core';
const base=process.env.GHN_UI_TEST_URL;
test('Admin product operations share directory geometry and retain review/detail actions',{skip:!base,timeout:45000},async()=>{
 const origin=new URL(base).origin;assert.ok(['localhost','127.0.0.1'].includes(new URL(origin).hostname));
 const browser=await puppeteer.launch({executablePath:'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',headless:true});
 try{
  const page=await browser.newPage();await page.setViewport({width:1440,height:1000});page.setDefaultTimeout(10000);
  const errors=[];page.on('pageerror',err=>{if(err.message!=='WebSocket closed without opened.')errors.push(err.message);});
  await page.evaluateOnNewDocument(()=>{localStorage.setItem('token','fixture-only');localStorage.setItem('user',JSON.stringify({id:'admin-fixture',role:'SYSTEM_ADMIN',fullName:'Admin'}));});
  const catalog=[{id:'product-a',title:'Sữa rửa mặt dịu nhẹ',sku:'SRM-001',price:335000,listPrice:335000,floorPrice:111500,imageUrl:origin+'/fixture-product.png',store:{id:'store-a',name:'Sora Skincare',categoryName:'Mỹ phẩm'},variants:[{id:'variant-a',name:'120 ml',sku:'SRM-120',price:310000,listPrice:335000,floorPrice:111500},{id:'variant-b',name:'150 ml',sku:'SRM-150',price:null,listPrice:380000,floorPrice:115000}]},{id:'product-b',title:'[QA WF02] Nồi chiên 6,5 lít · Bộ phụ kiện gia đình kèm khay nướng và bộ lọc thay thế',sku:'ECO-WF02-3011-NC65-PLUS',price:320000,listPrice:320000,floorPrice:null,imageUrl:origin+'/fixture-product.png',store:{id:'store-b',name:'EcoHome Kiểm thử qa-mx2mngbf',categoryName:'Thiết bị gia dụng & Đồ bếp thông minh'},variants:[]}];
  const promotion={id:'proposal-a',product:catalog[0],variant:catalog[0].variants[0],store:catalog[0].store,proposedPrice:300000,status:'PENDING',reason:'Đề nghị điều chỉnh giá bán.',minSafePrice:320000,budgetUsed:0,budgetTotal:5000000,startsAt:'2026-12-11T01:00:00Z',endsAt:'2026-12-20T01:00:00Z'};
  let delayReports=false;
  await page.setRequestInterception(true);page.on('request',request=>{
   const url=new URL(request.url());
   if(url.pathname==='/admin-product-pricing-fixture')return request.respond({contentType:'text/html',body:'<!doctype html><style>body{margin:0;background:#FAF8F5}#root{padding:20px}</style><div id="root"></div><script type="module">import RefreshRuntime from "/@react-refresh";RefreshRuntime.injectIntoGlobalHook(window);window.$RefreshReg$=()=>{};window.$RefreshSig$=()=>type=>type;window.__vite_plugin_react_preamble_installed__=true;</script><script type="module" src="/tests/fixtures/admin-product-pricing.tsx"></script>'});
   if(url.pathname==='/fixture-product.png')return request.respond({contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aTWQAAAAASUVORK5CYII=','base64')});
   if(url.pathname.startsWith('/api/')){
    assert.equal(request.method(),'GET','UI review must not mutate real data');
    let data;
    if(url.pathname==='/api/pricing/review-counts')data={moderation:0,promotions:1,reports:1};
    else if(url.pathname==='/api/products/moderation')data=[{...catalog[0],moderationStatus:'DRAFT',
      variants:catalog[0].variants.map(v=>({...v,attributes:{volume:v.name,keyActives:'Vitamin D3',shelfLife:'12 tháng',
        packageWeight:'500',packageLength:'5',packageWidth:'5',packageHeight:'5',shippingMode:'COMMON',attributeGroup1Name:'Dòng'}}))}];
    else if(url.pathname==='/api/pricing/catalog')data=catalog;
    else if(url.pathname==='/api/pricing/promotions')data=[{...promotion,product:{...promotion.product,store:undefined,categoryName:undefined},store:{...promotion.store,categoryName:undefined}},{...promotion,id:'proposal-b',product:catalog[1],store:catalog[1].store,variant:null,status:'APPROVED'}];
    else if(url.pathname==='/api/product-reports')data={stores:catalog.map(({store})=>({id:store.id,name:store.name,industry:store.categoryName})),counts:{ALL:1,PENDING:1,ESCALATED:0,RESOLVED:0},items:[{id:'report-a',reason:'WRONG_IMAGE',status:'PENDING',details:'Ảnh cần kiểm tra.',createdAt:'2026-12-10T10:00:00Z',product:{...catalog[0],isActive:true}}],total:1,pageSize:20};
    else throw Error('Unexpected API '+url.pathname);
    if(delayReports && url.pathname==='/api/product-reports') return setTimeout(()=>request.respond({contentType:'application/json',body:JSON.stringify({data})}).catch(()=>{}),500);
    return request.respond({contentType:'application/json',body:JSON.stringify({data})});
   }
   if(url.origin!==origin)return request.abort();return request.continue();
  });
  let reference;
  const capture=async name=>{
   if (!name.endsWith('mobile')) {
    const geometry=await page.evaluate(()=>{
     const visible=s=>[...document.querySelectorAll(s)].find(e=>e.offsetWidth).getBoundingClientRect();
     const bar=visible('.pm-tools,.admin-map-filter-bar,.admin-price-promotion-toolbar,.product-reports-toolbar');
     const head=visible('.pm-table thead,.pq thead');
     const image=visible('.pq-product img');
     const action=visible('.pm-table td button,.pq td button');
     const field=visible('.pm-tools .pm-picker,.pq-filter,.admin-map-filter-bar button[aria-haspopup],.admin-price-promotion-toolbar button[aria-haspopup],.product-reports-toolbar button[aria-haspopup]');
     const shop=visible('.pm-table tbody td:nth-child(2),.pq tbody td:nth-child(2)');
     return [shop.x,shop.y,shop.width,shop.height,bar.x,bar.y,bar.width,bar.height,head.y,head.height,field.height,field.width,image.x,image.width,image.height,action.right,action.height];
    });
    assert.equal(await page.evaluate(()=>[...document.querySelectorAll('.pm-table tbody tr,.pq tbody tr')].find(el=>el.offsetWidth)?.cells.length),6);
    if(name==='moderation'){
      assert.deepEqual([geometry[9],geometry[10],geometry[16]],[46,42,36]);
      assert.deepEqual(await page.$eval('.pm-cards button',els=>els.map(el=>el.offsetHeight)),[119,119,119,119]);
    }else{
    reference ??= geometry;
    assert.ok(geometry.every((n,i)=>Math.abs(n-reference[i])<=1),name+' '+geometry+' vs '+reference);
    }
   }
   if(process.env.PRODUCT_CAPTURE_DIR){fs.mkdirSync(process.env.PRODUCT_CAPTURE_DIR,{recursive:true});await page.screenshot({path:process.env.PRODUCT_CAPTURE_DIR+'/'+name+'.png',fullPage:true});}};
  const clickText=async text=>page.evaluate(text=>[...document.querySelectorAll('button')].find(el=>el.offsetWidth && el.textContent.trim()===text)?.click(),text);
  await page.goto(origin+'/admin-product-pricing-fixture',{waitUntil:'networkidle0'});await page.waitForSelector('.pm-table tbody tr');
  assert.equal(await page.$eval('.admin-workspace-tabs',el=>getComputedStyle(el).borderRadius),'6px');
  assert.ok(await page.$eval('.pm-table tbody tr',el=>el.getBoundingClientRect().height<=240));await capture('moderation');
  await page.click('.pm-table td button');
  await page.waitForSelector('.moderation-review-tabs');
  await page.setViewport({width:1280,height:720});
  const infoBox=await page.$eval('.moderation-review-modal .modal-scroll-body',el=>[el.clientHeight,el.scrollHeight]);
  assert.equal(infoBox[0],infoBox[1],'Thông tin sản phẩm cần vừa trong khung');
  await page.setViewport({width:1440,height:1000});
  const tabs=await page.$$eval('.moderation-review-tabs button',els=>els.map(el=>el.offsetTop));
  assert.equal(tabs.length,5);
  assert.equal(new Set(tabs).size,1);
  assert.ok(await page.$eval('.moderation-review-tabs',el=>el.scrollWidth<=el.clientWidth));
  await page.click('.moderation-review-tabs button:last-child');
  const variants=await page.$eval('.product-review-variant-panel',el=>el.textContent);
  assert.doesNotMatch(variants,/shippingMode|attributeGroup|packageWidth|keyActives|volume:/);
  assert.equal(variants.split('Vitamin D3').length,2);
  assert.match(variants,/500 g · 5 × 5 × 5 cm/);
  assert.match(variants,/SRM-120.*SRM-150/);
  await page.keyboard.press('Escape');await page.waitForSelector('.moderation-review-tabs',{hidden:true});
  await page.click('#hub-tab-pricing');await page.waitForSelector('.pq-map tbody tr');
  assert.equal(await page.$eval('.pricing-map-queue',el=>getComputedStyle(el).borderRadius),'6px');
  assert.equal(await page.$eval('.pq-map th',el=>getComputedStyle(el).backgroundColor),'rgb(243, 239, 230)');await capture('map');
  assert.ok(await page.$$eval('.pq-map tbody .pq-line', els =>
    els.length >= 4 && els.every(el => el.scrollHeight <= el.clientHeight + 1 && el.title)
    && els.some(el => el.scrollWidth > el.clientWidth)));
  const pick=async (field,value)=>{
    await page.click(field);
    await page.click('.pm-options:popover-open button[data-value="'+value+'"]');
  };
  const filters = '#pricing-floor-panel .pm-tools';
  for (const field of await page.$$(filters + ' .pm-picker')) {
    const offset = await field.evaluate(button => {
      // Measure synchronously, before the first paint or deferred toggle event.
      button.click();
      const menu = button.popoverTargetElement;
      const shift = menu.getBoundingClientRect().left - button.getBoundingClientRect().left;
      menu.hidePopover();
      return shift;
    });
    assert.ok(Math.abs(offset) < 1, 'Menu moved on first paint: ' + offset);
  }
  const category = filters + ' button.pm-picker[aria-label^="Ngành hàng"]';
  await page.click(category);
  const bounds = await page.$eval(category, select => {
    const field = select.getBoundingClientRect();
    const option = document.querySelector('.pm-options:popover-open').getBoundingClientRect();
    return [option.left - field.left, field.right - option.right];
  });
  assert.ok(bounds.every(gap => gap >= 0 && gap <= 6), 'Picker edges: ' + bounds);
  await page.keyboard.press('Escape');
  const status = filters + ' button.pm-picker[aria-label^="Trạng thái giá sàn"]';
  assert.deepEqual(await page.$eval(status, el=>Array.from(el.nextElementSibling.querySelectorAll('button'),o=>o.textContent)),['Tất cả (2)','Dưới giá sàn (0)','Đã cấu hình (1)','Chưa cấu hình (1)']);
  await pick(status,'MISSING');
  assert.equal(await page.$eval('.pq-map tbody',el=>el.rows.length),1);
  await pick(status,'ALL');
  await pick(filters+' button.pm-picker[aria-label^="Ngành hàng"]','Mỹ phẩm');
  assert.equal(await page.$eval(filters+' button.pm-picker[aria-label^="Cửa hàng"]', el=>el.nextElementSibling.querySelectorAll('button').length),2);
  await pick(filters+' button.pm-picker[aria-label^="Ngành hàng"]','');
  await page.type(filters+' input','srm-120');
  assert.equal(await page.$eval('.pq-map tbody',el=>el.rows.length),1);
  await page.focus(filters+' input');
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>document.querySelector('.pq-map tbody').rows.length===2);
  await clickText('Cấu hình MAP');
  await page.waitForSelector('.map-floor-variants table');
  assert.deepEqual(await page.$eval('.map-floor-variants table', table => ({
    headers: Array.from(table.tHead.rows[0].cells, cell => cell.textContent),
    prices: Array.from(table.tBodies, body => body.rows[0].cells[1].textContent.replace(/\D/g,'')),
    floors: Array.from(table.querySelectorAll('input:enabled'), input => input.value),
  })), {headers:['Phân loại','Giá bán','Giá sàn'], prices:['310000','335000'], floors:['111500','115000']});
  await page.keyboard.press('Escape');await page.waitForSelector('[role=dialog]',{hidden:true});
  await page.click('#hub-tab-promotions');await page.waitForSelector('.pq-proposals tbody tr');
  assert.equal(await page.$$eval('.pq-proposals tbody tr:first-child td', cells=>cells.length),6);
  assert.equal(await page.$eval('.pq-proposals th:nth-child(3)',el=>el.textContent),'Giá đề xuất / Giá bán');
  assert.match(await page.$eval('.pq-proposals td:nth-child(3) small',el=>el.textContent),/Giá bán: 310\.000/);
  assert.doesNotMatch(await page.$eval('.pq-proposals tbody',el=>el.textContent),/Cần duyệt ngoại lệ/);
  const promo = '#pricing-promotions-panel .pm-tools';
  const shop = promo+' button.pm-picker[aria-label^="Cửa hàng"]';
  const categoryFilter = promo+' button.pm-picker[aria-label^="Ngành hàng"]';
  const proposalStatus = promo+' button.pm-picker[aria-label^="Lọc trạng thái đề xuất"]';
  await pick(shop,'store-b');
  assert.equal(await page.$eval(proposalStatus,el=>el.nextElementSibling.querySelectorAll('button')[2].textContent),'Đã duyệt (1)');
  await pick(categoryFilter,'Mỹ phẩm');
  assert.match(await page.$eval('.pq-proposals tbody td:nth-child(2)',el=>el.textContent),/Mỹ phẩm/);
  assert.equal(await page.$eval(shop,el=>el.dataset.value),'');
  assert.equal(await page.$eval(shop,el=>el.nextElementSibling.querySelectorAll('button').length),2);
  assert.equal(await page.$eval(proposalStatus,el=>el.nextElementSibling.querySelectorAll('button')[2].textContent),'Đã duyệt (0)');
  await pick(proposalStatus,'PENDING');
  assert.equal(await page.$eval('.pq-proposals tbody',el=>el.rows.length),1);
  await capture('proposals');
  const columnWidths=()=>page.$$eval('.pq-proposals thead th',cells=>cells.map(cell=>cell.getBoundingClientRect().width));
  const beforeOpen=await columnWidths();
  await clickText('Xem hồ sơ');await page.waitForSelector('.price-details-dialog');
  assert.deepEqual(await columnWidths(),beforeOpen);
  assert.ok(await page.$eval('.price-details-dialog',el=>{
    const box=el.getBoundingClientRect();
    return !el.closest('table') && box.width>=600 && Math.abs(box.left+box.width/2-innerWidth/2)<2;
  }));
  assert.match(await page.$eval('.price-details-dialog',el=>el.textContent),/Từ chối.*Phê duyệt/);
  assert.match(await page.$eval('.price-details-dialog',el=>el.textContent),/Đề nghị điều chỉnh giá bán/);await page.keyboard.press('Escape');await page.waitForSelector('.price-details-dialog',{hidden:true});
  await page.click('#hub-tab-reports');await page.waitForSelector('.pq-reports tbody tr');await capture('reports');
  const reportFilters='.admin-product-reports .pm-tools';
  assert.equal(await page.$eval(reportFilters+' button.pm-picker[aria-label^="Trạng thái báo cáo"]',el=>el.textContent),'Chờ xử lý (1)');
  await pick(reportFilters+' button.pm-picker[aria-label^="Ngành hàng"]','Mỹ phẩm');
  const reportStore=reportFilters+' button.pm-picker[aria-label^="Cửa hàng"]';
  assert.equal(await page.$eval(reportStore,el=>el.nextElementSibling.querySelectorAll('button').length),2);
  const query=page.waitForRequest(req=>{const u=new URL(req.url());return u.pathname==='/api/product-reports' && u.searchParams.get('storeId')==='store-a' && u.searchParams.get('industry')==='Mỹ phẩm' && u.searchParams.get('status')==='PENDING'});
  await pick(reportStore,'store-a');await query;
  await page.waitForSelector('.pq-reports tbody tr');
  await clickText('Xem báo cáo');await page.waitForSelector('.product-report-dialog');await page.keyboard.press('Escape');await page.waitForSelector('.product-report-dialog',{hidden:true});
  const firstReport = await page.$('.pq-reports tbody tr');
  await page.click('#hub-tab-pricing');
  delayReports=true;
  await page.click('#hub-tab-reports');
  assert.ok(await firstReport.evaluate(el=>el.isConnected && el.offsetWidth > 0));
  await page.setViewport({width:390,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await capture('reports-mobile');
  await page.click('#hub-tab-promotions');assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await capture('proposals-mobile');
  await page.click('.pq-proposals tbody tr td:last-child button');
  await page.waitForSelector('.price-details-dialog');
  assert.ok(await page.$eval('.price-details-dialog',el=>{
    const box=el.getBoundingClientRect();
    return box.left>=0 && box.right<=innerWidth && box.width>innerWidth*.85 && el.scrollWidth<=el.clientWidth;
  }));
  await page.click('.price-details-close');
  await page.waitForSelector('.price-details-dialog',{hidden:true});
  assert.deepEqual(errors,[]);
 }finally{await browser.close();}
});
