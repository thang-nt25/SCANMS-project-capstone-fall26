import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';

test('Deal explains recorded tier and income without exposing details until requested', { skip: !process.env.QA_BROWSER, timeout: 60000 }, async () => {
  const entry = '/qa-deal-income.tsx';
  const fixture = `import React from 'react';
import {createRoot} from 'react-dom/client';
import {DealKpiProgress} from '/src/components/affiliate/DealKpiProgress.tsx';
import {referralLinksService} from '/src/services/referral-links.service.ts';
import '/src/index.css';
referralLinksService.getDealProgress=async()=>({state:'ACTIVE',percent:0,targetOrders:51,completedOrders:0,baseCommissionEarned:0,vipRebateEscrow:0});
createRoot(document.getElementById('root')).render(<DealKpiProgress id="fixture" readOnly collaboratorName="Lê Hoàng Yến Nhi" heldAmount={19500} standardRate={11} bonusRate={5}/>);`;
  const server = await createServer({ server: { host: '127.0.0.1', port: 5295, strictPort: true },
    plugins: [{ name: 'income-fixture', resolveId(id) { if (id === entry) return id; }, load(id) { if (id === entry) return fixture; },
      configureServer(instance) { instance.middlewares.use(async (req, res, next) => {
        if (req.url !== '/qa-deal-income') return next();
        res.setHeader('Content-Type', 'text/html');
        res.end(await instance.transformIndexHtml('/qa-deal-income', '<meta name="viewport" content="width=device-width, initial-scale=1"><div id="root"></div><script type="module" src="'+entry+'"></script>'));
      }); } }] });
  let browser;
  try {
    await server.listen();
    browser = await puppeteer.launch({ executablePath: process.env.QA_BROWSER, headless: true });
    const page = await browser.newPage();
    for (const width of [1440, 390]) {
      await page.setViewport({ width, height: 900 });
      await page.goto('http://127.0.0.1:5295/qa-deal-income');
      await page.click('.deal-kpi-details-button');
      await page.waitForSelector('.deal-kpi-agreement');
      assert.match(await page.$eval('.deal-kpi-agreement', el => el.innerText), /Hạng Bạc[\s\S]*Tiêu chuẩn 11%/);
      assert.match(await page.$eval('.deal-kpi-agreement', el => el.innerText), /Deal thỏa thuận[\s\S]*16%/);
      assert.equal(await page.$('.deal-kpi-info-dialog'), null);
      const height = await page.$eval('.deal-kpi-money', el => el.getBoundingClientRect().height);
      await page.click('.deal-kpi-info-button');
      await page.waitForSelector('.deal-kpi-info-dialog');
      const text = await page.$eval('.deal-kpi-explanation', el => el.innerText);
      assert.match(text, /Lê Hoàng Yến Nhi/);
      assert.match(text, /10% cơ bản \+ 1% hạng = 11%/);
      assert.match(text, /16% − 11% = 5%/);
      assert.match(text, /19\.500/);
      assert.equal(await page.$eval('.deal-kpi-dialog', el => el.scrollWidth <= el.clientWidth), true);
      assert.equal(await page.$eval('.deal-kpi-money', el => el.getBoundingClientRect().height), height);
      assert.equal(await page.$eval('.deal-kpi-info-dialog', el => el.scrollWidth <= el.clientWidth), true);
      await page.click('.deal-kpi-info-dialog .modal-header button');
      await page.waitForFunction(() => !document.querySelector('.deal-kpi-info-dialog'));
      assert.equal(await page.$('.deal-kpi-info-dialog'), null);
    }
  } finally { await browser?.close(); await server.close(); }
});
