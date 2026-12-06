import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import puppeteer from 'puppeteer-core';

const base = process.env.GHN_UI_TEST_URL;
const executablePath = process.env.GHN_UI_BROWSER_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
for (const savedEnvironment of ['TEST', 'LIVE', null, 'REJECTED', 'SUCCESS']) test(savedEnvironment === 'SUCCESS' ? 'successful GHN creation replaces cached shipping action with tracking immediately' : savedEnvironment === 'REJECTED' ? 'TEST GHN rejection stays visible and never becomes a successful manual shipment' : `merchant recovers saved GHN ${savedEnvironment || 'unknown'} environment without submitting twice`, {
  skip: !base || !existsSync(executablePath), timeout: 30000,
}, async () => {
  assert.ok(['localhost', '127.0.0.1'].includes(new URL(base).hostname));
  const browser = await puppeteer.launch({ executablePath, headless: true });
  let creates = 0, verified = 0, releaseCreation;
  const order = { id: '00000000-0000-4000-8000-000000000001', externalOrderSn: 'DH-QA-RECOVER',
    shopConfirmedAt: new Date().toISOString(),
    status: 'PENDING', customerName: 'Test Customer', customerPhone: '0900000000', shippingAddress: 'Test Address',
    createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), subtotalAmount: 200000,
    discountAmount: 0, shippingFee: 25000, finalAmount: 225000, paymentMethod: 'COD', paymentStatus: 'UNPAID',
    trackingNumber: null, carrierName: null, totalCommission: 0, items: [], store: { id: 'qa-store', name: 'QA Shop' } };
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(10000);
    await page.setViewport({ width: 1440, height: 1000 });
    await page.evaluateOnNewDocument(() => {
      localStorage.setItem('token', 'fixture-only');
      localStorage.setItem('user', JSON.stringify({ id: 'qa-shop', role: 'SHOP_MANAGER', fullName: 'QA Shop' }));
    });
    await page.setRequestInterception(true);
    page.on('request', request => {
      const url = new URL(request.url());
      if (url.pathname.startsWith('/api/') || url.port === '3000') {
        const headers = { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': new URL(base).origin,
          'Access-Control-Allow-Credentials': 'true', 'Access-Control-Allow-Headers': 'content-type,authorization,x-skip-cache',
          'Access-Control-Allow-Methods': 'GET,POST,OPTIONS' };
        if (request.method() === 'OPTIONS') return request.respond({ status: 204, headers });
        let data = [];
        if (url.pathname.startsWith('/api/shipping/ghn/create-order/')) {
          creates++;
          assert.equal(JSON.parse(request.postData()).environment, 'TEST');
          if (savedEnvironment === 'REJECTED') return request.respond({ status: 400, headers, body: JSON.stringify({ message: 'GHN từ chối tạo vận đơn kiểm thử' }) });
          order.ghnEnvironment = savedEnvironment === 'SUCCESS' ? 'TEST' : savedEnvironment;
          order.status = 'SHIPPING'; order.trackingNumber = 'QA-SAVED'; order.carrierName = 'GHN';
          if (savedEnvironment === 'SUCCESS') { releaseCreation = () => request.respond({ status: 200, headers, body: JSON.stringify({ success: true, data: { trackingNumber: 'QA-SAVED', environment: 'TEST' } }) }); return; }
          return request.respond({ status: 504, headers, body: JSON.stringify({ message: 'Response interrupted' }) });
        }
        if (url.pathname === '/api/orders/my-store') {
          if (creates) verified++;
          data = { items: [order], pagination: { total: 1, page: 1, limit: 10, totalPages: 1 } };
          // A slow list reload must not delay the already-confirmed GHN result.
          if (creates && savedEnvironment === 'SUCCESS') {
            setTimeout(() => request.respond({ status: 200, headers,
              body: JSON.stringify({ success: true, data }) }).catch(() => {}), 6000);
            return;
          }
        }
        if (url.pathname === '/api/stores') data = [{ id: 'qa-store', name: 'QA Shop' }];
        if (url.pathname === '/api/products') data = { items: [], pagination: { total: 0 } };
        return request.respond({ status: 200, headers, body: JSON.stringify({ success: true, data }) });
      }
      if (url.origin !== new URL(base).origin && !['data:', 'blob:'].includes(url.protocol)) return request.abort();
      return request.continue();
    });
    await page.goto(base + '/merchant/orders');
    await page.waitForSelector('button[title="Nhập mã vận đơn & giao hàng"]');
    await page.click('button[title="Nhập mã vận đơn & giao hàng"]');
    await page.waitForSelector('.shipping-dispatch-choice-test');
    assert.equal(await page.$('.shipping-dispatch-choice-live'), null);
    assert.equal(await page.$$eval('.shipping-dispatch-choices button', buttons => buttons.length), 1);
    await page.click('.shipping-dispatch-choice-test');
    if (savedEnvironment === 'SUCCESS') {
      await page.waitForSelector('.shipping-dispatch-choice-test [role="status"]');
      assert.equal(await page.$eval('.shipping-dispatch-choice-test', el => el.hasAttribute('title')), false);
      assert.equal(await page.$eval('.shipping-dispatch-choice-test', el => getComputedStyle(el).opacity), '1');
      assert.equal(await page.$$('.shipping-dispatch-note').then(items => items.length), 0);
      await page.screenshot({ path: '../.dev-runtime/ghn-dispatch-loading.png' });
      await releaseCreation();
    }
    if (savedEnvironment === 'REJECTED') {
      await page.waitForSelector('.shipping-dispatch-api [role="alert"]');
      const alert = await page.$eval('.shipping-dispatch-api [role="alert"]', el => el.innerText);
      assert.match(alert, /GHN thử nghiệm: GHN từ chối tạo vận đơn kiểm thử/);
      assert.equal(await page.$eval('#dispatch-tracking', el => el.value), '');
      assert.equal(order.status, 'PENDING');
      assert.equal(creates, 1);
      return;
    }
    await page.waitForFunction(() => !document.querySelector('.shipping-dispatch-modal'));
    await page.waitForSelector('button[title="Tra cứu hành trình vận chuyển GHN"]', {
      timeout: savedEnvironment === 'SUCCESS' ? 1500 : 10000,
    });
    assert.equal(await page.$('button[title="Nhập mã vận đơn & giao hàng"]'), null);
    await page.click('button[title="Thao tác khác"]');
    await page.waitForSelector('[aria-label="Thông tin đơn DH-QA-RECOVER"]');
    assert.match(await page.$eval('[aria-label="Thông tin đơn DH-QA-RECOVER"]', el => el.innerText), /QA-SAVED/);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => document.body.innerText.includes('QA-SAVED'));
    const content = await page.$eval('body', el => el.innerText);
      if (savedEnvironment === 'TEST' || savedEnvironment === 'SUCCESS') assert.match(content, /Đã tạo vận đơn GHN sandbox/);
    else {
      assert.doesNotMatch(content, /Hành trình mô phỏng đang chạy/);
      if (savedEnvironment === 'LIVE') assert.match(content, /GHN thật thành công/);
      else assert.match(content, /Mở hành trình để kiểm tra môi trường/);
    }
    assert.equal(creates, 1);
    assert.ok(verified > 0);
  } finally { await browser.close(); }
});
