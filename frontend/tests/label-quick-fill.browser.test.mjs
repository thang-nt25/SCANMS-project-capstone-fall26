import test from 'node:test';
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';

test('one package scan fills fields directly and avoids duplicates', {skip:!process.env.GHN_UI_TEST_URL},async()=>{
  const browser=await puppeteer.launch({executablePath:process.env.QA_BROWSER,headless:true});
  try {
    const page=await browser.newPage();
    page.on('pageerror',e=>console.error(e.message));
    await page.setRequestInterception(true);
    page.on('request',req=>req.isNavigationRequest() ? req.respond({contentType:'text/html',body:'<div id="root"></div>'}) : req.continue());
    await page.goto(process.env.GHN_UI_TEST_URL);
    await page.evaluate(async()=>{
      const refresh=(await import('/@react-refresh')).default;
      refresh.injectIntoGlobalHook(window);
      window.$RefreshReg$=()=>{};
      window.$RefreshSig$=()=>type=>type;
      window.__vite_plugin_react_preamble_installed__=true;
      const {React,createRoot,ProductKeyActivesInput}=await import('/tests/fixtures/label-quick-fill.ts');
      const c=document.createElement('canvas');
      c.width=1250;c.height=360;
      const ctx=c.getContext('2d');
      ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);
      ctx.fillStyle='black';ctx.font='48px Arial';
      ['Ingredients: Aqua, Panthenol','Directions: Apply daily.','Storage: Keep dry.'].forEach((line,i)=>ctx.fillText(line,50,80+95*i));
      const image=c.toDataURL();
      const h=React.createElement;
      function Form(){
        const [value,onChange]=React.useState('Ceramide');
        const [ingredients,onIngredients]=React.useState('Manual');
        const [labelInfo,onLabelInfo]=React.useState('');
        return h('div',{},h(ProductKeyActivesInput,{value,onChange,ingredients,onIngredients,labelInfo,onLabelInfo,
          images:[image],source:'',labelText:'',category:'Skincare',group:'',title:'',active:true}),
          h('output',{id:'facts'},JSON.stringify({value,ingredients,labelInfo})));
      }
      createRoot(document.getElementById('root')).render(h(Form));
    });
    await page.waitForSelector('.spec-photo-trigger');
    await page.click('.spec-photo-trigger');
    await page.waitForFunction(()=>document.querySelector('#facts').textContent.includes('Apply daily'),{timeout:45000});
    const facts=()=>page.$eval('#facts',el=>JSON.parse(el.textContent));
    assert.equal(await page.$('.spec-label-preview'),null);
    const applied=await facts();
    assert.match(applied.ingredients,/^Aqua, Panthenol/);
    assert.equal(applied.value,'Ceramide, Panthenol');
    assert.match(applied.labelInfo,/Keep dry/);
    await page.click('.spec-photo-trigger');
    await page.waitForSelector('.spec-photo-list[aria-busy="false"]',{timeout:45000});
    assert.deepEqual(await facts(),applied);
    assert.equal(await page.$('button.underline'),null);
  } finally { await browser.close(); }
});
