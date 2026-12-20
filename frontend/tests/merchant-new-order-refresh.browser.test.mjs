import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import puppeteer from 'puppeteer-core';

const base = process.env.GHN_UI_TEST_URL;
const executablePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
test('a new customer order appears in the correct Shop with metrics and sidebar count without reloading', {
  skip: !base || !existsSync(executablePath), timeout: 30000,
}, async () => {
  const origin = new URL(base).origin;
  assert.ok(['localhost', '127.0.0.1'].includes(new URL(base).hostname));
  const browser = await puppeteer.launch({ executablePath, headless: true, args: ['--no-sandbox'] });
  let hasNewOrder = false;
  const listHeaders = [];
  const errors = [];
  const store = { id: 'correct-shop', name: 'Shop kiểm thử', isVerified: true, onboardingStatus: 'VERIFIED' };
  const makeOrder = id => ({ id, storeId: store.id, externalOrderSn: `DH-${id}`, status: 'PENDING',
    customerName: 'Khách kiểm thử', customerPhone: '0901234567', shippingAddress: 'Địa chỉ kiểm thử',
    createdAt: '2026-12-06T08:27:00Z', subtotalAmount: 320000, finalAmount: 341001,
    shippingFee: 21001, discountAmount: 0, paymentMethod: 'WALLET', paymentStatus: 'PAID',
    items: [{ id: `item-${id}`, productId: `product-${id}`, title: id === 'new' ? 'Áo khoác đơn mới' : 'Sản phẩm ban đầu',
      sku: `SKU-${id}`, quantity: 1, unitPrice: 320000, imageUrl: '/scanms-placeholder.svg' }] });
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(10000);
    // This isolated fixture blocks external socket connections; Vite's HMR
    // connection can close before opening and is unrelated to order fetching.
    page.on('pageerror', e => { if (e.message !== 'WebSocket closed without opened.') errors.push(e.message); });
    await page.setViewport({ width: 1440, height: 960 });
    await page.evaluateOnNewDocument(store => {
      localStorage.setItem('token', 'fixture-only');
      localStorage.setItem('user', JSON.stringify({ id: 'owner', fullName: 'Shop kiểm thử', role: 'SHOP_MANAGER', stores: [store] }));
      localStorage.setItem('scanms_analytics_consent', 'denied');
      window.fixtureDocument = 'same-document';
    }, store);
    await page.setRequestInterception(true);
    page.on('request', request => {
      const url = new URL(request.url());
      if (url.pathname === '/src/services/chat-socket.service.ts') return request.respond({ status: 200, contentType: 'application/javascript', body: 'const s={connected:false,active:false,on(){return this},off(){return this},emit(){},connect(){return this}};export const getChatSocket=()=>s;export const isChatSocketAuthenticated=()=>false;export const disconnectChatSocket=()=>{};' });
      if (url.pathname.startsWith('/api/') || url.port === '3000') {
        const headers = { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Credentials': 'true',
          'Access-Control-Allow-Headers': request.headers()['access-control-request-headers'] || 'authorization,content-type,x-skip-cache',
          'Access-Control-Allow-Methods': 'GET,POST,OPTIONS' };
        const respond = data => request.respond({ status: 200, headers, contentType: 'application/json', body: JSON.stringify({ data }) });
        if (request.method() === 'OPTIONS') return request.respond({ status: 204, headers });
        if (request.method() !== 'GET') return respond({});
        if (url.pathname === '/api/stores/my-store') return respond(store);
        if (url.pathname === '/api/orders/my-store') {
          const items = hasNewOrder ? [makeOrder('new'), makeOrder('old')] : [makeOrder('old')];
          if (url.searchParams.get('limit') === '10' && url.searchParams.get('searchField') === 'ALL') {
            listHeaders.push(Object.entries(request.headers()).find(([name]) => name.toLowerCase() === 'x-skip-cache')?.[1]);
            const requestedStore = url.searchParams.get('storeId');
            assert.ok(!requestedStore || requestedStore === store.id, 'never request a different Shop');
          }
          return respond({ items, pagination: { total: items.length, totalPages: 1, page: 1 },
            metrics: { total: items.length, pending: items.length, shipping: 0, delivered: 0 } });
        }
        if (url.pathname === '/api/products') return respond({ items: [], pagination: { totalPages: 1 } });
        if (url.pathname === '/api/auth/me') return respond(null);
        return respond([]);
      }
      if (['ws:', 'wss:'].includes(url.protocol) && url.host === new URL(origin).host) return request.continue();
      if (url.origin !== origin && !['data:', 'blob:'].includes(url.protocol)) return request.abort();
      return request.continue();
    });
    await page.goto(origin + '/merchant/orders', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.merchant-orders-data tbody tr');
    await page.waitForFunction(() => document.querySelector('.merchant-orders-data')?.textContent.includes('Sản phẩm ban đầu'));
    const search = 'input[placeholder="Tìm mã đơn, tên, SĐT, vận đơn..."]';
    await page.focus(search);
    hasNewOrder = true;
    // No focus/notification event and no reload: the live 5-second poll must fetch it.
    await page.waitForFunction(() => document.querySelector('.merchant-orders-data')?.textContent.includes('Áo khoác đơn mới'), { timeout: 8500 });
    assert.equal(await page.evaluate(() => window.fixtureDocument), 'same-document');
    assert.equal(await page.$eval(search, el => document.activeElement === el), true);
    assert.equal(await page.$$eval('.merchant-orders-data tbody tr', rows => rows.length), 2);
    assert.ok(listHeaders.length >= 2);
    assert.ok(listHeaders.every(header => header === 'true'), `fresh header reaches the server on every poll: ${JSON.stringify(listHeaders)}`);
    const sidebar = await page.$eval('aside a[href="/merchant/orders"]', el => el.textContent);
    assert.match(sidebar, /2/);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});
