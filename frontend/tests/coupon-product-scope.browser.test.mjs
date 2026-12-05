import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';

const fixture = `
  import React, { useState } from 'react';
  import { createRoot } from 'react-dom/client';
  import { MemoryRouter } from 'react-router-dom';
  import { CouponProposalDialog } from '/src/pages/collaborator/CouponProposalDialog.tsx';
  import { ProposeCouponInChatModal } from '/src/components/chat/ProposeCouponInChatModal.tsx';
  import { KolCouponsPage } from '/src/pages/collaborator/KolCouponsPage.tsx';
  import { ShopCreatorIncentivesTab } from '/src/components/promotions/ShopCreatorIncentivesTab.tsx';
  import { couponService } from '/src/services/coupon.service.ts';
  import { storeService } from '/src/services/store.service.ts';
  import api from '/src/services/api.ts';
  import '/src/index.css';

  couponService.getScopeProducts = async storeId => ({ items: [
    { id: storeId + '-serum', title: 'Serum', imageUrl: '/assets/serum-hero-optimized.jpg' },
    { id: storeId + '-cleanser', title: 'Sữa rửa mặt' },
  ], totalPages: 1 });

  function App() {
    const [storeId, setStore] = useState('sora');
    return <CouponProposalDialog
      open stores={[{id:'sora',name:'Sora'},{id:'aura',name:'Aura'}]} storeId={storeId}
      setStoreId={setStore}
      code="YENNHI5" setCode={()=>{}} note="" setNote={()=>{}} valid validationError=""
      error={null} success={null} busy={false} onClose={()=>{}}
      onSubmit={event => { event.preventDefault(); document.body.dataset.scope = 'STORE_WIDE'; }} />;
  }
  const mode = new URLSearchParams(window.location.search);
  const proposalEntry = mode.get('proposal-entry');
  function ChatProposalFixture() {
    const [open, setOpen] = useState(true);
    return <ProposeCouponInChatModal isOpen={open} storeId="sora" storeName="Sora" onClose={() => setOpen(false)} onSuccess={() => {}} />;
  }
  if (proposalEntry) {
    api.get = async url => ({ data: url.includes('eligible-stores')
      ? [{ id: 'sora', name: 'Sora' }, { id: 'aura', name: 'Aura' }]
      : { data: [], meta: { total: 0 } } });
    couponService.proposeCoupon = async payload => {
      document.body.dataset.proposalPayload = JSON.stringify(payload);
      document.body.dataset.proposalWrites = String(Number(document.body.dataset.proposalWrites || 0) + 1);
      await new Promise(resolve => { window.finishProposalWrite = resolve; });
      return { coupon: { id: 'coupon' }, chatMessage: { id: 'message', conversationId: 'chat' } };
    };
  }
  const shop = mode.has('shop');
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
  if (mode.has('toggle')) {
    let status = 'ACTIVE';
    let writes = 0;
    const coupon = {
      id: 'toggle-coupon', displayCode: 'TAPTEST', codeNormalized: 'TAPTEST',
      store: { id: 'sora', name: 'Sora' }, usageCount: 0, discountType: 'PERCENTAGE',
      discountValue: 10, approvedBy: 'shop', approvedAt: '2026-11-01T00:00:00Z',
      expiresAt: '2099-12-01T00:00:00Z',
    };
    storeService.getMyStore = async () => ({ id: 'sora' });
    couponService.getStoreCoupons = async () => ({ data: [{ ...coupon, status, collaboratorId: 'kol' }] });
    api.get = async (url, options) => {
      if (url !== '/collaborator/coupons') return { data: [] };
      if (options?.params?.view === 'latest') throw new Error('History must retain all coupons');
      const data = mode.has('history') ? ['OLD1', 'OLD2'].map(code => ({
        ...coupon, id: code, displayCode: code, codeNormalized: code, status: 'EXPIRED',
      })) : [{ ...coupon, status }];
      return { data: { data, meta: { total: data.length } } };
    };
    api.patch = async (url, body) => {
      if (url === '/collaborator/coupons/toggle-coupon/request-cancellation') {
        if (body.reason !== 'Muon doi sang ma moi') throw new Error('Expected a cancellation reason');
        status = 'PENDING_BLOCK_APPROVAL';
        return { data: { coupon: { id: coupon.id, status, statusBeforeBlock: 'ACTIVE', blockedReason: body.reason } } };
      }
      if (url !== '/stores/sora/coupons/toggle-coupon/pause' || typeof body.paused !== 'boolean') {
        throw new Error('Expected a Shop status request');
      }
      document.body.dataset.writes = String(++writes);
      await new Promise(resolve => { window.finishCouponWrite = resolve; });
      status = body.paused ? 'PAUSED' : 'ACTIVE';
      return { data: { coupon: { id: coupon.id, status } } };
    };
  }
  createRoot(document.getElementById('root')).render(<MemoryRouter>{proposalEntry === 'chat' ? <ChatProposalFixture /> : proposalEntry === 'marketing' || mode.get('toggle') === 'kol' ? <KolCouponsPage /> : shop || mode.get('toggle') === 'shop'
    ? <ShopCreatorIncentivesTab section="coupons" hideNavigation /> : <App />}</MemoryRouter>);
`;

test('coupon proposal uses the entire shop on desktop and mobile and preserves legacy coupon management', {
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
    for (const width of [320, 390, 1440]) {
      await page.setViewport({ width, height: 740 });
      for (const entry of ['chat', 'marketing']) {
        await page.goto(`http://127.0.0.1:${port}${route}?proposal-entry=${entry}`, { waitUntil: 'domcontentloaded' });
        if (entry === 'marketing') {
          await page.waitForSelector('.kc-propose-button');
          await page.click('.kc-propose-button');
        }
        await page.waitForSelector('#kol-coupon-proposal-form');
        await page.waitForFunction(() => document.querySelector('#kol-coupon-proposal-form').innerText.includes('Sora'));
        assert.equal(await page.$eval('#coupon-proposal-note', field => field.maxLength), 1000);
        assert.equal(await page.$eval('#coupon-partner-store', field => field.disabled), entry === 'chat');
        const text = await page.$eval('#kol-coupon-proposal-form', form => form.innerText);
        assert.match(text, /Toàn cửa hàng/);
        assert.match(text, /Shop thiết lập mức giảm.*System Manager duyệt mã/);
        assert.doesNotMatch(text, /Sản phẩm đã chọn|Không giới hạn trong hạn dùng/);
        await page.type('#coupon-proposal-code', 'ANNHI10');
        await page.type('#coupon-proposal-note', 'Dùng trong video review');
        await page.$eval('#kol-coupon-proposal-form', form => { form.requestSubmit(); form.requestSubmit(); form.requestSubmit(); });
        await page.waitForFunction(() => document.body.dataset.proposalPayload);
        assert.equal(await page.evaluate(() => document.body.dataset.proposalWrites), '1');
        assert.deepEqual(await page.evaluate(() => JSON.parse(document.body.dataset.proposalPayload)), {
          storeId: 'sora', code: 'ANNHI10', scopeType: 'STORE_WIDE', note: 'Dùng trong video review',
        });
        await page.keyboard.press('Escape');
        assert.ok(await page.$('[role=dialog]'), 'submitting proposal must remain visible');
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
        await page.evaluate(() => window.finishProposalWrite());
        await page.waitForFunction(() => !document.querySelector('#kol-coupon-proposal-form'));
      }
    }
    for (const width of [320, 375, 390, 430, 768, 1024, 1280, 1440, 1920]) {
      await page.setViewport({ width, height: 740 });
      await page.goto(`http://127.0.0.1:${port}${route}`, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('#kol-coupon-proposal-form');
      const submit = await page.$('button[type=submit]');
      assert.equal(await submit.evaluate(button => button.disabled), false);
      assert.equal(await page.$$eval('fieldset button[role=checkbox]', items => items.length), 0);
      assert.ok(await page.evaluate(() => document.querySelector('#kol-coupon-proposal-form').innerText.includes('Toàn cửa hàng')));
      await submit.click();
      assert.equal(await page.evaluate(() => document.body.dataset.scope), 'STORE_WIDE');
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
    for (const width of [390, 1440]) {
      await page.setViewport({ width, height: 740 });
      await page.goto(`http://127.0.0.1:${port}${route}?toggle=kol`);
      await page.waitForSelector('.kc-card footer button');
      assert.deepEqual(await page.$$eval('.kc-card footer button', buttons => buttons.map(button => button.textContent)), ['Xem chi tiết', 'Yêu cầu hủy mã']);
      await page.click('button::-p-aria(Yêu cầu hủy mã)');
      await page.type('#kol-coupon-remove-reason', 'Muon doi sang ma moi');
      await page.click('button::-p-aria(Gửi yêu cầu hủy)');
      await page.waitForFunction(() => document.querySelector('.kc-status')?.textContent === 'Chờ duyệt hủy mã');
      await page.goto(`http://127.0.0.1:${port}${route}?toggle=shop`);
      const pause = 'button::-p-aria(Tạm ngưng)';
      const resume = 'button::-p-aria(Kích hoạt lại)';
      await page.waitForSelector(pause);
      const pauseColor = await page.$eval(pause, button => getComputedStyle(button).backgroundColor);
      await page.$eval(pause, button => { button.click(); button.click(); button.click(); });
      await page.waitForSelector('button:disabled[aria-busy=true]');
      assert.equal(await page.evaluate(() => document.body.dataset.writes), '1');
      await page.evaluate(() => window.finishCouponWrite());
      await page.waitForSelector(resume);
      assert.notEqual(await page.$eval(resume, button => getComputedStyle(button).backgroundColor), pauseColor);
      await page.$eval(resume, button => { button.click(); button.click(); });
      await page.waitForSelector('button:disabled[aria-busy=true]');
      assert.equal(await page.evaluate(() => document.body.dataset.writes), '2');
      await page.evaluate(() => window.finishCouponWrite());
      await page.waitForSelector(pause);
    }
    for (const width of [390, 1440]) {
      await page.setViewport({ width, height: 740 });
      await page.goto(`http://127.0.0.1:${port}${route}?toggle=kol&history=1`);
      await page.click('button::-p-aria(Lịch sử (2))');
      await page.waitForFunction(() => document.querySelectorAll('.kc-card').length === 2);
      const [first, second] = await page.$$eval('.kc-card', cards => cards.map(card => {
        const { left, top, width } = card.getBoundingClientRect();
        return { left, top, width };
      }));
      assert.equal(second.width, first.width);
      if (width > 1000) {
        assert.equal(second.top, first.top);
        assert.ok(second.left > first.left);
      } else {
        assert.equal(second.left, first.left);
        assert.ok(second.top > first.top);
      }
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser?.close();
    await server.close();
  }
});
