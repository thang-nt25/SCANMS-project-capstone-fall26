import test from 'node:test';
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
const base = process.env.GHN_UI_TEST_URL;
test('merchant price proposals use live counts, filters and pages', { skip: !base, timeout: 45000 }, async () => {
  const origin = new URL(base).origin;
  assert.ok(['localhost', '127.0.0.1'].includes(new URL(base).hostname));
  const browser = await puppeteer.launch({
    executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless: true,
    args: ['--no-sandbox'],
  });
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(8000);
    await page.setViewport({ width: 1440, height: 1000 });
    await page.emulateTimezone('UTC');
    await page.evaluateOnNewDocument(() => {
      localStorage.setItem('token', 'fixture-only');
      localStorage.setItem('user', JSON.stringify({ id: 'qa', role: 'SHOP_MANAGER' }));
    });
    const errors = [];
    page.on('pageerror', (e) => { if (!e.message.includes('WebSocket closed without opened')) errors.push(e.message); });
    let empty = true;
    await page.setRequestInterception(true);
    page.on('request', (req) => {
      const u = new URL(req.url());
      if (u.pathname === '/incentives-fixture')
        return req.respond({
          contentType: 'text/html',
          body: '<div id="root"></div><script type="module">import R from "/@react-refresh";R.injectIntoGlobalHook(window);window.$RefreshReg$=()=>{};window.$RefreshSig$=()=>type=>type;window.__vite_plugin_react_preamble_installed__=true;</script><script type="module" src="/tests/fixtures/creator-incentives.tsx"></script>',
        });
      if (u.pathname.startsWith('/api/') || u.port === '3000') {
        const headers = {
          'Access-Control-Allow-Origin': origin,
          'Access-Control-Allow-Credentials': 'true',
          'Access-Control-Allow-Headers': req.headers()['access-control-request-headers'] || '*',
          'Access-Control-Allow-Methods': 'GET,POST,PATCH,OPTIONS',
        };
        if (req.method() === 'OPTIONS') return req.respond({ status: 204, headers });
        const data =
          u.pathname.endsWith('/pricing/promotions') && !empty
            ? Array.from({ length: 11 }, (_, i) => ({
                id: String(i),
                product: {
                  title: 'Serum Vitamin C ' + i,
                  sku: 'SKU' + i,
                  price: 200000,
                  imageUrl: '/assets/cleanser-product.jpg',
                },
                proposedPrice: 180000,
                status: i === 10 ? 'PENDING' : 'ACTIVE',
                startsAt: '2026-12-01',
                endsAt: '2026-12-31',
              }))
            : u.pathname.endsWith('/my-store')
              ? { id: 'qa' }
              : [];
        return req.respond({ headers, contentType: 'application/json', body: JSON.stringify({ data }) });
      }
      if (u.origin !== origin && !['data:', 'blob:'].includes(u.protocol)) return req.abort();
      req.continue();
    });
    await page.goto(origin + '/incentives-fixture?hub=1');
    await page.waitForSelector('section h3');
    assert.equal(await page.$eval('#shop-promotions-hub header button', el=>getComputedStyle(el).backgroundColor), 'rgb(197, 155, 88)');
    await page.click('#shop-promotions-hub header button');
    await page.waitForSelector('#promotion-proposal-form');
    empty = false;
    await page.reload();
    await page.waitForSelector('tbody tr');
    assert.equal(await page.$$eval('tbody tr', (rows) => rows.length), 10);
    await page.screenshot({ path: join(tmpdir(), 'price-list-ui.png') });
    await page.click('[aria-label="Trang sau"]');
    await page.waitForFunction(() => document.querySelector('tbody tr')?.innerText.includes('SKU10'));
    assert.equal(await page.$$eval('tbody tr', (rows) => rows.length), 1);
    await page.click('#shop-promotions-hub button[aria-pressed=false]:not(nav button)');
    assert.equal(await page.$$eval('tbody tr', (rows) => rows.length), 1);
    await page.click('[aria-label="Xem hồ sơ"]');
    await page.waitForSelector('[role=dialog]');
    await page.keyboard.press('Escape');
    await page.setViewport({ width: 390, height: 844 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});
