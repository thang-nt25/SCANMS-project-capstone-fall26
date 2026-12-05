import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'vite';
import puppeteer from 'puppeteer-core';
test('all public catalogue variants use their own photo, including colour before size', {skip:!process.env.QA_BROWSER||!process.env.QA_CATALOG,timeout:120000},async()=>{
  const raw=await(await fetch('http://localhost:5173/api/public/products?limit=100&sortBy=newest')).json();
  const products=raw.data.items.filter(p=>p.variants?.length).map(p=>({...p,name:p.title,brand:p.store?.name,image:p.imageUrl,price:Number(p.price)}));
  const entry='/qa-catalog-variants.tsx';
  const fixture=`import React,{useState}from'react';import{createRoot}from'react-dom/client';import{MemoryRouter}from'react-router-dom';import{MarketplaceProductCard}from'/src/components/marketplace/MarketplaceProductCard.tsx';import'/src/index.css';
const products=${JSON.stringify(products)};function App(){const[o,setO]=useState(true);return <MemoryRouter><MarketplaceProductCard product={products[Number(new URLSearchParams(location.search).get('i'))]} wished={false} onWishlist={()=>{}} onPurchase={()=>{}} choosing={o} onChoosingChange={setO}/></MemoryRouter>};createRoot(document.getElementById('root')).render(<App/>);`;
  const server=await createServer({server:{host:'127.0.0.1',port:5298,strictPort:true},plugins:[{name:'catalog-variant-fixture',resolveId(id){if(id===entry)return id;},load(id){if(id===entry)return fixture;},configureServer(v){v.middlewares.use(async(req,res,next)=>{if(req.url?.split('?')[0]!=='/qa-catalog-variants')return next();res.setHeader('Content-Type','text/html');res.end(await v.transformIndexHtml('/qa-catalog-variants','<div id="root"></div><script type="module" src="'+entry+'"></script>'));});}}]});
  let browser;let count=0;
  try{await server.listen();browser=await puppeteer.launch({executablePath:process.env.QA_BROWSER,headless:true});const page=await browser.newPage();await page.setRequestInterception(true);page.on('request',req=>req.resourceType()==='image'?req.respond({contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aD1sAAAAASUVORK5CYII=','base64')}):req.continue());
    const clickText=async text=>{const handle=await page.evaluateHandle(text=>[...document.querySelectorAll('dialog button')].find(el=>el.textContent.trim().replace(/\s+/g,' ')===text),text);assert.ok(handle.asElement(),text);await handle.asElement().click();};
    for(const[index,p]of products.entries()){
      await page.goto('http://127.0.0.1:5298/qa-catalog-variants?i='+index);await page.waitForSelector('dialog[open]');
      const parsed=p.variants.map(v=>v.name.match(/^(.+?),\s*Size\s+([^,]+)$/i));const grouped=parsed.every(Boolean);
      if(grouped){
        for(const colour of [...new Set(parsed.map(m=>m[1].trim()))]){
          await page.goto('http://127.0.0.1:5298/qa-catalog-variants?i='+index);await page.waitForSelector('dialog[open]');await clickText(colour);
          const options=p.variants.filter((v,i)=>parsed[i][1].trim()===colour&&v.stockQuantity>0);
          if(!options.length)continue;
          const preview=options.find(v=>v.imageUrl?.trim());await page.waitForFunction(url=>document.querySelector('dialog img')?.getAttribute('src')===url,{},preview?.imageUrl||p.image);assert.equal(await page.$eval('dialog img',el=>el.getAttribute('src')),preview?.imageUrl||p.image,p.name+' colour '+colour);
          assert.equal(await page.$eval('dialog > div:last-child button',el=>el.disabled),true);
          for(const v of options){await clickText(v.name.match(/Size\s+([^,]+)$/i)[1].trim());await page.waitForFunction(url=>document.querySelector('dialog img')?.getAttribute('src')===url,{},v.imageUrl||p.image);assert.equal(await page.$eval('dialog img',el=>el.getAttribute('src')),v.imageUrl||p.image,p.name+' '+v.name);count++;}
        }
      }else{
        for(const v of p.variants.filter(v=>v.stockQuantity>0)){await clickText(v.name);await page.waitForFunction(url=>document.querySelector('dialog img')?.getAttribute('src')===url,{},v.imageUrl||p.image);assert.equal(await page.$eval('dialog img',el=>el.getAttribute('src')),v.imageUrl||p.image,p.name+' '+v.name);count++;}
      }
    }
    console.log('Checked '+products.length+' catalogue products; '+count+' in-stock variants; grouped colours preview before size.');
  }finally{await browser?.close();await server.close();}
});
