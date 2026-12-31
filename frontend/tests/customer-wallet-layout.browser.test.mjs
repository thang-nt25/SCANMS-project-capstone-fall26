import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import puppeteer from 'puppeteer-core';

const base = process.env.GHN_UI_TEST_URL;
const executablePath =
  process.env.GHN_UI_BROWSER_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

test(
  'customer wallet keeps four consistent tabs and updates selected details',
  {
    skip: !base || !existsSync(executablePath),
    timeout: 30000,
  },
  async () => {
    const origin = new URL(base).origin;
    assert.ok(['localhost', '127.0.0.1'].includes(new URL(base).hostname));
    const browser = await puppeteer.launch({ executablePath, headless: true });
    try {
      const page = await browser.newPage();
      page.setDefaultTimeout(12000);
      const errors = [],
        writes = [];
      // The isolated fixture blocks Vite's development HMR socket.
      page.on('pageerror', (error) => {
        if (error.message !== 'WebSocket closed without opened.') errors.push(error.message);
      });
      await page.evaluateOnNewDocument(() => {
        localStorage.setItem('token', 'qa-address-no-server-access');
        localStorage.setItem(
          'user',
          JSON.stringify({ id: 'qa-customer', fullName: 'Khách kiểm thử', role: 'CUSTOMER' }),
        );
        localStorage.setItem('scanms_analytics_consent', 'denied');
      });
      let simulateFailure = false,
        lookups = 0;
      const pending = {
        id: 'qa-pending',
        qrCode: 'DEMO ONLY',
        accountName: 'NGUYEN DINH TUAN',
        accountNumber: 'DEMO0255',
        bin: '970422',
        description: 'NAP VI',
        checkoutUrl: 'https://pay.payos.vn/demo',
        status: 'PENDING',
        amount: 200000,
        expiresAt: new Date(Date.now() + 1800000).toISOString(),
      };
      await page.setRequestInterception(true);
      page.on('request', async (request) => {
        const url = new URL(request.url());
        const respond = (data, status = 200) =>
          request.respond({
            status,
            contentType: 'application/json',
            headers: {
              'Access-Control-Allow-Origin': origin,
              'Access-Control-Allow-Credentials': 'true',
              'Access-Control-Allow-Headers':
                request.headers()['access-control-request-headers'] || 'authorization,content-type',
              'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
            },
            body: JSON.stringify(data),
          });
        if (url.pathname === '/src/services/chat-socket.service.ts')
          return request.respond({
            status: 200,
            contentType: 'application/javascript',
            body: 'const s={connected:false,active:false,on(){return this},off(){return this},emit(){},connect(){return this}};export const getChatSocket=()=>s;export const isChatSocketAuthenticated=()=>false;export const disconnectChatSocket=()=>{};',
          });
        if (url.pathname.startsWith('/api/') || url.port === '3000') {
          if (!['GET', 'OPTIONS'].includes(request.method())) writes.push(url.pathname);
          const user = { id: 'qa-customer', fullName: 'Khách kiểm thử', role: 'CUSTOMER' };
          let data = [];
          if (url.pathname === '/api/auth/me') data = user;
          if (url.pathname === '/api/customer/profile') data = { user, stats: {} };
          if (url.pathname === '/api/customer/cart') data = { items: [] };
          if (url.pathname.includes('/notifications/unread'))
            data = { unreadCount: 0, categoryUnreadCounts: {} };
          if (url.pathname === '/api/notifications') data = { notifications: [], total: 0 };

          const createdAt = '2026-12-16T02:55:00Z';
          if (url.pathname.endsWith('/top-up-demo/availability') && request.method() === 'GET') {
            return setTimeout(() => respond({ success: true, data: { available: true } }), 1200);
          }
          if (url.pathname.endsWith('/availability')) data = { available: true };
          if (url.pathname.endsWith('/pending')) data = simulateFailure ? pending : null;
          if (url.pathname.endsWith('/top-up-payos') && request.method() === 'POST') {
            return setTimeout(() => respond({ success: true, data: pending }), 400);
          }
          if (url.pathname.endsWith('/qa-pending/cancel') && request.method() === 'POST') {
            return setTimeout(() => respond({ success: true, data: { ...pending, status: 'CANCELLED' } }), 900);
          }
          if (url.pathname.endsWith('/qa-pending/status') && request.method() === 'GET') {
            if (++lookups === 1) return respond({ message: 'Temporary failure' }, 503);
            data = pending;
          }
          if (url.pathname.endsWith('/wallets/me')) data = { shoppingBalance: 5637202 };
          if (url.pathname.endsWith('/ledger') && url.searchParams.get('page') === '3')
            await new Promise(resolve => setTimeout(resolve, 350));
          if (url.pathname.endsWith('/ledger'))
            data = {
              page: Number(url.searchParams.get('page') || 1),
              limit: Number(url.searchParams.get('limit')),
              total: 67,
              entries: [
                'CUSTOMER_WITHDRAWAL_REFUND',
                'ORDER_REFUND',
                'ORDER_PAYMENT',
                'TOPUP_PAYOS',
                'ORDER_PAYMENT',
              ].map((referenceType, i) => ({
                referenceType,
                id: String(i),
                referenceId: 'fc31af89',
                amount: [200000,246001,-246001,500000,-341000][i],
                createdAt: [createdAt,'2026-12-06T14:44:00Z','2026-12-06T14:40:00Z','2026-12-05T07:20:00Z','2026-12-04T03:15:00Z'][i],
                balanceBefore: 5437202,
                balanceAfter: 5637202,
              })),
            };
          if (url.pathname.endsWith('/withdrawals'))
            data = {
              page: Number(url.searchParams.get('page')),
              limit: Number(url.searchParams.get('limit')),
              total: 6,
              items: ['PROCESSING', 'PENDING', 'REJECTED', 'APPROVED', 'PENDING', 'APPROVED']
                .map((status, i) => ({
                  id: ['4f8c676b', '5ecd8f1b', 'fc31af89','71567edc','20c34d12','9e1866fc'][i],
                  ...(status === 'APPROVED' && {processedAt: createdAt, bankRefCode: 'GD-20261114-0001', hasProof:true}),
                  status,
                  createdAt,
                  amount: 200000,
                  bankName: 'Vietcombank',
                  bankAccountNumber: '1234567072',
                  bankAccountName: 'NGUYEN DINH TUAN',
                }))
                .filter((r) => !url.searchParams.get('search') || r.id === url.searchParams.get('search')),
            };
          if (url.pathname.endsWith('/withdrawals'))
            data.items = data.items.slice((data.page-1)*data.limit, data.page*data.limit);
          return respond({ success: true, data });
        }
        if (url.hostname.includes('tile.openstreetmap'))
          return request.respond({
            status: 200,
            contentType: 'image/png',
            body: Buffer.from(
              'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a3ioAAAAASUVORK5CYII=',
              'base64',
            ),
          });
        if (url.origin !== origin && !['data:', 'blob:'].includes(url.protocol)) return request.abort();
        return request.continue();
      });

      await page.setViewport({ width: 1920, height: 1150, deviceScaleFactor: 1 });
      await page.goto(origin + '/customer/wallet');
      await page.waitForSelector('.cw-tabs');
      const methodBounds = () => page.$$eval('.cw-method button', nodes =>
        nodes.map(node => [node.offsetLeft, node.offsetWidth, node.offsetHeight]));
      await page.waitForSelector('.cw-method button[aria-busy="true"]:disabled');
      const before = await methodBounds();
      assert.equal(before.length, 2);
      await page.waitForSelector('.cw-method button[aria-busy="false"]:enabled');
      assert.deepEqual(await methodBounds(), before);
      for (const width of [1920, 1440, 390]) {
        await page.setViewport({ width, height: 1100, deviceScaleFactor: 1 });
        for (let i = 1; i <= 4; i++) {
          await page.$eval('.cw-tabs button:nth-child(' + i + ')', el => el.click());
          await page.waitForSelector('.cw-tabs button:nth-child(' + i + ')[aria-selected="true"]');
          assert.equal(await page.$eval('.cw-head h2', el => el.textContent.trim()),
            ['Nạp tiền', 'Rút tiền', 'Giao dịch', 'Yêu cầu rút tiền'][i - 1]);
          await new Promise((r) => setTimeout(r, 400));
          if (i === 2) {
            await page.click('.cw-withdraw .bank-select-trigger');
            const dialog = await page.waitForSelector('dialog[data-spacious="true"][open]');
            await page.waitForSelector('dialog[open] li button');
            assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth && el.offsetWidth <= innerWidth));
            if (process.env.WALLET_PREVIEW) await dialog.screenshot({path:join(tmpdir(),'bank'+width+'.png')});
            const size = await dialog.evaluate(el => [el.offsetWidth, el.offsetHeight]);
            await page.click('dialog[open] .bank-add');
            await page.waitForSelector('dialog[open] .bank-footer form input:focus');
            assert.deepEqual(await dialog.evaluate(el => [el.offsetWidth, el.offsetHeight]), size);
            assert.ok(await page.$('dialog[open] li button'));
            assert.ok(await dialog.evaluate(el => !el.innerText.includes('Danh sách VietQR') && el.scrollWidth <= el.clientWidth));
            if (process.env.WALLET_PREVIEW) await dialog.screenshot({path:join(tmpdir(),'manual'+width+'.png')});
            await page.click('dialog[open] form button[type=button]');
            await page.click('dialog[open] li button');
            await page.waitForSelector('dialog[data-spacious="true"][open]', {hidden:true});
            await page.type('#customer-withdrawal-amount', '200000');
            await page.click('.cw-cost');
            assert.match(await page.$eval('.cw-cost .cw-line b', el => el.textContent), /^−200.000/);
            assert.match(await page.$eval('.cw-total b', el => el.textContent), /^200.000/);
          }
          if (i === 3) {
            await page.waitForSelector('.cw tbody tr');
            assert.equal(await page.$('.cw-filter'), null);
            assert.equal((await page.$$('.cw th')).length, 3);
            assert.equal((await page.$$('.cw-book tbody tr')).length, 5);
            assert.equal(await page.$eval('.cw-book [data-debit=true]', el=>getComputedStyle(el).color),'rgb(220, 38, 38)');
            assert.ok(await page.$('.cw-book [aria-label="Trang 14"]'));
            if(width>900) assert.equal(await page.$eval('.cw-book',el=>el.offsetHeight),await page.$eval('.cw-detail',el=>el.offsetHeight));
            await page.evaluate(() => {
              Object.defineProperty(navigator, 'clipboard', { configurable:true, value:{writeText:async value=>{window.qaCopy=value}} });
            });
            await page.$eval('.cw-detail .cw-copy', el=>el.click());
            assert.equal(await page.evaluate(()=>window.qaCopy),'RKH-FC31AF89');
            await page.$eval('.cw tbody tr:nth-child(2) button', el=>el.click());
            await page.waitForFunction(()=>document.querySelector('.cw-receipt-summary')?.textContent.includes('đổi trả'));
            await page.$eval('.cw nav button:last-child', el=>el.click());
            await page.waitForFunction(()=>document.querySelector('.cw nav [aria-current]')?.textContent==='2');
            await page.$eval('.cw nav button:first-child', el=>el.click());
            await page.waitForFunction(()=>document.querySelector('.cw nav [aria-current]')?.textContent==='1');
            const jump = n => page.$eval('.cw-book [aria-label="Trang '+n+'"]', el => el.click());
            await jump(3);
            await jump(4);
            await page.waitForSelector('.cw-book [aria-current][aria-label="Trang 4"]');
            await new Promise(resolve => setTimeout(resolve, 450));
            assert.ok(await page.$('.cw-book [aria-current][aria-label="Trang 4"]'));
            await jump(1);
            await page.waitForSelector('.cw-book [aria-current][aria-label="Trang 1"]');
            assert.match(await page.$eval('.cw tbody', el => el.textContent), /đổi trả/);
          }
          if (i === 4) {
            await page.waitForSelector('.cw-requests button:nth-child(5)');
            assert.equal((await page.$$('.cw-requests button')).length,5);
            await page.click('.cw-withdraw-book nav button:last-child');
            await page.waitForSelector('.cw-withdraw-book [aria-current][aria-label="Trang 2"]');
            assert.equal((await page.$$('.cw-requests button')).length,1);
            await page.click('.cw-withdraw-book nav button:first-child');
            await page.waitForSelector('.cw-requests button:nth-child(5)');
            await page.click('.cw-list button:nth-child(2)');
            assert.match(await page.$eval('.cw-request', (e) => e.textContent), /5ECD8F1B/);
            await page.waitForSelector('.cw-request [aria-current="step"]');
            const pagerY = () => page.$eval('.cw-withdraw-book nav', e => e.offsetTop);
            const beforeApproval = await pagerY();
            await page.click('.cw-requests button:nth-child(4)');
            await page.waitForSelector('.cw-proof-row button');
            assert.equal(await pagerY(), beforeApproval);
            await page.click('.cw-list button:first-child');
          }
          const el = await page.$('.cw');
          assert.ok(
            await el.evaluate(
              (e) =>
                e.scrollWidth <= e.offsetWidth &&
                [...e.querySelectorAll('.cw-tabs button')].every(
                  (b) => getComputedStyle(b).fontSize === '12px' && b.offsetHeight === 44,
                ),
            ),
          );
          if (process.env.WALLET_PREVIEW)
            await el.screenshot({ path: join(tmpdir(), 'wallet' + width + '-' + i + '.png') });
          if (i === 3) {
            await page.$eval('.cw-receipt-action', el=>el.click());
            await page.waitForSelector('.cw-request .cw-copy');
            assert.ok(page.url().includes('withdrawalId=fc31af89'));
            await page.$eval('.cw-panel .cw-link', el=>el.click());
            await page.waitForSelector('.cw-requests button:nth-child(2)');
          }
        }
      }
      await page.setViewport({ width: 1440, height: 1000 });
      await page.goto(origin + '/customer/wallet');
      await page.waitForSelector('.cw-empty');
      const formPositions = () => page.$$eval('.cw-form > *', (nodes) => nodes.map((n) => n.offsetTop));
      const initial = await formPositions();
      await page.waitForSelector('.cw-form .cw-primary:enabled');
      await page.click('.cw-form .cw-primary', { clickCount: 2 });
      await page.waitForSelector('.cw-code img');
      assert.equal(writes.filter(path => path.endsWith('/top-up-payos')).length, 1);
      assert.equal(lookups, 0);
      await page.click('.cw-form .cw-primary');
      await page.waitForSelector('.cw-wait');
      assert.equal(await page.$('.cw-code'), null);
      await page.click('.cw-presets button:first-child');
      assert.ok(await page.$('.cw-form .cw-primary:disabled'));
      await page.waitForSelector('.cw-form .cw-primary:enabled');
      assert.ok(await page.$('.cw-presets button:first-child[aria-pressed=true]'));
      simulateFailure = true;
      await page.goto(origin + '/customer/wallet');
      await page.waitForSelector('.cw [role=alert]');
      await page.evaluate(() => window.dispatchEvent(new Event('focus')));
      await new Promise((resolve) => setTimeout(resolve, 8200));
      assert.equal(lookups, 1);
      await page.evaluate(() =>
        [...document.querySelectorAll('.cw button')]
          .find((b) => b.textContent.includes('Kiểm tra thanh toán'))
          .click(),
      );
      await page.waitForSelector('.cw [role=alert]', { hidden: true });
      assert.equal(lookups, 2);
      await page.waitForSelector('.cw-code img');
      assert.deepEqual(await formPositions(), initial);
      assert.equal(await page.$('.cw-payment details'), null);
      if (process.env.WALLET_PREVIEW)
        await (await page.$('.cw')).screenshot({ path: join(tmpdir(), 'wallet-qr.png') });
      assert.deepEqual(errors, []);
    } finally {
      await browser.close();
    }
  },
);
