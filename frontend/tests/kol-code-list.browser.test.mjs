import test from 'node:test';
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
const base = process.env.GHN_UI_TEST_URL;
test('KOL coupons show counts, ten rows, actions and issuance', { skip: !base, timeout: 45000 }, async () => {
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
        const data = u.pathname.includes('/coupons') ? Array.from({length: 12},(_,i)=>({
          id:'coupon-'+i, displayCode:'QA'+i, codeNormalized:'QA'+i, status:i===11?'PAUSED':'ACTIVE',
          discountType:'PERCENTAGE',discountValue:10,usageCount:2,usageLimitTotal:i===1?2:20,
          expiresAt:i===0?new Date(Date.now()+86400000).toISOString():undefined,collaboratorId:'qa-kol',
          collaborator:{id:'qa-kol',fullName:'Partner QA',email:'qa@example.com'},createdAt:'2026-01-01'
        })) : u.pathname.endsWith('/my-store')?{id:'qa'}:[];
        return req.respond({ headers, contentType: 'application/json', body: JSON.stringify({ data }) });
      }
      if (u.origin !== origin && !['data:', 'blob:'].includes(u.protocol)) return req.abort();
      req.continue();
    });
    await page.goto(origin+'/incentives-fixture?hub=1&tab=creator-incentives&section=coupons');
    await page.waitForSelector('[aria-label="Chi tiết mã QA0"]');
    assert.equal(await page.$$eval('tbody tr',rows=>rows.length),10);
    assert.deepEqual(await page.$$eval('.kol-code-list > .grid strong',els=>els.map(el=>el.innerText)),['12','10','0','24']);
    await page.screenshot({path:join(tmpdir(),'kol-code-ui.png')});
    assert.equal(await page.$$eval('tbody button .voucher-dot', els=>els.length),1);
    const filter = '[aria-label="Lọc trạng thái mã ưu đãi"]';
    await page.select(filter,'EXPIRING');
    assert.match(await page.$eval('tbody',el=>el.innerText),/Sắp hết hạn/);
    await page.select(filter,'EXHAUSTED');
    assert.match(await page.$eval('tbody',el=>el.innerText),/Đã hết lượt/);
    await page.select(filter,'ALL');
    await page.click('[aria-label="Trang sau"]');
    await page.waitForSelector('[aria-label="Chi tiết mã QA10"]');
    await page.click('[aria-label="Thao tác khác QA11"]');
    await page.waitForSelector('.code-menu:popover-open', {visible:true});
    const menuGap = () => page.$eval('.code-menu:popover-open', menu => {
      const button = menu.previousElementSibling.getBoundingClientRect();
      const panel = menu.getBoundingClientRect();
      return Math.max(panel.top - button.bottom, button.top - panel.bottom);
    });
    assert.ok(Math.abs(await menuGap() - 5) < 1);
    await page.keyboard.press('Escape');
    await page.select('[aria-label="Lọc trạng thái mã ưu đãi"]','PAUSED');
    assert.equal(await page.$$eval('tbody tr',rows=>rows.length),1);
    await page.click('[aria-label="Chi tiết mã QA11"]');
    await page.waitForSelector('[role=dialog]');
    await page.keyboard.press('Escape');
    await page.click('#shop-promotions-hub header button');
    await page.waitForSelector('[role=dialog]');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});
