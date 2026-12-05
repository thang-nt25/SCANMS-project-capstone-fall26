import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import puppeteer from 'puppeteer-core';

const base = process.env.ADMIN_UI_TEST_URL;
const chrome = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

test('Admin searches exclusive deals and Manager is redirected away from Admin-only routes', {
  skip: !base || !existsSync(chrome),
  timeout: 60000,
}, async () => {
  const origin = new URL(base).origin;
  assert.ok(['localhost', '127.0.0.1'].includes(new URL(base).hostname));
  const browser = await puppeteer.launch({ executablePath: chrome, headless: true });
  const calls = [];
  const deal = {
    id: 'deal-fixture',
    store: { id: 'store-fixture', name: 'Cửa hàng thử nghiệm' },
    collaborator: { id: 'kol-fixture', fullName: 'Đặng Yến Nhi' },
    product: { id: 'product-fixture', title: 'Sản phẩm mẫu' },
    proposedCommissionRate: 18, targetOrders: 30, status: 'PENDING_ADMIN_APPROVAL',
  };
  async function pageFor(role) {
    const page = await browser.newPage();
    page.setDefaultTimeout(12000);
    const user = { id: role, fullName: 'Tài khoản kiểm thử', role };
    await page.evaluateOnNewDocument(user => {
      localStorage.setItem('token', 'qa-mocked-session');
      localStorage.setItem('user', JSON.stringify(user));
    }, user);
    await page.setRequestInterception(true);
    page.on('request', request => {
      const url = new URL(request.url());
      if (url.pathname.startsWith('/api/') || url.port === '3000') {
        const headers = {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': origin,
          'Access-Control-Allow-Credentials': 'true',
          'Access-Control-Allow-Headers': request.headers()['access-control-request-headers'] ?? '*',
        };
        if (request.method() === 'OPTIONS') return request.respond({ status: 204, headers });
        if (request.method() !== 'GET') return request.abort();
        calls.push({ role, path: url.pathname, paged: url.searchParams.has('page') });
        let data = [];
        if (['/api/auth/me', '/api/users/me'].includes(url.pathname)) data = user;
        if (url.pathname === '/api/affiliate-deals/exceptions') {
          data = { items: url.searchParams.has('page') ? [] : [deal], total: 51 };
        }
        return request.respond({ status: 200, headers, body: JSON.stringify({ success: true, data }) });
      }
      return url.origin === origin ? request.continue() : request.abort();
    });
    return page;
  }
  try {
    const manager = await pageFor('SYSTEM_MANAGER');
    for (const route of ['/admin/internal-staff', '/admin/vip-exceptions']) {
      await manager.goto(origin + route);
      await manager.waitForFunction(() => window.location.pathname === '/admin/analytics');
    }
    assert.ok(!calls.some(call => call.role === 'SYSTEM_MANAGER' &&
      ['/api/users/staff', '/api/affiliate-deals/exceptions'].includes(call.path)));
    await manager.close();

    const admin = await pageFor('SYSTEM_ADMIN');
    await admin.goto(origin + '/admin/vip-exceptions');
    const search = 'input[aria-label="Tìm KOL, nhãn hàng, sản phẩm"]';
    await admin.waitForSelector(search);
    await admin.type(search, 'dang yen nhi');
    await admin.waitForFunction(() => document.body.innerText.includes('Đặng Yến Nhi'));
    assert.ok(calls.some(call => call.role === 'SYSTEM_ADMIN' && call.path === '/api/affiliate-deals/exceptions' && !call.paged));
  } finally {
    await browser.close();
  }
});
