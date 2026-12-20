import test from 'node:test';
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
const base = process.env.GHN_UI_TEST_URL;
test('shop returns fill the available width with aligned rows and preserve server-side filtering', { skip: !base, timeout: 20000 }, async () => {
  const origin = new URL(base).origin;
  assert.ok(['localhost', '127.0.0.1'].includes(new URL(base).hostname));
  const browser = await puppeteer.launch({ executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', headless: true, args: ['--no-sandbox'], timeout: 10000 });
  const items = ['COMPLETED', 'REQUESTED'].map((status, index) => ({ id: `return-${index}`, status, reason: index ? 'DAMAGED' : 'WRONG_ITEM', preferredResolution: 'EXCHANGE', submittedAt: '2026-11-17T04:52:15Z', order: { externalOrderSn: `DH-2026-${index}` }, items: [{ id: `line-${index}`, quantity: 1, orderItem: { product: { title: 'Kem dưỡng' }, variant: { name: 'Bản dịu nhẹ · 50 ml' } } }] }));
  const queries = [];
  try {
    const page = await browser.newPage(); page.setDefaultTimeout(7000);
    await page.evaluateOnNewDocument(() => {
      localStorage.setItem('user', JSON.stringify({ id: 'qa-shop', role: 'SHOP_MANAGER', fullName: 'Shop' }));
    });
    const errors = []; page.on('pageerror', e => { if (!e.message.includes('WebSocket closed without opened')) errors.push(e.message); });
    await page.setRequestInterception(true);
    page.on('request', req => {
      const url = new URL(req.url());
      if (url.pathname === '/queue-fixture') return req.respond({ contentType: 'text/html', body: '<div id="root"></div><script type="module">import RefreshRuntime from "/@react-refresh";RefreshRuntime.injectIntoGlobalHook(window);window.$RefreshReg$=()=>{};window.$RefreshSig$=()=>type=>type;window.__vite_plugin_react_preamble_installed__=true;</script><script type="module" src="/tests/fixtures/shop-returns-queue.tsx"></script>' });
      if (/\/returns\/return-\d+$/.test(url.pathname) && url.pathname.includes('/api/')) {
        const headers = { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Credentials': 'true', 'Access-Control-Allow-Headers': req.headers()['access-control-request-headers'] || '*' };
        if (req.method() === 'OPTIONS') return req.respond({ status: 204, headers });
        const index = Number(url.pathname.split('-').pop());
        const record = index === 3 ? {...items[0],id:'return-3',status:'DISPUTED',dispute:{status:'OPEN',details:'Test'}}
          : index === 4 ? {...items[0],id:'return-4',status:'EXPIRED'}
          : index === 2 ? {...items[0], id:'return-2',status:'PICKUP_BOOKED',pickupSimulationEnabled:true,
          customerShipment:{carrierName:'SCANMS Demo',trackingNumber:'SIM-TEST',provider:'MOCK'}} : items[index];
        return req.respond({ headers, contentType:'application/json', body: JSON.stringify({data:{...record,events:[],imageUrls:[],orderId:'order-test'}}) });
      }
      if (url.pathname.endsWith('/returns/shop')) {
        const status = url.searchParams.get('status'); queries.push(status);
        const filtered = status ? items.filter(item => item.status === status) : items;
        const headers = { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Credentials': 'true', 'Access-Control-Allow-Headers': req.headers()['access-control-request-headers'] || '*' };
        if (req.method() === 'OPTIONS') return req.respond({ status: 204, headers });
        return req.respond({ headers, contentType: 'application/json', body: JSON.stringify({ data: { total: filtered.length, page: 1, items: filtered.slice((Number(url.searchParams.get("page") || 1)-1)*20,Number(url.searchParams.get("page") || 1)*20), statusCounts: { REQUESTED: 1, COMPLETED: 1 } } }) });
      }
      if (url.origin !== origin) return req.abort();
      return req.continue();
    });
    await page.setViewport({ width: 1440, height: 850 });
    await page.goto(origin + '/queue-fixture', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.shop-returns-row');
    assert.equal(await page.$$eval('.shop-returns-row', els => els.length), 2);
    assert.ok(await page.$eval('.shop-returns-list', el => el.getBoundingClientRect().width > 1350));
    assert.equal(await page.$('.shop-returns-list-heading'), null);
    assert.equal(await page.$('.shop-returns-refresh'), null);
    const widths = await page.$$eval('.shop-returns-content > header button', els => els.map(el => el.getBoundingClientRect().width));
    assert.deepEqual(widths, [158, 158]);
    assert.ok(Math.max(...widths) - Math.min(...widths) < 1);
    assert.ok(await page.$eval('.shop-returns-toolbar', el => { const list = document.querySelector('.shop-returns-list').getBoundingClientRect(); const bar = el.getBoundingClientRect(); return bar.left === list.left && bar.width === list.width && getComputedStyle(el).backgroundColor === 'rgb(255, 255, 255)'; }));
    const heights = await page.$$eval('.shop-returns-row', els => els.map(el => el.getBoundingClientRect().height));
    assert.equal(heights[0], heights[1]); assert.ok(heights[0] < 130);
    assert.equal(await page.$eval('.shop-returns-content > header', el => getComputedStyle(el).borderRadius), '8px');
    assert.equal(await page.$$eval('.shop-returns-search-toolbar > :not(h2)', els => new Set(els.map(el => el.getBoundingClientRect().y)).size), 1);
    await page.click('.shop-returns-content > header button');
    await page.waitForFunction(() => document.body.innerText.includes('14 ngày'));
    await page.waitForSelector('.shop-return-policy li:nth-child(3)');
    assert.match(await page.$eval('.shop-return-policy', el => el.textContent), /48 giờ/);
    for (const width of [1440, 390]) {
      await page.setViewport({width,height:850});
      assert.ok(await page.$$eval('.shop-return-policy, .shop-return-policy *',
        elements => elements.every(el => getComputedStyle(el).borderRadius === '0px')));
      const box = await page.$eval('.shop-return-policy', el => [el.offsetWidth, el.scrollWidth <= el.clientWidth]);
      assert.ok(box[1]);
      if (width === 1440) assert.equal(box[0],672);
      else assert.ok(box[0] < width);
    }
    await page.setViewport({width:1440,height:850});
    await page.keyboard.press('Escape');
    assert.match(await page.$eval('.shop-returns-row', el => el.textContent), /Kem dưỡng.*50 ml.*SL: 1/);
    await page.screenshot({ path: join(tmpdir(), 'scanms-shop-returns-desktop.png') });
    const pendingButton = '.shop-returns-statistics button[aria-label="Chờ Shop"]';
    const exportButton = '.shop-returns-content > header button:last-child';
    assert.equal(await page.$eval(exportButton, el => el.textContent), 'Xuất hồ sơ');
    const readExport = async () => {
      await page.evaluate(()=>{
        window.exported = null;
        HTMLAnchorElement.prototype.click = async function () {
          window.exported = Array.from(new Uint8Array(await (await fetch(this.href)).arrayBuffer()));
        };
      });
      await page.click(exportButton);
      await page.waitForFunction(()=>window.exported?.length);
      const { default: { Workbook } } = await import('exceljs');
      const book = new Workbook();
      await book.xlsx.load(Buffer.from(await page.evaluate(()=>window.exported)));
      return book.worksheets[0];
    };
    const extra = Array.from({length:19},(_,i)=>({...items[0],id:'extra-'+i}));
    extra[8].status = 'PICKUP_BOOKED';
    extra[9].status = 'DISPUTED';
    extra[10].status = 'EXPIRED';
    items.push(...extra);
    await page.reload({waitUntil:'domcontentloaded'});
    await page.waitForSelector('.case-pages');
    assert.equal(await page.$eval('.shop-returns-open', el=>el.textContent),'Chi tiết');
    assert.equal(await page.$eval('.shop-returns-open', el=>el.getAttribute('href')),'/merchant/returns/return-0');
    assert.equal(await page.$$eval('.shop-returns-columns > span', els=>els.length),6);
    assert.equal(await page.$$eval('.shop-returns-row', els=>els.length),10);
    await page.click('.case-pages button[aria-label="Trang sau"]');
    await page.waitForSelector('a[href="/merchant/returns/extra-8"]');
    assert.deepEqual(await page.$$eval('.shop-returns-open[data-attention]', links=>links.map(link=>[
      link.dataset.caseStatus, getComputedStyle(link,'::after').backgroundColor
    ])), ['PICKUP_BOOKED','DISPUTED','EXPIRED'].map(status=>[status,'rgb(220, 38, 38)']));
    assert.equal(await page.$eval('.shop-returns-open', el=>el.getAttribute('href')),'/merchant/returns/extra-8');
    assert.equal(await page.$$eval('.shop-returns-row', els=>els.length),10);
    assert.ok(await page.$eval('.shop-returns-status',el=>el.textContent==='Đã hẹn lấy hàng' && el.scrollWidth<=el.clientWidth && el.offsetHeight===32));
    await page.click('.case-pages button[aria-label="Trang sau"]');
    await page.waitForSelector('a[href="/merchant/returns/extra-18"]');
    assert.equal(await page.$$eval('.shop-returns-row', els=>els.length),1);
    await page.click('.case-pages button[aria-label="Trang 1"]');
    await page.waitForSelector('a[href="/merchant/returns/return-0"]');
    const all = await readExport();
    assert.equal(all.rowCount,22);
    assert.equal(all.getCell('A22').value,'extra-18');
    items.splice(2);
    await page.click(pendingButton);
    await page.waitForFunction(() => document.querySelectorAll('.shop-returns-row').length === 1);
    assert.ok(queries.includes('REQUESTED'));
    const pending = await readExport();
    assert.equal(pending.rowCount,2);
    assert.equal(pending.getCell('A2').value,'return-1');
    assert.match(await page.$eval('.shop-returns-open', el => el.textContent), /Xử lý/);
    assert.equal(await page.$eval('.shop-returns-open', el => el.getAttribute('href')), '/merchant/returns/return-1');
    await page.click('.shop-returns-open');
    const queueBack = 'a[href="/merchant/returns?status=REQUESTED"]';
    await page.waitForSelector(queueBack);
    assert.ok(await page.$eval(queueBack, el=>el.offsetHeight>=44 && el.querySelector('svg').getBoundingClientRect().width>=22));
    const checkAction = async (action, color) => {
      const selector = '[data-case-action="'+action+'"]';
      await page.waitForSelector(selector,{timeout:2500});
      assert.equal(await page.$eval(selector,el=>getComputedStyle(el).backgroundColor),color);
    };
    await checkAction('choice','rgb(197, 155, 88)');
    await checkAction('reject','rgb(255, 245, 245)');
    assert.match(await page.$eval(queueBack, el => el.textContent), /Quay lại danh sách hồ sơ/);
    await page.click(queueBack);
    await page.waitForSelector('.shop-returns-open');
    assert.equal(await page.$eval(pendingButton, el => el.getAttribute('aria-pressed')), 'true');
    await page.setViewport({ width: 390, height: 844 });
    assert.ok(await page.$eval('.shop-returns-queue', el => el.scrollWidth <= el.clientWidth));
    assert.ok(await page.$eval('.shop-returns-row', el => el.scrollWidth <= el.clientWidth));
    await page.screenshot({ path: join(tmpdir(), 'scanms-shop-returns-mobile.png') });
    assert.deepEqual(errors, []);
    await page.goto(origin + '/queue-fixture?entry=/merchant/returns/return-0');
    await page.waitForSelector('.shop-return-detail a[href="/merchant/returns"]');
    await checkAction('history','rgb(197, 155, 88)');
    await page.goto(origin + '/queue-fixture?entry=/merchant/returns/return-2');
    await checkAction('pickup','rgb(237, 245, 255)');
    await page.goto(origin + '/queue-fixture?entry=/merchant/returns/return-3');
    await checkAction('choice','rgb(255, 241, 241)');
    assert.equal(await page.$eval('.shop-return-heading-status span', el=>getComputedStyle(el).backgroundColor),'rgb(255, 241, 241)');
    await page.goto(origin + '/queue-fixture?entry=/merchant/returns/return-4');
    await checkAction('history','rgb(197, 155, 88)');
    assert.deepEqual(await page.$eval('.shop-return-heading-status span', el=>[
      el.textContent, getComputedStyle(el).backgroundColor, getComputedStyle(el).color, !!el.querySelector('svg')
    ]), ['Quá hạn gửi hàng','rgb(255, 241, 241)','rgb(180, 35, 35)',true]);
    await page.goto(origin + '/queue-fixture?entry=/merchant/orders');
    await page.click('a[href="/merchant/returns/return-0"]');
    await page.waitForSelector('.shop-return-detail a[href="/merchant/orders?status=RETURNS"]');
  } finally { await browser.close(); }
});
