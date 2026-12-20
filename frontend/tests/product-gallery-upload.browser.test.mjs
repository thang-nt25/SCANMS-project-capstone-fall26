import test from 'node:test';
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';

const base = process.env.GHN_UI_TEST_URL;
test('product gallery: immediate previews, bounded parallel uploads, ordered results, partial failures and cancellation', { skip: !base, timeout: 45000 }, async () => {
  const origin = new URL(base).origin;
  assert.ok(['localhost','127.0.0.1'].includes(new URL(origin).hostname));
  const browser = await puppeteer.launch({ executablePath:'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',headless:true });
  try {
    const page = await browser.newPage(); page.setDefaultTimeout(10000); await page.setViewport({width:1536,height:900});
    const errors=[], pending=[], uploads=[], writes=[];
    let active=0, maxActive=0;
    const store={id:'fixture-store',name:'Fixture Shop',categoryName:'Mỹ phẩm & Chăm sóc da chuyên sâu',isVerified:true,isActive:true,onboardingStatus:'VERIFIED'};
    await page.evaluateOnNewDocument(store=>{
      localStorage.setItem('token','fixture-only'); localStorage.setItem('user',JSON.stringify({id:'fixture-owner',role:'SHOP_MANAGER',stores:[store]}));
      window.__revoked=[];const revoke=URL.revokeObjectURL.bind(URL);URL.revokeObjectURL=url=>{window.__revoked.push(url);revoke(url);};
    },store);
    page.on('pageerror',e=>{if(e.message!=='WebSocket closed without opened.')errors.push(e.message);});
    await page.setRequestInterception(true);
    page.on('request',async req=>{
      const url=new URL(req.url());
      if(url.pathname==='/src/services/chat-socket.service.ts')return req.respond({contentType:'application/javascript',body:'const s={on(){return this},off(){return this},emit(){},connect(){return this}};export const getChatSocket=()=>s;export const isChatSocketAuthenticated=()=>false;export const disconnectChatSocket=()=>{};'});
      if(url.pathname==='/product-upload-fixture')return req.respond({contentType:'text/html',body:'<div id="root" style="padding:100px 24px 24px"></div><script type="module">import RefreshRuntime from "/@react-refresh";RefreshRuntime.injectIntoGlobalHook(window);window.$RefreshReg$=()=>{};window.$RefreshSig$=()=>type=>type;window.__vite_plugin_react_preamble_installed__=true;</script><script type="module" src="/tests/fixtures/product-management.tsx"></script>'});
      if(url.pathname.startsWith('/api/')) {
        if(url.pathname.startsWith('/api/upload/')) {
          const raw=await req.fetchPostData();const body=raw?.startsWith('--')?raw:Buffer.from(raw||'','base64').toString('utf8');const filename=body.match(/filename="([^"]+)"/)?.[1];
          const entry={req,filename,path:url.pathname};pending.push(entry);uploads.push(entry);active++;maxActive=Math.max(maxActive,active);return;
        }
        if(req.method()!=='GET')writes.push(url.pathname);
        const data=url.pathname==='/api/products'?{items:[],pagination:{totalPages:1}}:url.pathname==='/api/stores/my-store'?store:url.pathname==='/api/products/pricing-policy'?{voucherPercent:20,commissionPercent:25}:[];
        return req.respond({status:200,contentType:'application/json',body:JSON.stringify({data})});
      }
      if(url.hostname==='images.example.test')return req.respond({status:200,contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==','base64')});
      if(url.origin!==origin)return req.abort();return req.continue();
    });
    const wait=async condition=>{const deadline=Date.now()+8000;while(!condition()){if(Date.now()>deadline)throw Error('Timed out waiting for upload state');await new Promise(r=>setTimeout(r,25));}};
    const finish=async(entry,failed=false)=>{active--;const i=pending.indexOf(entry);if(i>=0)pending.splice(i,1);try{await entry.req.respond({status:failed?400:201,contentType:'application/json',body:JSON.stringify(failed?{message:'Ảnh không hợp lệ.'}:{data:{secureUrl:'https://images.example.test/'+entry.filename}})});}catch{/* An aborted request must not update the next form. */}};
    const select=async (names,selector='#bulk-images-input')=>page.$eval(selector,async(el,names)=>{
      const transfer=new DataTransfer();
      for(const name of names){const canvas=document.createElement('canvas');canvas.width=100;canvas.height=100;const c=canvas.getContext('2d');c.fillStyle='#d8bc82';c.fillRect(0,0,100,100);c.fillStyle='#231D15';c.fillText(name,10,50);const blob=await new Promise(r=>canvas.toBlob(r,'image/png'));transfer.items.add(new File([blob],name,{type:'image/png'}));}
      el.files=transfer.files;el.dispatchEvent(new Event('change',{bubbles:true}));
    },names);
    const close=()=>page.evaluate(()=>[...document.querySelectorAll('.product-editor-actions button')].find(e=>e.textContent.trim()==='Hủy bỏ').click());
    await page.goto(origin+'/product-upload-fixture',{waitUntil:'networkidle0'});await page.click('.product-add-button');await page.waitForSelector('#product-editor-form');
    await select(['photo-0.png','photo-1.png','photo-2.png','photo-3.png','photo-4.png']);
    await wait(()=>uploads.length===3);assert.equal(active,3);
    assert.equal(await page.$$eval('.product-workspace-toast',els=>els.length),0);
    assert.match(await page.$eval('.product-gallery-feedback',e=>e.textContent),/Đang/);
    assert.equal(await page.$eval('.product-gallery-feedback',e=>!!e.querySelector('.animate-spin')),true);
    assert.doesNotMatch(await page.$eval('.product-gallery-feedback',e=>e.textContent),/thành công/);
    await new Promise(resolve=>setTimeout(resolve,3200));
    assert.equal(await page.$$eval('.product-workspace-toast',els=>els.length),0);
    assert.equal(await page.$$eval('#product-section-media img[src^="blob:"]',elements=>elements.length),5);
    assert.equal(await page.$$eval('.product-editor-actions button',buttons=>buttons.find(button=>button.textContent.trim()==='Tiếp tục')?.disabled),true);
    assert.match(await page.$eval('.product-gallery-feedback',e=>e.textContent),/Đang tải/);
    await page.type('input[placeholder="Nhập tên sản phẩm"]','Có thể nhập khi đang tải ảnh');
    assert.equal(pending.find(e=>e.filename==='photo-0.png')?.path,'/api/upload/product-cover');
    await finish(pending.find(e=>e.filename==='photo-2.png'));await wait(()=>uploads.length===4);
    await finish(pending.find(e=>e.filename==='photo-0.png'));await wait(()=>uploads.length===5);
    while(pending.length)await finish(pending.at(-1));
    await page.waitForFunction(()=>document.querySelector('.product-gallery-feedback')?.textContent.includes('Đã tải 5 ảnh thành công.'));
    assert.equal(maxActive,3);
    assert.equal(await page.$$eval('.product-workspace-toast',elements=>elements.length),1);
    assert.equal(await page.$eval('.product-workspace-toast',el=>el.textContent.trim()),'Đã tải 5 ảnh thành công.');
    assert.deepEqual(await page.$$eval('.product-extra-image img',els=>els.map(e=>e.src.split('/').at(-1))),['photo-1.png','photo-2.png','photo-3.png','photo-4.png']);
    assert.ok(await page.evaluate(()=>window.__revoked.length>=5));
    assert.equal(await page.evaluate(()=>document.body.textContent.includes('Đã tải ảnh chính (ảnh bìa) thành công!')),false);
    assert.equal(writes.length,0);
    // A failed cover must not discard the supplementary photos that did upload.
    await close();await page.click('.product-add-button');await select(['bad-cover.png','good-a.png','good-b.png']);
    await wait(()=>pending.length===3);await finish(pending.find(e=>e.filename==='bad-cover.png'),true);while(pending.length)await finish(pending.at(-1));
    await page.waitForFunction(()=>document.querySelector('.product-gallery-feedback')?.textContent.includes('Đã tải 2/3 ảnh.'));
    assert.equal(await page.$$eval('.product-workspace-toast',elements=>elements.length),1);
    assert.match(await page.$eval('.product-workspace-toast',el=>el.textContent),/Đã tải 2\/3 ảnh/);
    assert.equal(await page.$$eval('.product-extra-image img',els=>els.length),2);
    assert.equal(await page.$$eval('.product-cover-dropzone img',els=>els.length),0);
    // Cancelling an in-flight upload cannot populate a newly opened product.
    await close();await page.click('.product-add-button');await select(['cancelled.png']);await wait(()=>pending.length===1);
    await close();await page.click('.product-add-button');while(pending.length)await finish(pending[0]);
    assert.equal(await page.$$eval('#product-section-media img',els=>els.length),0);
    assert.equal(await page.$$eval('.product-workspace-toast .animate-spin',els=>els.length),0);
    assert.match(await page.$eval('.product-media-count',e=>e.textContent),/0\/5/);
    await select(['single-cover.png'],'#main-image-input');await wait(()=>pending.length===1);
    assert.equal(pending[0].path,'/api/upload/product-cover');await finish(pending[0]);
    await page.waitForFunction(()=>document.querySelector('.product-gallery-feedback')?.textContent==='Đã tải 1 ảnh thành công.');
    assert.equal(await page.evaluate(()=>document.body.textContent.includes('Đã tải ảnh chính (ảnh bìa) thành công!')),false);
    assert.equal(await page.$$eval('.product-workspace-toast',elements=>elements.length),1);
    assert.equal(await page.$eval('.product-workspace-toast',el=>el.textContent.trim()),'Đã tải 1 ảnh thành công.');
    // Optimisation reduces large catalogue photos; small originals remain intact.
    const optimised=await page.evaluate(async()=>{
      const {prepareProductUploadImage}=await import('/src/utils/product-upload-image.ts');
      const canvas=document.createElement('canvas');canvas.width=3000;canvas.height=1500;const c=canvas.getContext('2d');const g=c.createLinearGradient(0,0,3000,1500);g.addColorStop(0,'#C59B58');g.addColorStop(1,'white');c.fillStyle=g;c.fillRect(0,0,3000,1500);
      const blob=await new Promise(r=>canvas.toBlob(r,'image/png'));const file=new File([blob],'large.png',{type:'image/png'});const result=await prepareProductUploadImage(file);const bitmap=await createImageBitmap(result);const measured={before:file.size,after:result.size,width:bitmap.width,height:bitmap.height};bitmap.close();
      canvas.width=32;canvas.height=32;const smallBlob=await new Promise(r=>canvas.toBlob(r,'image/png'));const small=new File([smallBlob],'small.png',{type:'image/png'});measured.smallUnchanged=(await prepareProductUploadImage(small))===small;return measured;
    });
    assert.ok(optimised.after<optimised.before);assert.ok(Math.max(optimised.width,optimised.height)<=1920);assert.equal(optimised.smallUnchanged,true);
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); }
});
