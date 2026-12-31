import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import puppeteer from 'puppeteer-core';

const base = process.env.GHN_UI_TEST_URL;
const executablePath = process.env.GHN_UI_BROWSER_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

test('customer orders stay newest first across status tabs and refreshes', {
  skip: !base || !existsSync(executablePath), timeout: 60000,
}, async () => {
  const origin = new URL(base).origin;
  assert.ok(['localhost', '127.0.0.1'].includes(new URL(base).hostname));
  const browser = await puppeteer.launch({ executablePath, headless: true });
  const code = 'DH-2026-TEST01', lookups = [], errors = [];
  const order = { id: '00000000-0000-4000-8000-000000000001', externalOrderSn: code, customerName: 'Khách kiểm thử', customerPhone: '0988888888', shippingAddress: 'Địa chỉ kiểm thử', subtotalAmount: 100000, discountAmount: 0, finalAmount: 121000, status: 'PENDING', statusLabel: 'Chờ Shop xác nhận', statusColor: '#B88E4F', timelineStep: 1, store: { id: 'shop', name: 'Shop kiểm thử', slug: 'qa-shop' }, orderItems: [], productReviews: [], createdAt: '2026-10-20T00:00:00Z', updatedAt: '2026-10-20T00:00:00Z' };
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(6000);
    page.on('pageerror', error => { if (!error.message.includes('WebSocket closed without opened')) errors.push(error.message); });
    await page.setViewport({ width: 1440, height: 1000 });
    const signedIn = await page.evaluateOnNewDocument(() => {
      localStorage.setItem('token', 'qa-code-only-no-server-access');
      localStorage.setItem('user', JSON.stringify({ id: 'qa-customer', fullName: 'Khách kiểm thử', role: 'CUSTOMER' }));
      localStorage.setItem('scanms_analytics_consent', 'denied');
    });
    await page.setRequestInterception(true);
    page.on('request', request => {
      const url = new URL(request.url());
      if (url.pathname === '/src/services/chat-socket.service.ts') return request.respond({ status: 200, contentType: 'application/javascript', body: 'const s={connected:false,active:false,on(){return this},off(){return this},emit(){},connect(){return this}};export const getChatSocket=()=>s;export const isChatSocketAuthenticated=()=>false;export const disconnectChatSocket=()=>{};' });
      if (url.pathname.startsWith('/api/') || url.port === '3000') {
        const headers = { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Credentials': 'true', 'Access-Control-Allow-Headers': request.headers()['access-control-request-headers'] || 'authorization,content-type,x-skip-cache', 'Access-Control-Allow-Methods': 'GET,OPTIONS,PUT' };
        if (request.method() === 'OPTIONS') return request.respond({ status: 204, headers });
        const user = { id: 'qa-customer', fullName: 'Khách kiểm thử', role: 'CUSTOMER' };
        let data = [];
        if (url.pathname === '/api/auth/me') data = user;
        if (url.pathname === '/api/customer/profile') data = { user, stats: {} };
        if (url.pathname === '/api/customer/cart') data = { items: [] };
        if (url.pathname === '/api/customer/orders') {
          const fixture = [
            { ...order, id: 'old', externalOrderSn: 'OLD', createdAt: '2026-11-29T00:00:00Z', updatedAt: '2026-12-03T09:00:00Z' },
            { ...order, id: 'new-z', externalOrderSn: 'NEW-Z', createdAt: '2026-12-03T01:00:00Z' },
            { ...order, id: 'middle', externalOrderSn: 'MIDDLE', createdAt: '2026-12-01T03:00:00Z', status: 'CANCELLED' },
            { ...order, id: 'new-a', externalOrderSn: 'NEW-A', createdAt: '2026-12-03T01:00:00Z' },
          ];
          const status = url.searchParams.get('status');
          const rows = fixture.filter(item => !status || item.status === status);
          data = { orders: rows, total: rows.length };
        }
        if (url.pathname.includes('/notifications/unread')) data = { unreadCount: 0, categoryUnreadCounts: {} };
        if (url.pathname === '/api/notifications') data = { notifications: [], total: 0 };
        if (url.pathname.startsWith('/api/orders/track')) {
          lookups.push({ path: url.pathname, params: Object.fromEntries(url.searchParams), auth: request.headers().authorization });
          const sn = url.searchParams.get('orderSn'), phone = url.searchParams.get('phone');
          const orders = (!sn || sn === code) && (!phone || phone === order.customerPhone) ? [order] : [];
          data = { totalFound: orders.length, orders };
        }
        return request.respond({ status: 200, contentType: 'application/json', headers, body: JSON.stringify({ success: true, data }) });
      }
      if (url.origin !== origin && !['data:', 'blob:'].includes(url.protocol)) return request.abort();
      return request.continue();
    });
    await page.goto(`${origin}/customer/orders`, { waitUntil: 'domcontentloaded' });
    const codes = () => page.$$eval('article[data-order-code]', rows => rows.map(row => row.dataset.orderCode));
    await page.waitForSelector('article[data-order-code]');
    assert.deepEqual(await codes(), ['NEW-Z', 'NEW-A', 'MIDDLE', 'OLD']);
    assert.equal(await page.evaluate(() => document.querySelector(".customer-orders__search").getBoundingClientRect().top - document.querySelector(".customer-orders__filters .customer-orders__tabs").getBoundingClientRect().bottom), 0);
    await page.evaluate(() => [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Ch\u1edd x\u00e1c nh\u1eadn').click());
    await page.waitForFunction(() => document.querySelectorAll('article[data-order-code]').length === 3);
    assert.deepEqual(await codes(), ['NEW-Z', 'NEW-A', 'OLD']);
    await page.evaluate(() => [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'T\u1ea5t c\u1ea3').click());
    await page.waitForFunction(() => document.querySelectorAll('article[data-order-code]').length === 4);
    assert.deepEqual(await codes(), ['NEW-Z', 'NEW-A', 'MIDDLE', 'OLD']);
    await page.reload();
    await page.waitForSelector('article[data-order-code]');
    assert.deepEqual(await codes(), ['NEW-Z', 'NEW-A', 'MIDDLE', 'OLD']);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});
