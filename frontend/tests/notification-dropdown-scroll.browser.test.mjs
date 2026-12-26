import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import puppeteer from 'puppeteer-core';

const base = process.env.GHN_UI_TEST_URL;
const executablePath = process.env.GHN_UI_BROWSER_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

test('notification popover fits the viewport and scrolls to the final item while controls stay visible', {
  skip: !base || !existsSync(executablePath), timeout: 40000,
}, async () => {
  const origin = new URL(base).origin;
  assert.ok(['localhost', '127.0.0.1'].includes(new URL(base).hostname));
  const browser = await puppeteer.launch({ executablePath, headless: true });
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(6000);
    const user = { id: 'qa-notification-popover', role: 'CUSTOMER', fullName: 'Khách kiểm thử' };
    const notifications = Array.from({ length: 20 }, (_, i) => ({
      id: `notice-${i}`, userId: user.id, title: i === 0 ? 'Đơn hàng đã được tạo và đang chờ gian hàng xác nhận thông tin giao hàng của bạn' : i === 19 ? 'Thông báo cuối danh sách' : `Cập nhật đơn hàng số ${i + 1}`,
      message: `Đơn hàng DH-2026-${i} tại gian hàng đối tác đã được ghi nhận. Bạn có thể theo dõi tiến độ xử lý và thông tin vận chuyển trong danh sách đơn mua trên SCANMS.`,
      type: i % 3 === 0 ? 'ORDER_CREATED' : i % 3 === 1 ? 'VOUCHER_RECEIVED' : 'SYSTEM',
      isRead: false, createdAt: new Date(Date.now() - i * 60000).toISOString(), data: { ...(i === 1 ? { actorName: 'Shop QA', actorImageUrl: '/qa-avatar.svg' } : {}), orderId: `order-${i}` },
    }));
    const categoryOf = item => item.type.startsWith('ORDER_') ? 'ORDER' : item.type.startsWith('VOUCHER_') ? 'PROMOTION' : 'SYSTEM';
    const unread = () => notifications.filter(item => !item.isRead).length;
    const errors = [], mutations = [];
    let failReadAll = false;
    page.on('pageerror', error => errors.push(error.message));
    await page.evaluateOnNewDocument(user => {
      localStorage.setItem('token', 'qa-notifications-only'); localStorage.setItem('user', JSON.stringify(user));
      localStorage.setItem('scanms_chat_sound', 'off');
      localStorage.setItem('scanms_live_broadcasts', JSON.stringify([{ id: 'local-live', sessionId: 'qa-live', title: 'Live local', storeName: 'QA', creatorName: 'QA', liveUrl: '/live/qa-live', isLive: true, createdAt: new Date().toISOString(), endsAt: '2099-01-01T00:00:00Z' }]));
    }, user);
    await page.setRequestInterception(true);
    page.on('request', request => {
      const url = new URL(request.url());
      if (url.pathname === '/qa-avatar.svg') return request.respond({ status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><circle cx="20" cy="20" r="20"/></svg>' });
      if (url.pathname === '/@vite/client') return request.respond({ status: 200, contentType: 'application/javascript', body: 'export const createHotContext=()=>({accept(){},acceptExports(){},prune(){},decline(){},dispose(){},invalidate(){},on(){},off(){},send(){},data:{}});export const injectQuery=url=>url;const styles=new Map();export function updateStyle(id,css){let el=styles.get(id);if(!el){el=document.createElement("style");styles.set(id,el);document.head.append(el)}el.textContent=css}export function removeStyle(id){styles.get(id)?.remove();styles.delete(id)}' });
      if (url.pathname === '/src/services/chat-socket.service.ts') return request.respond({ status: 200, contentType: 'application/javascript', body: 'const s={connected:false,active:false,on(){return this},off(){return this},emit(){},connect(){return this}};export const getChatSocket=()=>s;export const isChatSocketAuthenticated=()=>false;export const disconnectChatSocket=()=>{};' });
      if (url.pathname.startsWith('/api/') || url.port === '3000') {
        const headers = { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Credentials': 'true', 'Access-Control-Allow-Headers': 'content-type,authorization,x-skip-cache', 'Access-Control-Allow-Methods': 'GET,PATCH,PUT,OPTIONS' };
        if (request.method() === 'OPTIONS') return request.respond({ status: 204, headers });
        let data = [];
        if (url.pathname === '/api/auth/me') data = user;
        if (url.pathname === '/api/customer/profile') data = { user, stats: {} };
        if (url.pathname === '/api/customer/cart') data = { items: [], syncedAt: new Date().toISOString() };
        if (url.pathname === '/api/notifications/unread-count') data = { unreadCount: unread(), categoryUnreadCounts: {} };
        if (url.pathname === '/api/notifications') {
          const category = url.searchParams.get('category') || 'ALL';
          const items = notifications.filter(item => category === 'ALL' || categoryOf(item) === category);
          const current = Number(url.searchParams.get('page') || 1);
          if (category === 'ALL') items.push({ ...items[0], id: 'notice-20', isRead: true });
          data = { items: items.slice((current - 1) * 20, current * 20), total: items.length, page: current, limit: 20, totalPages: Math.ceil(items.length / 20), unreadCount: unread() };
        }
        if (request.method() === 'PATCH') {
          assert.ok(url.pathname.startsWith('/api/notifications/'));
          if (failReadAll && url.pathname.endsWith('/read-all')) return request.respond({ status: 503, headers, body: JSON.stringify({ message: 'QA unavailable' }) });
          mutations.push(url.pathname);
          if (url.pathname.endsWith('/read-all')) notifications.forEach(item => { item.isRead = true; });
          else notifications.find(item => url.pathname.includes(`/${item.id}/`)).isRead = true;
          data = { success: true };
        }
        return request.respond({ status: 200, headers, body: JSON.stringify({ success: true, data }) });
      }
      if (url.origin !== origin && !['data:', 'blob:'].includes(url.protocol)) return request.abort();
      return request.continue();
    });
    const bell = 'button[aria-controls="scanms-notification-panel"]';
    const panel = '#scanms-notification-panel';
    const list = '.scanms-notifications-list';
    await page.setViewport({ width: 1440, height: 900 });
    await page.goto(`${base}/customer/orders`);
    await page.waitForSelector(bell).catch(async error => { throw new Error(error.message + '; ' + errors.join('; ') + '; ' + await page.$eval('body', el => el.innerText.slice(-1800))); });
    await page.waitForFunction(selector => [...document.querySelectorAll(selector)].find(el => el.getClientRects().length)?.getAttribute('aria-label') === 'Thông báo: 20 chưa đọc', {}, bell);
    for (const [width, height] of [[1440, 900], [1024, 600], [390, 640], [320, 480], [800, 320]]) {
      await page.setViewport({ width, height });
      await page.$$eval(bell, els => els.find(el => el.getClientRects().length > 0).click());
      await page.waitForSelector(`${panel} [data-notification-id="notice-19"]`).catch(async error => { throw new Error(`${width}x${height}: ${error.message}; ${errors.join('; ')}; ${await page.$eval('body', el => el.innerText.slice(-1600))}`); });
      const geometry = await page.$eval(panel, el => {
        const rect = el.getBoundingClientRect(), list = el.querySelector('.scanms-notifications-list');
        return { top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right, height: rect.height, listHeight: list.clientHeight, listScrollHeight: list.scrollHeight, overflow: getComputedStyle(list).overflowY };
      });
      assert.ok(geometry.top >= 0 && geometry.bottom <= height - 8 && geometry.left >= 8 && geometry.right <= width - 8, JSON.stringify({ width, height, geometry }));
      assert.ok(geometry.height <= 480 && geometry.listHeight > 20 && geometry.listScrollHeight > geometry.listHeight && geometry.overflow === 'auto');
      const bounds = await page.$eval(list, el => { const rect = el.getBoundingClientRect(); return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }; });
      await page.mouse.move(bounds.x, bounds.y);
      await page.mouse.wheel({ deltaY: 5000 });
      await page.waitForFunction(selector => { const el = document.querySelector(selector); return el.scrollTop > 0 && el.scrollTop + el.clientHeight >= el.scrollHeight - 2; }, {}, list);
      const final = await page.$eval(panel, el => {
        const header = el.querySelector('header').getBoundingClientRect(), footer = el.querySelector('footer').getBoundingClientRect(), last = el.querySelector('[data-notification-id="notice-19"]').getBoundingClientRect(), rect = el.getBoundingClientRect();
        return { headerVisible: header.top >= rect.top, footerVisible: footer.bottom <= rect.bottom, lastVisible: last.bottom <= footer.top + 1 };
      });
      assert.ok(final.headerVisible && final.footerVisible && final.lastVisible, JSON.stringify(final));
      await page.$eval(list, el => { el.scrollTop = 0; el.focus(); });
      await page.keyboard.press('PageDown');
      await page.waitForFunction(selector => document.querySelector(selector).scrollTop > 0, {}, list);
      if (width === 1440 || width === 390) await (await page.$(panel)).screenshot({ path: join(tmpdir(), `scanms-notification-popover-${width}.png`) });
      await page.keyboard.press('Escape');
      assert.equal(await page.$(panel), null);
      assert.equal(await page.$$eval(bell, els => els.includes(document.activeElement)), true);
    }
    await page.setViewport({ width: 1440, height: 900 });
    await page.$$eval(bell, els => els.find(el => el.getClientRects().length > 0).click());
    await page.waitForSelector(`${panel} .scanms-notification-item`);
    const first = `${panel} [data-notification-id="notice-0"]`;
    await page.waitForFunction(() => document.querySelector('#scanms-notification-panel img[src="/qa-avatar.svg"]')?.naturalWidth > 2);
    await page.$eval(list, el => el.querySelector(':scope > button').click());
    await page.waitForSelector('[data-notification-id="notice-20"]');
    assert.equal(await page.$$eval(panel + ' article', els => els.length), 21);
    await page.click(panel + ' [aria-label="Loại thông báo"] button:nth-child(3)');
    await page.waitForFunction(() => document.querySelectorAll('#scanms-notification-panel article').length === 7 && !document.querySelector('[data-notification-id="notice-0"]'));
    await page.click(panel + ' [aria-label="Loại thông báo"] button:first-child');
    await page.waitForSelector(first);
    const collapsedHeight = await page.$eval(first, el => el.clientHeight);
    await page.click(`${first} .scanms-notification-expand`);
    assert.ok(await page.$eval(first, el => el.clientHeight) > collapsedHeight);
    await page.click(`${first} .scanms-notification-expand`);
    await page.click(`${panel} [aria-label="Loại thông báo"] button:nth-child(2)`);
    await page.waitForFunction(selector => [...document.querySelectorAll(`${selector} .scanms-notification-item`)].every(el => Number(el.dataset.notificationId.split('-')[1]) % 3 === 0), {}, panel);
    await page.click(`${panel} [data-notification-id="notice-0"] .scanms-notification-open`);
    await page.waitForFunction(() => location.pathname === '/customer/orders/order-0');
    assert.ok(mutations.includes('/api/notifications/notice-0/read'));
    await page.goto(`${base}/customer/orders`);
    await page.waitForFunction(selector => [...document.querySelectorAll(selector)].some(el => el.getClientRects().length && el.getAttribute('aria-label') === 'Thông báo: 19 chưa đọc'), {}, bell);
    await page.$$eval(bell, els => els.find(el => el.getClientRects().length > 0).click());
    await page.waitForSelector(`${panel} .scanms-notification-item`);
    failReadAll = true;
    await page.$$eval(`${panel} header button`, buttons => buttons.find(button => button.textContent.includes('Đọc tất cả')).click());
    await page.waitForFunction(() => document.body.innerText.includes('Chưa lưu được trạng thái đã đọc'));
    assert.equal(await page.$$eval(bell, els => els.find(el => el.getClientRects().length).getAttribute('aria-label')), 'Thông báo: 19 chưa đọc');
    failReadAll = false;
    await page.$$eval(`${panel} header button`, buttons => buttons.find(button => button.textContent.includes('Đọc tất cả')).click());
    await page.waitForFunction(selector => [...document.querySelectorAll(selector)].find(el => el.getClientRects().length)?.getAttribute('aria-label') === 'Thông báo: 0 chưa đọc', {}, bell);
    await page.click(`${panel} footer button`);
    await page.waitForFunction(() => location.pathname === '/customer/notifications');
    assert.equal(await page.$(panel), null);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});
