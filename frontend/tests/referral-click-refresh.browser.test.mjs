import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';

const fixture = "import React from 'react';\nimport {createRoot} from 'react-dom/client';\nimport {MemoryRouter} from 'react-router-dom';\nimport ReferralLinksPage from '/src/pages/collaborator/ReferralLinksPage.tsx';\nimport {referralLinksService} from '/src/services/referral-links.service.ts';\nimport api from '/src/services/api.ts';\nimport '/src/index.css';\nlet clicks=0;\nwindow.addTestClick=()=>{clicks++;};\nreferralLinksService.syncCooperationLinks=async()=>{};\nreferralLinksService.getMyExclusiveDeals=async()=>[];\napi.defaults.adapter=async config=>{\n  let data=[];\n  if(config.url==='/store-collaborators/my-invitations')data=[{storeId:'sora',status:'APPROVED',store:{name:'Sora'}}];\n  if(config.url==='/collaborator/referral-links'){\n    document.body.dataset.linkReads=String(Number(document.body.dataset.linkReads||0)+1);\n    data={data:[{id:'live-link',shortCode:'liveclick',shortUrl:'https://example.test/r/liveclick',status:'ACTIVE',isActive:true,createdAt:'2026-12-03T00:00:00Z',totalClicks:clicks,uniqueClicks:Math.min(clicks,1),totalOrders:0,product:{id:'p',title:'Live click product',price:235000},store:{id:'sora',name:'Sora'}}],meta:{total:1,totalPages:1},summary:{totalClicks:clicks,uniqueClicks:Math.min(clicks,1),totalOrders:0}};\n  }\n  return{data:{success:true,data},status:200,statusText:'OK',headers:{},config};\n};\ncreateRoot(document.getElementById('root')).render(<MemoryRouter initialEntries={['/collaborator/marketing?tab=links']}><ReferralLinksPage view=\"links\"/></MemoryRouter>);\n";

test('link clicks refresh on tab focus and polling without reusing cached zero', {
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
    await page.goto('http://127.0.0.1:5294/qa-link-store');
    await page.waitForSelector('[data-link-id="live-link"]');
    const initialReads=await page.evaluate(()=>Number(document.body.dataset.linkReads));
    await page.evaluate(()=>{window.addTestClick();window.dispatchEvent(new Event('focus'));});
    await page.waitForFunction(()=>Number(document.body.dataset.linkReads)>1);
    await page.waitForFunction(()=>document.querySelector('[data-link-id="live-link"]')?.innerText.includes('1 duy nhất'));
    assert.ok(await page.evaluate(()=>Number(document.body.dataset.linkReads))>initialReads);
    await page.evaluate(()=>window.addTestClick());
    await page.waitForFunction(()=>document.querySelector('[data-link-id="live-link"]')?.innerText.match(/2\s+1 duy nhất/));
    assert.deepEqual(errors, []);
  } catch (error) {
    console.error({ errors, body: await page?.evaluate(() => document.body.innerText).catch(() => ''), selects: await page?.$$eval('select', els => els.map(el => ({ label: el.getAttribute('aria-label'), options: el.options.length, value: el.value }))).catch(() => []) });
    throw error;
  } finally {
    await browser?.close();
    await server.close();
  }
});
