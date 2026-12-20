import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';

test('amount formatting keeps the caret stable when appending zeros and editing digits', {timeout:45000}, async () => {
  const entry = `import React,{useState} from 'react';import{createRoot}from'react-dom/client';import Amount from '/src/components/wallet/TopUpAmountInput.tsx';function App(){const[v,set]=useState('200000');const[d,setD]=useState('');return <><Amount id="amount" value={v} onAmountChange={set}/><output>{v}</output><Amount id="decimal" decimals value={d} onAmountChange={setD}/><output id="model">{d}</output></>}createRoot(document.getElementById('root')).render(<App/>);`;
  const server = await createServer({server:{host:'127.0.0.1',port:5223,strictPort:true},plugins:[{name:'amount-fixture',resolveId(id){if(id==='/qa-amount.tsx')return id;},load(id){if(id==='/qa-amount.tsx')return entry;},configureServer(s){s.middlewares.use(async(req,res,next)=>{if(req.url!=='/qa-amount')return next();res.setHeader('Content-Type','text/html');res.end(await s.transformIndexHtml('/qa-amount','<div id="root"></div><script type="module" src="/qa-amount.tsx"></script>'));});}}]});
  await server.listen();let browser;
  try {
    browser=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
    const page=await browser.newPage();await page.goto('http://127.0.0.1:5223/qa-amount');await page.waitForSelector('#amount');
    assert.equal(await page.$eval('#amount',e=>e.value),'200.000');await page.focus('#amount');await page.keyboard.press('End');await page.keyboard.type('0');
    assert.equal(await page.$eval('#amount',e=>e.value),'2000000');
    await page.keyboard.type('0');assert.equal(await page.$eval('#amount',e=>e.value),'20000000');
    assert.equal(await page.$eval('output',e=>e.textContent),'20000000');
    await page.keyboard.press('Backspace');assert.equal(await page.$eval('#amount',e=>e.value),'2000000');
    await page.keyboard.down('Control');await page.keyboard.press('a');await page.keyboard.up('Control');await page.keyboard.type('200000',{delay:15});
    assert.equal(await page.$eval('#amount',e=>e.value),'200000');
    await page.$eval('#amount',e=>e.setSelectionRange(1,1));await page.keyboard.type('5');
    assert.equal(await page.$eval('#amount',e=>e.value),'2500000');
    await page.keyboard.type('0');assert.equal(await page.$eval('#amount',e=>e.value),'25000000');
    await page.$eval('#amount',e=>e.blur());await page.waitForFunction(()=>document.querySelector('#amount').value==='25.000.000');
    await page.focus('#amount');await page.$eval('#amount',e=>e.select());
    const ime=await page.createCDPSession();
    await ime.send('Input.imeSetComposition',{text:'1',selectionStart:1,selectionEnd:1});
    assert.equal(await page.$eval('output',e=>e.textContent),'25000000');
    await ime.send('Input.insertText',{text:'100001'});
    assert.equal(await page.$eval('output',e=>e.textContent),'100001');
    await page.$eval('#amount',e=>{
      e.select();
      const data=new DataTransfer();data.setData('text/plain','1.250.000 ₫');
      e.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true}));
    });
    assert.equal(await page.$eval('output',e=>e.textContent),'1250000');
    for (const text of ['200.000,10 ₫','200,000.10','200000.10']) {
      await page.$eval('#decimal',(e,value)=>{
        e.select();
        const data=new DataTransfer();data.setData('text/plain',value);
        e.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true}));
      },text);
      assert.equal(await page.$eval('#model',e=>e.textContent),'200000.10');
      await page.$eval('#decimal',e=>e.blur());
      assert.equal(await page.$eval('#decimal',e=>e.value),'200.000,10');
    }
  } finally {await browser?.close();await server.close();}
});
