import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import puppeteer from 'puppeteer-core';

const base = process.env.GHN_UI_TEST_URL;
const executablePath = process.env.GHN_UI_BROWSER_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
test('notification cards fit all screens and preserve filtering, read actions, counts and destinations', {
  skip: !base || !existsSync(executablePath), timeout: 30000,
}, async () => {
  const origin = new URL(base).origin;
  assert.ok(['localhost', '127.0.0.1'].includes(new URL(base).hostname));
  const browser = await puppeteer.launch({ executablePath, headless: true });
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(6000);
    await page.setViewport({ width: 1440, height: 1000 });
    const errors = [], mutations = [];
    page.on('pageerror', error => errors.push(error.message));
    let splitPages = false;
    const notifications = [
      { id: 'welcome', type: 'WELCOME', title: 'Chào mừng bạn đến với Hệ thống SCANMS', message: 'Khám phá sản phẩm từ các nhãn hàng trực thuộc hệ thống và theo dõi đơn mua của bạn ngay trên SCANMS.', isRead: false, data: {} },
      { id: 'system-update', type: 'SYSTEM', title: 'Hệ thống cập nhật chính sách bảo hành 14 ngày', message: 'Chính sách bảo hành đổi trả 14 ngày cho các đơn hàng đã được cập nhật.', isRead: false, data: {} },
      { id: 'order', type: 'ORDER_SHIPPED', title: 'Đơn mua từ Herbal Spa đang trên đường giao đến bạn', message: 'Kiện hàng đã được bàn giao cho đơn vị vận chuyển. Bạn có thể theo dõi hành trình trong chi tiết đơn mua.', isRead: false, data: { orderSn: 'SCANMS-181026-0001', trackingNumber: 'GHN-TRACKING-123456789012345678901234567890', productImageUrl: '/assets/products/real/chamomile-tea-50g.webp', productTitle: 'Trà hoa cúc' } },
      { id: 'read', type: 'SYSTEM', title: 'Thông tin tài khoản đã được cập nhật', message: 'Bạn có thể kiểm tra thông tin mới nhất trong hồ sơ cá nhân.', isRead: true, data: {} },
    ].map(item => ({ ...item, userId: 'qa-customer', createdAt: '2026-10-18T04:30:00.000Z' }));
    const categoryOf = type => type.startsWith('ORDER_') ? 'ORDER' : 'SYSTEM';
    const unreadDetails = () => ({
      unreadCount: notifications.filter(item => !item.isRead).length,
      categoryUnreadCounts: Object.fromEntries(['ORDER', 'SYSTEM'].map(category => [category, notifications.filter(item => !item.isRead && categoryOf(item.type) === category).length])),
    });
    await page.evaluateOnNewDocument(() => {
      localStorage.setItem('token', 'qa-notifications');
      localStorage.setItem('user', JSON.stringify({ id: 'qa-customer', fullName: 'Khách kiểm thử', role: 'CUSTOMER' }));
    });
    await page.setRequestInterception(true);
    page.on('request', request => {
      const url = new URL(request.url());
      if (url.pathname === '/src/services/chat-socket.service.ts') return request.respond({ status: 200, contentType: 'application/javascript', body: `
        const socket={connected:false,active:false,on(){return this},off(){return this},emit(){},connect(){return this}};
        export const getChatSocket=()=>socket; export const isChatSocketAuthenticated=()=>false; export const disconnectChatSocket=()=>{};
      ` });
      if (url.pathname.startsWith('/api/') || url.port === '3000') {
        const headers = { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': origin,
          'Access-Control-Allow-Credentials': 'true', 'Access-Control-Allow-Headers': 'authorization,content-type',
          'Access-Control-Allow-Methods': 'GET,PATCH,OPTIONS' };
        if (request.method() === 'OPTIONS') return request.respond({ status: 204, headers });
        let data = [];
        const user = { id: 'qa-customer', fullName: 'Khách kiểm thử', role: 'CUSTOMER' };
        if (url.pathname === '/api/auth/me') data = user;
        if (url.pathname === '/api/customer/profile') data = { user, stats: {} };
        if (url.pathname === '/api/customer/cart') data = { items: [] };
        if (url.pathname === '/api/customer/orders') data = { orders: [], total: 0 };
        if (request.method() === 'PATCH') {
          mutations.push(url.pathname);
          if (url.pathname === '/api/notifications/read-all') notifications.forEach(item => { item.isRead = true; });
          else {
            const id = url.pathname.match(/^\/api\/notifications\/([^/]+)\/read$/)?.[1];
            assert.ok(id && notifications.some(item => item.id === id), 'only mocked notification mutations are allowed');
            notifications.find(item => item.id === id).isRead = true;
          }
          data = { success: true };
        }
        if (url.pathname === '/api/notifications') {
          const category = url.searchParams.get('category') || 'ALL';
          const items = notifications.filter(item => category === 'ALL' || categoryOf(item.type) === category);
          const n = Number(url.searchParams.get('page') || 1);
          data = { items: splitPages ? (n === 1 ? items.slice(0,1) : items.slice(1)) : items,
            total: items.length, page: n, limit: 40, totalPages: splitPages ? 2 : 1, ...unreadDetails() };
        }
        if (url.pathname === '/api/notifications/unread-count') data = unreadDetails();
        return request.respond({ status: 200, headers, body: JSON.stringify({ success: true, data }) });
      }
      if (url.origin !== origin && !['data:', 'blob:'].includes(url.protocol)) return request.abort();
      return request.continue();
    });
    await page.goto(`${base}/customer/notifications`);
    await page.waitForSelector('.customer-notification-card');
    assert.equal(await page.$$eval('.customer-notification-card', els => els.length), 4);
    assert.deepEqual(await page.$eval('.customer-notification-time', el => [...el.querySelectorAll('span')].map(span => span.textContent)), ['11:30', '·', '18/10/2026']);
    assert.equal(await page.$$eval('.customer-notification-unread', els => els.length), 3);
    assert.equal(await page.$$eval('.customer-notification-read', els => els.length), 1);
    await page.waitForFunction(() => {
      const image = document.querySelector('[data-notification-id="order"] .customer-notification-product-image img');
      return image?.complete && image.naturalWidth > 0;
    });
    assert.equal(await page.$eval('[data-notification-id="order"] .customer-notification-product-image img', el => el.getAttribute('src')), '/assets/products/real/chamomile-tea-50g.webp');
    assert.equal(await page.$('[data-notification-id="welcome"] .customer-notification-product-image'), null);
    for (const width of [1440, 1024, 768, 390, 320]) {
      await page.setViewport({ width, height: 1000 });
      assert.ok(await page.$$eval('.customer-notification-card', els => els.every(el => el.scrollWidth <= el.clientWidth + 1)), `notification content fits at ${width}px`);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `page fits at ${width}px`);
      if (width === 1440 || width === 390) await (await page.$('.customer-notifications')).screenshot({ path: join(tmpdir(), `scanms-notification-cards-${width}.png`) });
    }
    await page.setViewport({ width: 1440, height: 1000 });
    const filters = '.customer-notification-filters';
    await page.click(filters + ' input');
    assert.equal((await page.$$('.customer-notification-card')).length, 3);
    await page.click(filters + ' input');
    for (const index of [3,4,1]) {
      await page.click(filters + ' nav button:nth-child(' + index + ')');
      await page.waitForFunction(title => document.querySelector('.customer-notifications h1')?.textContent === title, {}, ['','Tất cả','Đơn hàng','Ưu đãi','Hệ thống'][index]);
    }
    await page.waitForSelector('[data-notification-id="order"]');
    const first = '[data-notification-id="welcome"]';
    await page.$eval(`${first} .customer-notification-mark`, el => el.focus());
    await page.keyboard.press('Enter');
    await page.waitForSelector(`${first}[data-read="true"]`);
    assert.equal(new URL(page.url()).pathname, '/customer/notifications', 'marking as read does not navigate');
    assert.equal(await page.$(`${first} .customer-notification-mark`), null);
    await page.click('nav[aria-label="Lọc thông báo"] button:nth-child(2)');
    await page.waitForFunction(() => document.querySelectorAll('.customer-notification-card').length === 1);
    assert.equal(await page.$eval('.customer-notification-card', el => el.dataset.notificationId), 'order');
    await page.click('.customer-notification-open');
    await page.waitForFunction(() => location.pathname === '/customer/orders');
    await page.waitForSelector('nav[aria-label="Menu chức năng"] a[href="/customer/notifications"]');
    await page.click('nav[aria-label="Menu chức năng"] a[href="/customer/notifications"]');
    await page.waitForSelector('.customer-notification-card');
    await page.click(filters + ' header button');
    await page.waitForFunction(() => document.querySelectorAll('.customer-notification-card').length && [...document.querySelectorAll('.customer-notification-card')].every(el => el.dataset.read === 'true'));
    assert.ok(await page.$(filters + ' header button:disabled'));
    await page.click('[data-notification-id="welcome"] h3 button');
    await page.waitForSelector('[role="dialog"]');
    assert.ok(await page.$eval('[role="dialog"]', element => element.textContent.includes('Chào mừng bạn đến với Hệ thống SCANMS')));
    assert.equal(new URL(page.url()).pathname, '/customer/notifications');
    assert.ok(mutations.includes('/api/notifications/welcome/read'));
    assert.ok(mutations.includes('/api/notifications/order/read'));
    assert.ok(mutations.includes('/api/notifications/read-all'));
    const productImageUrl = '/assets/products/real/amino-cleanser-ph55.jpg';
    notifications.splice(0,notifications.length,
      { id:'chat', type:'CHAT_MESSAGE', title:'Sora Skincare & Cosmetics: Tin nhắn mới', message:'Shop gợi ý bạn tham khảo sản phẩm này nhé!', createdAt:'2026-12-27T10:47:00Z', isRead:true, data:{actorName:'Sora Skin',actorImageUrl:'/assets/shop-sora-skin.png',actionUrl:'/chat?conversationId=demo'} },
      { id:'wallet', type:'SYSTEM', title:'Yêu cầu rút tiền bị từ chối', message:'Hồ sơ chưa đầy đủ. Tiền đã được hoàn về ví mua sắm.', createdAt:'2026-12-16T02:55:00Z', isRead:false, data:{withdrawalId:'demo'} },
      { id:'refund', type:'ORDER_REFUND', title:'Đã hoàn tiền vào ví SCANMS', message:'Khoản hoàn tiền của đơn DH-2026-1628B2B8 đã được ghi vào ví.', createdAt:'2026-12-06T14:44:00Z', isRead:false, data:{productImageUrl,returnId:'demo'} },
      { id:'return', type:'ORDER_RETURN', title:'Đã giải quyết khiếu nại đổi trả', message:'Yêu cầu hoàn tiền cho đơn DH-2026-1628B2B8 đã được chấp thuận.', createdAt:'2026-12-06T14:44:00Z', isRead:false, data:{productImageUrl,returnId:'demo'} });
    await page.reload();
    await page.waitForSelector('[data-notification-id="chat"]');
    assert.match(await page.$eval('.customer-notification-open', el => el.textContent), /Xem tin nhắn/);
    await page.evaluate(()=>Promise.all([...document.querySelectorAll('.customer-notifications img')].map(img=>img.decode())));
    await (await page.$('.customer-notifications')).screenshot({path:join(tmpdir(),'scanms-notifications-preview.png')});
    splitPages = true;
    await page.reload();
    await page.waitForSelector('[data-notification-id="chat"]');
    await page.click(filters+' input');
    await page.waitForSelector('[data-notification-id="refund"]');
    assert.equal((await page.$$('.customer-notification-card')).length,3);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});
