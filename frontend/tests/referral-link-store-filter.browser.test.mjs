import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';

const fixture = `
import React from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, useNavigate } from 'react-router-dom';
import ReferralLinksPage from '/src/pages/collaborator/ReferralLinksPage.tsx';
import { referralLinksService } from '/src/services/referral-links.service.ts';
import api from '/src/services/api.ts';
import '/src/index.css';
api.get = async () => ({ data: [
  { storeId: 'empty', status: 'APPROVED', store: { name: 'Đồ Gia Dụng 2911' } },
  { storeId: 'sora', status: 'APPROVED', store: { name: 'Sora' } },
] });
api.post = async () => { throw new Error('Unexpected real write'); };
referralLinksService.syncCooperationLinks = async () => {};
referralLinksService.getMyExclusiveDeals = async () => [];
referralLinksService.getMyLinks = async params => {
  const data = params.storeId === 'empty' ? [] : [{
    id: 'existing-link', productId: 'serum', storeId: 'sora', collaboratorId: 'kol',
    shortCode: 'NHISORA', shortUrl: 'https://scanms.io.vn/r/NHISORA',
    status: 'ACTIVE', isActive: true, createdAt: '2026-11-29T00:00:00Z',
    totalClicks: 42, uniqueClicks: 10, totalOrders: 3, commissionRate: 11,
    product: { id: 'serum', title: 'Serum Sora', price: 390000, store: { id: 'sora', name: 'Sora' } },
    store: { id: 'sora', name: 'Sora', slug: 'sora' },
  }];
  return { data, meta: { total: data.length, totalPages: 1 }, summary: { totalClicks: data.length ? 42 : 0, uniqueClicks: data.length ? 10 : 0, totalOrders: data.length ? 3 : 0 } };
};
function Fixture() {
  const navigate = useNavigate();
  return <><button id="remove-query" onClick={() => navigate('/collaborator/marketing?tab=links')}>Remove URL scope</button><ReferralLinksPage view="links" /></>;
}
const scoped = new URLSearchParams(location.search).has('scoped');
createRoot(document.getElementById('root')).render(<MemoryRouter initialEntries={['/collaborator/marketing?tab=links' + (scoped ? '&storeId=empty' : '')]}><Fixture /></MemoryRouter>);
`;

test('link list defaults to all shops and can leave an empty shop or URL scope without hiding existing links', {
  skip: !process.env.QA_BROWSER, timeout: 60000,
}, async () => {
  const entry = '/qa-link-store.tsx';
  const server = await createServer({
    cacheDir: 'node_modules/.vite-qa-link-store-filter',
    server: { host: '127.0.0.1', port: 5294, strictPort: true, hmr: { clientPort: 5294 } },
    plugins: [{ name: 'link-store-fixture',
      resolveId(id) { if (id === entry) return id; },
      load(id) { if (id === entry) return fixture; },
      configureServer(instance) { instance.middlewares.use(async (req, res, next) => {
        if (req.url?.split('?')[0] !== '/qa-link-store') return next();
        res.setHeader('Content-Type', 'text/html');
        res.end(await instance.transformIndexHtml('/qa-link-store', '<meta name="viewport" content="width=device-width, initial-scale=1"><div id="root"></div><script type="module" src="' + entry + '"></script>'));
      }); },
    }],
  });
  let browser, page;
  const errors = [];
  try {
    await server.listen();
    browser = await puppeteer.launch({ executablePath: process.env.QA_BROWSER, headless: true });
    page = await browser.newPage();
    page.setDefaultTimeout(12000);
    page.on('pageerror', error => errors.push(error.message));
    const selector = 'button[aria-label="Lọc liên kết theo cửa hàng"]';
    for (const width of [390, 1440]) {
      await page.setViewport({ width, height: 900 });
      await page.goto('http://127.0.0.1:5294/qa-link-store');
      await page.waitForSelector('[data-link-id="existing-link"]');
      assert.equal(await page.$eval(selector, el => el.textContent.trim()), 'Tất cả cửa hàng');
      await page.click(selector);
      await page.waitForFunction(() => document.querySelectorAll('[role="option"]').length === 3);
      const shop = await page.evaluateHandle(() => [...document.querySelectorAll('[role="option"]')].find(el => el.textContent.trim() === 'Đồ Gia Dụng 2911'));
      await shop.asElement().click();
      await page.waitForFunction(() => !document.querySelector('[data-link-id]') && document.body.innerText.includes('Không có liên kết khớp bộ lọc'));
      const clear = await page.evaluateHandle(() => [...document.querySelectorAll('button')].find(el => el.textContent.includes('Xem link của tất cả cửa hàng')));
      await clear.asElement().click();
      await page.waitForSelector('[data-link-id="existing-link"]');
      assert.equal(await page.$eval(selector, el => el.textContent.trim()), 'Tất cả cửa hàng');
    }
    await page.goto('http://127.0.0.1:5294/qa-link-store?scoped=1');
    await page.waitForFunction(s => document.querySelector(s)?.textContent.trim() === 'Đồ Gia Dụng 2911' && document.body.innerText.includes('Không có liên kết khớp bộ lọc'), {}, selector);
    await page.click('#remove-query');
    await page.waitForSelector('[data-link-id="existing-link"]');
    assert.equal(await page.$eval(selector, el => el.textContent.trim()), 'Tất cả cửa hàng');
    assert.deepEqual(errors, []);
  } catch (error) {
    console.error({ errors, body: await page?.evaluate(() => document.body.innerText).catch(() => ''), selects: await page?.$$eval('select', els => els.map(el => ({ label: el.getAttribute('aria-label'), options: el.options.length, value: el.value }))).catch(() => []) });
    throw error;
  } finally {
    await browser?.close();
    await server.close();
  }
});
