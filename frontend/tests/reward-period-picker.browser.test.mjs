import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';

test('reward periods show actual review states and fit desktop and mobile', { skip: !process.env.QA_BROWSER, timeout: 60000 }, async () => {
  const entry = '/qa-reward-periods.tsx';
  const fixture = `import React,{useState} from 'react';import{createRoot}from'react-dom/client';import{PendingRewardMonthPicker}from'/src/pages/admin/AdminFinancePayoutsPage.tsx';import'/src/index.css';
  function App(){const[m,setM]=useState('2027-02');return <><PendingRewardMonthPicker selectedMonth={m} onSelect={setM} periods={[
  {month:'2026-12',pending:2,approved:0,rejected:0,other:0},
  {month:'2027-01',pending:0,approved:3,rejected:0,other:0},
  {month:'2027-02',pending:1,approved:2,rejected:0,other:0},
  {month:'2027-03',pending:0,approved:0,rejected:1,other:0}]}/><output>{m}</output></>};createRoot(document.getElementById('root')).render(<App/>);`;
  const server = await createServer({ server: { host: '127.0.0.1', port: 5299, strictPort: true }, plugins: [{ name: 'reward-period-fixture', resolveId(id) { if (id === entry) return id; }, load(id) { if (id === entry) return fixture; }, configureServer(v) { v.middlewares.use(async (req,res,next) => { if(req.url !== '/qa-reward-periods')return next();res.setHeader('Content-Type','text/html');res.end(await v.transformIndexHtml('/qa-reward-periods', '<div id="root"></div><script type="module" src="'+entry+'"></script>')); }); } }] });
  let browser;
  try {
    await server.listen(); browser=await puppeteer.launch({executablePath:process.env.QA_BROWSER,headless:true}); const page=await browser.newPage();
    for(const width of [1440,390]) {
      await page.setViewport({width,height:800});await page.goto('http://127.0.0.1:5299/qa-reward-periods');await page.click('button[aria-haspopup="dialog"]');await page.waitForSelector('[role="dialog"]');
      const rows=await page.$$eval('[role="dialog"] li',els=>els.map(el=>el.innerText));
      assert.match(rows[0],/Tháng 12\/2026[\s\S]*Chưa duyệt/);assert.match(rows[1],/Đã duyệt/);assert.match(rows[2],/1 mục chưa duyệt · 2 mục đã duyệt/);assert.match(rows[2],/Duyệt một phần/);assert.match(rows[3],/Đã từ chối/);
      assert.ok(await page.$eval('[role="dialog"]',el=>{const r=el.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&el.scrollWidth<=el.clientWidth;}));
      if(width===1440)assert.ok(await page.$eval('[role="dialog"]',el=>el.offsetWidth>=500));
      await page.click('[role="dialog"] li:nth-child(2) button');await page.waitForFunction(()=>document.querySelector('output').textContent==='2027-01');assert.equal(await page.$('[role="dialog"]'),null);
    }
  } finally {await browser?.close();await server.close();}
});
