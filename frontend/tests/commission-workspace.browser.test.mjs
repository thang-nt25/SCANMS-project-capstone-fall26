import test from 'node:test';
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';

const base=process.env.GHN_UI_TEST_URL;
test('compact Admin policy workspace shows only category settings and retains unfinished edits',{skip:!base,timeout:30000},async()=>{
 const origin=new URL(base).origin;
 assert.ok(['localhost','127.0.0.1'].includes(new URL(origin).hostname));
 const browser=await puppeteer.launch({executablePath:'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',headless:true,pipe:true});
 try{
  const page=await browser.newPage();await page.setViewport({width:1280,height:728});
  const errors=[];page.on('pageerror',error=>{if(error.message!=='WebSocket closed without opened.')errors.push(error.message);});
  const values={baseRate:12,shopApprovalMaxRate:18,adminCeilingRate:25,maxVoucherRate:10,maxMonthlyBonusRate:5,tierMultipliers:{bronze:1,silver:1.08,gold:1.16,diamond:1.25}};
  const rows=[['COSMETICS','Mỹ phẩm & Chăm sóc da'],['HEALTH','Dinh dưỡng & Sức khỏe'],['FASHION','Thời trang & Đồ thể thao'],['ELECTRONICS','Điện tử & Gia dụng thông minh']].map(([code,name])=>({code,name,current:null,suggested:values}));
  let pending=null;
  rows[0].current={...values,version:'test',actorName:'Admin A',reason:'Điều chỉnh ngân sách',publishedAt:'2026-11-10T15:19:00Z',updatedAt:'2026-12-10T15:19:00Z'};
  rows[1].baseline={...values,baseRate:10,shopApprovalMaxRate:16};
  const feedback=[];
  const earliest=new Date(Date.now()+32*86400000).toISOString();
  const respond=(req,data)=>req.respond({contentType:'application/json',body:JSON.stringify({data})});
  await page.setRequestInterception(true);page.on('request',request=>{
   const url=new URL(request.url());
   if(url.pathname==='/commission-workspace-fixture')return request.respond({contentType:'text/html',body:'<style>body{margin:0;background:#FAF8F5}#root{padding:16px;max-width:1180px;margin:auto}</style><div id="root"></div><script type="module">import RefreshRuntime from "/@react-refresh";RefreshRuntime.injectIntoGlobalHook(window);window.$RefreshReg$=()=>{};window.$RefreshSig$=()=>type=>type;window.__vite_plugin_react_preamble_installed__=true;</script><script type="module" src="/tests/fixtures/commission-workspace.tsx"></script>'});
   if(url.pathname.startsWith('/api/')){
    if(url.pathname.endsWith('category-policy-notices'))return respond(request,pending?[{...pending,myFeedback:new URL(page.url()).searchParams.has('role')?null:feedback[0]}]:[]);
    if(url.pathname.endsWith('/COSMETICS')&&request.method()==='PUT'){
      const body=JSON.parse(request.postData());
      pending={id:'scheduled',viewerTier:'Bạc',name:rows[0].name,code:'COSMETICS',reason:body.reason,publishedAt:new Date(Date.now()-8*86400000).toISOString(),effectiveAt:earliest,changes:
        ['Cơ bản','Đồng','Bạc','Vàng','Kim Cương','Shop tự duyệt','Trần hoa hồng','Voucher tối đa','Thưởng tháng'].map((label,i)=>{
          const before=[10,10,11,12,13,17,25,9,4][i],delta=i>6?0:i===6?-5:-1;
          return {label,before,after:before+delta,delta};
        })};
      return respond(request,pending);
    }
    if(url.pathname.endsWith('/scheduled/feedback')){
      const {message,revisionId}=JSON.parse(request.postData());
      assert.equal(revisionId,feedback[0]?.id);
      feedback[0]={id:revisionId?'edit':'original',message,author:'KOL',at:new Date().toISOString(),history:feedback.slice(0,1)};
      return respond(request,{success:true});
    }
    if(url.pathname.endsWith('/scheduled/revoke')){pending=null;return respond(request,{success:true});}
    if(url.pathname.endsWith('category-entry-policies'))return respond(request,rows.map(r=>({...r,earliest,pending:r.code==='COSMETICS'?pending:null,feedback})));
    assert.equal(request.method(),'GET');
    if(url.pathname.endsWith('/history'))return request.respond({contentType:'application/json',body:JSON.stringify({data:{total:1,page:1,pageSize:10,rows:[{id:'saved-category',publishedAt:'2026-12-10T13:49:00Z',reason:'Thiết lập chính sách ngành lần đầu.',actorName:'Nguyễn Thành Thắng',before:null,after:values,isCurrent:true}]}})});

    const data=url.pathname.endsWith('category-entry-policies')?rows:{current:{baseRate:10,approvalThreshold:16,maxRate:25,tierBonuses:{bronze:0,silver:1,gold:2,diamond:3},version:'default',effectiveAt:null},version:'default',history:[]};
    return request.respond({contentType:'application/json',body:JSON.stringify({data})});
   }
   if(url.origin!==origin)return request.abort();return request.continue();
  });
  const set=async(selector,value)=>page.$eval(selector,(el,value)=>{Object.getOwnPropertyDescriptor(el.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype,'value').set.call(el,value);el.dispatchEvent(new Event('input',{bubbles:true}));},value);
  const capture=async name=>{if(process.env.PRODUCT_CAPTURE_DIR){fs.mkdirSync(process.env.PRODUCT_CAPTURE_DIR,{recursive:true});await page.screenshot({path:process.env.PRODUCT_CAPTURE_DIR+'/'+name+'.png',fullPage:true});}};
  await page.goto(origin+'/commission-workspace-fixture',{waitUntil:'networkidle0'});
  await page.waitForSelector('.category-entry-fields input');
  await page.click('.category-entry-selector button:nth-child(2)');
  await page.waitForFunction(()=>document.querySelector('.edit-counts b')?.textContent==='6/9',{timeout:3000});
  assert.equal(await page.$('.active-version'),null);
  await page.click('.category-entry-selector button:first-child');
  await page.waitForSelector('.edit-counts .version-reset');
  assert.equal(await page.$eval('.version-cell time',el=>el.textContent),'22:19 · 10/11/2026');
  await page.click('.version-open');
  await page.waitForSelector('.version-details');
  assert.match(await page.$eval('.version-details',el=>el.textContent),/Admin A.*10\/12\/2026.*Điều chỉnh ngân sách/);
  await page.click('[role=dialog] button');
  await page.waitForSelector('.version-details',{hidden:true});
  assert.equal(await page.$('#commission-panel-general, .commission-settings, .commission-workspace-switch'),null);
  assert.equal(await page.$eval('.industry-policy-heading h2',el=>el.textContent),'Theo ngành hàng');
  assert.equal(await page.$$eval('.category-entry-fields input',els=>els.length),9);
  await set('.category-entry-publish textarea','Đang soạn chính sách ngành, chưa lưu.');
  await capture('admin-category-size-check');
  const categoryLayout=await page.$$eval('.commission-workspace,.category-entry-selector,.category-entry-context,.category-entry-editor,.category-entry-publish,.category-entry-save',els=>els.map(el=>[el.className,el.getBoundingClientRect().height]));
  assert.ok(categoryLayout[0][1]<850,JSON.stringify(categoryLayout));
  await set('.category-rate-row input','10');
  await page.click('.version-reset');
  assert.equal(await page.$eval('.category-rate-row input',el=>el.value),'12');
  const aligned=await page.evaluate(()=>{
   const left=[...document.querySelectorAll('.category-rate-row input')].slice(0,4),right=[...document.querySelectorAll('.category-tier-row input')];
   return left.every((input,index)=>{const a=input.getBoundingClientRect(),b=right[index].getBoundingClientRect();return Math.abs(a.top-b.top)<1&&Math.abs(a.height-b.height)<1&&Math.abs(a.width-b.width)<1;});
  });
  assert.ok(aligned,'Industry percentage inputs must align with KOL tier inputs');
  assert.deepEqual(await page.$$eval('.category-tier-row strong',els=>els.map(el=>el.textContent)),['12.000đ','13.000đ','13.900đ','15.000đ']);
  await capture('admin-category-compact');
  await set('.simulation input','200000');
  assert.deepEqual(await page.$$eval('.category-tier-row strong',els=>els.map(el=>el.textContent)),['24.000đ','26.000đ','27.800đ','30.000đ']);
  assert.equal(await page.$eval('.edit-counts b',el=>el.textContent),'0/9');
  for (const section of ['rates','tiers']) {
    await page.click('.category-entry-'+section+' .policy-help-trigger');
    await page.waitForSelector('[role=dialog]',{visible:true,timeout:2000});
    assert.match(await page.$eval('[role=dialog]',el=>el.textContent),section==='rates'?/voucher/:/Deal/);
    await page.click('[role=dialog] button');
    await page.waitForSelector('[role=dialog]',{hidden:true,timeout:2000});
  }
  const trigger='.policy-date-field [aria-label="Ngày áp dụng"]';
  for(const selector of ['.policy-effective-date','.policy-publish-actions']){
    await page.click(selector+' .policy-help-trigger');
    await page.waitForSelector('[role=dialog]',{visible:true,timeout:2000});
    assert.match(await page.$eval('[role=dialog]',el=>el.textContent),/1 tháng/);
    await page.click('[role=dialog] button');
    await page.waitForSelector('[role=dialog]',{hidden:true,timeout:2000});
  }
  await page.click(trigger);
  await page.waitForSelector('.policy-calendar',{visible:true});
  const first=new Date(Date.parse(earliest)+7*3600000).toISOString().slice(0,10).split('-').reverse().join('/');
  assert.equal(await page.$eval('.policy-calendar .scanms-datetime-day:enabled',e=>e.getAttribute('aria-label')),first);
  assert.match(await page.$eval('.policy-calendar',e=>e.textContent),/T2T3T4T5T6T7CN/);
  await capture('admin-policy-calendar');
  await page.click('.policy-calendar [title="Tháng sau"]');
  await page.click('.policy-calendar .scanms-datetime-day:enabled');
  assert.ok(!(await page.$eval(trigger,e=>e.textContent)).includes(first));
  await page.click(trigger);
  await page.click('.policy-calendar .scanms-datetime-footer button:first-child');
  await page.click('.policy-calendar .scanms-datetime-footer button:last-child');
  assert.ok((await page.$eval(trigger,e=>e.textContent)).includes(first));
  await page.click('.category-policy-history-bar button');await page.waitForSelector('.policy-history-diff.is-active');
  assert.equal(await page.$('.commission-workspace > h2'),null);
  assert.equal(await page.$('[role=dialog]'),null);
  assert.match(await page.$eval('.policy-history-table',el=>el.textContent),/Thiết lập lần đầu/);
  assert.equal(await page.$eval('.policy-history-diff.is-active tbody tr td:nth-child(2)',el=>el.textContent),'—');

  assert.equal(await page.$$eval('.policy-history-diff.is-active tbody tr',els=>els.length),5);
  const policyHeight=await page.$eval('.policy-history-detail',el=>el.getBoundingClientRect().height);
  await page.click('.policy-history-detail-tabs button[data-group="tiers"]');
  assert.equal(await page.$eval('.policy-history-detail',el=>el.getBoundingClientRect().height),policyHeight);
  assert.equal(await page.$$eval('.policy-history-diff.is-active tbody tr',els=>els.length),4);
  assert.match(await page.$eval('.policy-history-diff.is-active',el=>el.textContent),/Bậc Kim Cương/);
  await capture('admin-history-integrated-tiers');
  await page.keyboard.press('ArrowLeft');
  assert.equal(await page.$eval('.policy-history-detail-tabs button[data-group="policy"]',el=>el.getAttribute('aria-selected')),'true');
  assert.ok(await page.evaluate(()=>document.querySelector('.policy-history-toolbar').getBoundingClientRect().top-document.querySelector('.commission-workspace').getBoundingClientRect().top<=12),'History toolbar should sit near the top of its frame');
  await capture('admin-history-integrated-desktop');
  await page.setViewport({width:390,height:844});
  await page.click('.policy-history-mobile-back');
  assert.equal(await page.$eval('.policy-history-list',el=>el.checkVisibility()),true);
  await capture('admin-history-integrated-mobile-list');
  await page.click('.policy-history-row-select');
  const mobilePolicyHeight=await page.$eval('.policy-history-detail',el=>el.getBoundingClientRect().height);
  await page.click('.policy-history-detail-tabs button[data-group="tiers"]');
  assert.equal(await page.$eval('.policy-history-detail',el=>el.getBoundingClientRect().height),mobilePolicyHeight);
  await capture('admin-history-integrated-mobile-detail');
  await page.keyboard.press('Escape');await page.waitForSelector('.policy-history-screen',{hidden:true});
  assert.equal(await page.$eval('.category-entry-publish textarea',el=>el.value),'Đang soạn chính sách ngành, chưa lưu.');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  const disabled=()=>page.$eval('.category-entry-save button',el=>el.disabled);
  assert.ok(await disabled());
  assert.match(await page.$eval('#policy-publish-status',el=>el.textContent),/Chưa thay đổi/);
  await set('.category-entry-fields input','10');
  assert.equal(await disabled(),false);
  await page.click('.edit-counts button:not(.version-reset)');
  await page.waitForSelector('.edit-compare');
  assert.equal(await page.$$eval('.edit-compare .notice-rates b',els=>els.length),9);
  await page.click('[role=dialog] .modal-header button');
  await page.waitForSelector('.edit-compare',{hidden:true});
  await set('.category-entry-fields input','12');
  assert.ok(await disabled());
  await set('.category-entry-fields input','10');
  await page.click('.category-entry-save button');
  await page.waitForSelector('.notice-actions',{visible:true,timeout:4000});
  assert.deepEqual(await page.$eval('.policy-dialog-bell',bell=>{
    const style=getComputedStyle(bell);
    return [style.animationName,style.animationIterationCount,getComputedStyle(bell.parentElement).animationName];
  }),['policy-dialog-chime','2','none']);
  assert.equal(await page.$eval('.ap-panels tbody tr',e=>e.title),'Giảm 1 điểm phần trăm');
  assert.equal(await page.$eval('.notice-my-tier th',e=>e.textContent),'Bậc Bạc');
  assert.deepEqual(await page.$$eval('.ap-panels tbody th',els=>els.map(el=>el.textContent)),
    ['Cơ bản','Bậc Đồng','Bậc Bạc','Bậc Vàng','Bậc Kim Cương','Ngưỡng cửa hàng tự duyệt','Hoa hồng tối đa','Voucher tối đa','Ngân sách thưởng tháng']);
  assert.match(await page.$eval('.policy-impact',el=>el.textContent),/Bậc BạcGiảm 1.000 ₫.*11% → 10%/);
  assert.equal(await page.$eval('.notice-timeline [role=progressbar]',el=>el.getAttribute('aria-valuenow')),'20');
  const checkCountdown=async (minutes,expected)=>{
    await page.evaluate(({until,minutes})=>{
      window.originalNow??=Date.now;
      Date.now=()=>Date.parse(until)-minutes*60000;
    },{until:pending.effectiveAt,minutes});
    await page.waitForFunction(label=>document.querySelector('.ap-clock')?.textContent==='Còn '+label,{timeout:3000},expected);
  };
  await checkCountdown(30*1440+9*60,'30 ngày 9 giờ');
  await checkCountdown(75,'1 giờ 15 phút');
  await page.evaluate(()=>{Date.now=window.originalNow;});
  await page.waitForFunction(()=>document.querySelector('.notice-timeline [role=progressbar]')?.getAttribute('aria-valuenow')==='20');
  await page.evaluate(()=>Promise.all(document.querySelector('.policy-dialog').getAnimations({subtree:true}).filter(a=>a.effect.getTiming().iterations!==Infinity).map(a=>a.finished)));
  const noticeGeometry=()=>page.evaluate(()=>['.ap-panels','.ap-period','.ap-reason'].map(selector=>{
    const el=document.querySelector(selector);
    return [el.offsetTop,el.offsetWidth,el.offsetHeight];
  }));
  const layouts=new Map();
  for(const width of [1280,390]){
    await page.setViewport({width,height:800});
    layouts.set(width,await noticeGeometry());
    assert.ok(await page.$eval('.policy-dialog',el=>el.offsetWidth<=innerWidth && [...el.querySelectorAll('.notice-rates,.modal-scroll-body')].every(x=>x.scrollWidth<=x.clientWidth)));
    if(process.env.PRODUCT_CAPTURE_DIR)await (await page.$('.policy-dialog')).screenshot({path:process.env.PRODUCT_CAPTURE_DIR+'/notice-'+width+'.png'});
  }
  await page.click('.notice-actions button:first-child');
  await page.type('[role=dialog] textarea','Kiểm tra mức mới');
  await page.click('.notice-actions button:last-child');
  await page.waitForSelector('[role=dialog] [role=status]');
  await page.click('.notice-actions button:last-child');
  await page.reload({waitUntil:'networkidle0'});
  assert.equal(await page.$('[role=dialog]'),null);
  assert.equal(feedback.length,1);
  await page.click('.notice-reminder');
  await page.click('.notice-actions button:first-child');
  await page.waitForSelector('.notice-own-feedback');
  await page.click('.notice-actions button:last-child');
  assert.equal(await page.$eval('[role=dialog] textarea',el=>el.value),'Kiểm tra mức mới');
  await set('[role=dialog] textarea','Bổ sung ý kiến');
  await page.click('.notice-actions button:last-child');
  await page.waitForSelector('[role=dialog] [role=status]');
  assert.equal(feedback.length,1);
  assert.equal(feedback[0].message,'Bổ sung ý kiến');
  await page.click('.notice-actions button:last-child');
  await page.waitForSelector('.pending-messages blockquote');
  assert.equal(await page.$$eval('.active-version .version-cell',els=>els.length),3);
  assert.equal(await page.$$eval('.active-version .version-open',els=>els.length),1);
  assert.equal(await page.$$eval('.pending-messages blockquote',els=>els.length),1);
  await page.click('.pending-feedback button');
  await page.waitForSelector('.feedback-history summary',{timeout:3000});
  await page.click('.feedback-history summary');
  assert.equal(await page.$eval('.feedback-history p',el=>el.textContent),'Kiểm tra mức mới');
  feedback.push(...Array.from({length:11},(_,i)=>({id:String(i),author:'Nguyễn Minh '+i,role:i%2?'SHOP_MANAGER':'COLLABORATOR',message:'Góp ý số '+i,at:new Date(Date.now()+1000*(i+1)).toISOString()})));
  await page.click('.pending-feedback button');
  await page.waitForSelector('.feedback-all',{timeout:3000});
  assert.deepEqual(await page.$$eval('.pending-messages blockquote p',els=>els.map(el=>el.textContent)),['Góp ý số 10','Góp ý số 9']);
  await page.click('.feedback-all');
  await page.waitForSelector('.feedback-results');
  assert.equal(await page.$$eval('.feedback-results blockquote',els=>els.length),5);
  await page.click('.feedback-pages button:last-child');
  await page.click('.feedback-pages button:last-child');
  assert.equal(await page.$$eval('.feedback-results blockquote',els=>els.length),2);
  await page.select('.feedback-tools select:first-of-type','SHOP_MANAGER');
  await page.select('.feedback-tools select:last-of-type','old');
  assert.equal(await page.$eval('.feedback-results p',el=>el.textContent),'Góp ý số 1');
  await set('.feedback-tools input','gop y so 9');
  assert.equal(await page.$$eval('.feedback-results blockquote',els=>els.length),1);
  await page.click('.feedback-dialog .modal-header button');
  await page.waitForSelector('.feedback-dialog',{hidden:true,timeout:3000});
  assert.equal(await page.$$eval('.pending-columns .notice-rates b',els=>els.length),9);
  assert.deepEqual(await page.$$eval('.pending-columns .notice-rates [title="Không thay đổi"]',els=>els.map(el=>el.closest('div').textContent)),['Voucher tối đa9%9%0','Ngân sách thưởng tháng4%4%0']);
  assert.ok(await page.$eval('.pending-columns',el=>el.scrollWidth<=el.clientWidth));
  await page.setViewport({width:1280,height:800});
  await page.$eval('.policy-pending',el=>el.scrollIntoView());
  if(process.env.PRODUCT_CAPTURE_DIR)await (await page.$('.policy-pending')).screenshot({path:process.env.PRODUCT_CAPTURE_DIR+'/pending.png'});
  assert.ok(await page.$eval('.pending-columns',el=>el.firstElementChild.offsetHeight===el.lastElementChild.offsetHeight));
  for(const [role, expected] of [
    ['SHOP_MANAGER', /Ngưỡng cửa hàng tự duyệt17% → 16%Hoa hồng tối đa25% → 20%/],
    ['SYSTEM_MANAGER', /Tiêu chí cần đối chiếu7 \/ 9/],
    ['SYSTEM_ADMIN', /7\/9 thay đổi0 tăng7 giảm2 giữ nguyên/],
  ]){
    await page.evaluate(()=>sessionStorage.removeItem('policy-notices-seen'));
    await page.goto(origin+'/commission-workspace-fixture?role='+role,{waitUntil:'domcontentloaded'});
    const admin=role==='SYSTEM_ADMIN';
    const summary=admin?'.ap-stats':'.policy-impact';
    await page.waitForSelector(summary,{timeout:4000});
    assert.match(await page.$eval(summary,el=>el.textContent),expected);
    assert.equal(await page.$$('.notice-my-tier').then(els=>els.length),role==='SHOP_MANAGER'?2:0);
    await page.evaluate(()=>document.fonts.ready);
    for(const width of [390,1280]){
      await page.setViewport({width,height:800});
      if(admin){
        assert.equal(await page.$$eval('.ap-panels tbody tr',rows=>rows.length),9);
        assert.ok(await page.$eval('.admin-policy .modal-scroll-body',el=>el.scrollWidth<=el.clientWidth));
        if(width===1280)assert.ok(await page.$eval('.admin-policy .modal-scroll-body',el=>el.scrollHeight<=el.clientHeight));
      }else assert.deepEqual(await noticeGeometry(),layouts.get(width),role+' at '+width);
      if(process.env.PRODUCT_CAPTURE_DIR){
        await new Promise(resolve=>setTimeout(resolve,550));
        await (await page.$('.policy-dialog')).screenshot({path:process.env.PRODUCT_CAPTURE_DIR+'/'+role+'-'+width+'.png'});
      }
    }
    assert.equal(await page.$eval('.notice-actions button',el=>el.textContent),role==='SYSTEM_ADMIN'?'Quản lý chính sách':'Gửi phản ánh');
    if(role==='SYSTEM_ADMIN'){
      await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
      assert.equal(await page.$eval('.policy-dialog-bell',el=>getComputedStyle(el).animationName),'none');
    }
    await page.click('.notice-actions button:last-child');
  }
  await page.click('.policy-pending .policy-schedule:last-child button');
  await page.type('.policy-pending textarea','Cần xem xét lại');
  await page.click('.policy-pending .policy-schedule:last-child button:last-child');
  await page.waitForSelector('.category-entry-save button');
  assert.equal(pending,null);
  assert.deepEqual(errors,[]);
 }finally{await browser.close();}
});
