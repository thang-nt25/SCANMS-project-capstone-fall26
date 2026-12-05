import test from 'node:test';
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import {createServer} from 'vite';
const entry=`import React from 'react';import {createRoot} from 'react-dom/client';import {SandboxSampleReceipt} from '/src/components/shipping/SandboxSampleReceipt.tsx';import api from '/src/services/api.ts';import '/src/index.css';api.get=async()=>({data:{status:'VIDEO_SUBMITTED',videoUrl:'https://example.test/video.mp4',videoRevision:1,receivedAt:new Date().toISOString()}});api.post=async()=>{throw Error('No mutations allowed')};createRoot(document.getElementById('root')).render(<main data-role="shop" style={{maxWidth:440,margin:'24px auto'}}><SandboxSampleReceipt role="shop" code="QA-REVIEW"/></main>);`;
test('sample video revision panel has compact aligned controls', {timeout:45000}, async()=>{
const server=await createServer({cacheDir:'node_modules/.vite-qa-revision',server:{host:'127.0.0.1',port:5204,strictPort:true},plugins:[{name:'revision-fixture',resolveId(id){if(id==='/qa.tsx')return id;},load(id){if(id==='/qa.tsx')return entry;},configureServer(s){s.middlewares.use(async(req,res,next)=>{if(req.url!=='/qa')return next();res.setHeader('Content-Type','text/html');res.end(await s.transformIndexHtml('/qa','<html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="root"></div><script type="module" src="/qa.tsx"></script></body></html>'));});}}]});
await server.listen();
const browser=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
const mutations=[],errors=[];
try{
const page=await browser.newPage();
page.on('pageerror',e=>{if(!e.message.includes('WebSocket'))errors.push(e.message)});
await page.goto('http://127.0.0.1:5204/qa');

    await page.waitForSelector('[data-role="shop"] [data-sandbox-video-review]');
    const panel = '[data-role="shop"] [data-sandbox-video-review]';
    await page.$eval(panel, el => [...el.querySelectorAll('button')].find(b => b.textContent.includes('Yêu cầu sửa')).click());
    await page.waitForSelector(`${panel} textarea`);
    assert.equal(await page.$eval(panel, el => el.textContent.toLowerCase().includes('sandbox')), false);
    assert.equal(await page.$eval(panel, el => [...el.querySelectorAll('button')].find(b => b.textContent.includes('Gửi yêu cầu sửa')).disabled), true);
    await page.type(`${panel} textarea`, 'Quay rõ nhãn sản phẩm và bổ sung trải nghiệm sử dụng.');
    assert.equal(await page.$eval(panel, el => [...el.querySelectorAll('button')].find(b => b.textContent.includes('Gửi yêu cầu sửa')).disabled), false);
    for (const width of [1000, 390]) {
      await page.setViewport({ width, height: 850 });
      await page.$eval(panel, el => el.scrollIntoView({ block: 'center' }));
      const bounds = await page.$eval(panel, el => {
        const buttons = [...el.querySelectorAll('button')].map(b => { const r=b.getBoundingClientRect();return {width:r.width,height:r.height,top:r.top}; });
        const textarea=el.querySelector('textarea');
        return {buttons, overflow:el.scrollWidth>el.clientWidth+1, radius:parseFloat(getComputedStyle(textarea).borderRadius)};
      });
      assert.equal(bounds.overflow, false);
      assert.ok(Math.abs(bounds.buttons[0].width-bounds.buttons[1].width)<2);
      assert.ok(Math.abs(bounds.buttons[0].top-bounds.buttons[1].top)<2);
      assert.ok(bounds.radius<=12);
      await page.screenshot({path:`../.dev-runtime/sample-video-revision-${width}.png`});
    }
    await page.$eval(panel, el => [...el.querySelectorAll('button')].find(b => b.textContent.trim()==='Hủy').click());
    assert.equal(await page.$(`${panel} textarea`), null);
    assert.deepEqual(mutations, []);
    assert.deepEqual(errors, []);

}finally{await browser.close();await server.close();}
});
