import test from 'node:test';
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';

const base = process.env.GHN_UI_TEST_URL;
test('Admin configures durable estimates with validation and conflict handling; preview uses saved rates', { skip: !base, timeout: 45000 }, async () => {
  const origin = new URL(base).origin;
  assert.ok(['localhost', '127.0.0.1'].includes(new URL(origin).hostname));
  const browser = await puppeteer.launch({ executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', headless: true });
  try {
    const page = await browser.newPage(); await page.setViewport({ width: 1440, height: 900 }); page.setDefaultTimeout(10000);
    const errors = [], writes = [];
    page.on('pageerror', error => { if (error.message !== 'WebSocket closed without opened.') errors.push(error.message); });
    await page.evaluateOnNewDocument(() => { localStorage.setItem('token', 'fixture-only'); });
    let policy = { voucherPercent: 20, commissionPercent: 25, version: 'default', updatedAt: null, reason: null,
      limits: { voucherMin: 0, voucherMax: 20, commissionMin: 13, commissionMax: 25 } };
    await page.setRequestInterception(true);
    page.on('request', req => {
      const url = new URL(req.url());
      if (url.pathname === '/pricing-policy-fixture') return req.respond({ contentType: 'text/html', body: '<div id="root" style="padding:24px"></div><script type="module">import RefreshRuntime from "/@react-refresh";RefreshRuntime.injectIntoGlobalHook(window);window.$RefreshReg$=()=>{};window.$RefreshSig$=()=>type=>type;window.__vite_plugin_react_preamble_installed__=true;</script><script type="module" src="/tests/fixtures/pricing-estimate-settings.tsx"></script>' });
      if (url.pathname.startsWith('/api/')) {
        assert.equal(url.pathname, '/api/products/pricing-policy');
        if (req.method() === 'PUT') {
          const body = JSON.parse(req.postData()); writes.push(body);
          if (body.expectedVersion !== policy.version) return req.respond({ status: 409, contentType: 'application/json', body: JSON.stringify({ message: 'Cấu hình vừa được Admin khác thay đổi.' }) });
          policy = { ...policy, voucherPercent: body.voucherPercent, commissionPercent: body.commissionPercent, version: 'saved', reason: body.reason, updatedAt: '2026-12-08T09:00:00.000Z' };
        }
        return req.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: policy }) });
      }
      if (url.origin !== origin) return req.abort();
      return req.continue();
    });
    const clickText = async (text, root='body') => page.evaluate(({text,root}) => [...document.querySelectorAll(root+' button')].find(b => b.textContent.trim() === text)?.click(), {text,root});
    const set = async (selector,value) => page.$eval(selector,(el,value) => { Object.getOwnPropertyDescriptor(el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype,'value').set.call(el,value);el.dispatchEvent(new Event('input',{bubbles:true})); },value);
    await page.goto(origin+'/pricing-policy-fixture', { waitUntil: 'networkidle0' });
    await clickText('Cấu hình dự toán'); await page.waitForSelector('#pricing-estimate-settings-form');
    await set('.pricing-estimate-settings-fields label:first-child input','10');
    await set('.pricing-estimate-settings-fields label:nth-child(2) input','26');
    await set('.pricing-estimate-settings-reason textarea','Dự toán theo kế hoạch kinh doanh');
    assert.equal(await page.$eval('button[form="pricing-estimate-settings-form"]',e=>e.disabled),true);
    assert.equal(writes.length,0);
    await set('.pricing-estimate-settings-fields label:nth-child(2) input','16');
    assert.equal(await page.$eval('button[form="pricing-estimate-settings-form"]',e=>e.disabled),false);
    assert.match(await page.$eval('.pricing-estimate-settings-example',e=>e.textContent),/148.000/);
    policy = { ...policy, version:'another-admin', voucherPercent:15, commissionPercent:18 };
    await page.click('button[form="pricing-estimate-settings-form"]'); await page.waitForSelector('.pricing-estimate-settings-error');
    assert.match(await page.$eval('.pricing-estimate-settings-error',e=>e.textContent),/Admin khác/);
    assert.equal(await page.$eval('.pricing-estimate-settings-fields label:first-child input',e=>e.value),'10');
    await clickText('Tải cấu hình mới nhất');
    await page.waitForFunction(()=>document.querySelector('.pricing-estimate-settings-fields label:first-child input')?.value==='15');
    await set('.pricing-estimate-settings-fields label:first-child input','10');await set('.pricing-estimate-settings-fields label:nth-child(2) input','16');
    await set('.pricing-estimate-settings-reason textarea','Dự toán theo kế hoạch kinh doanh');
    if (process.env.PRODUCT_CAPTURE_DIR) { fs.mkdirSync(process.env.PRODUCT_CAPTURE_DIR,{recursive:true});await page.screenshot({path:process.env.PRODUCT_CAPTURE_DIR+'/admin-estimate-settings.png'}); }
    await page.click('button[form="pricing-estimate-settings-form"]');await page.waitForSelector('#pricing-estimate-settings-form',{hidden:true});
    assert.equal(writes.length,2);assert.equal(writes[1].expectedVersion,'another-admin');
    await page.goto(origin+'/pricing-policy-fixture?preview=1',{waitUntil:'networkidle0'});
    await page.click('.product-retained-trigger');await page.waitForSelector('.product-pricing-explanation');
    assert.match(await page.$eval('.price-estimate-outcome',e=>e.textContent),/111.000/);
    assert.deepEqual(await page.$$eval('.price-estimate-rate',elements=>elements.map(e=>e.textContent)),['10%','16%']);
    assert.equal(await page.$eval('[data-current-price]',e=>e.textContent),'150000');
    assert.equal(await page.$('.price-estimate-notes summary'),null);assert.match(await page.$eval('.price-estimate-notes',e=>e.textContent),/chưa phải lợi nhuận/);
    await clickText('Dùng giá gợi ý','.product-pricing-explanation');
    assert.equal(await page.$eval('[data-current-price]',e=>e.textContent),'135136');
    assert.equal(writes.length,2);
    policy = {...policy,voucherPercent:20,commissionPercent:25};
    await page.setViewport({width:1536,height:728});
    await page.goto(origin+'/pricing-policy-fixture?preview=1&price=350000&floor=150000',{waitUntil:'networkidle0'});
    await page.click('.product-retained-trigger');await page.waitForSelector('.product-pricing-explanation');
    assert.equal(await page.$eval('.price-estimate-retained',e=>e.textContent),'192.500 ₫');
    assert.match(await page.$eval('.price-estimate-difference',e=>e.textContent),/42.500/);
    assert.match(await page.$eval('.price-estimate-comparison',e=>e.textContent),/150.000/);
    assert.equal(await page.$('.product-pricing-explanation details'),null);
    assert.equal(await page.$eval('.product-pricing-explanation .modal-scroll-body',e=>e.scrollHeight>e.clientHeight+1),false);
    if(process.env.PRODUCT_CAPTURE_DIR)await page.screenshot({path:process.env.PRODUCT_CAPTURE_DIR+'/compact-price-check.png'});
    await page.setViewport({width:390,height:844});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    await page.setViewport({width:390,height:844});await page.waitForSelector('.product-pricing-explanation');
    assert.equal(await page.$eval('.product-pricing-explanation',e=>e.scrollWidth<=e.clientWidth+1),true);
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); }
});
