import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';

const fixture = `
  import React, { useState } from 'react';
  import { createRoot } from 'react-dom/client';
  import { MemoryRouter } from 'react-router-dom';
  import { CouponProposalDialog } from '/src/pages/collaborator/CouponProposalDialog.tsx';
  import { ShopCreatorIncentivesTab } from '/src/components/promotions/ShopCreatorIncentivesTab.tsx';
  import { couponService } from '/src/services/coupon.service.ts';
  import { storeService } from '/src/services/store.service.ts';
  import api from '/src/services/api.ts';
  import '/src/index.css';

  couponService.getScopeProducts = async storeId => ({ items: [
    { id: storeId + '-serum', title: 'Serum' },
    { id: storeId + '-cleanser', title: 'Sữa rửa mặt' },
  ], totalPages: 1 });

  function App() {
    const [storeId, setStore] = useState('sora');
    const [productIds, setProducts] = useState([]);
    return <CouponProposalDialog
      open stores={[{id:'sora',name:'Sora'},{id:'aura',name:'Aura'}]} storeId={storeId}
      setStoreId={id => { setStore(id); setProducts([]); }}
      productIds={productIds} setProductIds={setProducts}
      code="YENNHI5" setCode={()=>{}} note="" setNote={()=>{}} valid validationError=""
      error={null} success={null} busy={false} onClose={()=>{}}
      onSubmit={event => { event.preventDefault(); document.body.dataset.products = productIds.join(','); }} />;
  }
  const shop = new URLSearchParams(window.location.search).has('shop');
  if (shop) {
    const base = {
      status: 'PENDING_APPROVAL', collaboratorId: 'kol',
      collaborator: { id: 'kol', fullName: 'Yến Nhi' }, benefitType: 'GOODS',
      discountType: 'PERCENTAGE', discountValue: 5, usageCount: 0,
    };
    storeService.getMyStore = async () => ({ id: 'sora' });
    api.get = async () => ({ data: { members: [] } });
    couponService.getStoreCoupons = async () => ({ data: [
      { ...base, id: 'selected', codeNormalized: 'YENNHISORASKIN', scopeType: 'PRODUCTS',
        couponProducts: [{ product: { id: 'cleanser', title: 'Sữa Rửa Mặt Tạo Bọt Dịu Nhẹ Cấp Ẩm pH 5.5' } }] },
      { ...base, id: 'legacy', codeNormalized: 'LEGACYSHOP', scopeType: 'STORE_WIDE' },
    ] });
  }
  createRoot(document.getElementById('root')).render(shop
    ? <MemoryRouter><ShopCreatorIncentivesTab section="coupons" hideNavigation /></MemoryRouter> : <App />);
`;

test('coupon proposal requires and retains the selected products on desktop and mobile', {
  skip: !process.env.QA_BROWSER,
  timeout: 90_000,
}, async () => {
  const route = '/qa-coupon-scope';
  const entry = '/qa-coupon-scope.tsx';
  const server = await createServer({
    cacheDir: 'node_modules/.vite-qa-coupon-scope',
    server: { port: 5291, host: '127.0.0.1', hmr: { clientPort: 5291 } },
    plugins: [{
      name: 'coupon-scope-fixture',
      resolveId(id) { if (id === entry) return id; },
      load(id) { if (id === entry) return fixture; },
      configureServer(server) {
        server.middlewares.use(async (req, res, next) => {
          if (req.url?.split('?')[0] !== route) return next();
          res.setHeader('Content-Type', 'text/html');
          res.end(await server.transformIndexHtml(route, `<meta name="viewport" content="width=device-width, initial-scale=1"><div id="root"></div><script type="module" src="${entry}"></script>`));
        });
      },
    }],
  });
  let browser;
  try {
    await server.listen();
    const { port } = server.httpServer.address();
    browser = await puppeteer.launch({ executablePath: process.env.QA_BROWSER, headless: true });
    const page = await browser.newPage();
    page.setDefaultTimeout(12_000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    for (const width of [320, 375, 390, 430, 768, 1024, 1280, 1440, 1920]) {
      await page.setViewport({ width, height: 740 });
      await page.goto(`http://127.0.0.1:${port}${route}`, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('fieldset button[role=checkbox]');
      const submit = await page.$('button[type=submit]');
      assert.equal(await submit.evaluate(button => button.disabled), true);
      const checkboxes = await page.$$('fieldset button[role=checkbox]');
      assert.equal(checkboxes.length, 2);
      for (const checkbox of checkboxes) {
        const layout = await checkbox.evaluate(row => {
          const [icon, text] = row.children;
          const box = icon.getBoundingClientRect();
          return {
            width: box.width,
            height: box.height,
            targetHeight: row.getBoundingClientRect().height,
            textColor: getComputedStyle(text).color,
            rowDisplay: getComputedStyle(row).display,
            textFollowsIcon: text.getBoundingClientRect().left > box.right,
          };
        });
        assert.equal(layout.width, 16);
        assert.equal(layout.height, 16);
        assert.ok(layout.targetHeight >= 44);
        assert.equal(layout.textColor, 'rgb(26, 22, 18)');
        assert.equal(layout.rowDisplay, 'flex');
        assert.equal(layout.textFollowsIcon, true);
      }
      await checkboxes[0].focus();
      await page.keyboard.press('Space');
      assert.equal(await checkboxes[0].evaluate(row => row.getAttribute('aria-checked')), 'true');
      await checkboxes[0].click();
      assert.equal(await checkboxes[0].evaluate(row => row.getAttribute('aria-checked')), 'false');
      await checkboxes[0].click();
      assert.equal(await submit.evaluate(button => button.disabled), false);
      await submit.click();
      assert.equal(await page.evaluate(() => document.body.dataset.products), 'sora-serum');
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `overflow at ${width}px`);
    }
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewport({ width, height: 740 });
      await page.goto(`http://127.0.0.1:${port}${route}?shop=1`, { waitUntil: 'domcontentloaded' });
      try {
        await page.waitForFunction(() => document.body.innerText.includes('YENNHISORASKIN'));
      } catch (error) {
        assert.fail(`Shop fixture did not load at ${width}px. ${errors.join(' ')} ${await page.evaluate(() => document.body.innerText.slice(0, 500))}: ${error.message}`);
      }
      const displayed = await page.evaluate(() =>
        [...document.querySelectorAll('p')].filter(p => p.textContent.startsWith('Phạm vi:')).map(p => p.textContent.trim()),
      );
      assert.deepEqual(displayed, [
        'Phạm vi: Sữa Rửa Mặt Tạo Bọt Dịu Nhẹ Cấp Ẩm pH 5.5',
        'Phạm vi: Toàn bộ cửa hàng',
      ]);
      const review = await page.evaluateHandle(() =>
        [...document.querySelectorAll('button')].find(button => button.textContent.includes('Duyệt & Gán %')),
      );
      assert.ok(review.asElement());
      await review.asElement().click();
      const dialog = await page.waitForSelector('[role="dialog"]');
      assert.match(await dialog.evaluate(el => el.innerText), /Sữa Rửa Mặt Tạo Bọt Dịu Nhẹ Cấp Ẩm pH 5\.5/);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `Shop overflow at ${width}px`);
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser?.close();
    await server.close();
  }
});
