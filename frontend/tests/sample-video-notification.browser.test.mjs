import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import puppeteer from 'puppeteer-core';

const base = process.env.GHN_UI_TEST_URL;
const executablePath = process.env.GHN_UI_BROWSER_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const kolId = '11111111-1111-4111-8111-111111111111';
const storeId = '00000000-0000-4000-8000-000000000010';
const sampleId = '00000000-0000-4000-8000-000000000020';

test('shop sees sandbox video awaiting review while chatting and clears it after approval', {
  skip: !base || !existsSync(executablePath), timeout: 45000,
}, async () => {
  const origin = new URL(base).origin;
  assert.ok(['localhost', '127.0.0.1'].includes(new URL(base).hostname));
  const browser = await puppeteer.launch({ executablePath, headless: true });
  const creator = { id: kolId, fullName: 'KOL sample approval', email: 'kol@example.test', collaboratorProfile: { kycStatus: 'VERIFIED' } };
  const user = { id: 'qa-shop', role: 'SHOP_MANAGER', fullName: 'QA Shop', email: 'shop@example.test', storeId };
  const sample = { id: sampleId, status: 'APPROVED', collaboratorId: kolId, collaborator: creator,
    createdAt: new Date().toISOString(), recipientName: 'QA Recipient', recipientPhone: '0912345678',
    shippingAddress: '15 Test, Ward, District, City', shippingCharges: [{ environment: 'TEST', trackingNumber: 'TEST-VIDEO-NOTIFICATION', amount: 21000 }], events: [], videoAssets: [],
    product: { id: 'sample-product', title: 'Sample approval regression', price: 180000, storeId, store: { id: storeId, defaultCommissionRate: 10 } } };
  let videoStatus = 'RECEIVED'; const mutations = [];
  const errors = [];
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(10000);
    page.on('pageerror', error => {
      if (!error.message.includes('WebSocket closed without opened')) errors.push(error.message);
    });
    await page.setViewport({ width: 1440, height: 1000 });
    await page.evaluateOnNewDocument(user => {
      localStorage.clear();
      localStorage.setItem('token', 'sample-approval-fixture');
      localStorage.setItem('user', JSON.stringify(user));
    }, user);
    await page.setRequestInterception(true);
    page.on('request', request => {
      const url = new URL(request.url());
      if (url.pathname === '/src/services/chat-socket.service.ts') return request.respond({ status: 200, contentType: 'application/javascript',
        body: 'const s={on(){return this},off(){return this},emit(){return this},connect(){return this},disconnect(){return this},connected:false};export const getChatSocket=()=>s;export const isChatSocketAuthenticated=()=>false;export const disconnectChatSocket=()=>{};' });
      if (url.pathname.startsWith('/api/') || url.port === '3000') {
        const headers = { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Credentials': 'true',
          'Access-Control-Allow-Headers': request.headers()['access-control-request-headers'] || 'content-type,authorization,x-skip-cache',
          'Access-Control-Allow-Methods': 'GET,POST,PATCH,PUT,OPTIONS' };
        if (request.method() === 'OPTIONS') return request.respond({ status: 204, headers });
        const reply = data => request.respond({ status: 200, headers, body: JSON.stringify({ success: true, data }) });
        if (request.method() !== 'GET') mutations.push(url.pathname);
        if (url.pathname.includes('/shipping/ghn/sandbox-sample/')) return reply({
          status: videoStatus, videoUrl: videoStatus === 'RECEIVED' ? null : 'https://example.test/review.mp4',
          receivedAt: '2026-12-02T07:32:24Z', videoSubmittedAt: '2026-12-03T04:00:00Z',
          deadlineAt: '2026-12-16T07:32:24Z', deliveryStatus: 'DELIVERED',
        });
        let data = [];
        if (url.pathname === '/api/auth/me') data = user;
        if (url.pathname === '/api/customer/cart') data = { items: [] };
        if (url.pathname === '/api/sample-requests/shop') { data = [sample, { ...sample, id: 'second-pending-sample', status: 'PENDING', shippingCharges: [] }]; }
        if (url.pathname === '/api/sample-requests/shop/stats') data = { grantedCount: sample.status === 'APPROVED' ? 1 : 0, issuedValue: sample.status === 'APPROVED' ? 180000 : 0 };
        if (url.pathname === '/api/store-collaborators/shop') data = { store: { id: storeId, name: 'QA Store' }, members: [] };
        if (url.pathname === '/api/chat/search-collaborators') data = [creator];
        if (url.pathname === '/api/stores' || url.pathname === '/api/stores/my-stores') data = [{ id: storeId, name: 'QA Store' }];
        if (url.pathname === '/api/stores/my-store') data = { id: storeId, name: 'QA Store' };
        if (url.pathname === '/api/notifications/unread-count') data = { unreadCount: 0 };
        if (url.pathname === '/api/notifications') data = { items: [], total: 0 };
        return reply(data);
      }
      if (url.origin !== origin && !['data:', 'blob:'].includes(url.protocol)) return request.abort();
      return request.continue();
    });
    await page.goto(`${origin}/merchant/kol-hub?kol=${kolId}&tab=messages`);
    await page.waitForSelector('#tab-btn-samples');
    await page.waitForSelector('[data-sample-action-count="1"]');
    videoStatus = 'VIDEO_SUBMITTED';
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await page.waitForSelector('[data-sample-action-count="2"]');
    await page.screenshot({ path: '../.dev-runtime/shop-sample-video-notification.png' });
    assert.ok(await page.$eval('[data-sample-action-count]', element => {
      const badge = element.getBoundingClientRect(), tab = element.closest('button').getBoundingClientRect();
      return badge.left >= tab.left && badge.right <= tab.right;
    }), 'pending video label fits inside the sample tab');
    assert.equal(await page.$('#tab-btn-messages'), null);
    await page.click('#tab-btn-samples');
    await page.waitForSelector('#tab-btn-messages', { visible: true });
    await page.waitForSelector('button[aria-label="Lọc yêu cầu hàng mẫu"] [role="status"]', {visible:true});
    await page.click('button[aria-label="Lọc yêu cầu hàng mẫu"]');
    await page.waitForFunction(() => document.querySelector('[data-sample-filter="ALL"]')?.closest('[role=option]')?.getAttribute('aria-selected') === 'true');
    await page.waitForSelector(`[data-sample-request-id="${sampleId}"]`);
    videoStatus = 'COMPLETED';
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await page.waitForSelector('[data-sample-action-count="1"]');
    assert.deepEqual(mutations.filter(path => path.includes('sample')), [], 'notification updates must not change sample data');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});
