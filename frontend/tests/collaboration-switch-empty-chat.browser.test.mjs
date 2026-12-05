import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import puppeteer from 'puppeteer-core';

const base = process.env.GHN_UI_TEST_URL;
const executablePath = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
test('the collaboration header stays compact and preserves withdrawal and chat', {
  skip: !base || !existsSync(executablePath), timeout: 45000,
}, async () => {
  const origin = new URL(base).origin;
  assert.ok(['localhost', '127.0.0.1'].includes(new URL(base).hostname));
  const browser = await puppeteer.launch({ executablePath, headless: true });
  const shop = { id: '2f67001b-09a5-5958-85fd-5f401831c871', name: 'Shop kiểm thử chat' };
  const otherShop = { id: '44444444-4444-4444-8444-444444444444', name: 'Shop chưa có tin nhắn' };
  const pendingShop = {
    id: '66666666-6666-4666-8666-666666666666',
    name: 'Vela Store Thiết bị gia dụng và phụ kiện trang trí nhà cửa',
  };
  const pendingRequestId = '77777777-7777-4777-8777-777777777777';
  let withdrawn = false;
  const stores = [shop, otherShop, pendingShop];
  const user = { id: '11111111-1111-4111-8111-111111111111', role: 'COLLABORATOR', fullName: 'KOL kiểm thử' };
  const conversation = { id: '22222222-2222-4222-8222-222222222222', storeId: shop.id, store: shop,
    collaboratorId: user.id, collaborator: user, messageCount: 0, _count: { chatMessages: 0 }, chatMessages: [] };
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 1000 });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.evaluateOnNewDocument(user => {
      localStorage.setItem('token', 'fixture-chat');
      localStorage.setItem('user', JSON.stringify(user));
    }, user);
    await page.setRequestInterception(true);
    page.on('request', request => {
      const url = new URL(request.url());
      if (url.pathname === '/src/services/chat-socket.service.ts') return request.respond({ status: 200,
        contentType: 'application/javascript', body: 'const s={connected:false,active:false,on(){return this},off(){return this},emit(){},connect(){return this}};export const getChatSocket=()=>s;export const isChatSocketAuthenticated=()=>false;export const disconnectChatSocket=()=>{};' });
      if (!url.pathname.startsWith('/api/')) return request.continue();
      const headers = { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': origin,
        'Access-Control-Allow-Credentials': 'true', 'Access-Control-Allow-Headers': 'content-type,authorization,x-skip-cache',
        'Access-Control-Allow-Methods': 'GET,POST,PATCH,OPTIONS' };
      if (request.method() === 'OPTIONS') return request.respond({ status: 204, headers });
      let data = [];
      if (url.pathname === '/api/auth/me') data = user;
      if (url.pathname === '/api/chat/conversations') data = [conversation, {
        id: '33333333-3333-4333-8333-333333333333',
        storeId: otherShop.id,
        store: otherShop,
        collaboratorId: user.id, collaborator: user,
        messageCount: 0, _count: { chatMessages: 0 }, chatMessages: [],
      }];
      if (url.pathname.endsWith('/messages')) {
        data = [];
        return setTimeout(() => void request.respond({ status: 200, headers, body: JSON.stringify({ success: true, data }) }), 500);
      }
      if (url.pathname === '/api/stores/marketplace') data = stores;
      if (url.pathname === '/api/store-collaborators/my-invitations') data = [
        { id: '55555555-5555-4555-8555-555555555555', storeId: shop.id, store: shop, status: 'APPROVED' },
        { id: pendingRequestId, storeId: pendingShop.id, store: pendingShop, status: withdrawn ? 'CANCELLED' : 'PENDING', requestedByKol: true, hasHistory: true },
      ];
      if (url.pathname === `/api/store-collaborators/${pendingRequestId}/withdraw` && request.method() === 'PATCH') {
        withdrawn = true;
        data = { id: pendingRequestId, status: 'CANCELLED' };
      }
      if (url.pathname.includes('/stores/public/id/')) data = stores.find(store => url.pathname.endsWith(store.id));
      if (url.pathname === '/api/kyc/profile') data = { kycStatus: 'VERIFIED' };
      if (url.pathname === '/api/products') data = { items: [], pagination: { total: 0 } };
      if (url.pathname === '/api/notifications') data = { items: [], total: 0 };
      if (url.pathname.endsWith('/unread-count')) data = { unreadCount: 0 };
      return request.respond({ status: 200, headers, body: JSON.stringify({ success: true, data }) });
    });
    await page.goto(`${origin}/collaborator/collaboration?shop=${shop.id}&tab=messages`);
    await page.waitForFunction(() => document.body.innerText.includes('Shop kiểm thử chat') || document.body.innerText.includes('Đã xảy ra sự cố khi tải trang'));
    const body = await page.$eval('body', element => element.textContent);
    assert.ok(!body.includes('Đã xảy ra sự cố khi tải trang'), body);
    const composer = 'textarea, input[placeholder]';
    await page.waitForSelector('[data-collaboration-content] textarea, [data-collaboration-content] input[placeholder]');
    const choose = async (id, expectComposer = true) => {
      await page.evaluate(id => {
        const title = [...document.querySelectorAll('button[aria-pressed][aria-label]')].find(el => el.querySelector('strong')?.textContent.trim() === id);
        if (!title) throw new Error('Partner row not found');
        title.click();
      }, id);
      if (expectComposer) await page.waitForSelector('[data-collaboration-content] textarea, [data-collaboration-content] input[placeholder]');
    };
    const toolbar = '[data-collaboration-heading-actions]';
    const checkActions = async (enabled, width) => {
      await page.waitForFunction((selector, enabled) => {
        const buttons = [...document.querySelectorAll(`${selector} button`)];
        return buttons.length === (enabled ? 4 : 3) && buttons.slice(0, -1).every(button => button.disabled !== enabled);
      }, {}, toolbar, enabled);
      const layout = await page.$eval(toolbar, element => {
        const { left, right, height } = element.getBoundingClientRect();
        const buttons = [...element.querySelectorAll('button')];
        const rects = buttons.map(button => button.getBoundingClientRect());
        const contained = rects.every((rect, index) => {
          const label = buttons[index].querySelector('span');
          const labelRect = label?.getBoundingClientRect();
          return rect.left >= left - 1 && rect.right <= right + 1 &&
            (!labelRect || (labelRect.left >= rect.left && labelRect.right <= rect.right && label.scrollWidth <= label.clientWidth + 1));
        });
        const overlap = rects.some((a, index) => rects.slice(index + 1).some(b =>
          a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom));
        const headerWidth = element.closest('[data-collaboration-header]').clientWidth;
        const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
        return { height, contained, overlap, rows: new Set(rects.map(rect => rect.top)).size, headerWidth, rem };
      });
      assert.equal(layout.contained, true, `toolbar stays inside its column at ${width}px`);
      assert.equal(layout.overlap, false, `actions fit at ${width}px`);
      assert.equal(layout.rows, enabled && layout.headerWidth < 26 * layout.rem ? 2 : 1, `toolbar responds to its column at ${width}px`);
      return { height: layout.height, rows: layout.rows };
    };
    const pendingStatus = '[data-collaboration-header] [role="status"]';
    const withdrawButton = '[data-collaboration-header] .cooperation-withdraw-button';
    for (const width of [1440, 1024, 390, 360]) {
      await page.setViewport({ width, height: 1000 });
      await checkActions(true, width);
      await choose(otherShop.name);
      const locked = await checkActions(false, width);
      await choose(pendingShop.name, false);
      await page.waitForFunction(selector => document.querySelector(selector)?.textContent.trim() === 'Chờ Shop duyệt', {}, pendingStatus);
      assert.deepEqual(await checkActions(false, width), locked, `a pending request keeps its actions compact at ${width}px`);
      const statusAndWithdrawFit = await page.$eval(withdrawButton, (button, selector) => {
        const status = document.querySelector(selector).getBoundingClientRect();
        const action = button.getBoundingClientRect();
        return status.height <= 24 && action.height <= 40 && status.top < action.bottom && action.top < status.bottom;
      }, pendingStatus);
      assert.ok(statusAndWithdrawFit, `pending status and withdrawal share one row at ${width}px`);
      const labelsFit = await page.$$eval('[data-collaboration-header] [role="tab"] > span:first-of-type', labels =>
        labels.length === 3 && labels.every(label => label.scrollWidth <= label.clientWidth + 1),
      );
      assert.ok(labelsFit, `all three tab names are readable at ${width}px`);
      await choose(shop.name);
    }
    await page.setViewport({ width: 1440, height: 1000 });
    for (let round = 0; round < 3; round++) {
      await choose(otherShop.name);
      await choose(shop.name);
    }
    await page.reload();
    await page.waitForSelector('[data-collaboration-content] textarea, [data-collaboration-content] input[placeholder]');
    await choose(pendingShop.name, false);
    await page.click(withdrawButton);
    await page.waitForSelector('[role="dialog"].cooperation-withdraw-dialog', { visible: true });
    assert.equal(withdrawn, false, 'withdrawal waits for confirmation');
    await page.click('.cooperation-withdraw-actions button:last-child');
    await page.waitForFunction(selector => document.querySelector(selector)?.textContent.trim() === 'Đã rút yêu cầu hợp tác', {}, pendingStatus);
    assert.equal(withdrawn, true);
    assert.equal(await page.$(withdrawButton), null);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});
