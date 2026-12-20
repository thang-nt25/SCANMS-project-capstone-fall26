import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';

test('approved partners without deals can be selected on desktop and mobile', { skip: !process.env.QA_BROWSER, timeout: 90000 }, async () => {
  const entry = `import React,{useState} from 'react';
    import {createRoot} from 'react-dom/client';
    import {IssueKolCouponModal} from '/src/components/promotions/IssueKolCouponModal.tsx';
    import '/src/index.css';
    function App(){ const [id,setId]=useState('');const [cap,setCap]=useState(50000); return <IssueKolCouponModal
      partners={[{id:'approved',fullName:'Approved partner',status:'APPROVED'},{id:'pending',fullName:'Pending partner',status:'PENDING'},{id:'rejected',fullName:'Rejected partner',status:'REJECTED'}].filter(row => row.status === 'APPROVED')}
      selectedId={id} code="PARTNER10" discount={10} maxDiscount={cap}
      expiresAt="2099-01-01T12:00" busy={false} onSelect={setId}
      onCode={()=>{}} onDiscount={()=>{}} onMaxDiscount={setCap} onExpiresAt={()=>{}} onClose={()=>{}}
      onSubmit={e=>{e.preventDefault();document.body.dataset.submitted=id;}}/>;}
    createRoot(document.getElementById('root')).render(<App/>);`;
  const server = await createServer({ cacheDir: 'node_modules/.vite-qa-approved-partner', server: { port: 5189, host: '127.0.0.1', hmr: { clientPort: 5189 } }, plugins: [{
    name: 'coupon-fixture',
    resolveId(id) { if (id === '/qa-coupon.tsx') return id; },
    load(id) { if (id === '/qa-coupon.tsx') return entry; },
    configureServer(server) { server.middlewares.use(async (req, res, next) => {
      if (req.url !== '/qa-coupon') return next();
      res.setHeader('Content-Type', 'text/html');
      res.end(await server.transformIndexHtml('/qa-coupon', '<html><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><div id="root"></div><script type="module" src="/qa-coupon.tsx"></script></body></html>'));
    }); },
  }] });
  let browser;
  try {
    await server.listen();
    console.log('Fixture server ready');
    browser = await puppeteer.launch({ executablePath: process.env.QA_BROWSER || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
    console.log('Browser ready');
    const page = await browser.newPage();
    const errors = []; page.on('pageerror', error => errors.push(error.message));
    for (const width of [320,375,390,430,768,1024,1280,1440,1920]) {
      await page.setViewport({ width, height: 1000 });
      await page.goto('http://127.0.0.1:5189/qa-coupon');
      console.log('Checking viewport', width);
      await page.waitForSelector('[role="dialog"]');
      assert.equal(await page.evaluate(() => document.body.innerText.includes('Pending partner') || document.body.innerText.includes('Rejected partner')), false);
      await page.evaluate(() => [...document.querySelectorAll('button')].find(button => button.textContent.includes('Approved partner')).click());
      await page.waitForFunction(() => !document.querySelector('button[type="submit"]').disabled);
      const cap = await page.$('.issue-kol-form input[pattern]');
      await cap.evaluate(el=>el.select());
      await page.keyboard.press('Backspace');
      assert.equal(await cap.evaluate(el=>el.value),'');
      await page.keyboard.type('2');
      assert.equal(await cap.evaluate(el=>el.value),'2');
      assert.equal(await cap.evaluate(el=>el.checkValidity()),false);
      await page.keyboard.type('0000');
      assert.equal(await cap.evaluate(el=>el.value),'20000');
      assert.equal(await cap.evaluate(el=>el.checkValidity()),true);
      const submit = await page.$('button[type="submit"]');
      assert.equal(await submit.evaluate(button => button.disabled), false);
      await submit.click();
      assert.equal(await page.evaluate(() => document.body.dataset.submitted), 'approved');
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `overflow at ${width}`);
    }
    assert.deepEqual(errors, []);
  } finally { await browser?.close(); await server.close(); }
});
