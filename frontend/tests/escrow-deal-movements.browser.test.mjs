import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'vite';
import puppeteer from 'puppeteer-core';
const entry=`import React from 'react';import {createRoot} from 'react-dom/client';import {EscrowMovements} from '/src/components/wallet/EscrowMovements.tsx';import {Modal} from '/src/components/ui/Modal.tsx';import api from '/src/services/api.ts';import '/src/index.css';
api.get=async()=>({data:{items:[{id:'base-entry',createdAt:'2026-12-03T05:00:00Z',transactionType:'COMMISSION_PENDING',balanceBucket:'PENDING',amount:'25000',balanceBefore:'30800',balanceAfter:'55800'}],total:1,page:1,limit:10,dealHold:{amount:'15000',status:'PENDING_KPI',isHeld:true},dealMovements:location.search.includes('legacy')?[]:[{id:'deal-entry',createdAt:'2026-12-03T05:00:00Z',kind:'HELD',amount:'15000',balanceBefore:'10000',balanceAfter:'25000'}]}});
const originalGet=api.get;api.get=async(...args)=>{const response=await originalGet(...args);response.data.walletBalances=location.search.includes('legacy')?{}:{'base-entry':{before:'40800',after:'65800'},'deal-entry':{before:'65800',after:'80800'}};if(location.search.includes('many')){const d=response.data;d.items=Array.from({length:5},(_,i)=>({...d.items[0],id:'wallet-'+i,amount:String(25000+i)}));d.total=5;d.dealMovements=Array.from({length:3},(_,i)=>({...d.dealMovements[0],id:'deal-'+i,amount:String(15000+i)}));}return response;};
createRoot(document.getElementById('root')).render(location.search.includes('many')?<Modal isOpen onClose={()=>{}} title="Chi tiết đối soát" stickyHeader className="!max-w-[880px] !rounded-lg" bodyClassName="!p-4" footer={<button>Đóng</button>}><EscrowMovements commissionId="commission"/></Modal>:<main style={{maxWidth:780,margin:'24px auto',padding:16}}><EscrowMovements commissionId="commission"/></main>);`;
test('Deal history shows held balance changes separately and never invents old before/after balances', {timeout:45000}, async()=>{
  const server=await createServer({cacheDir:'node_modules/.vite-qa-escrow-deal',server:{host:'127.0.0.1',port:5205,strictPort:true},plugins:[{name:'escrow-fixture',resolveId(id){if(id==='/qa.tsx')return id;},load(id){if(id==='/qa.tsx')return entry;},configureServer(s){s.middlewares.use(async(req,res,next)=>{if(!req.url?.startsWith('/qa?'))return next();res.setHeader('Content-Type','text/html');res.end(await s.transformIndexHtml('/qa','<meta name="viewport" content="width=device-width,initial-scale=1"><div id="root"></div><script type="module" src="/qa.tsx"></script>'));});}}]});
  await server.listen();let browser;
  try{
    browser=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
    const page=await browser.newPage();const errors=[];page.on('pageerror',e=>{if(!e.message.includes('WebSocket closed without opened'))errors.push(e.message);});
    for(const width of [1100,390]){
      await page.setViewport({width,height:850});await page.goto('http://127.0.0.1:5205/qa?new');
      await page.waitForSelector('[aria-label="Biến động Deal đang giữ"]');
      const text=await page.$eval('[aria-label="Biến động Deal đang giữ"]',e=>e.innerText);
      assert.match(text,/Ghi nhận/);assert.match(text,/\+15\.000/);
      assert.match(text,/Chờ KPI/);
      assert.match(text,/Chênh lệch Deal/);
      assert.equal((text.match(/15\.000/g)||[]).length,1);
      const dealBalance=await page.$eval('[aria-label="Biến động Deal đang giữ"] [aria-label="Tổng tiền ví KOL trước và sau bút toán"]',e=>e.innerText);
      const baseBalance=await page.$eval('[aria-label="Bút toán ví"] [aria-label="Tổng tiền ví KOL trước và sau bút toán"]',e=>e.innerText);
      assert.match(dealBalance,/65\.800.*80\.800/s);assert.match(baseBalance,/40\.800.*65\.800/s);
      assert.equal(await page.$$eval('[aria-label="Tổng tiền ví khi ghi nhận thù lao đơn này"]',e=>e.length),0);
      assert.ok(await page.$eval('[aria-label="Biến động tiền"]',e=>!e.innerText.includes('30.800')&&!e.innerText.includes('55.800')));
      assert.ok(await page.$eval('main',e=>e.scrollWidth<=e.clientWidth));
      await page.screenshot({path:'../.dev-runtime/escrow-deal-'+width+'.png'});
    }
    await page.goto('http://127.0.0.1:5205/qa?legacy');await page.waitForSelector('[aria-label="Biến động Deal đang giữ"]');
    assert.match(await page.$eval('[aria-label="Biến động Deal đang giữ"]',e=>e.innerText),/Khoản cũ chưa lưu/);
    assert.equal(await page.$$eval('[aria-label="Biến động Deal đang giữ"] article',e=>e.length),0);
    assert.equal(await page.$$eval('[aria-label="Tổng tiền ví khi ghi nhận thù lao đơn này"]',e=>e.length),0);
    for(const width of [1100,390]){
      await page.setViewport({width,height:width===390?420:600});await page.goto('http://127.0.0.1:5205/qa?many');
      await page.waitForSelector('[aria-label="Phân trang biến động tiền"]');
      assert.equal(await page.$$eval('[aria-label="Bút toán ví"] article',e=>e.length),1);
      assert.equal(await page.$$eval('[aria-label="Biến động Deal đang giữ"] article',e=>e.length),1);
      assert.equal(await page.$$eval('[aria-label="Biến động tiền"] *',els=>els.filter(e=>['auto','scroll'].includes(getComputedStyle(e).overflowY)&&e.scrollHeight>e.clientHeight+1).length),0);
      assert.ok(await page.$eval('[role="dialog"]',e=>e.scrollWidth<=e.clientWidth));
      if(width===390){
        const body=await page.$('.modal-scroll-body');await body.hover();await page.mouse.wheel({deltaY:700});
        await page.waitForFunction(()=>document.querySelector('.modal-scroll-body').scrollTop>0);
      }else assert.ok(await page.$eval('.modal-scroll-body',e=>e.scrollHeight<=e.clientHeight+1));
      await page.$eval('[aria-label="Phân trang biến động tiền"] button:last-child',e=>e.click());
      await page.waitForFunction(()=>document.querySelector('[aria-label="Phân trang biến động tiền"]').innerText.includes('2/5'));
      assert.equal(await page.$$eval('[aria-label="Biến động Deal đang giữ"] article',e=>e.length),1);
      for(let n=3;n<=5;n++){
        await page.$eval('[aria-label="Phân trang biến động tiền"] button:last-child',e=>e.click());
        await page.waitForFunction(n=>document.querySelector('[aria-label="Phân trang biến động tiền"]').innerText.includes(n+'/5'),{},n);
      }
      assert.equal(await page.$$eval('[aria-label="Bút toán ví"] article',e=>e.length),1);
      assert.ok(await page.$eval('[aria-label="Phân trang biến động tiền"] button:last-child',e=>e.disabled));
      await page.$eval('[aria-label="Phân trang biến động tiền"] button:first-child',e=>e.click());
      await page.waitForFunction(()=>document.querySelector('[aria-label="Phân trang biến động tiền"]').innerText.includes('4/5'));
      await page.screenshot({path:'../.dev-runtime/escrow-paged-'+width+'.png'});
    }
    assert.deepEqual(errors,[]);
  }finally{await browser?.close();await server.close();}
});
