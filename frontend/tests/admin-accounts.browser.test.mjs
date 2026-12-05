import test from 'node:test';
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';

test('merged account management filters roles, validates reasons and updates list/detail without reloading', { timeout: 90000 }, async () => {
  const origin = 'http://127.0.0.1:5173';
  const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  try {
    for (const width of [1440, 390]) {
      const page = await browser.newPage();
      const errors = [], changes = [];
      let active = true;
      const account = role => ({ id: '11111111-1111-4111-8111-111111111111', email: 'account@example.test', fullName: role === 'CUSTOMER' ? 'Khách hàng kiểm tra' : 'KOL kiểm tra', phoneNumber: '0900000000', role, isActive: active, createdAt: '2026-12-03T03:00:00Z', updatedAt: '2026-12-03T03:00:00Z', collaboratorProfile: role === 'COLLABORATOR' ? { kycStatus: 'VERIFIED', tier: { name: 'Bạc' }, totalFollowers: 1000, totalOrdersReferred: 3, totalEarnedCommission: '42000' } : null, wallet: { availableBalance: '42000', pendingBalance: '0' }, _count: { customerOrders: 2, commissions: 3 } });
      page.on('pageerror', error => { if (!error.message.includes('WebSocket')) errors.push(error.message); });
      await page.setViewport({ width, height: 1000 });
      await page.evaluateOnNewDocument(() => {
        localStorage.setItem('token', 'account-management-fixture');
        localStorage.setItem('user', JSON.stringify({ id: 'admin-fixture', role: 'SYSTEM_ADMIN', fullName: 'Admin kiểm tra' }));
        localStorage.setItem('scanms-current-role', 'admin');
      });
      await page.setRequestInterception(true);
      page.on('request', request => {
        const url = new URL(request.url());
        if (url.pathname === '/src/services/chat-socket.service.ts') return request.respond({ status: 200, contentType: 'application/javascript', body: 'const s={on(){return this},off(){return this},emit(){},connect(){return this}};export const getChatSocket=()=>s;export const isChatSocketAuthenticated=()=>false;export const disconnectChatSocket=()=>{};' });
        if (!url.pathname.startsWith('/api/')) return url.origin === origin ? request.continue() : request.abort();
        const headers = { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': 'authorization,content-type,x-skip-cache', 'Access-Control-Allow-Methods': 'GET,PATCH,OPTIONS', 'Access-Control-Allow-Credentials': 'true' };
        if (request.method() === 'OPTIONS') return request.respond({ status: 204, headers });
        let data = { items: [], total: 0 };
        if (url.pathname.endsWith('/auth/me')) data = { id: 'admin-fixture', role: 'SYSTEM_ADMIN', fullName: 'Admin kiểm tra' };
        if (url.pathname.endsWith('/users/staff')) data = [];
        if (url.pathname.endsWith('/stores/all-admin')) data = [];
        if (url.pathname.endsWith('/users/accounts')) data = { items: [account(url.searchParams.get('role'))], total: 1, page: 1, pageSize: 20 };
        if (/\/users\/accounts\/[^/]+$/.test(url.pathname)) data = account('COLLABORATOR');
        if (url.pathname.endsWith('/status') && request.method() === 'PATCH') { const body = JSON.parse(request.postData()); changes.push(body); active = body.isActive; data = account('COLLABORATOR'); }
        return request.respond({ status: 200, headers, contentType: 'application/json', body: JSON.stringify({ success: true, data }) });
      });
      await page.goto(origin + '/admin/accounts', { waitUntil: 'networkidle0' });
      await page.waitForFunction(() => document.body.innerText.includes('KOL kiểm tra'));
      assert.ok(page.url().includes('/admin/personnel?tab=kol'));
      assert.equal(await page.$$eval('h1', elements => elements.length), 0);
      assert.equal(await page.$$eval('[role="tablist"][aria-label="Tài khoản và cửa hàng"] [role="tab"]', elements => elements.length), 4);
      const clickText = async (selector, text) => {
        const clicked = await page.$$eval(selector, (elements, text, selector) => { const element = elements.find(element => (element.textContent.trim() === text || (selector.includes('tab') && element.textContent.trim().startsWith(text))) && element.getBoundingClientRect().width > 0); element?.click(); return !!element; }, text, selector);
        assert.ok(clicked, 'Missing visible control: ' + text);
      };
      await clickText('button[role="tab"]', 'Khách hàng');
      await page.waitForFunction(() => document.body.innerText.includes('Khách hàng kiểm tra'));
      await clickText('button[role="tab"]', 'KOL / Cộng tác viên');
      await page.waitForFunction(() => document.body.innerText.includes('KOL kiểm tra'));
      await clickText('button', 'Chi tiết');
      await page.waitForSelector('[role="dialog"][aria-label="Chi tiết tài khoản"]');
      assert.match(await page.$eval('[role="dialog"]', el => el.innerText), /Bạc/);
      await page.click('button[aria-label="Đóng"]');
      await clickText('button', 'Khóa');
      assert.equal(await page.$eval('[role="dialog"] button:last-child', element => element.disabled), true);
      await page.type('#account-status-reason', 'Kiểm tra tích hợp');
      await clickText('[role="dialog"] button', 'Xác nhận');
      await page.waitForFunction(() => !document.querySelector('[role="dialog"]'));
      assert.deepEqual(changes, [{ isActive: false, reason: 'Kiểm tra tích hợp' }]);
      await page.waitForFunction(() => [...document.querySelectorAll('button')].some(button => button.textContent.trim() === 'Mở khóa'));
      const overflow = await page.$eval('body', body => body.scrollWidth > innerWidth);
      assert.equal(overflow, false, `Page overflow at ${width}px`);
      assert.deepEqual(errors, []);
      await clickText('button[role="tab"]', 'Nhân sự nội bộ');
      await page.waitForSelector('#staff-role-filter');
      await clickText('button', 'Bổ nhiệm nhân sự');
      await page.waitForSelector('[role="dialog"]');
      await page.click('button[aria-label="Đóng cửa sổ"]');
      await clickText('button[role="tab"]', 'Cửa hàng & Kho');
      await page.waitForFunction(() => !document.querySelector('#staff-role-filter'));
      await clickText('button', 'Thêm cửa hàng');
      await page.waitForSelector('[role="dialog"]');
      await page.click('button[aria-label="Đóng cửa sổ"]');
      await page.screenshot({ path: `../.dev-runtime/quy-accounts-${width}.png`, fullPage: false });
      await page.close();
    }
  } finally { await browser.close(); }
});
