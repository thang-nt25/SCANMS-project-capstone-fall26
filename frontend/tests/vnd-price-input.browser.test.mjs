import test from 'node:test';
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
const base=process.env.GHN_UI_TEST_URL;
test('VND prices stay grouped during typing, middle edits, separator deletion, paste and clearing', {skip:!base,timeout:30000},async()=>{
  const origin=new URL(base).origin;assert.ok(['localhost','127.0.0.1'].includes(new URL(origin).hostname));
  const browser=await puppeteer.launch({executablePath:'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',headless:true});
  try{
    const page=await browser.newPage();await page.setRequestInterception(true);page.on('request',req=>{
      const url=new URL(req.url());
      if(url.pathname==='/vnd-price-fixture')return req.respond({contentType:'text/html',body:'<div id="root"></div><script type="module">import RefreshRuntime from "/@react-refresh";RefreshRuntime.injectIntoGlobalHook(window);window.$RefreshReg$=()=>{};window.$RefreshSig$=()=>type=>type;window.__vite_plugin_react_preamble_installed__=true;</script><script type="module" src="/tests/fixtures/vnd-price-input.tsx"></script>'});
      if(url.origin!==origin || url.pathname.startsWith('/api/'))return req.abort();return req.continue();
    });
    const display=()=>page.$eval('#price',e=>e.value), model=()=>page.$eval('output',e=>e.textContent);
    await page.goto(origin+'/vnd-price-fixture');await page.waitForSelector('#price');assert.equal(await display(),'150.000');
    const ime=await page.createCDPSession();
    await page.$eval('#price',e=>e.select());
    await ime.send('Input.imeSetComposition',{text:'11',selectionStart:2,selectionEnd:2});
    assert.equal(await model(),'150000');
    await ime.send('Input.insertText',{text:'123456'});
    assert.equal(await model(),'123456');
    assert.equal(await display(),'123.456');
    await page.$eval('#price',e=>{
      e.select();
      const data=new DataTransfer();data.setData('text/plain','150,000 ₫');
      e.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true}));
    });
    assert.equal(await model(),'150000');
    await page.focus('#price');await page.keyboard.press('End');await page.keyboard.type('0');assert.equal(await display(),'1.500.000');assert.equal(await model(),'1500000');
    await page.$eval('#price',e=>e.setSelectionRange(1,1));await page.keyboard.type('5');assert.equal(await display(),'15.500.000');assert.equal(await model(),'15500000');
    await page.$eval('#price',e=>e.setSelectionRange(3,3));await page.keyboard.press('Backspace');assert.equal(await display(),'1.500.000');assert.equal(await model(),'1500000');
    await page.$eval('#price',e=>e.setSelectionRange(1,1));await page.keyboard.press('Delete');assert.equal(await display(),'100.000');assert.equal(await model(),'100000');
    await page.$eval('#price',e=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,'1.250.000 ₫');e.dispatchEvent(new Event('input',{bubbles:true}));});assert.equal(await display(),'1.250.000');assert.equal(await model(),'1250000');
    await page.keyboard.down('Control');await page.keyboard.press('a');await page.keyboard.up('Control');await page.keyboard.press('Backspace');assert.equal(await display(),'');assert.equal(await model(),'');
    await page.keyboard.type('12345,67');assert.equal(await display(),'12.345,67');assert.equal(await model(),'12345.67');await page.$eval('#price',e=>e.blur());assert.equal(await display(),'12.345,67');
  }finally{await browser.close();}
});
