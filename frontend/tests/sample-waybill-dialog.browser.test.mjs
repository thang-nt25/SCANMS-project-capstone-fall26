import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'vite';
import puppeteer from 'puppeteer-core';

test('waybill dialog aligns modes, fits small screens and preserves submission and error handling',{timeout:60000},async()=>{
 const entry=`import React,{useState} from 'react';import {createRoot} from 'react-dom/client';import {SampleWaybillDialog} from '/src/components/shipping/SampleWaybillDialog.tsx';import '/src/index.css';function Fixture(){const [error,setError]=useState('');return <SampleWaybillDialog sample={{id:'qa-sample',status:'APPROVED',recipientName:'QA Recipient',recipientPhone:'0912345678',shippingAddress:'123 QA street, QA ward, QA district, QA province',product:{title:'QA Sample Product',thumbnail:'/assets/product-placeholder.svg',sku:'QA-SAMPLE'}}} busy={false} error={error} onClose={()=>{document.body.dataset.closed='yes'}} onSubmit={e=>{e.preventDefault();document.body.dataset.submitted='TEST';setError('QA shipment error: shipment has not been created.')}}/>}createRoot(document.getElementById('root')).render(<Fixture/>);`;
 const server=await createServer({cacheDir:'node_modules/.vite-qa-waybill',server:{host:'127.0.0.1',port:5203,hmr:{clientPort:5203}},plugins:[{name:'fixture',resolveId(id){if(id==='/qa.tsx')return id;},load(id){if(id==='/qa.tsx')return entry;},configureServer(s){s.middlewares.use(async(req,res,next)=>{if(req.url!=='/qa')return next();res.setHeader('Content-Type','text/html');res.end(await s.transformIndexHtml('/qa','<html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="root"></div><script type="module" src="/qa.tsx"></script></body></html>'));});}}]});
 let browser;
 try{
  await server.listen();browser=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
  const page=await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
  for(const width of [1440,390]){
   await page.setViewport({width,height:width===1440?1000:600});await page.goto('http://127.0.0.1:5203/qa');await page.waitForSelector('dialog[open]');
   const geometry=await page.$eval('dialog',e=>{const r=e.getBoundingClientRect();const options=[...e.querySelectorAll('.sample-waybill-create-choice')].map(o=>o.getBoundingClientRect());const footer=e.querySelector('footer').getBoundingClientRect();return{width:r.width,fits:r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight,overflow:e.scrollWidth>e.clientWidth,equal:options.length===1&&options[0].height>=68,footerVisible:footer.bottom<=r.bottom};});
   assert.equal(geometry.fits,true);assert.equal(geometry.overflow,false);assert.equal(geometry.equal,true);assert.equal(geometry.footerVisible,true);if(width===1440)assert.equal(geometry.width,660);
   await page.screenshot({path:'../.dev-runtime/sample-waybill-new-'+width+'.png'});
   assert.equal(await page.$('input[value=LIVE]'),null);
   assert.equal(await page.$eval('.sample-waybill-create-choice',e=>e.textContent.includes('GHN th\u1eed nghi\u1ec7m')),true);
   await page.click('button[type=submit]');await page.waitForSelector('[role=alert]');
   assert.equal(await page.$eval('body',e=>e.dataset.submitted),'TEST');
   assert.match(await page.$eval('[role=alert]',e=>e.textContent),/QA shipment error/);
  }
  assert.deepEqual(errors,[]);
 }finally{await browser?.close();await server.close();}
});
