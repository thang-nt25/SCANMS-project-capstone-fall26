import puppeteer from 'puppeteer-core';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const base = process.env.GHN_UI_TEST_URL;
const origin = base ? new URL(base).origin : '';
const capture = process.env.PRODUCT_CAPTURE_DIR;
const store={id:'qa-store',name:'Sora Skincare & Cosmetics',categoryName:'Mỹ phẩm & Chăm sóc da chuyên sâu',category:'Mỹ phẩm & Chăm sóc da chuyên sâu',isVerified:true,isActive:true,onboardingStatus:'VERIFIED'};
const product={id:'qa-product',sku:'SORA-001',title:'Sữa Rửa Mặt Tạo Bọt Dịu Nhẹ Cấp Ẩm pH 5.5',price:180000,floorPrice:100000,stockQuantity:50,isActive:true,moderationStatus:'APPROVED',storeId:store.id,store:{id:store.id,name:store.name},imageUrl:'/test-fixtures/flow5-evidence.svg',description:'Làm sạch dịu nhẹ, cấp ẩm và cân bằng da mỗi ngày.',categoryName:store.categoryName,origin:'Việt Nam',ingredients:'Nước, glycerin, chiết xuất hoa cúc.',labelInfo:'Sản phẩm chăm sóc da',packageWeight:250,packageLength:15,packageWidth:10,packageHeight:5,originProofImages:['/api/products/evidence/images/22345678-1234-4234-8234-123456789abc'],originProofLinks:['https://example.com/evidence'],sampleEnabled:true,sampleQuota:20,variants:[{id:'v1',name:'100 ml',sku:'SORA-100',price:180000,floorPrice:100000,stockQuantity:30,isActive:true},{id:'v2',name:'200 ml',sku:'SORA-200',price:280000,floorPrice:170000,stockQuantity:20,isActive:true}]};
const products=Array.from({length:13},(_,i)=>({...product,id:i?'qa-'+i:product.id,sku:i?'SORA-'+i:product.sku,title:i?'Kem dưỡng ẩm dịu nhẹ '+i:product.title,moderationStatus:i===2?'DRAFT':i===3?'REJECTED':'APPROVED',isActive:i!==4}));
const reviews=Array.from({length:7},(_,i)=>({id:'r'+i,productId:product.id,product,customerName:'Khách hàng '+(i+1),rating:5-i%3,status:'APPROVED',createdAt:'2026-12-08T03:00:00Z',comment:'Sản phẩm dịu nhẹ, đóng gói cẩn thận và giao hàng nhanh.',images:['/test-fixtures/flow5-evidence.svg'],reports:[],...(i===1?{reply:{comment:'Cảm ơn bạn đã tin tưởng cửa hàng.'}}:{})}));
const videos=['PENDING','APPROVED','HIDDEN'].map((status,i)=>({id:'m'+i,productId:product.id,product,collaborator:{fullName:'Nguyễn Minh Anh'},status,title:'Trải nghiệm sản phẩm chăm sóc da '+(i+1),caption:'Đánh giá sản phẩm sau khi trải nghiệm.',urlOrContent:'https://www.youtube.com/watch?v=qa',createdAt:'2026-12-08T02:00:00Z'}));
videos.push({id:'sample-video',productId:product.id,product,legacySample:true,status:'SAMPLE_RECORD',sampleStatus:'VIDEO_SUBMITTED',title:'Review sản phẩm nộp qua yêu cầu hàng mẫu',collaborator:{fullName:'KOL mẫu'},urlOrContent:'https://www.tiktok.com/@qa/video/6718335390845095173',createdAt:'2026-12-08T02:00:00Z'});

let entryPolicy={storeId:store.id,storeName:store.name,categoryName:store.categoryName,categoryCode:'COSMETICS',scope:'PRODUCT_CATEGORY_POLICY_V1',version:'default',mode:'CURRENT_POLICY_RESERVE',categoryPolicy:null,categoryTierRates:null,actual:{baseRate:10,approvalThreshold:16,maxRate:25,version:'default',tierRates:{bronze:10,silver:11,gold:12,diamond:13}},pricing:{voucherPercent:20,commissionPercent:25,monthlyBonusPercent:0},note:'Chưa có khung ngành, dùng chính sách hiện hành.'};
test('redesigned product workspace: pagination, editor validation, preview, video, review actions and mobile layout', { skip: !base, timeout: 120000 }, async () => {
assert.ok(['localhost', '127.0.0.1'].includes(new URL(origin).hostname));
const browser=await puppeteer.launch({executablePath:'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',headless:true});try{
let proofAttempts=0;let variantUploads=0;const page=await browser.newPage();page.setDefaultTimeout(12000);const errors=[],writes=[];page.on('pageerror',e=>{if(!e.message.includes('WebSocket closed'))errors.push(e.message)});
await page.setViewport({width:1440,height:1000});await page.evaluateOnNewDocument((store)=>{localStorage.setItem('token','fixture-only');localStorage.setItem('user',JSON.stringify({id:'qa-owner',role:'SHOP_MANAGER',fullName:'Quản lý',stores:[store]}));},store);
const labelPng=await page.evaluate(()=>{
  const c=document.createElement('canvas');c.width=850;c.height=240;
  const ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);
  ctx.fillStyle='black';ctx.font='60px Arial';ctx.fillText('Vitamin C',100,130);
  return c.toDataURL().split(',')[1];
});
await page.setRequestInterception(true);page.on('request',req=>{const u=new URL(req.url());
if(u.pathname==='/test-fixtures/flow5-evidence.svg' && req.resourceType()==='fetch')
  return req.respond({contentType:'image/png',body:Buffer.from(labelPng,'base64')});
if(u.pathname==='/api/products/category-check'&&req.method()==='POST'){
  const {title}=JSON.parse(req.postData());
  if(title.toLowerCase()==='đồ điện tử')return req.abort();
  const data=title==='Máy rửa mặt'?{status:'REVIEW',message:'Cần đối chiếu công dụng.'}:{status:'MATCH',message:''};
  return req.respond({contentType:'application/json',body:JSON.stringify({data}),headers:{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Credentials':'true'}});
}
if(u.pathname==='/src/services/chat-socket.service.ts')return req.respond({contentType:'application/javascript',body:'const s={connected:false,active:false,on(){return this},off(){return this},emit(){},connect(){return this}};export const getChatSocket=()=>s;export const isChatSocketAuthenticated=()=>false;export const disconnectChatSocket=()=>{};'});
if(u.pathname==='/product-fixture')return req.respond({contentType:'text/html',body:'<div id="root" style="padding:24px"></div><script type="module">import RefreshRuntime from "/@react-refresh";RefreshRuntime.injectIntoGlobalHook(window);window.$RefreshReg$=()=>{};window.$RefreshSig$=()=>type=>type;window.__vite_plugin_react_preamble_installed__=true;</script><script type="module" src="/tests/fixtures/product-management.tsx"></script>'});
if(u.pathname.startsWith('/api/')||u.port==='3000'){const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Credentials':'true','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET,POST,PATCH,PUT,DELETE,OPTIONS'};if(req.method()==='OPTIONS')return req.respond({status:204,headers});let data=[];if(u.pathname==='/api/upload/image')data={secureUrl:'https://images.example.test/variant-'+(++variantUploads)+'.png'};if(req.method()!=='GET'&&u.pathname!=='/api/upload/image'&&u.pathname!=='/api/products/evidence/images'&&u.pathname!=='/api/products/entry-policy/check')writes.push({path:u.pathname,body:req.postData()});if(u.pathname==='/api/products/evidence/images/22345678-1234-4234-8234-123456789abc/metadata')data={name:'hoa-don-cu.png',size:2048,mimeType:'image/png'};if(u.pathname.startsWith('/api/ai/recommend-kols/'))data={targetProduct:{productId:product.id,price:product.price},recommendedKols:[],summaryCounts:{coldStartCount:0}};if(u.pathname==='/api/products/commission-policy')data={baseRate:10,approvalThreshold:16,maxRate:25,tierBonuses:{bronze:0,silver:1,gold:2,diamond:3},version:'default'};if(u.pathname==='/api/products/entry-policy')data=entryPolicy;if(u.pathname==='/api/products/entry-policy/check')data={policy:entryPolicy,rows:JSON.parse(req.postData()).rows.map(row=>{const factor=1-(entryPolicy.pricing.voucherPercent+entryPolicy.pricing.commissionPercent+entryPolicy.pricing.monthlyBonusPercent)/100;return {retained:row.price*factor,minSafePrice:Math.ceil(row.floor/factor),shortage:Math.max(0,row.floor-row.price*factor)};})};if(u.pathname==='/api/products/pricing-policy')data={voucherPercent:20,commissionPercent:25};if(u.pathname==='/api/products/internal-catalogue')data={items:[{...product,id:'catalogue-other',storeId:'other-store',title:'Sữa rửa mặt từ danh mục',store:{id:'other-store',name:'Cửa hàng nội bộ'}}],total:1,page:1,totalPages:1};if(u.pathname==='/api/products')data=req.method()==='POST'?{product:{id:'created-product'}}:{items:products,pagination:{totalPages:1}};if(u.pathname==='/api/stores/my-store')data=store;if(u.pathname==='/api/media')data={items:videos};if(u.pathname==='/api/products/reviews/moderation')data=reviews;if(u.pathname.endsWith('/evidence'))data={secureUrl:'https://evidence.example.test/proof.png'};if(u.pathname.endsWith('/report')){const r=reviews.find(r=>u.pathname.includes(r.id));r.reports.push({id:'report-new',...JSON.parse(req.postData()),resolved:false});data={message:'Đã gửi báo cáo'};}if(u.pathname.endsWith('/reply')){const r=reviews.find(r=>u.pathname.includes(r.id));r.reply={comment:JSON.parse(req.postData()).comment};data={message:'?? ph?n h?i'};}if(u.pathname==='/api/products/evidence/images'){
proofAttempts++;const failed=proofAttempts===1;
data=failed?{message:'Ảnh chưa tải được'}:{secureUrl:'/api/products/evidence/images/12345678-1234-4234-8234-123456789abc',name:'nguon-goc.png',size:1024};
return new Promise(resolve=>setTimeout(()=>resolve(req.respond({status:failed?500:200,headers,contentType:'application/json',body:JSON.stringify({data})})),700));
}return req.respond({status:200,headers,contentType:'application/json',body:JSON.stringify({data})});}
if(u.hostname==='images.example.test')return req.respond({contentType:'image/jpeg',body:fs.readFileSync(new URL('../public/reference/assets/cleanser-product.jpg',import.meta.url))});if(u.origin!==origin)return req.abort();return req.continue();});
const clickText=async(text,root='body')=>page.evaluate(({text,root})=>{const b=[...document.querySelectorAll(root+' button')].find(b=>b.textContent.trim()===text);if(!b)throw Error('Missing '+text);b.click();},{text,root});
if (capture) fs.mkdirSync(capture,{recursive:true});
const shot=async(name)=>{await new Promise(r=>setTimeout(r,200));if (capture) await page.screenshot({path:capture+'/'+name+'.png'});};
const geometry=async(selector)=>page.$eval(selector,el=>{const r=el.getBoundingClientRect();return {width:r.width,height:r.height,top:r.top,bottom:r.bottom,left:r.left,overflow:el.scrollWidth>el.clientWidth+2,radius:getComputedStyle(el).borderRadius}});
const checkIdentity=async()=>{
  const result=await page.evaluate(()=>{
    const sku=document.querySelector('#product-main-sku');
    sku.focus();
    const fields=document.querySelectorAll('.product-category-compact, .product-identity-fields input[type=text], .product-identity-fields button[aria-haspopup=listbox]');
    return {locked:sku.disabled && document.activeElement!==sku && getComputedStyle(sku).pointerEvents==='none',
      value:sku.value, corners:Array.from(fields,el=>getComputedStyle(el).borderRadius)};
  });
  assert.equal(result.locked,true);
  assert.deepEqual(result.corners,['0px','0px','0px','0px']);
  return result.value;
};
const checkWizard=async(step)=>{
 const result=await page.evaluate(()=>{
  const buttons=[...document.querySelectorAll('.product-editor-actions button')].map(button=>button.getBoundingClientRect());
  const progress=document.querySelector('.product-editor-stepper');
  const draft=document.querySelector('.product-save-local-draft').getBoundingClientRect(),navigation=document.querySelector('.product-editor-navigation').getBoundingClientRect();
  return {title:document.querySelector('.product-editor-heading-step')?.textContent,noDuplicateProgress:progress===null,heights:buttons.map(rect=>rect.height),left:draft.right<navigation.left-20,cancel:[...document.querySelectorAll('.product-editor-actions button')].some(button=>button.textContent.trim()==='Hủy bỏ')};
 });
 if(step===2){const tab=await page.$eval('.product-configuration-tabs [aria-selected=true]',element=>{const style=getComputedStyle(element);return {background:style.backgroundColor,color:style.color,border:style.borderBottomWidth,radius:style.borderRadius};});assert.deepEqual(tab,{background:'rgb(184, 142, 79)',color:'rgb(255, 255, 255)',border:'0px',radius:'4px'});}
 assert.ok(result.title.trim().startsWith(step+'.'));assert.equal(result.noDuplicateProgress,true);assert.equal(result.left,true);assert.equal(result.cancel,true);assert.ok(Math.max(...result.heights)-Math.min(...result.heights)<2);
};
await page.goto(origin+'/product-fixture',{waitUntil:'networkidle0'});await page.waitForSelector('.product-table tbody tr');
assert.equal(await page.$$eval('.product-table tbody tr',els=>els.length),10);assert.equal(await page.$eval('.catalog-head',el=>getComputedStyle(el).borderRadius),'8px');await shot('01-list');
assert.ok(await page.$eval('.product-table',table=>{const product=table.querySelector('tbody td.product-identity').getBoundingClientRect();return product.width>280 && table.scrollWidth<=table.clientWidth+1;}),'name column must not push financial columns to the right');
assert.equal(await page.$eval('.product-add-button', el => getComputedStyle(el).backgroundColor), 'rgb(197, 155, 88)');
await page.click('[aria-label="Chọn tất cả sản phẩm trên trang này"]');
assert.match(await page.$eval('.product-bulk-summary', el => el.textContent), /10/);
await page.click('[aria-label="Chọn tất cả sản phẩm trên trang này"]');
await clickText('Sau','.product-pagination');assert.equal(await page.$$eval('.product-table tbody tr',els=>els.length),3);await clickText('Trước','.product-pagination');

await page.click('.product-table tbody .catalog-detail');
await clickText('Gợi ý KOL bằng AI','.product-preview-v2');
await page.waitForSelector('.product-match-dialog');
assert.match(await page.$eval('.product-match-context',el=>el.textContent),/Sữa Rửa Mặt/);
await page.waitForFunction(()=>document.querySelector('.product-match-dialog')?.textContent.includes('Chưa có KOL phù hợp'));
await page.click('[aria-label="Đóng gợi ý KOL"]');
await page.click('button[aria-label="Thao tác khác cho '+product.title+'"]'); await page.waitForSelector('.product-row-menu'); await clickText('Chỉnh sửa','.product-row-menu');await page.waitForSelector('#product-editor-form'); assert.ok(await page.$eval('.product-editor-v2',el=>el.getBoundingClientRect().width <= Math.min(1060, innerWidth * .95)), 'editor must stay compact instead of expanding to the viewport');await checkWizard(1);await shot('02-editor-information');
assert.equal(await checkIdentity(),product.sku);
const changeTitle=async title=>page.$eval('#product-section-basic input[placeholder="Nhập tên sản phẩm"]',(el,value)=>{
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,value);
  el.dispatchEvent(new Event('input',{bubbles:true}));
},title);
await changeTitle('đồ điện tử');
await page.waitForSelector('#product-category-warning[role=alert]',{visible:true});
assert.match(await page.$eval('#product-category-warning',el=>el.textContent),/Điện tử & Gia dụng/);
assert.equal(await page.$eval('.product-editor-actions .product-step-primary',el=>el.disabled),true);
await changeTitle('Máy rửa mặt');
await page.waitForSelector('#product-category-warning[role=status]');
assert.equal(await page.$eval('.product-editor-actions .product-step-primary',el=>el.disabled),false);
await changeTitle(product.title);
await page.waitForFunction(()=>!document.querySelector('#product-category-warning')&&!document.querySelector('.product-editor-actions .product-step-primary')?.disabled);
assert.equal((await geometry('.product-editor-v2')).overflow, false);
await clickText('Tiếp tục','.product-editor-actions');await page.waitForSelector('#product-variants-panel:not([hidden])');await shot('03-variants');await checkWizard(2);assert.equal(await page.$('.product-config-screen-title'),null);assert.ok(await page.evaluate(()=>{const save=document.querySelector('.product-save-local-draft').getBoundingClientRect(),navigation=document.querySelector('.product-editor-navigation').getBoundingClientRect();return save.right<navigation.left-20;}),'draft action stays left of navigation');
// A single thumbnail opens the variant gallery; clone edits stay isolated.
assert.equal(await page.$$('.product-variant-gallery-trigger').then(els=>els.length),0);
assert.equal(await page.$$('.product-variant-delete').then(els=>els.length),2);
await clickText('Thêm phân loại','#product-variants-panel');
assert.equal(await page.$$eval('.product-variant-table tbody tr',els=>els.length),3);
await page.evaluate(()=>document.querySelectorAll('.product-variant-delete')[2].click());
assert.equal(await page.$$eval('.product-variant-table tbody tr',els=>els.length),2);
await page.waitForSelector('.product-retained-trigger');
await page.click('.product-retained-trigger');await page.waitForSelector('.product-pricing-explanation');
assert.deepEqual(await page.$$eval('.price-estimate-detail dt',nodes=>nodes.map(n=>n.firstChild.textContent.trim())),
  ['Giá bán','Hoa hồng tối đa','Voucher tối đa','Ngân sách thưởng tháng']);
assert.match(await page.$eval('.product-pricing-explanation',el=>el.textContent), /20%/);
assert.match(await page.$eval('.product-pricing-explanation',el=>el.textContent), /25%/);
assert.match(await page.$eval('.product-pricing-explanation',el=>el.textContent), /99.000/);
assert.match(await page.$eval('.price-estimate-outcome',el=>el.textContent), /1.000/);
await shot('03a-retained-breakdown');
await page.setViewport({width:1536,height:728,deviceScaleFactor:1.25});
await page.waitForSelector('.product-pricing-explanation .price-estimate-suggested');
const waitForPriceLayout=()=>page.$eval('.product-pricing-explanation',async el=>{
  el.getBoundingClientRect();
  await Promise.all(el.getAnimations({subtree:true}).filter(a=>a instanceof CSSTransition).map(a=>a.finished));
});
await waitForPriceLayout();
assert.equal(await page.$eval('.product-pricing-explanation',el=>el.offsetHeight),592);
assert.ok(await page.$eval('.product-pricing-explanation',dialog=>{
  const body=dialog.querySelector('.modal-scroll-body');
  const suggestion=dialog.querySelector('.price-estimate-suggested');
  return body.scrollHeight===body.clientHeight &&
    suggestion.getBoundingClientRect().bottom < dialog.querySelector('.modal-footer').getBoundingClientRect().top;
}));
await shot('03a-price-125');
await page.setViewport({width:1280,height:680});
await waitForPriceLayout();
const estimateSize=()=>page.$eval('.product-pricing-explanation .modal-scroll-body',el=>[el.clientHeight,el.scrollHeight]);
const [visibleHeight,contentHeight]=await estimateSize();
const dialogSize=()=>page.$eval('.product-pricing-explanation',el=>[el.offsetWidth,el.offsetHeight]);
const priceDialogSize=await dialogSize();
assert.equal(visibleHeight,contentHeight);
const framePosition=()=>page.$eval('.product-pricing-explanation',el=>el.getBoundingClientRect().toJSON());
const originalFrame=await framePosition();
assert.equal(await page.$('.product-help-popover'),null);
await page.click('.price-estimate-help');
await page.waitForSelector('.price-estimate-formula',{visible:true});
assert.deepEqual(await framePosition(),originalFrame);
await page.waitForFunction(frame=>{
  const help=document.querySelector('.product-help-popover').getBoundingClientRect();
  return help.width===310 && help.right<frame.left && Math.abs(help.top-frame.top)<1;
}, {},originalFrame);
await shot('03b-price-help');
assert.deepEqual(await estimateSize(),[visibleHeight,contentHeight]);
await page.keyboard.press('Escape');
await page.waitForSelector('.product-help-popover',{hidden:true});
await page.click('.price-estimate-help');
await page.click('.price-estimate-retained');
await page.waitForSelector('.product-help-popover',{hidden:true});
await page.setViewport({width:390,height:844});
await page.click('.price-estimate-help');
await page.waitForSelector('.product-help-popover',{visible:true});
assert.ok(await page.$eval('.product-help-popover',el=>{
  const r=el.getBoundingClientRect();
  return r.left>=0 && r.right<=innerWidth && r.top>=0 && r.bottom<=innerHeight;
}));
await page.click('.product-help-heading button');
await page.waitForSelector('.product-help-popover',{hidden:true});
assert.ok(await page.$('.product-pricing-explanation'));
await page.setViewport({width:1440,height:1000});
assert.equal(writes.length,0);await clickText('Dùng giá gợi ý','.product-pricing-explanation');
assert.equal(await page.$eval('.product-variant-table tbody tr:first-child input[placeholder="200.000"]',el=>el.value.replace(/\D/g,'')), '181819');
assert.equal(writes.length,0);

const variantPrice = '.product-variant-table tbody tr:first-child input[placeholder="200.000"]';
await page.$eval('.product-variant-table tbody tr:nth-child(2) input[placeholder="200.000"]',el=>{
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,'50000');
  el.dispatchEvent(new Event('input',{bubbles:true}));
});
await page.$eval(variantPrice, el => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, '50000'); el.dispatchEvent(new Event('input', {bubbles:true})); });
await clickText('Tiếp tục','.product-editor-actions');
assert.ok(await page.$('#product-variants-panel:not([hidden])'));
assert.match(await page.$eval('#product-save-error', el => el.textContent), /không được thấp hơn giá sàn/);
assert.equal(await page.$$eval('#product-save-error p',els=>els.length),2);
assert.equal(await page.$('.product-editor-heading [role=alert]'),null);
assert.equal(writes.length, 0);
await page.$eval(variantPrice, el => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, '200000'); el.dispatchEvent(new Event('input', {bubbles:true})); });
assert.equal(await page.$$eval('#product-save-error p',els=>els.length),1);

await page.$eval('.product-variant-table tbody tr:nth-child(2) input[placeholder="200.000"]',el=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,'320000');el.dispatchEvent(new Event('input',{bubbles:true}));});
assert.equal(await page.$$eval('.product-variant-table tbody tr input[placeholder="200.000"]',els=>els.length),2);
assert.equal(await page.$('#product-save-error'),null);
await page.click('#product-specs-tab');await checkWizard(2);
assert.ok(await page.$('.product-spec-card-heading'));
await page.click('[aria-haspopup="listbox"][aria-label="Xuất xứ"]');
await page.waitForSelector('[role="option"]');
await page.evaluate(()=>[...document.querySelectorAll('[role="option"]')].find(el=>el.textContent.trim()==='Hàn Quốc').click());
await page.click('#product-shipping-tab');await page.click('#product-specs-tab');
assert.match(await page.$eval('[aria-haspopup="listbox"][aria-label="Xuất xứ"]',el=>el.textContent), /Hàn Quốc/);
await page.click('[aria-haspopup="listbox"][aria-label="Xuất xứ"]');
await page.waitForSelector('[role="option"]');
await page.evaluate(()=>[...document.querySelectorAll('[role="option"]')].find(el=>el.textContent.trim()==='Khác — tự nhập').click());
await page.type('[aria-label="Nhập xuất xứ"]','Canada');
await page.click('#product-shipping-tab');await page.click('#product-specs-tab');
assert.equal(await page.$eval('[aria-label="Nhập xuất xứ"]',el=>el.value),'Canada');
await page.click('.product-origin-custom button');
assert.match(await page.$eval('[aria-haspopup="listbox"][aria-label="Xuất xứ"]',el=>el.textContent), /Canada/);
assert.equal(await page.$('.spec-chip'),null);
const replaceIngredients=value=>page.$eval('.product-spec-ingredients textarea',(el,next)=>{
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(el,next);
  el.dispatchEvent(new Event('input',{bubbles:true}));
},value);
const originalIngredients=await page.$eval('.product-spec-ingredients textarea',el=>el.value);
await replaceIngredients('');
await page.waitForSelector('.spec-quick-hints button',{visible:true});
assert.match(await page.$eval('.spec-quick-hints',el=>el.textContent),/Tham khảo theo nhóm/);
await shot('04b-highlight-group');
for (const height of [680,728,812]) {
  await page.setViewport({width:1536,height,deviceScaleFactor:1.25});
  await shot('04b-highlight-'+height);
  const bounds=await page.evaluate(()=>{
    const box=s=>document.querySelector(s).getBoundingClientRect();
    const bottom=Math.max(...[...document.querySelectorAll('.product-spec-main textarea')].map(el=>el.getBoundingClientRect().bottom));
    return {gap:box('.product-spec-main').bottom-bottom,visible:box('.modal-scroll-body').bottom-bottom,assist:box('.spec-assist').height};
  });
  assert.ok(bounds.gap>=8 && bounds.visible>=0 && bounds.assist<=44,JSON.stringify({height,...bounds}));
}
await page.setViewport({width:1440,height:1000});
assert.equal(await page.$('.product-actives-options'),null);
await replaceIngredients('Niacinamide, Vitamin C');
await page.click('.spec-quick-hints [aria-label="Thêm Niacinamide"]');
await page.click('.spec-add-highlight');
assert.equal(await page.$eval('.product-active-ingredients input',el=>document.activeElement===el),true);
await page.click('.product-actives-options button');
assert.deepEqual(await page.$$eval('.spec-chip',nodes=>nodes.map(n=>n.textContent)),['Niacinamide','Vitamin C']);
await page.click('[aria-label="Xóa hoạt chất nổi bật"]');
await replaceIngredients('');
await page.click('.spec-quick-hints button');
await page.waitForSelector('.spec-chip');
await page.click('.spec-chip button:last-child');
await replaceIngredients(originalIngredients);
await page.waitForSelector('.spec-quick-hints [aria-label="Thêm Glycerin"]',{visible:true});
await page.click('.product-active-ingredients input');
const highlightChoices=()=>page.$$eval('.product-actives-options button',nodes=>nodes.map(n=>n.textContent));
assert.deepEqual(await highlightChoices(),['Glycerin','Khác — nhập tay']);
await page.click('.product-actives-options button');
assert.equal(await page.$eval('.spec-chip button',el=>el.textContent),'Glycerin');
await page.click('.product-active-ingredients input');
assert.deepEqual(await highlightChoices(),['Khác — nhập tay']);
await page.click('.spec-chip button:last-child');
await page.click('.product-spec-ingredients textarea');
await page.keyboard.press('End');
await page.keyboard.type('; Panthenol');
await page.click('.product-active-ingredients input');
await page.waitForSelector('.product-actives-options');
await page.evaluate(()=>[...document.querySelectorAll('.product-actives-options button')].find(el=>el.textContent==='Panthenol').click());
assert.equal(await page.$eval('.spec-chip button',el=>el.textContent),'Panthenol');
await page.click('.spec-chip button:first-child');
await page.keyboard.press('End');
await page.type('.product-active-ingredients input',' 5%');
await page.click('#product-shipping-tab');await page.click('#product-specs-tab');
assert.equal(await page.$eval('.spec-chip button',el=>el.textContent),'Panthenol 5%');
assert.equal(await page.$eval('.product-active-ingredients input',el=>el.required),false);
await page.click('[aria-label="Chọn hoạt chất nổi bật"]');
await page.evaluate(()=>[...document.querySelectorAll('.product-actives-options button')].find(el=>el.textContent==='Khác — nhập tay').click());
await page.click('.product-active-ingredients input');await page.keyboard.down('Control');await page.keyboard.press('A');await page.keyboard.up('Control');await page.keyboard.type('Allantoin 0,5%');
assert.equal(await page.$eval('.product-active-ingredients input',el=>el.value),'Allantoin 0,5%');
await page.click('[aria-label="Xóa hoạt chất nổi bật"]');
await page.click('#product-shipping-tab');await page.click('#product-specs-tab');
assert.equal(await page.$eval('.product-active-ingredients input',el=>el.value),'');

await page.type('.product-active-ingredients input','Panthenol');
await page.keyboard.press('Enter');
await page.click('.spec-photo-trigger');
await page.waitForFunction(()=>document.querySelector('.spec-photo-list [role=status]')?.textContent.includes('Đã đọc được'),{timeout:60000});
await shot('04c-highlight-image');
assert.equal(await page.$$eval('.spec-chip',nodes=>nodes.length),1);
await page.click('.product-active-ingredients input');
assert.match(await page.$eval('.product-actives-options',el=>el.textContent),/Từ ảnh đã chọn/);
await page.keyboard.press('Escape');
await page.click('.spec-quick-hints [aria-label="Thêm Vitamin C"]');
assert.equal(await page.$eval('.spec-photo-trigger',el=>el.textContent),'Đọc lại');
assert.deepEqual(await page.$$eval('.spec-chip',nodes=>nodes.map(n=>n.textContent)),['Panthenol','Vitamin C']);
const changeUnit=async name=>{
  await page.click('[aria-label="Đơn vị thời hạn"]');
  await page.waitForSelector('[role="option"]');
  await page.evaluate(label=>[...document.querySelectorAll('[role="option"]')].find(el=>el.textContent.trim()===label).click(),name);
};
await changeUnit('Theo nhãn');
await page.type('[aria-label="Hạn sử dụng"]','12 tháng sau khi mở nắp');
await page.click('#product-shipping-tab');await page.click('#product-specs-tab');
assert.equal(await page.$eval('[aria-label="Hạn sử dụng"]',el=>el.value),'12 tháng sau khi mở nắp');
await page.click('[aria-label="Hạn sử dụng"]');
await page.keyboard.down('Control');await page.keyboard.press('A');await page.keyboard.up('Control');await page.keyboard.press('Backspace');
await changeUnit('Tháng');
await page.type('[aria-label="Hạn sử dụng"]','36');await page.evaluate(()=>{const button=document.querySelector('.product-actives-toggle');if(button?.getAttribute('aria-expanded')==='true')button.click();});const checkSpecs=()=>page.evaluate(()=>{
 const rect=selector=>document.querySelector(selector).getBoundingClientRect();
 const ingredients=rect('.product-spec-ingredients textarea'),label=rect('.product-spec-label-info textarea'),origin=rect('.product-spec-origin'),shelf=rect('.product-entry-shelf-life'),card=rect('.product-spec-main');
 const unit=rect('.product-spec-unit');
 return {paired:Math.abs(ingredients.top-label.top)<2&&Math.abs(ingredients.width-label.width)<2&&Math.abs(ingredients.height-label.height)<2,topAligned:Math.abs(unit.width-origin.width)<2&&Math.abs(unit.top-origin.top)<2&&Math.abs(origin.top-shelf.top)<2,contained:Math.max(ingredients.bottom,label.bottom,shelf.bottom)<=card.bottom+1};
});
assert.deepEqual(await checkSpecs(),{paired:true,topAligned:true,contained:true});
await page.setViewport({width:1536,height:728});assert.deepEqual(await checkSpecs(),{paired:true,topAligned:true,contained:true});await shot('04a-specifications-short');await page.setViewport({width:1440,height:1000});
await shot('04-specifications');
await page.click('[aria-label="Xóa Vitamin C"]');
await page.click('#product-shipping-tab');await checkWizard(2);await shot('05-shipping');
await page.select('.parcel-preset-bar select','Hộp vừa');
assert.deepEqual(await page.$$eval('.product-parcel-fields input',els=>els.map(e=>e.value)),['500','25','18','10']);
await page.select('.parcel-preset-bar select','Gói nhỏ');
const shippingLayout=await page.evaluate(()=>{
 const body=document.querySelector('.product-editor-v2 .modal-scroll-body');
 const diagram=document.querySelector('.product-parcel-preview svg[role="img"]').getBoundingClientRect();
 const cells=[...document.querySelectorAll('.product-shipping-reference th')].map(el=>el.getBoundingClientRect().width);
 return {fits:body.scrollHeight<=body.clientHeight+1,diagramHeight:diagram.height,columns:cells.slice(1)};
});
assert.equal(shippingLayout.fits,true);assert.ok(shippingLayout.diagramHeight>=130);
assert.ok(Math.max(...shippingLayout.columns)-Math.min(...shippingLayout.columns)<2);
await clickText('Tiếp tục','.product-editor-actions');await page.waitForSelector('#product-section-affiliate');await page.type('#product-notification-number','123/CBMP');await checkWizard(3);assert.equal(await page.$('.product-entry-checklist'),null);assert.equal(await page.$('.product-entry-policy'),null);
await page.click('.product-registration-heading .price-estimate-help');
await page.waitForSelector('.product-help-popover',{visible:true});
assert.match(await page.$eval('.product-help-popover',el=>el.textContent),/CBMP-QLD/);
await page.keyboard.press('Escape');
await page.click('[aria-label="Xóa số công bố"]');
assert.equal(await page.$eval('#product-notification-number',el=>el.value==='' && document.activeElement===el),true);
await page.keyboard.type('123/CBMP');
await page.$eval('#product-sample-quota',el=>el.select());
await page.keyboard.press('Backspace');
assert.ok(await page.$('#sample-quota-hint'));
const checkQuotaSummary=async expected=>{
  assert.equal(await page.$eval('.product-review-samples',el=>el.textContent.trim()),'Hàng mẫu KOL: '+expected);
};
const stockSummary=()=>page.$eval('.product-review-stock',el=>el.textContent);
const originalStock=await stockSummary();
await checkQuotaSummary('Chưa nhập');
await page.type('#product-sample-quota','20');
await checkQuotaSummary('20 suất');
assert.equal(await page.$('#sample-quota-hint'),null);
await page.click('[aria-label="5 suất mẫu"]');
await checkQuotaSummary('5 suất');
assert.equal(await stockSummary(),originalStock);
assert.equal(await page.$eval('#product-sample-quota',el=>el.value),'5');
assert.doesNotMatch(await page.$eval('.product-publish-step',el=>el.innerText),/\(chỉ đọc\)|Đính kèm ít nhất một ảnh|Ảnh nhãn, thành phần|Chọn mẫu đóng gói|Đóng gói chung/);
await clickText('Quay lại','.product-editor-actions');
await page.waitForSelector('.parcel-preset-bar select',{visible:true});
for (const [preset,values] of [['Túi mẫu thử',['100','12','9','3']],['Hộp mẫu thử',['200','15','12','8']]]) {
  await page.select('.parcel-preset-bar select',preset);
  assert.deepEqual(await page.$$eval('.product-parcel-fields input',els=>els.map(e=>e.value)),values);
}
await page.select('.parcel-preset-bar select','Gói nhỏ');
await clickText('Tiếp tục','.product-editor-actions');
await page.waitForSelector('.sample-quota-options',{visible:true});
assert.equal(await page.$eval('#product-sample-quota',el=>el.value),'5');
await page.click('[aria-label="20 suất mẫu"]');
for(const enabled of [false,true]){
  await page.click('[aria-label="Cấp hàng mẫu cho KOL"]');
  assert.equal(await page.$eval('#product-sample-quota',el=>el.disabled),!enabled);
  await checkQuotaSummary(enabled?'20 suất':'Tắt');
  const offsets=await page.evaluate(()=>{
    const top=s=>document.querySelector(s).getBoundingClientRect().top;
    const fields=document.querySelectorAll('.product-publish-step :is(.product-affiliate-value,#product-notification-number,.product-proof-upload,.product-proof-file,#product-sample-quota,.sample-quota-options button,[aria-label="Trạng thái tiếp thị"])');
    return [
      ...Array.from(fields,el=>el.getBoundingClientRect().height-40),
      ...Array.from(document.querySelectorAll('.sample-quota-options button'),el=>el.getBoundingClientRect().width-40),
      top('.product-affiliate-value')-top('#product-notification-number'),
      top('.product-rate-heading > span')-top('.product-registration-heading label'),
      top('.product-standard-rate-note')-top('.product-registration-optional'),
      top('.product-rate-heading > span')-top('.product-standard-rate-note'),
      top('[aria-label="Trạng thái tiếp thị"]')-top('.product-evidence-grid .product-evidence-body'),
      top('.product-sample-setting > header')-top('.product-evidence-grid > div:last-child header'),
      top('#product-sample-quota')-top('.product-evidence-grid > div:last-child .product-proof-upload')
    ];
  });
  assert.ok(offsets.every(n=>Math.abs(n)<=1),JSON.stringify(offsets));
}
await page.setViewport({width:1280,height:680});
await page.click('.product-policy-inline svg');
const checkPolicyCenter=()=>page.waitForFunction(()=>{
  const box=document.querySelector('.product-entry-industry-dialog')?.getBoundingClientRect();
  return box && box.width>450 && Math.abs(box.left+box.right-innerWidth)<3 && Math.abs(box.top+box.bottom-innerHeight)<3;
});
await checkPolicyCenter();
assert.match(await page.$eval('.product-commission-example',el=>el.textContent),/20.000/);
await page.click('.product-commission-example .price-estimate-help');
await page.waitForFunction(()=>document.body.innerText.includes('Hai mức này không cộng dồn'));
await page.keyboard.press('Escape');
await page.waitForSelector('.product-help-popover',{hidden:true});
await clickText('Đóng','.product-entry-industry-dialog');
await page.setViewport({width:1536,height:728});
await page.click('.product-policy-inline button');
await checkPolicyCenter();
await shot('06a-commission-help');
await clickText('Đóng','.product-entry-industry-dialog');
await page.setViewport({width:1440,height:1000});
await shot('06-publish');
const publishLayout=await page.evaluate(()=>{
 const body=document.querySelector('.product-editor-v2 .modal-scroll-body');
 const left=document.querySelector('#product-section-affiliate').getBoundingClientRect();
 const right=document.querySelector('#product-section-legal').getBoundingClientRect();
 const summary=document.querySelector('.product-review-summary').getBoundingClientRect();
 return {sameRow:left.y===right.y,equalWidth:left.width===right.width,equalHeight:left.height===right.height,overflow:body.scrollHeight>body.clientHeight+1,summaryVisible:summary.bottom<=body.getBoundingClientRect().bottom+1};
});
assert.deepEqual(publishLayout,{sameRow:true,equalWidth:true,equalHeight:true,overflow:false,summaryVisible:true});
assert.equal(await page.$$eval('.product-publish-step .product-help-trigger',els=>els.length),0);
assert.equal(await page.$$eval('.product-evidence-add-link',els=>els.length),1);
await page.click('[aria-label="Trạng thái tiếp thị"]');
await page.waitForSelector('[role="option"]');
await page.evaluate(()=>[...document.querySelectorAll('[role="option"]')].find(el=>el.textContent.trim()==='Không tham gia tiếp thị').click());
assert.match(await page.$eval('[aria-label="Trạng thái tiếp thị"]',el=>el.textContent),/Không tham gia/);

await page.waitForFunction(()=>document.querySelector('.product-proof-file strong')?.textContent==='hoa-don-cu.png');
assert.match(await page.$eval('.product-proof-file small',el=>el.textContent),/PNG.*2 KB/);
await page.click('.product-proof-file button[aria-label="Xóa ảnh minh chứng 1"]');
await page.$eval('#origin-proof-images',async input=>{
 const canvas=document.createElement('canvas');canvas.width=2;canvas.height=2;canvas.getContext('2d').fillRect(0,0,2,2);
 const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
 const transfer=new DataTransfer();transfer.items.add(new File([blob],'nguon-goc.png',{type:'image/png'}));input.files=transfer.files;input.dispatchEvent(new Event('change',{bubbles:true}));
});
await page.waitForSelector('.product-proof-uploading');
assert.equal(await page.$$eval('.product-proof-uploading',els=>els.length),1);
assert.equal(await page.$eval('#origin-proof-images',el=>el.closest('section').querySelector('[aria-busy]').getAttribute('aria-busy')),'true');
assert.equal(await page.$eval('#label-proof-images',el=>el.closest('section').querySelector('[aria-busy]').getAttribute('aria-busy')),'false');
assert.match(await page.$eval('#label-proof-images',el=>el.closest('section').textContent),/Tải nhãn sản phẩm/);
assert.match(await page.$eval('.product-proof-uploading',el=>el.textContent),/nguon-goc.png/);
await page.waitForSelector('.product-proof-failed');
assert.match(await page.$eval('.product-proof-failed',el=>el.textContent),/nguon-goc.png/);
await clickText('Thử lại','.product-proof-failed');
await page.waitForSelector('.product-proof-failed',{hidden:true});
await page.waitForFunction(()=>document.querySelector('.product-proof-file strong')?.textContent==='nguon-goc.png');
assert.match(await page.$eval('.product-proof-file small',el=>el.textContent),/PNG.*KB/);
await page.waitForFunction(()=>!document.querySelector('.product-editor-actions button:last-child').disabled);
await page.click('.product-proof-file button[aria-label="Xóa ảnh minh chứng 1"]');
assert.equal(await page.$$('.product-proof-file').then(els=>els.length),0);


assert.equal(await page.$eval('.product-sample-switch input',el=>el.checked),true);
await page.click('button[form="product-editor-form"]'); await page.waitForSelector('#product-editor-form',{hidden:true});
assert.equal(writes.length, 1); const saved = JSON.parse(writes[0].body); assert.equal(saved.customCommissionRate, undefined); assert.equal(saved.isAffiliateEnabled, false); assert.equal(saved.floorPrice, 100000); assert.equal(saved.sampleEnabled, true); assert.equal(saved.variants[0].attributes.keyActives, 'Panthenol');assert.equal(saved.origin,'Canada');assert.equal(saved.variants[0].attributes.shelfLife,'36 tháng');assert.equal(saved.variants[0].attributes.notificationNumber,'123/CBMP');assert.equal(saved.variants[0].attributes.packageWeight,'250');
// A draft opens the internal preview instead of a public browser tab.
await page.click('.product-table tbody tr:nth-child(3) .catalog-detail');await page.waitForSelector('.product-preview-v2');await page.setViewport({width:1536,height:728});
assert.ok(await page.$eval('.product-preview-v2',el=>el.getBoundingClientRect().width===928),'preview uses shared width');
assert.ok(await page.$eval('.product-preview-body',el=>el.scrollHeight<=el.clientHeight+2),'preview summary fits a laptop without a clipped bottom');
await page.click('.product-preview-variants button:last-child');
assert.match(await page.$eval('.product-preview-sku',el=>el.textContent),/SORA-200/);
await shot('07-preview-laptop');
await page.setViewport({width:1717,height:916});
assert.equal(await page.$eval('.product-preview-gallery > img',el=>Math.round(el.getBoundingClientRect().height)),413);
assert.equal(await page.$eval('.product-preview-thumbnails button',el=>Math.round(el.getBoundingClientRect().height)),86);
await shot('07-preview');
await page.keyboard.press('Escape');await page.setViewport({width:1440,height:1000});
await page.setViewport({width:1717,height:916});await page.click('.product-table tbody .product-row-actions > button[aria-expanded]');await clickText('Video KOL','.product-row-menu');await page.waitForSelector('.kol-video-picker-item');await shot('08-video'); assert.ok(await page.$eval('.kol-video-actions',el=>{const r=el.getBoundingClientRect(),m=el.closest('[role=dialog]').getBoundingClientRect();return r.bottom<=m.bottom && r.top>=m.top}), 'video action footer must remain visible inside the dialog');await clickText('Từ chối','.kol-video-actions');await page.waitForSelector('.product-video-decision');await shot('09-video-rejection');await page.keyboard.press('Escape');assert.ok(await page.$('.product-video-v2'));await page.setViewport({width:1536,height:728});
await page.click('[aria-label="Trang video sau"]');
await page.waitForSelector('.kol-video-picker-item[data-status="SAMPLE_RECORD"]',{visible:true});
await page.evaluate(()=>document.querySelector('.kol-video-picker-item[data-status="SAMPLE_RECORD"]').click());
await page.waitForFunction(()=>document.querySelector('.kol-video-metadata')?.textContent.includes('KOL mẫu'));
assert.equal(await page.$$eval('.kol-video-actions button',els=>els.some(el=>el.textContent.trim()==='Duyệt')),false);
assert.ok(await page.$eval('.kol-video-review-list',el=>el.scrollHeight<=el.clientHeight+2),'sample video metadata and source must fit without a hidden bottom section');
await page.click('button.kol-video-poster');
assert.match(await page.$eval('.kol-video-embed',el=>el.src),/^https:\/\/www\.tiktok\.com\/player\/v1\/6718335390845095173/);
const fixedVideoFrame=await geometry('.product-video-v2');
await page.hover('.kol-video-player');await page.mouse.wheel({deltaY:550});
assert.deepEqual(await geometry('.product-video-v2'),fixedVideoFrame,'wheel does not move or resize the outer video frame');
assert.ok(await page.$eval('.kol-video-review-list',el=>el.scrollTop===0),'video body is not vertically scrollable');
await page.click('[aria-label="Trang video trước"]');
assert.deepEqual(await geometry('.product-video-v2'),fixedVideoFrame,'switching sample and pending videos preserves the frame');
await shot('08a-video-sample-laptop');
await page.click('[aria-label="Đóng cửa sổ duyệt video"]');
await page.setViewport({width:1440,height:1000});
await clickText('Đánh giá','.catalog-head');await page.waitForSelector('.review-row');await shot('10-reviews');assert.equal(await page.$$eval('.review-row',els=>els.length),2);
assert.match(await page.$eval('.review-dialog-title',el=>el.textContent),/7 đánh giá/);
await page.setViewport({width:1536,height:728});
await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
const reviewLayout=await page.evaluate(()=>{const list=document.querySelector('.review-list'),author=document.querySelector('.review-author'),avatar=author.querySelector('.review-author-avatar').getBoundingClientRect(),name=author.querySelector('strong').getBoundingClientRect(),footer=document.querySelector('.review-workspace-footer').getBoundingClientRect(),nav=document.querySelector('.review-pagination').getBoundingClientRect();return {fits:list.scrollHeight<=list.clientHeight+2,horizontal:name.left>avatar.right,centered:Math.abs((nav.left+nav.right)/2-(footer.left+footer.right)/2)<2};});
assert.equal(reviewLayout.horizontal,true);assert.equal(reviewLayout.centered,true);assert.equal(reviewLayout.fits,true);
await shot('10a-reviews-laptop');
await page.setViewport({width:1440,height:1000});
await clickText('Trả lời khách hàng','.review-row');await page.waitForSelector('.product-review-action-dialog');
await page.setViewport({width:1536,height:728});
await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
assert.ok(await page.$eval('.review-reply-reference',el=>el.getBoundingClientRect().width<=518));
assert.ok(await page.$eval('.review-reply-reference .modal-scroll-body',el=>el.scrollHeight<=el.clientHeight+2));
assert.ok(await page.$('.review-reply-avatar'));
assert.match(await page.$eval('.review-reply-reference .modal-header',el=>el.textContent),/Phản hồi từ Sora/);
assert.ok(await page.$eval('.review-reply-footer',el=>el.getBoundingClientRect().bottom<=innerHeight));
await shot('11-reply');
assert.equal(await page.$$('.review-reply-templates button').then(items=>items.length),3);
await clickText('Cảm ơn','.review-reply-templates');
assert.match(await page.$eval('.review-reply-reference textarea',el=>el.value),/cảm ơn bạn/);
assert.ok(await page.$('.review-reply-reference'));
await page.$eval('.review-reply-reference textarea',el=>{Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(el,'');el.dispatchEvent(new Event('input',{bubbles:true}));});
await page.type('.product-review-action-dialog textarea','Cảm ơn bạn đã tin tưởng cửa hàng.');await clickText('Gửi phản hồi','.product-review-action-dialog');await page.waitForSelector('.product-review-action-dialog',{hidden:true});assert.ok(await page.$('.review-management-dialog'));
await clickText('Sửa phản hồi','.review-row');await page.waitForSelector('.product-review-action-dialog');assert.match(await page.$eval('.product-review-action-dialog textarea',el=>el.value),/Cảm ơn/);await page.keyboard.press('Escape');assert.ok(await page.$('.review-management-dialog'));
await clickText('Báo cáo vi phạm','.review-row');await page.waitForSelector('.product-review-action-dialog');
await page.setViewport({width:1536,height:728});
await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
assert.ok(await page.$eval('.review-report-reference',el=>el.getBoundingClientRect().width<=502));
assert.ok(await page.$eval('.review-report-footer',el=>el.getBoundingClientRect().bottom<=innerHeight));
assert.ok(await page.$eval('.review-report-reference .modal-scroll-body',el=>el.scrollHeight<=el.clientHeight+2));
await shot('12-report');
await page.$eval('.review-evidence-upload input', el => {const transfer=new DataTransfer();transfer.items.add(new File(['proof'], 'minh-chung.png', {type:'image/png'}));el.files=transfer.files;el.dispatchEvent(new Event('change',{bubbles:true}));});
await page.waitForFunction(()=>document.querySelector('.review-evidence-files')?.textContent.includes('minh-chung.png'));
const reportFrameBefore = await geometry('.review-report-reference');
await page.click('.review-report-reference [aria-label="Lý do báo cáo"]');
await page.waitForSelector('.review-report-reference-menu');
await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
await shot('12a-report-reason-and-evidence');
assert.deepEqual(await geometry('.review-report-reference'), reportFrameBefore);
await page.setViewport({width:1280,height:640});
await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
assert.ok(await page.$eval('.review-report-reference .modal-scroll-body',el=>el.scrollHeight<=el.clientHeight+2));
await shot('12b-report-short-screen');
await page.setViewport({width:1536,height:728});
await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
assert.ok(await page.$eval('.review-report-reference-menu',el=>{const list=el.querySelector('div');return !list || list.scrollHeight<=list.clientHeight+2;}));
assert.ok(await page.$eval('.review-report-reference .review-action-notice',el=>el.getBoundingClientRect().bottom <= document.querySelector('.review-report-reference .modal-footer').getBoundingClientRect().top));
assert.ok(await page.$eval('.review-report-footer',el=>el.getBoundingClientRect().bottom<=innerHeight));
await page.keyboard.press('Escape');
assert.ok(await page.$('.review-report-reference'));

await page.type('.review-action-description textarea','Nội dung cần được bộ phận vận hành xem xét.');
await page.click('.review-report-links summary');
assert.ok(await page.$eval('.review-report-reference .modal-scroll-body',el=>el.scrollHeight<=el.clientHeight+2));
assert.deepEqual(await geometry('.review-report-reference'), reportFrameBefore);
await page.type('.review-report-evidence textarea','http://invalid.example.test');await clickText('Gửi báo cáo','.product-review-action-dialog');
assert.equal(writes.length,3);assert.match(await page.$eval('.review-action-form-help',el=>el.textContent),/HTTPS/);
await page.$eval('.review-report-evidence textarea',el=>{Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(el,'https://example.test/proof');el.dispatchEvent(new Event('input',{bubbles:true}));});
await clickText('Gửi báo cáo','.product-review-action-dialog');await page.waitForSelector('.product-review-action-dialog',{hidden:true});assert.equal(reviews[0].reports[0].images[0],'https://evidence.example.test/proof.png');await clickText('Đóng','.review-workspace-footer');await page.waitForSelector('.review-management-dialog',{hidden:true});
await page.evaluate(()=>document.querySelector('.product-row-actions > button:last-child').click());await page.waitForSelector('.product-row-menu');await clickText('Tạm ngừng','.product-row-menu');await page.waitForSelector('.product-pause-dialog');
assert.equal(await page.$$eval('.product-pause-summary > div',els=>els.length),3);
assert.match(await page.$eval('.product-pause-summary',el=>el.textContent),/50.*2.*Sora/s);
assert.equal(await page.$eval('.product-pause-dialog .modal-header',el=>el.textContent.includes('Ngừng bán và giữ nguyên')),false);
assert.ok(await page.$eval('.product-pause-dialog',el=>el.getBoundingClientRect().width<=534));
await shot('13-pause');await page.keyboard.press('Escape');
await page.setViewport({width:390,height:844});await shot('14-mobile-list');assert.equal(await page.$eval('body',el=>el.scrollWidth<=innerWidth+1),true);
await page.click('.product-add-button');await page.waitForSelector('#product-editor-form');await shot('15-mobile-editor');assert.equal((await geometry('.product-editor-v2')).overflow,false);await page.keyboard.press('Escape');
await clickText('Đánh giá','.catalog-head');await page.waitForSelector('.review-row');await shot('16-mobile-reviews');assert.equal((await geometry('.review-management-dialog')).overflow,false);await page.evaluate(()=>[...document.querySelectorAll('.review-quick-filters button')].find(button=>button.textContent.startsWith('Chưa phản hồi')).click());await clickText('Trả lời khách hàng','.review-row');await page.waitForSelector('.product-review-action-dialog');await shot('17-mobile-reply');assert.equal((await geometry('.product-review-action-dialog')).overflow,false);
// Compact-entry tools are real interactions, without creating or publishing a product.
await page.keyboard.press('Escape');await clickText('Đóng','.review-workspace-footer');
await page.setViewport({width:1536,height:728});await page.click('.product-add-button');await page.waitForSelector('.product-information-workspace');
assert.equal(await page.$('#product-fixed-category'),null);
await page.$eval('#product-section-basic input[placeholder="Nhập tên sản phẩm"]',el=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,'Bản nháp kiểm tra');el.dispatchEvent(new Event('input',{bubbles:true}));});
await clickText('Lưu nháp','.product-editor-actions');await page.waitForFunction(()=>document.querySelector('.product-entry-tools')?.textContent.includes('Khôi phục nháp'));
await page.keyboard.press('Escape');await page.waitForSelector('#product-editor-form',{hidden:true});await page.evaluate(()=>document.querySelector('.product-add-button').click());await shot('18a-reopen-draft');await page.waitForSelector('.product-information-workspace');
assert.equal(await page.$eval('#product-section-basic input[placeholder="Nhập tên sản phẩm"]',el=>el.value),'');
await clickText('Nhập từ ảnh nhãn','.product-entry-start-actions');await page.waitForSelector('.product-label-reader');assert.equal(await page.$eval('.product-label-reader .product-primary',el=>el.disabled),true);await clickText('Hủy','.product-label-reader');await page.waitForSelector('.product-label-reader',{hidden:true});assert.equal(await page.$('.product-read-label'),null);
await clickText('Khôi phục nháp','.product-entry-tools');
assert.equal(await page.$eval('#product-section-basic input[placeholder="Nhập tên sản phẩm"]',el=>el.value),'Bản nháp kiểm tra');
await clickText('Chọn từ danh mục nội bộ','.product-entry-tools');await page.waitForSelector('.product-catalogue-list');await clickText('Dùng thông tin','.product-catalogue-list');
await page.waitForSelector('.product-catalogue-dialog',{hidden:true});assert.equal(await page.$eval('#product-section-basic input[placeholder="Nhập tên sản phẩm"]',el=>el.value),'Sữa rửa mặt từ danh mục');
await clickText('Soạn từ thông tin đã xác nhận','.product-information-workspace');await page.waitForSelector('.product-description-dialog');
assert.equal(await page.$eval('.product-description-dialog .product-primary',el=>el.disabled),true);
await page.click('.product-description-confirm input');await clickText('Dùng mô tả này','.product-description-dialog');await page.waitForSelector('.product-description-dialog',{hidden:true});
assert.match(await page.$eval('#product-section-basic textarea',el=>el.value),/Thành phần/);
assert.ok(await page.$eval('.product-editor-v2 .modal-scroll-body',el=>el.scrollHeight<=el.clientHeight+2));
const compactFields=await page.evaluate(()=>{const group=document.querySelector('#product-group').getBoundingClientRect(),sku=document.querySelector('.product-sku-field input').getBoundingClientRect();return Math.abs(group.top-sku.top)<2&&Math.abs(group.height-sku.height)<2;});
await shot('18-fields-check');
assert.match(await checkIdentity(),/^[A-Z]+-[A-Z0-9]{5}$/);
assert.equal(compactFields,true);
await shot('18-compact-entry');
await clickText('Nhập từ ảnh nhãn','.product-entry-start-actions');await page.waitForSelector('.product-label-reader');await shot('18b-label-reader-empty');
await page.$eval('.product-label-file input',async input=>{const canvas=document.createElement('canvas');canvas.width=1600;canvas.height=720;const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,1600,720);ctx.fillStyle='black';ctx.font='48px Arial';['Tên sản phẩm: Sữa rửa mặt dịu nhẹ','Xuất xứ: Hàn Quốc','Thành phần: Glycerin, Panthenol','Bảo quản: Nơi khô ráo'].forEach((line,i)=>ctx.fillText(line,60,120+i*130));const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));const transfer=new DataTransfer();transfer.items.add(new File([blob],'nhan-san-pham.png',{type:'image/png'}));input.files=transfer.files;input.dispatchEvent(new Event('change',{bubbles:true}));});
await clickText('Đọc ảnh','.product-label-reader');await page.waitForSelector('.product-label-fields',{timeout:60000});
assert.match(await page.$eval('[aria-label="Thông tin đọc được: Xuất xứ"]',el=>el.value),/Hàn Quốc/);
assert.match(await page.$eval('[aria-label="Thông tin đọc được: Thành phần / cấu tạo"]',el=>el.value),/Panthenol/);
const labelPhotoSize=await page.$eval('.product-label-reader',el=>{const r=el.getBoundingClientRect();return {height:r.height,width:r.width,top:r.top};});
await page.click('.product-label-source-tabs [data-source="text"]');
assert.deepEqual(await page.$eval('.product-label-reader',el=>{const r=el.getBoundingClientRect();return {height:r.height,width:r.width,top:r.top};}),labelPhotoSize);
await page.waitForFunction(()=>{const el=document.querySelector('#product-label-raw-text');return el&&el.clientHeight>=el.scrollHeight-2;});
assert.equal(await page.$eval('#product-label-raw-text',el=>getComputedStyle(el).overflowY),'hidden');
await page.$eval('#product-label-raw-text',el=>{const set=Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set;set.call(el,el.value+'\n'+Array.from({length:20},(_,i)=>'Dòng OCR bổ sung '+i).join('\n'));el.dispatchEvent(new Event('input',{bubbles:true}));});
await page.waitForFunction(()=>{const el=document.querySelector('#product-label-raw-text');return el.clientHeight>=el.scrollHeight-2&&el.clientHeight>500;});
assert.deepEqual(await page.$eval('.product-label-reader',el=>{const r=el.getBoundingClientRect();return {height:r.height,width:r.width,top:r.top};}),labelPhotoSize);
assert.match(await page.$eval('.product-label-raw-content',el=>el.textContent),/Chưa điền vào sản phẩm/);await shot('19b-ocr-text-panel');await clickText('Trích lại thông tin','.product-label-raw-actions');assert.match(await page.$eval('[aria-label="Thông tin đọc được: Xuất xứ"]',el=>el.value),/Hàn Quốc/);await page.click('.product-label-source-tabs [data-source="image"]');await shot('19-label-reader-real-ocr');assert.equal(await page.$eval('.product-label-reader .product-primary',el=>el.disabled),true);await page.click('.product-label-confirm input');await page.click('.product-label-reader .product-primary');await page.waitForSelector('.product-label-reader',{hidden:true});
await clickText('Lưu nháp','.product-editor-actions');await page.waitForFunction(()=>Object.keys(localStorage).some(key=>key.startsWith('scanms:product-draft:')&&localStorage.getItem(key).includes('Hàn Quốc')));
// Switch the mocked saved category reserve, while actual payout policy stays 10–13%.
entryPolicy={...entryPolicy,version:'industry-v1',mode:'CATEGORY_RESERVE',categoryPolicy:{baseRate:12,shopApprovalMaxRate:18,adminCeilingRate:25,maxVoucherRate:10,maxMonthlyBonusRate:5,tierMultipliers:{bronze:1,silver:1.08,gold:1.16,diamond:1.25},version:'industry-v1'},actual:{baseRate:12,approvalThreshold:18,maxRate:25,version:'industry-v1',tierRates:{bronze:12,silver:13,gold:13.9,diamond:15}},categoryTierRates:{bronze:12,silver:13,gold:13.9,diamond:15},pricing:{voucherPercent:10,commissionPercent:25,monthlyBonusPercent:5},note:'Sản phẩm kế thừa hoa hồng và hệ số bậc từ chính sách ngành đã được Admin cấu hình.'};
await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
// Complete a new product after real OCR; blank floors must remain blank.
await page.waitForSelector('.product-editor-actions .product-step-primary:enabled');
await clickText('Tiếp tục','.product-editor-actions');await page.waitForSelector('#product-variants-panel:not([hidden])');
assert.equal(await page.$eval('.product-variant-table input[placeholder="100.000"]',el=>el.value),'');await page.waitForFunction(()=>document.querySelector('.product-pricing-policy-note')?.textContent.includes('Ngân sách thưởng tháng 5%'));await page.click('.product-entry-industry button');await page.waitForSelector('.product-entry-industry-dialog');assert.match(await page.$eval('.product-entry-industry-dialog',el=>el.textContent),/13.9%/);await shot('19a-industry-policy');await clickText('Đóng','.product-entry-industry-dialog');
const setValue=async(selector,value)=>page.$eval(selector,(el,value)=>{Object.getOwnPropertyDescriptor(el.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype,'value').set.call(el,value);el.dispatchEvent(new Event('input',{bubbles:true}));},value);
await setValue('.product-variant-table input[placeholder="100.000"]','80000');
await setValue('.product-variant-table input[placeholder="200.000"]','200000');
await setValue('.product-variant-table input[placeholder="Nhập tồn kho"]','10');
await page.click('#product-specs-tab');await setValue('[aria-label="Hạn sử dụng"]','36');
await page.click('#product-shipping-tab');
for(const [label,value] of [['Cân nặng (g)','250'],['Dài (cm)','15'],['Rộng (cm)','10'],['Cao (cm)','5']])await setValue(`[aria-label="${label}"]`,value);
await clickText('Tiếp tục','.product-editor-actions');await page.waitForSelector('#product-section-legal');
await setValue('#product-notification-number','123/CBMP');
assert.equal(await page.$eval('.product-sample-switch input',el=>el.checked),true);
assert.ok(await page.$('#sample-quota-hint'));
await setValue('#product-sample-quota','5');
assert.equal(await page.$('#sample-quota-hint'),null);
assert.match(await page.$eval('.product-label-status',el=>el.textContent),/mục khớp/);
await shot('20-entry-proof-comparison');assert.ok(await page.$eval('.product-editor-v2 .modal-scroll-body',el=>el.scrollHeight<=el.clientHeight+2),'short desktop publish layout stays fully visible');
// Changing a label fact must affect readiness and require an explanation.
await clickText('Quay lại','.product-editor-actions');await page.click('#product-specs-tab');
await page.click('[aria-haspopup="listbox"][aria-label="Xuất xứ"]');await page.waitForSelector('[role="option"]');
await page.evaluate(()=>[...document.querySelectorAll('[role="option"]')].find(el=>el.textContent.trim()==='Việt Nam').click());
await page.click('#product-shipping-tab');await clickText('Tiếp tục','.product-editor-actions');await page.waitForSelector('.product-review-readiness');
assert.match(await page.$eval('.product-review-readiness',el=>el.textContent),/Cần bổ sung/);
await page.click('.product-submit-issues summary');assert.match(await page.$eval('.product-submit-issues',el=>el.textContent),/khác ảnh nhãn/);await shot('20b-missing-items');await page.click('.product-submit-issues li button span');
await page.waitForSelector('.product-label-comparison-dialog');await setValue('[aria-label="Giải thích thông tin khác nhãn"]','Đã đối chiếu nhãn phụ và chứng từ nguồn gốc, chờ người vận hành xác nhận.');
assert.match(await page.$eval('.product-review-readiness',el=>el.textContent),/Đủ thông tin/);await shot('20a-label-comparison-dialog');await clickText('Xong','.product-label-comparison-dialog');
await page.click('button[form="product-editor-form"]');await page.waitForSelector('#product-editor-form',{hidden:true});
const created=JSON.parse(writes.at(-1).body);assert.equal(writes.at(-1).path,'/api/products');
assert.equal(created.variants[0].attributes.notificationNumber,'123/CBMP');assert.equal(created.variants[0].attributes.shelfLife,'36 tháng');
assert.match(created.variants[0].attributes.labelReadText,/Hàn Quốc/);assert.ok(created.labelProofImages.includes(created.variants[0].attributes.labelReadImage));assert.match(created.variants[0].attributes.labelReviewNote,/nhãn phụ/);
assert.equal(created.variants[0].floorPrice,80000);assert.equal(created.variants[0].attributes.packageWeight,'250');
assert.deepEqual(errors,[]);assert.equal(writes.length,5);assert.match(writes[1].path,/\/reply$/);assert.match(writes[3].path,/\/report$/);
}finally{await browser.close();}});
