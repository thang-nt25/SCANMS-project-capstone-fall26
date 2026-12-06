import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'vite';
import puppeteer from 'puppeteer-core';
test('purchase picker switches photo, price and stock with selected variant', {skip:!process.env.QA_BROWSER,timeout:60000},async()=>{
  let realProduct;
  if(process.env.QA_REAL_VARIANTS){
    const response=await fetch('http://localhost:5173/api/public/products?search=EcoSmart&limit=50');
    const raw=await response.json();const p=raw.data.items.find(item=>item.id==='20d20f8c-be96-40f1-851f-4e4392ddbcdd');
    realProduct={...p,name:p.title,brand:p.store.name,image:p.imageUrl,price:Number(p.price)};
  }
  const entry='/qa-variant-image.tsx';
  let fixture=`import React,{useState} from 'react';import{createRoot}from'react-dom/client';import{MemoryRouter}from'react-router-dom';
import{MarketplaceProductCard}from'/src/components/marketplace/MarketplaceProductCard.tsx';import'/src/index.css';
const product={id:'p',name:'Test product',brand:'Shop',price:210000,image:'/qa-base.png',stockQuantity:100,variants:[
{id:'a',name:'Model A',price:210000,stockQuantity:100,imageUrl:'/qa-a.png'},
{id:'b',name:'Model B',price:220000,stockQuantity:50,imageUrl:'/qa-b.png'},
{id:'c',name:'No photo',price:230000,stockQuantity:20}]};
if(location.search.includes('simple'))product.variants=[];
function Fixture(){const[open,setOpen]=useState(true);return <MemoryRouter><MarketplaceProductCard product={product} wished={false} onWishlist={()=>{}} onPurchase={()=>{}} choosing={open} onChoosingChange={setOpen}/></MemoryRouter>};createRoot(document.getElementById('root')).render(<Fixture/>);`;
  if(realProduct)fixture=fixture.replace(/const product=[\s\S]*?;\nfunction Fixture/,`const product=${JSON.stringify(realProduct)};\nfunction Fixture`);
  const server=await createServer({server:{host:'127.0.0.1',port:5297,strictPort:true},plugins:[{name:'variant-image-fixture',resolveId(id){if(id===entry)return id;},load(id){if(id===entry)return fixture;},configureServer(v){v.middlewares.use(async(req,res,next)=>{if(req.url?.split('?')[0]!=='/qa-variant-image')return next();res.setHeader('Content-Type','text/html');res.end(await v.transformIndexHtml('/qa-variant-image','<div id="root"></div><script type="module" src="'+entry+'"></script>'));});}}]});
  let browser;
  try{await server.listen();browser=await puppeteer.launch({executablePath:process.env.QA_BROWSER,headless:true});const page=await browser.newPage();const pendingPhotos=[];let releasePhoto=false;
    await page.setRequestInterception(true);page.on('request',req=>{if(/\/qa-b\.png$/.test(req.url())&&!releasePhoto){pendingPhotos.push(req);return;}if(/\/qa-(base|a|b)\.png$/.test(req.url()))return req.respond({contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aD1sAAAAASUVORK5CYII=','base64')});return req.continue();});
    await page.goto('http://127.0.0.1:5297/qa-variant-image',{waitUntil:'domcontentloaded'});await page.waitForSelector('dialog[open]');
    const choices=await page.$$('dialog [role="group"] button');
    if(realProduct){
      for(let index=0;index<realProduct.variants.length;index++){
        await choices[index].click();
        await page.waitForFunction(url=>document.querySelector('dialog img')?.src===url,{},realProduct.variants[index].imageUrl);
        await page.waitForFunction(()=>{const img=document.querySelector('dialog img');return img.complete&&img.naturalWidth>0;});
        assert.equal(await page.$eval('dialog img',el=>el.src),realProduct.variants[index].imageUrl);
      }
      assert.notEqual(realProduct.variants[0].imageUrl,realProduct.variants[1].imageUrl);
      return;
    }
    for(const[index,img,price,stock]of[[0,'a','210.000','100'],[1,'b','220.000','50'],[2,'base','230.000','20'],[0,'a','210.000','100']]){
      const previous = await page.$('dialog img');
      const previousSource = await page.$eval('dialog img', el=>el.src);
      await choices[index].click();
      if(index===1){
        assert.equal(await page.$eval('dialog img',el=>el.src),previousSource);
        assert.equal(await page.evaluate(el=>el===document.querySelector('dialog img'),previous),true);
        releasePhoto=true;
        for(const req of pendingPhotos)await req.respond({contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aD1sAAAAASUVORK5CYII=','base64')});
      }
      await page.waitForFunction(img=>document.querySelector('dialog img')?.src.endsWith('/qa-'+img+'.png'),{},img);
      assert.match(await page.$eval('dialog img',el=>el.src),new RegExp('/qa-'+img+'\\.png$'));
      const text=await page.$eval('dialog',el=>el.innerText);assert.ok(text.includes(price));assert.ok(text.includes('Còn '+stock+' sản phẩm'));
    }
    for(const width of [1440,390]){
      await page.setViewport({width,height:800});let expected;
      for(const suffix of ['', '?simple']){
        await page.goto('http://127.0.0.1:5297/qa-variant-image'+suffix);
        await page.waitForSelector('dialog[open]');
        const box=await page.$eval('dialog',el=>({width:el.offsetWidth,height:el.offsetHeight}));
        if(!expected)expected=box;else assert.deepEqual(box,expected,'same picker dimensions with and without variants');
        assert.equal(box.height,432);assert.ok(box.width<=width-24);
        if(!suffix){
          await page.click('dialog [role="group"] button');
          assert.deepEqual(await page.$eval('dialog',el=>({width:el.offsetWidth,height:el.offsetHeight})),expected,'selection keeps picker dimensions');
        }
      }
    }
  }finally{await browser?.close();await server.close();}
});
