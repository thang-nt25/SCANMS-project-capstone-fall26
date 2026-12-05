import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'vite';
import puppeteer from 'puppeteer-core';
test('proposal fields align across viewport sizes',{skip:!process.env.QA_BROWSER,timeout:90000},async()=>{
const entry=`import React from 'react';import {createRoot} from 'react-dom/client';import {BrowserRouter} from 'react-router-dom';import {QuickKolCouponModal} from '/src/components/promotions/QuickKolCouponModal.tsx';import {couponService} from '/src/services/coupon.service.ts';import '/src/index.css';couponService.getStoreCoupons=async()=>[];couponService.createStoreCoupon=async()=>{document.body.dataset.submitted='yes';return {}};createRoot(document.getElementById('root')).render(<BrowserRouter><QuickKolCouponModal isOpen storeId="qa" kol={{id:'qa',fullName:'QA KOL',cooperationStatus:'APPROVED'}} onClose={()=>{}}/></BrowserRouter>);`;
const server=await createServer({cacheDir:'node_modules/.vite-qa-proposal-review',server:{host:'127.0.0.1',port:5193,hmr:{clientPort:5193}},plugins:[{name:'fixture',resolveId(id){if(id==='/qa.tsx')return id;},load(id){if(id==='/qa.tsx')return entry;},configureServer(s){s.middlewares.use(async(req,res,next)=>{if(req.url!=='/qa')return next();res.setHeader('Content-Type','text/html');res.end(await s.transformIndexHtml('/qa','<html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="root"></div><script type="module" src="/qa.tsx"></script></body></html>'));});}}]});
let browser;try{await server.listen();browser=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});const page=await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));for(const width of [390,1440]){
await page.setViewport({width,height:950});await page.goto('http://127.0.0.1:5193/qa');await page.waitForSelector('#kol-coupon-issue-form');
assert.equal(await page.$eval('.coupon-issue-form',e=>getComputedStyle(e).borderTopWidth),'0px');
assert.equal(await page.$eval('.coupon-cooperation-summary',e=>getComputedStyle(e).display),'none');
assert.ok(await page.$eval('.kol-cooperation-dialog',e=>e.scrollWidth<=e.clientWidth));
assert.equal(await page.$eval('.coupon-dialog-submit',e=>e.getAttribute('form')),'kol-coupon-issue-form');
await page.screenshot({path:'../.dev-runtime/coupon-flat-'+width+'.png'});
await page.click('.coupon-issue-fields [role="button"]');await page.waitForSelector('.scanms-small-calendar');
assert.ok(await page.$eval('.scanms-small-calendar',e=>e.getBoundingClientRect().right<=innerWidth));await page.keyboard.press('Escape');
}
await page.click('.coupon-dialog-submit');await page.waitForFunction(()=>document.body.dataset.submitted==='yes');
assert.deepEqual(errors,[]);console.log('PASS flat coupon form, footer submit, fields, mobile calendar');
}finally{await browser?.close();await server.close();}});
