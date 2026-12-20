import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';

test('finance reports share pending reads, retain loaded reports, and isolate reporting periods', { timeout: 45000 }, async () => {
  const entry = `import React,{useReducer} from 'react';import {createRoot} from 'react-dom/client';
import {FinanceOperations} from '/src/components/wallet/FinanceOperations.tsx';
import {cachedFinanceOperation} from '/src/services/finance-operations.service.ts';import {apiCache} from '/src/utils/api-cache.utils.ts';
import api from '/src/services/api.ts';import '/src/index.css';import '/src/pages/admin/finance-admin-layout.css';import '/src/pages/admin/kol-payouts.css';
window.detailReads=[];window.calls=[];window.pending=[];window.currentMonth=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'}).slice(0,7);
window.peek=(kind,month)=>cachedFinanceOperation(kind,month);window.invalidate=()=>apiCache.invalidateAffected('/admin/payouts/qa/approve');
api.get=(url,config={})=>{
 if(url.endsWith('/ledger-reconciliation/details'))return new Promise(resolve=>{
   const row={id:config.params.account,referenceType:'COMMISSION',createdAt:'2026-12-01T00:00:00Z',amount:'180000'};
   window.detailReads.push(()=>resolve({data:{...config.params,source:[row],book:[],sourceCount:1,bookCount:0,hasMore:false}}));
 });
 if(url==='/stores/all-admin')return Promise.resolve({data:[]});
 const kind=url.endsWith('operating-fee-report')?'tax':url.endsWith('ledger-reconciliation')?'ledger':null;
 if(!kind)throw new Error('Unexpected request '+url);
 const month=config.params.yearMonth;const account=localStorage.getItem('token');window.calls.push({kind,month,account});
 return new Promise((resolve,reject)=>window.pending.push({kind,month,account,resolve,reject}));
};
window.finish=(kind,month,fail=false,account)=>{const index=window.pending.findIndex(item=>item.kind===kind&&item.month===month&&(account===undefined||item.account===account));if(index<0)throw new Error('No pending '+kind+' '+month);const request=window.pending.splice(index,1)[0];if(fail)return request.reject(new Error('Mất kết nối thử nghiệm'));
 const report=kind==='tax'?{yearMonth:month,gross:'200000',tax:'20000',net:'180000',missingTaxCodes:[],items:[{id:'payout-'+month,amount:'200000',taxAmount:'20000',netAmount:'180000',bankRefCode:'QA',collaborator:{fullName:'KOL kỳ '+month,collaboratorProfile:null}}]}:{yearMonth:month,balanced:true,items:[{account:'PARTNER_EARNINGS_PAYABLE',walletAmount:'180000',bookAmount:'180000',difference:'0'},{account:'CUSTOMER_FUNDS',walletAmount:'0',bookAmount:'0',difference:'0'}]};request.resolve({data:report});};
function App(){const [version,render]=useReducer(value=>value+1,0);window.rerender=render;return <div id="admin-finance-payouts-page" data-version={version}><FinanceOperations/></div>;}createRoot(document.getElementById('root')).render(<App/>);`;
  const server = await createServer({
    cacheDir: 'node_modules/.vite-qa-operation-switching',
    server: { host: '127.0.0.1', port: 5214, strictPort: true },
    plugins: [{
      name: 'finance-operation-switching-fixture',
      resolveId(id) { if (id === '/qa.tsx') return id; },
      load(id) { if (id === '/qa.tsx') return entry; },
      configureServer(vite) {
        vite.middlewares.use(async (req, res, next) => {
          if (req.url !== '/qa') return next();
          res.setHeader('Content-Type', 'text/html');
          res.end(await vite.transformIndexHtml('/qa', '<div id="root"></div><script type="module" src="/qa.tsx"></script>'));
        });
      },
    }],
  });
  let browser;
  try {
    await server.listen();
    browser = await chromium.launch({ executablePath: process.env.QA_BROWSER || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
    const page = await browser.newPage();
    await page.route(/^https:/, route => route.abort());
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto('http://127.0.0.1:5214/qa');
    const screenshots = resolve(process.cwd(), '../.tmp/finance-operations-review');
    await mkdir(screenshots, { recursive: true });
    await page.waitForFunction(() => window.calls?.length === 2);
    const current = await page.evaluate(() => window.currentMonth);
    const geometry = () => page.evaluate(() => {
      const read = selector => { const rect = document.querySelector(selector).getBoundingClientRect(); return { x: rect.x, y: rect.y, width: rect.width, height: rect.height }; };
      return { frame: read('.finance-operations'), body: read('.finance-operation-panels'), month: read('.finance-operation-actions>button[aria-haspopup="dialog"]'), selector: read('.fee-selector select') };
    });
    const initial = await geometry();
    assert.deepEqual(await page.$$eval('.fee-selector option', options => options.map(o => o.value)), ['tax','ledger','costs']);
    await page.selectOption('.fee-selector select', 'ledger');
    await page.selectOption('.fee-selector select', 'tax');
    assert.equal(await page.evaluate(() => window.calls.length), 2, 'switching while reads are pending must not issue duplicate requests');
    assert.deepEqual(await geometry(), initial, 'pending tab switches keep the toolbar stationary');
    await page.evaluate(month => window.finish('tax', month), current);
    await page.waitForSelector('#finance-operation-panel-tax .finance-tax-result');
    assert.equal(await page.$$eval('.finance-tax-result th', nodes => nodes.length), 6);
    assert.equal(await page.$eval('.fee-report-title', el => el.innerText.includes('khoản chi trả')), false);
    await page.screenshot({ path: resolve(screenshots, '01-tax-desktop.png'), fullPage: true });
    await page.selectOption('.fee-selector select', 'ledger');
    await page.evaluate(month => window.finish('ledger', month), current);
    await page.waitForSelector('#finance-operation-panel-ledger .reconciliation-table');
    await page.screenshot({ path: resolve(screenshots, '02-ledger-desktop.png'), fullPage: true });
    await page.locator('.ledger-view').first().click();
    const detail = page.locator('.ledger-detail');
    const switchAccount = async index => {
      await detail.locator('.reconciliation-account-picker button[aria-haspopup]').click();
      await page.locator('[role=option]:visible').nth(index).click();
    };
    await detail.locator('.ledger-loading').waitFor();
    const bounds = await detail.boundingBox();
    await switchAccount(1);
    await page.waitForFunction(() => window.detailReads.length === 2);
    await page.evaluate(() => window.detailReads[1]());
    await detail.locator('code[title="CUSTOMER_FUNDS"]').waitFor();
    await page.evaluate(() => window.detailReads[0]());
    assert.equal(await detail.locator('code').getAttribute('title'), 'CUSTOMER_FUNDS');
    assert.deepEqual(await detail.boundingBox(), bounds);
    await switchAccount(0);
    await detail.locator('code[title="PARTNER_EARNINGS_PAYABLE"]').waitFor({timeout:2000});
    assert.equal(await page.evaluate(() => window.detailReads.length), 2);
    await page.keyboard.press('Escape');
    await detail.waitFor({state:'hidden'});
    await page.selectOption('.fee-selector select', 'tax');
    assert.equal(await page.$eval('#finance-operation-panel-tax', el => el.innerText.includes('KOL kỳ ')), true, 'previously loaded tax content is present immediately');
    await page.selectOption('.fee-selector select', 'ledger');
    assert.equal(await page.$eval('#finance-operation-panel-ledger', el => el.innerText.includes('180.000')), true, 'previously loaded ledger content is present immediately');
    assert.equal(await page.evaluate(() => window.calls.length), 2, 'warm tab switches do not bypass the fresh report');
    assert.deepEqual(await geometry(), initial, 'switching reports keeps the selector and report frame stable');
    const panels = await page.$$eval('.finance-operation-panel', nodes => nodes.map(node => {
      const rect = node.getBoundingClientRect(); return { width: rect.width, height: rect.height, y: rect.y };
    }));
    assert.deepEqual(panels[0], panels[1], 'both report bodies occupy the same frame sized to the longer report');
    assert.equal(await page.evaluate(()=>document.querySelector('.fee-report').getBoundingClientRect().top-document.querySelector('.fee-overview').getBoundingClientRect().bottom),12,'totals and report are separate cards with the shared 12px gap');
    assert.equal(await page.$$eval('.finance-operation-panel', nodes => nodes.every(node => getComputedStyle(node).overflowY === 'visible' && node.scrollHeight <= node.clientHeight + 1)), true, 'reports expand to their full content without an inner vertical scrollbar');
    const reportFrame=await page.$eval('.finance-operations',el=>el.getBoundingClientRect().height);
    await page.selectOption('.fee-selector select', 'tax');
    assert.equal(await page.$eval('.finance-operations',el=>el.getBoundingClientRect().height),reportFrame,'switching reports keeps the outer frame height');
    await page.selectOption('.fee-selector select', 'ledger');
    assert.equal(await page.$eval('.finance-tax-result', node => getComputedStyle(node).paddingTop), '0px', 'tax report does not add the old blank space above its content');

    await page.setViewportSize({ width: 390, height: 844 });
    assert.ok(await page.$eval('.fee-selector select', el => el.getBoundingClientRect().right <= innerWidth));
    await page.screenshot({ path: resolve(screenshots, '03-ledger-mobile.png'), fullPage: true });
    await page.selectOption('.fee-selector select', 'tax');
    await page.screenshot({ path: resolve(screenshots, '04-tax-mobile.png'), fullPage: true });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, 'mobile report stays inside the viewport');
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.evaluate(() => { const realNow = Date.now; Date.now = () => realNow() + 11_000; });
    await page.selectOption('.fee-selector select', 'ledger');
    await page.waitForFunction(() => window.calls.length === 3);
    assert.equal(await page.$eval('#finance-operation-panel-ledger', el => el.innerText.includes('180.000')), true, 'stale matching-period ledger remains visible during its refresh');
    assert.equal(await page.$$eval('#finance-operation-panel-ledger .finance-operation-loading', els => els.length), 0, 'refreshing a retained report must not replace it with a loading skeleton');
    await page.selectOption('.fee-selector select', 'tax');
    await page.waitForFunction(() => window.calls.length === 4);
    assert.equal(await page.$eval('#finance-operation-panel-tax', el => el.innerText.includes('KOL kỳ ')), true, 'stale matching-period tax report remains visible during its refresh');
    await page.evaluate(month => { window.finish('tax', month); window.finish('ledger', month); }, current);
    await page.waitForFunction(() => document.querySelector('#finance-operation-panel-tax').getAttribute('aria-busy') === 'false');

    const [year, month] = current.split('-').map(Number);
    const previous = month === 1 ? `${year - 1}-12` : `${year}-${String(month - 1).padStart(2, '0')}`;
    await page.click('.finance-operation-actions>button[aria-haspopup="dialog"]');
    await page.waitForSelector('input[aria-label="Năm báo cáo"]');
    if (month === 1) await page.click('button[aria-label="Năm trước"]');
    await page.$$eval('[role="group"][aria-label^="Các tháng"] button', (buttons, wanted) => buttons.find(button => button.textContent.trim() === `Tháng ${wanted}`).click(), Number(previous.slice(5)));
    await page.waitForFunction(() => window.calls.length === 6);
    assert.equal(await page.$$eval('#finance-operation-panel-ledger .reconciliation-table', els => els.length), 0, 'the previous period ledger is removed while the new period loads');
    await page.selectOption('.fee-selector select', 'tax');
    assert.equal(await page.$$eval('#finance-operation-panel-tax .finance-tax-result', els => els.length), 0, 'the previous period totals must not be relabeled as a new period');
    await page.evaluate(period => window.finish('tax', period), previous);
    await page.waitForFunction(period => document.querySelector('#finance-operation-panel-tax')?.innerText.includes('KOL kỳ ' + period), previous);
    await page.selectOption('.fee-selector select', 'ledger');
    await page.evaluate(period => window.finish('ledger', period, true), previous);
    await page.waitForSelector('#finance-operation-panel-ledger [role="alert"]');
    await page.$$eval('#finance-operation-panel-ledger button', buttons => buttons.find(button => button.textContent.trim() === 'Thử lại').click());
    await page.waitForFunction(() => window.calls.length === 7);
    await page.evaluate(period => window.finish('ledger', period), previous);
    await page.waitForSelector('#finance-operation-panel-ledger .reconciliation-table');
    await page.selectOption('.fee-selector select', 'tax');
    assert.equal(await page.evaluate(period => window.calls.filter(call => call.kind === 'tax' && call.month === period).length, previous), 1, 'retrying ledger must not reload a healthy tax report');
    assert.deepEqual(await geometry(), initial);

    assert.equal(await page.evaluate(period => Boolean(window.peek('tax', period)), previous), true);
    await page.evaluate(() => { window.invalidate(); window.rerender(); });
    await page.waitForFunction(() => window.calls.length === 9);
    assert.equal(await page.evaluate(period => window.peek('tax', period) === null, previous), true, 'a financial mutation invalidates the private report snapshot');
    assert.equal(await page.$$eval('#finance-operation-panel-tax .finance-tax-result', els => els.length), 0, 'a new financial revision cannot present the previous result as current');

    await page.evaluate(() => { localStorage.setItem('token', 'qa-account-b'); window.rerender(); });
    await page.waitForFunction(() => window.calls.length === 11);
    assert.equal(await page.evaluate(period => window.peek('tax', period) === null && window.peek('ledger', period) === null, previous), true, 'another account has no access to either private report snapshot');
    await page.evaluate(period => { window.finish('tax', period, false, null); window.finish('ledger', period, false, null); }, previous);
    await page.waitForFunction(() => window.pending.length === 2);
    assert.equal(await page.$$eval('#finance-operation-panel-tax .finance-tax-result', els => els.length), 0, 'late responses from the previous account cannot populate the new account');
    assert.equal(await page.evaluate(period => window.peek('tax', period) === null, previous), true);
    await page.evaluate(period => { window.finish('tax', period, false, 'qa-account-b'); window.finish('ledger', period, false, 'qa-account-b'); }, previous);
    await page.waitForSelector('#finance-operation-panel-tax .finance-tax-result');
    assert.equal(await page.evaluate(period => Boolean(window.peek('tax', period)) && Boolean(window.peek('ledger', period)), previous), true);
  } finally {
    await browser?.close();
    await server.close();
  }
});
