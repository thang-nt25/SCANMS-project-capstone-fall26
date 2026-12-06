import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';
test('compact product rows retain full refund details on demand', {skip: !process.env.QA_BROWSER, timeout: 60000}, async()=>{
  const entry='/qa-product-details.tsx';
  const fixture=`import React from'react';import{createRoot}from'react-dom/client';import{EscrowProductRow}from'/src/components/wallet/EscrowProductRow.tsx';import'/src/index.css';
  createRoot(document.getElementById('root')).render(<div id="rows" style={{width:'min(420px, calc(100vw - 24px))',padding:10}}>{[
  {quantity:1,unitPrice:'390000',incomeState:'REFUNDED',returnId:'refund-case',product:{title:'Serum Dưỡng Trắng & Mờ Thâm Vitamin C 21.5% Sora'}},
  {quantity:1,unitPrice:'280000',incomeState:'ELIGIBLE',variant:{name:'Chai 30 ml (Tiêu chuẩn)'},product:{title:'Serum Dưỡng Trắng Mờ Thâm Vitamin C 15%'}}].map((line,i)=><EscrowProductRow key={i} line={line} showIncome/>)}</div>);`;
  const server=await createServer({server:{host:'127.0.0.1',port:5300,strictPort:true},plugins:[{name:'product-details',resolveId(id){if(id===entry)return id;},load(id){if(id===entry)return fixture;},configureServer(v){v.middlewares.use(async(req,res,next)=>{if(req.url!=='/qa-product-details')return next();res.setHeader('Content-Type','text/html');res.end(await v.transformIndexHtml('/qa-product-details','<div id="root"></div><script type="module" src="'+entry+'"></script>'));});}}]});
  let browser;
  try{await server.listen();browser=await puppeteer.launch({executablePath:process.env.QA_BROWSER,headless:true});const page=await browser.newPage();
    for(const width of [1440,390]){
      await page.setViewport({width,height:800});await page.goto('http://127.0.0.1:5300/qa-product-details');await page.waitForSelector('#rows button');
      const height=await page.$eval('#rows',el=>el.offsetHeight);assert.ok(height<190);
      assert.equal(await page.$('[role="dialog"]'),null);
      assert.ok(await page.$$eval('[data-escrow-product-state]', rows=>rows.every(row=>{const name=row.querySelector('strong').getBoundingClientRect(),price=row.querySelector('span[aria-label]').getBoundingClientRect();return Math.abs(name.top-price.top)<=3&&price.left>=name.right;})));
      await page.click('#rows button');await page.waitForSelector('[role="dialog"]');
      assert.match(await page.$eval('[role="dialog"]',el=>el.innerText),/không còn được tính thù lao/);
      assert.ok(await page.$('[role="dialog"] a[href="/admin/returns/refund-case"]'));
      assert.ok(await page.$eval('[role="dialog"]',el=>{const r=el.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth;}));
      await page.keyboard.press('Escape');await page.waitForFunction(()=>!document.querySelector('[role="dialog"]'));
      assert.equal(await page.$eval('#rows',el=>el.offsetHeight),height);
      await(await page.$$('#rows button'))[1].click();await page.waitForSelector('[role="dialog"]');
      assert.match(await page.$eval('[role="dialog"]',el=>el.innerText),/đủ điều kiện đối soát/);
    }
  }finally{await browser?.close();await server.close();}
});
