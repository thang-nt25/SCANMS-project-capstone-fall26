import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';

test('matching goals, five weights, evidence and five-axis comparison work on desktop and mobile', {timeout:45000}, async()=>{
 const entry=`import {QueryClient,QueryClientProvider} from '@tanstack/react-query';import React from 'react';import {createRoot} from 'react-dom/client';import {MemoryRouter,Routes,Route} from 'react-router-dom';import KolRecommendationPage from '/src/pages/merchant/KolRecommendationPage.tsx';import AdminOversightHubPage from '/src/pages/admin/AdminOversightHubPage.tsx';import AdminAnalyticsHubPage from '/src/pages/admin/AdminAnalyticsHubPage.tsx';import api from '/src/services/api.ts';import '/src/index.css';
 window.reads=[];window.writes=0;
 const defaults={performance:[[30,20,20,10,20],[20,40,20,10,10],[40,10,10,30,10],[50,10,10,20,10]],potential:[[65,25,10],[70,15,15],[50,40,10],[75,15,10]],bands:[[1000,10],[5000,30],[10000,40],[50000,60],[110000,80],[150000,90],[200000,100]]};
 let policy={revision:0,defaults,config:defaults};
 const product={id:'p',title:'Serum Vitamin C',price:350000,moderationStatus:'APPROVED',isActive:true};
 api.get=async(url,config={})=>{
 if(url==='/ai/matching-config')return {data:policy};
 if(url==='/products')return {data:{items:[product]}};
 if(url==='/store-collaborators/shop')return {data:{members:[],pendingRequests:[]}};
 if(url.startsWith('/ai/recommend-kols')){window.reads.push(config.params);const weights=JSON.parse(config.params.weights);const axes={categoryScore:weights.semantic,conversionRateScore:weights.conversion,priceFitScore:weights.priceFit,tierAndSocialScore:weights.social,trustAndReliabilityScore:weights.trust};
 return {data:{calculatedAt:new Date().toISOString(),targetProduct:{...product,productId:'p',category:'Mỹ phẩm & Chăm sóc da chuyên sâu'},totalKolsScanned:3,summaryCounts:{performanceCount:3,coldStartCount:0},matchingModel:{version:'TOPSIS_EB_V1',semanticSource:'MULTILINGUAL_SENTENCE_EMBEDDING',campaignGoal:config.params.campaignGoal,weights:axes},recommendedKols:(config.params.resultScope==="all"?[0,1,2,3,4,5,6]:[0,1,2]).map(i=>({collaboratorId:'kol-'+i,fullName:'Creator '+i,email:'qa'+i+'@example.test',tierName:'Vàng',matchScore:80-i,matchLevel:'Phù hợp',scoringMode:config.params.mode,scoringWeights:axes,dataConfidence:'HIGH',scoreBreakdown:{categoryScore:85,conversionRateScore:72,priceFitScore:90,tierAndSocialScore:60,trustAndReliabilityScore:95},contributionBreakdown:{categoryScore:25,conversionRateScore:18,priceFitScore:13,tierAndSocialScore:9,trustAndReliabilityScore:14},topсисScore:80,topsisScore:80,trustMultiplier:1,calculation:{weighted:79,rawScore:79.5,distanceToBest:.1,distanceToWorst:.4,norms:{categoryScore:200,conversionRateScore:200,priceFitScore:200,tierAndSocialScore:200,trustAndReliabilityScore:200}},evidence:{specialtyMatch:"PROFILE",industryShare:100,semanticSimilarity:38.52,followers:10000,tierScore:50,returnRate:0,fraudPenalty:0,sampleSla:1,sampleCount:2,adjustedConversionRate:7,semanticSource:'MULTILINGUAL_SENTENCE_EMBEDDING',warnings:['Chưa có dữ liệu nghiệm thu hàng mẫu.','Lượt theo dõi chưa xác minh.']},aiReasoning:'TOPSIS + Bayes',keyStrengths:[],socialChannels:[],lifetimeStats:{totalOrders:100,totalClicks:1500,conversionRate:6.67,avgSellingPrice:350000,primaryCategory:'Skincare'}}))}};}
 return {data:[]};};api.post=async(url,body)=>{
 if(url==='/ai/matching-config'){policy={...policy,config:body.config,revision:body.revision+1};return {data:policy}}
 window.writes++;throw Error('Unexpected write')};
 const admin=location.search.includes('admin');createRoot(document.getElementById('root')).render(<QueryClientProvider client={new QueryClient()}>{admin?<MemoryRouter initialEntries={[location.search.includes('intent')?'/admin/affiliate-oversight?tab=links':'/admin/analytics?tab=ai-matching']}><Routes><Route path="/admin/analytics" element={<AdminAnalyticsHubPage/>}/><Route path="/admin/affiliate-oversight" element={<AdminOversightHubPage/>}/></Routes></MemoryRouter>:<MemoryRouter><KolRecommendationPage storeId="shop"/></MemoryRouter>}</QueryClientProvider>);`;
 const server=await createServer({cacheDir:'node_modules/.vite-matching-v2',server:{host:'127.0.0.1',port:5218,strictPort:true},plugins:[{name:'matching-fixture',resolveId(id){if(id==='/qa.tsx')return id;},load(id){if(id==='/qa.tsx')return entry;},configureServer(v){v.middlewares.use(async(req,res,next)=>{if(req.url?.split('?')[0]!=='/qa')return next();res.setHeader('Content-Type','text/html');res.end(await v.transformIndexHtml('/qa','<meta name="viewport" content="width=device-width,initial-scale=1"><div id="root" style="max-width:1440px;margin:auto;padding:16px"></div><script type="module" src="/qa.tsx"></script>'));});}}]});
 let browser;
 try{
 await server.listen();browser=await puppeteer.launch({executablePath:process.env.QA_BROWSER||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});const page=await browser.newPage();await page.setViewport({width:1440,height:1000});
 const errors=[];page.on('pageerror',error=>{if(error.message!=='WebSocket closed without opened.')errors.push(error.message);});await page.goto('http://127.0.0.1:5218/qa');await page.waitForSelector('.radar-result-card');
 assert.equal(await page.$$eval('.matching-axis-grid>div',els=>els.length),15);
 assert.equal(await page.$('.config-open'),null);
 await page.click('.radar-command-heading button');
 await page.waitForSelector('.sg-table');
 assert.equal(await page.$('.sg-help aside'),null);
 assert.equal(await page.$eval('.radar-score-info .modal-scroll-body',el=>el.scrollHeight<=el.clientHeight),true);
 await page.click('.sg-help > button');
 assert.equal(await page.$eval('.sg-help',el=>el.querySelector('aside').getBoundingClientRect().right<el.getBoundingClientRect().left),true);
 await page.screenshot({path:resolve('../.tmp/score-help.png')});
 await page.keyboard.press('Escape');
 await page.waitForSelector('.sg-help aside',{hidden:true});
 await page.waitForSelector('.sg-table');
 await page.$eval('.radar-score-info',el=>el.scrollIntoView());
 await page.screenshot({path:resolve('../.tmp/score-preview.png')});
 await page.setViewport({width:390,height:844});
 await page.click('.sg-help > button');
 assert.equal(await page.$eval('.sg-help aside',el=>el.getBoundingClientRect().left>=0 && el.getBoundingClientRect().right<=innerWidth),true);
 await page.click('.sg-help-title button');
 await page.keyboard.press('Escape');
 await page.waitForSelector('.sg-table',{hidden:true});
 await page.setViewport({width:1440,height:1000});
 await page.click('.matching-goals button:nth-child(2)');await page.waitForFunction(()=>window.reads.at(-1)?.campaignGoal==='CONVERSION');
 assert.equal(await page.evaluate(()=>JSON.parse(window.reads.at(-1).weights).conversion),.4);
 await page.click('.matching-strategy-heading button');await page.waitForSelector('.matching-weight-controls');
 await page.$eval('.matching-weight-controls input',input=>{const setter=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;setter.call(input,'60');input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true}));});
 await page.waitForFunction(()=>window.reads.at(-1)&&JSON.parse(window.reads.at(-1).weights).semantic===.6);
 assert.equal(await page.$$eval('.matching-weight-controls output',els=>els.reduce((sum,el)=>sum+parseInt(el.textContent),0)),100);
 assert.equal(await page.evaluate(()=>Object.values(JSON.parse(window.reads.at(-1).weights)).reduce((a,b)=>a+b,0).toFixed(4)),'1.0000');
 await page.click('.matching-weights-dialog .matching-evidence-close');await page.waitForSelector('.matching-weights-dialog',{hidden:true});
 await page.waitForSelector('.radar-result-card');const cardBefore=await page.$eval('.radar-result-card',el=>({height:el.offsetHeight,width:el.offsetWidth}));await page.click('.matching-evidence-trigger');await page.waitForSelector('.matching-evidence-dialog .matching-contribution-row');
 assert.equal(await page.$('.matching-group-hint'),null);
 const scoreBounds=()=>page.$eval('.matching-evidence-dialog',el=>el.getBoundingClientRect().toJSON());
 const bounds=await scoreBounds();
 assert.ok(bounds.width<=560 && bounds.height<=460);
 assert.ok(await page.$eval('.score-panel',el=>el.scrollHeight<=el.clientHeight));
 await (await page.$('.matching-evidence-dialog')).screenshot({path:resolve('../.tmp/score-compact.png')});
 await page.click('.score-switch button:last-child');
 await page.waitForSelector('.score-panel .score-factors');
 await page.click('.score-switch button:nth-child(2)');
 assert.deepEqual(await scoreBounds(),bounds);
 const field='.matching-evidence-dialog input[inputmode="numeric"]';
 await page.$eval(field,input=>input.select());await page.keyboard.type('3.200');
 assert.match(await page.$eval('.matching-evidence-dialog output',el=>el.textContent),/^Theo dõi 21 →/);
 for(const [input,score] of [['3250','21,25'],['83.000','71'],['110000','80'],['150000','90'],['650000','100']]){
   await page.$eval(field,input=>input.select());await page.keyboard.type(input);
   assert.equal((await page.$eval('.matching-evidence-dialog output',el=>el.textContent)).split(' ')[2],score);
 }
 assert.deepEqual(await page.$eval('.radar-result-card',el=>({height:el.offsetHeight,width:el.offsetWidth})),cardBefore,'opening evidence never expands the creator card');
 await page.click('.score-switch button:first-child');
 assert.equal(await page.$$eval('.matching-evidence-dialog .matching-contribution-row',els=>els.length),5);await page.keyboard.press('Escape');await page.waitForSelector('.matching-evidence-dialog',{hidden:true});
 const output=resolve('../.tmp/ai-matching-review');await mkdir(output,{recursive:true});await page.screenshot({path:resolve(output,'desktop.png'),fullPage:true});
 await page.$$eval('.radar-card-actions button',buttons=>buttons.find(button=>button.textContent.includes('Xem phân tích')).click());await page.waitForSelector('.kol-match-analysis');
 await page.waitForSelector('.match-assessment-grid');
 for (const height of [720,732,768,800,1000]) {
   await page.setViewport({width:1440,height});
   await page.evaluate(()=>document.fonts.ready);
   assert.ok(await page.$eval('.analysis-content',el=>el.scrollHeight<=el.clientHeight), 'Overview overflow at '+height);
 }
 await (await page.$('.kol-match-analysis')).screenshot({path:resolve(output,'analysis.png')});
 const analysisBounds=()=>page.$eval('.kol-match-analysis',el=>el.getBoundingClientRect().toJSON());
 const initialBounds=await analysisBounds();
 await page.click('.analysis-title button');
 assert.deepEqual(await analysisBounds(),initialBounds);
 await page.screenshot({path:resolve(output,'analysis-guide.png')});
 await page.click('.analysis-guide button');
 assert.deepEqual(await analysisBounds(),initialBounds);
 for(const width of [1280,1024,390,1440]){
   await page.setViewport({width,height:800});
   await page.$eval('.kol-match-analysis',el=>Promise.all(el.parentElement.getAnimations().map(a=>a.finished)).then(()=>true));
   const before=await analysisBounds();
   await page.click('.analysis-title button');
   assert.deepEqual(await analysisBounds(),before);
   assert.ok(await page.$eval('.analysis-guide',el=>el.getBoundingClientRect().left>=0 && el.scrollWidth<=el.clientWidth));
   await page.click('.analysis-title button');
   assert.deepEqual(await analysisBounds(),before);
 }
 await page.click('.analysis-title button');
 assert.ok(await page.$eval('.analysis-guide',el=>{
   const guide=el.getBoundingClientRect(), main=el.closest('[role=dialog]').getBoundingClientRect();
   return getComputedStyle(el.querySelector('h3')).color==='rgb(255, 255, 255)' && guide.left>=0 && guide.right<main.left && guide.height===main.height && guide.top===main.top;
 }));
 await page.setViewport({width:390,height:800});
 assert.ok(await page.$eval('.analysis-guide',el=>el.clientWidth>0 && el.scrollWidth<=el.clientWidth));
 await page.click('.analysis-title button');
 await page.setViewport({width:1440,height:1000});
 await page.click('.analysis-nav button:nth-child(3)');
 assert.ok(await page.$eval('.analysis-content',el=>el.innerText.includes('Đề xuất hợp tác') && !el.innerText.includes('Trọng số ngành') && el.querySelectorAll('ol li').length===3));
 assert.ok(await page.$eval('.analysis-content',el=>el.scrollWidth<=el.clientWidth));
 for (const width of [390,1280,1440]) {
   await page.setViewport({width,height:width===1280?720:900});
   assert.ok(await page.$eval('.analysis-content',el=>el.scrollWidth<=el.clientWidth));
   if(width===1280) await (await page.$('.kol-match-analysis')).screenshot({path:resolve(output,'strategy.png')});
 }
 await page.click('.analysis-nav button:last-child');
 assert.equal(await page.$eval('.kol-match-analysis',el=>el.offsetWidth),780);
 assert.equal(await page.$eval('.analysis-actions',el=>el.textContent.includes('Giải thích điểm')),false);
 await page.click('.analysis-nav button:nth-child(2)');
 await page.waitForSelector('.kol-match-analysis .matching-contribution-row',{visible:true,timeout:2000});
 assert.equal(await page.$('.matching-evidence-dialog'),null);
 await page.setViewport({width:1440,height:732});
 await (await page.$('.kol-match-analysis')).screenshot({path:resolve(output,'inline-score.png')});
 assert.ok(await page.$eval('.kol-match-analysis .analysis-content',el=>el.scrollHeight<=el.clientHeight));
 await page.click('.kol-match-analysis .score-switch button:last-child');
 assert.equal(await page.$('.kol-match-analysis .score-panel details'),null);
 assert.equal(await page.$$eval('.kol-match-analysis .score-factors dt',els=>els.length),5);
 assert.equal(await page.$$eval('.kol-match-analysis .score-warnings li',els=>els.length),2);
 assert.ok(await page.$eval('.kol-match-analysis .analysis-content',el=>el.scrollHeight<=el.clientHeight));
 await (await page.$('.kol-match-analysis')).screenshot({path:resolve(output,'score-method.png')});
 await page.setViewport({width:1440,height:560});
 await page.hover('.score-equation');
 await page.mouse.wheel({deltaY:450});
 await page.waitForFunction(()=>document.querySelector('.analysis-content').scrollTop>0,{timeout:2000});
 await page.setViewport({width:1440,height:732});
 await page.click('.kol-match-analysis .score-switch button:nth-child(3)');
 await page.waitForSelector('.analysis-radar .recharts-polar-grid',{timeout:3000});
 assert.ok(await page.$eval('.analysis-radar .recharts-polar-grid',el=>el.getBoundingClientRect().width>180));
 await (await page.$('.kol-match-analysis')).screenshot({path:resolve(output,'radar.png')});
 assert.equal(await page.$$eval('.kol-match-analysis [role="img"]',els=>els.length),1);await page.keyboard.press('Escape');
 const checkPotential=async selector=>{
   await page.click('.radar-mode-tabs button:last-child');
   await page.waitForFunction(()=>window.reads.at(-1).mode==='COLD_START');
   await page.waitForSelector('.radar-result-card');
   const potential=await page.evaluate(()=>JSON.parse(window.reads.at(-1).weights));
   assert.deepEqual(potential,{semantic:.65,conversion:0,priceFit:0,social:.25,trust:.1});
   await page.click(selector);
   await page.waitForSelector('.matching-weight-controls input');
   assert.equal((await page.$$('.matching-weight-controls input')).length,3);
   await page.$eval('.matching-weight-controls input',input=>{
     Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'100');
     input.dispatchEvent(new Event('input',{bubbles:true}));
   });
   await page.waitForFunction(()=>JSON.parse(window.reads.at(-1).weights).semantic===1);
   await page.click('.matching-weights-dialog .matching-evidence-close');
   await page.click('.radar-mode-tabs button:first-child');
   await page.waitForSelector('.radar-result-card');
 };
 await checkPotential('.matching-strategy-heading button');
 await page.waitForSelector('.kol-results-container[aria-busy="false"] .radar-result-card');
 assert.equal(await page.evaluate(()=>window.reads.at(-1).mode),'COLD_START','returning to the same performance settings reuses results');
 assert.equal(await page.$$eval('.matching-axis-grid>div',els=>els.length),15);
 await page.setViewport({width:390,height:844});await page.screenshot({path:resolve(output,'mobile.png'),fullPage:true});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 assert.equal(await page.evaluate(()=>window.writes),0);
 await page.evaluate(()=>localStorage.setItem('user',JSON.stringify({id:'admin-qa',role:'SYSTEM_ADMIN',fullName:'Admin QA'})));
 await page.setViewport({width:1440,height:1000});await page.goto('http://127.0.0.1:5218/qa?admin');await page.waitForSelector('#admin-oversight-hub .matching-admin-analysis');
 assert.match(await page.$eval('#admin-oversight-hub',el=>el.textContent),/AI Matching/);
 await page.click('.config-open');
 const dialog='.match-policy-dialog';
 await page.waitForSelector(dialog);
 assert.equal(await page.$$eval(dialog+' input',els=>els.length),20);
 for(const [i,count] of [[2,12],[3,14],[4,0],[1,20]]){
   await page.click(dialog+' nav button:nth-child('+i+')');
   assert.equal(await page.$$eval(dialog+' input',els=>els.length),count);
   if(i===3){
     for(const [width,height] of [[929,720],[1024,600]]){
       await page.setViewport({width,height});
       await page.evaluate(()=>new Promise(resolve=>setTimeout(resolve,250)));
       assert.equal(await page.$eval(dialog+' .modal-scroll-body',el=>el.scrollHeight-el.clientHeight),0);
       const geometry=()=>page.$eval(dialog,el=>[el,el.querySelector('nav'),el.querySelector('.modal-footer')].map(node=>{
         const {x,y,width,height}=node.getBoundingClientRect();
         return [x,y,width,height];
       }));
       const reference=await geometry();
       for(const tab of [1,2,4,3]){
         await page.click(dialog+' nav button:nth-child('+tab+')');
         await page.waitForSelector(dialog+' nav button:nth-child('+tab+')[aria-pressed=true]');
         assert.deepEqual(await geometry(),reference);
         if(tab!==4) assert.equal(await page.$eval(dialog+' .mp-scroll',el=>el.getBoundingClientRect().right),reference[1][0]+reference[1][2]);
         assert.equal(await page.$eval(dialog+' .modal-scroll-body',el=>el.scrollHeight-el.clientHeight),0);
         if(height===720) await page.screenshot({path:resolve(output,'matching-tab-'+tab+'.png')});
       }
       if(height===720) await page.screenshot({path:resolve(output,'matching-bands.png')});
       await page.click(dialog+' .sg-help > button');
       await page.waitForSelector(dialog+' .sg-help aside');
       const notes=await page.$eval(dialog+' .sg-notes',el=>el.innerText);
       assert.match(notes,/21 điểm/);
       assert.match(notes,/71 điểm/);
       assert.match(notes,/60 \+ \(F − 50\.000\) ÷ 3\.000/);
       if(height===720) await page.screenshot({path:resolve(output,'matching-formulas.png')});
       await page.keyboard.press('Escape');
       await page.waitForSelector(dialog+' .sg-help aside',{hidden:true});
     }
     await page.setViewport({width:1440,height:1000});
   }
 }
 for(const [i,n] of [[1,40],[2,10]]){
   const selector=dialog+' tbody tr:nth-child('+i+') input';
   await page.$eval(selector,input=>input.select());await page.keyboard.type(String(n));
   assert.equal(await page.$eval(dialog+' .mp-actions button:last-child',el=>el.disabled),i===1);
 }
 await page.click(dialog+' .mp-actions button:last-child');
 await page.waitForFunction(()=>JSON.parse(window.reads.at(-1).weights).semantic===.4);
 await page.waitForSelector('.matching-admin-analysis');
 assert.equal(await page.$$eval('.radar-card-action-row',els=>els.length),0,'admin must not receive merchant invitation or deal actions');
 assert.equal(await page.$$eval('.matching-admin-analysis',els=>els.length),7);
 assert.equal(await page.$('.ops-pager'),null);
 assert.equal(await page.$('.matching-model-note'),null);
 await page.click('.matching-admin-analysis');await page.waitForSelector('.kol-match-analysis');assert.equal(await page.$('.kol-match-analysis .modal-footer'),null);assert.equal(await page.$$eval('.kol-match-analysis button',els=>els.filter(el=>/Nhắn tin|Mời hợp tác/.test(el.textContent)).length),0);await page.keyboard.press('Escape');
 await page.click('.matching-goals button:nth-child(3)');await page.waitForFunction(()=>window.reads.at(-1)?.campaignGoal==='AWARENESS');
 await page.click('.radar-result-card input[type=checkbox]');await page.click('.radar-result-card:nth-child(2) input[type=checkbox]');await page.click('.kol-comparison-dock button:first-child');await page.waitForSelector('.kol-comparison-dialog');assert.equal(await page.$$eval('.kol-comparison-dialog button',els=>els.filter(el=>el.title.includes('Nhắn tin về Deal')).length),0);await page.keyboard.press('Escape');
 await checkPotential('.marketing-weights');
 await page.screenshot({path:resolve(output,'admin-desktop.png'),fullPage:true});await page.setViewport({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);assert.equal(await page.evaluate(()=>window.writes),0);assert.deepEqual(errors,[]);
 await page.setViewport({width:1440,height:1000});
 await page.goto('http://127.0.0.1:5218/qa?admin&intent');
 await page.waitForSelector('#hub-tab-ai-matching');
 await page.hover('#hub-tab-ai-matching');
 await page.waitForFunction(()=>window.reads.length===1,{timeout:5000});
 await page.click('#hub-tab-ai-matching');
 await page.waitForSelector('.matching-admin-analysis',{timeout:5000});
 assert.equal(await page.evaluate(()=>window.reads.length),1,'reuse the scan started on hover');
 assert.deepEqual(errors,[]);
 } finally {await browser?.close();await server.close();}
});
