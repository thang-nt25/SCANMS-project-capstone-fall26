import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import puppeteer from 'puppeteer-core';

const base = process.env.GHN_UI_TEST_URL;
const executablePath = process.env.GHN_UI_BROWSER_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

test('customer account aligns fields, resets edits and shows both password methods together', {
  skip: !base || !existsSync(executablePath), timeout: 30000,
}, async () => {
  const origin = new URL(base).origin;
  assert.ok(['localhost', '127.0.0.1'].includes(new URL(base).hostname));
  const browser = await puppeteer.launch({ executablePath, headless: true });
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(6000);
    const errors = [], writes = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.evaluateOnNewDocument(() => {
      localStorage.setItem('token', 'qa-address-no-server-access');
      Object.defineProperty(navigator, 'geolocation', { value: {
        getCurrentPosition: success => success({ coords: { latitude: 10.81, longitude: 106.76 } })
      } });
      localStorage.setItem('user', JSON.stringify({ id: 'qa-customer', fullName: 'Khách kiểm thử', role: 'CUSTOMER' }));
      localStorage.setItem('scanms_analytics_consent', 'denied');
      localStorage.setItem('scanms_privacy_consent', 'essential_only');
    });
    let missingPin = false;
    const areaQueries = [];
    await page.setRequestInterception(true);
    page.on('request', request => {
      const url = new URL(request.url());
      const respond = data => request.respond({ status: 200, contentType: 'application/json',
        headers: { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Credentials': 'true', 'Access-Control-Allow-Headers': request.headers()['access-control-request-headers'] || 'authorization,content-type', 'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS' }, body: JSON.stringify(data) });
      if (url.pathname === '/src/services/chat-socket.service.ts') return request.respond({ status: 200, contentType: 'application/javascript', body: 'const s={connected:false,active:false,on(){return this},off(){return this},emit(){},connect(){return this}};export const getChatSocket=()=>s;export const isChatSocketAuthenticated=()=>false;export const disconnectChatSocket=()=>{};' });
      if (url.hostname === 'nominatim.openstreetmap.org') {
        if (url.pathname.includes('reverse')) return respond({
          display_name: 'Khu phố Tân Lương, Phường Tân Khánh, Thành phố Hồ Chí Minh, Việt Nam',
          address: { country_code: 'vn', city: 'Thành phố Hồ Chí Minh' }
        });
        areaQueries.push(url.searchParams.get('q'));
        return respond([{ lat: '10.82', lon: '106.77', addresstype: 'suburb' }]);
      }
      if (url.hostname === 'provinces.open-api.vn') return respond([{ code: 79, name: 'Thành phố Hồ Chí Minh', districts: [{ code: 769, name: 'Thành phố Thủ Đức', wards: [{ code: 1, name: 'Phường Phước Long B' }] }] }]);
      if (url.pathname.startsWith('/api/') || url.port === '3000') {
        if (!['GET', 'OPTIONS'].includes(request.method())) writes.push(url.pathname);
        const user = { email: 'customer@example.com', phoneNumber: '0900000000', avatarUrl: '/assets/product-placeholder.svg', id: 'qa-customer', fullName: 'Khách kiểm thử', role: 'CUSTOMER' };
        let data = [];
        if (url.pathname === '/api/auth/me') data = user;
        if (url.pathname === '/api/customer/profile') data = { user, stats: {} };
        if (url.pathname === '/api/customer/orders') data = { orders: [], total: 0 };
        if (url.pathname === '/api/customer/cart') data = { items: [] };
        if (url.pathname === '/api/customer/addresses') data = [{ id: 'qa-address', fullName: 'Khách kiểm thử', phoneNumber: '0900000000', provinceCode: '79', provinceName: 'Thành phố Hồ Chí Minh', districtCode: '769', districtName: 'Thành phố Thủ Đức', wardCode: '1', wardName: 'Phường Phước Long B', detailAddress: 'Địa chỉ kiểm thử', latitude: missingPin ? null : 10.8231, longitude: missingPin ? null : 106.6297, isDefault: true }];
        if (url.pathname.includes('/notifications/unread')) data = { unreadCount: 0, categoryUnreadCounts: {} };
        if (url.pathname === '/api/notifications') data = { notifications: [], total: 0 };
        return respond({ success: true, data });
      }
      if (url.hostname.includes('tile.openstreetmap')) return request.respond({ status: 200, contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a3ioAAAAASUVORK5CYII=', 'base64') });
      if (url.origin !== origin && !['data:', 'blob:'].includes(url.protocol)) return request.abort();
      return request.continue();
    });
    for (const width of [1440, 390]) {
      await page.setViewport({ width, height: 1000 });
      const measurePanel = () => page.$eval('.account-actions', actions => {
        const panel = actions.closest('.account-panel').getBoundingClientRect();
        return [panel.width, panel.height, actions.querySelector('button').getBoundingClientRect().top - panel.top];
      });
      const sizes = [];
      await page.goto(`${origin}/customer/profile?sub=info`);
      await page.waitForSelector('#customer-profile-name');
      await page.waitForFunction(() => document.querySelector('#customer-profile-name').value.length > 0);
      assert.ok(await page.$('.customer-profile-form img'));
      const layout = await page.$eval('.customer-profile-form', form => {
        const name = form.querySelector('#customer-profile-name').getBoundingClientRect();
        const phone = form.querySelector('.customer-profile-readonly').getBoundingClientRect();
        return { height: name.height, phoneHeight: phone.height, aligned: Math.abs(name.top - phone.top) < 2 };
      });
      assert.equal(layout.height, 44);
      assert.equal(layout.phoneHeight, 44);
      if (width === 1440) assert.equal(layout.aligned, true);
      assert.equal(await page.$eval('.customer-profile-form button[type=submit]', el => el.disabled), true);
      const original = await page.$eval('#customer-profile-name', el => el.value);
      await page.type('#customer-profile-name', ' updated');
      assert.equal(await page.$eval('.customer-profile-form button[type=submit]', el => el.disabled), false);
      await page.evaluate(() => [...document.querySelectorAll('.customer-profile-form button')].find(button => button.textContent === 'Hủy thay đổi').click());
      assert.equal(await page.$eval('#customer-profile-name', el => el.value), original);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      if (width === 1440) sizes.push(await measurePanel());
      await page.screenshot({ path: join(tmpdir(), `scanms-customer-profile-${width}.png`) });
      await page.goto(`${origin}/customer/profile?sub=addresses`);
      await page.waitForSelector('.customer-address-card .account-map .leaflet-marker-icon');
      assert.equal(await page.$$eval('.account-address button', buttons => buttons.length), 1);
      assert.equal(await page.$eval('.account-book', el => el.scrollWidth <= el.clientWidth), true);
      assert.equal(await page.$eval('.customer-address-card', el => el.getBoundingClientRect().width > el.parentElement.getBoundingClientRect().width * .95), true);
      if (width === 1440) sizes.push(await measurePanel());
      await page.screenshot({ path: join(tmpdir(), `scanms-customer-addresses-${width}.png`) });
      await page.click('.account-address button');
      await page.waitForSelector('.delivery-fields button[aria-haspopup=listbox]');
      const editorSize = () => page.$eval('.delivery-editor', el => [el.offsetHeight, el.querySelector('.address-location-map').offsetHeight]);
      const originalSize = await editorSize();
      await page.click('.delivery-editor .address-location-locate');
      await page.waitForSelector('.address-location-map [data-device-location-suggestion]', {timeout:4000});
      assert.deepEqual(await editorSize(), originalSize);
      await page.screenshot({path:join(tmpdir(), `scanms-location-suggestion-${width}.png`)});
      await page.click('[data-device-location-suggestion] button:last-child');
      assert.deepEqual(await editorSize(), originalSize);
      const selectors = await page.$$('.delivery-fields button[aria-haspopup=listbox]');
      await selectors[1].click();
      await page.waitForSelector('.delivery-body [role=listbox]', {visible:true,timeout:3500});
      assert.ok(await page.$eval('.delivery-body [role=listbox]', el => {
        const bounds = el.closest('.delivery-body').getBoundingClientRect();
        const menu = el.getBoundingClientRect();
        return menu.height > 0 && menu.top >= bounds.top && menu.bottom <= bounds.bottom;
      }));
      await page.keyboard.press('Escape');
      await page.goto(`${origin}/customer/profile?sub=security`);
      await page.waitForSelector('#customer-security-current');
      assert.match(await page.$eval('.account-password aside', el => el.innerText), /Xác thực qua email/);
      assert.equal(await page.$eval('.account-top h1', el => el.textContent), 'Bảo mật & Mật khẩu');
      assert.equal(await page.$$eval('.account-password input[type=password]', inputs => inputs.length), 3);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      if (width === 1440) sizes.push(await measurePanel());
      await page.screenshot({ path: join(tmpdir(), `scanms-customer-security-${width}.png`) });
      if (width === 1440) assert.deepEqual(sizes, [sizes[0], sizes[0], sizes[0]]);
      await page.type('#customer-security-current', 'example');
      await page.click('.account-password .account-entry button');
      assert.equal(await page.$eval('#customer-security-current', el => el.type), 'text');
      await page.$eval('.account-password .account-actions', el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
      await page.click('.account-password .account-actions button[type=button]');

      assert.deepEqual(await page.$eval('#customer-security-current', el => [el.type, el.value]), ['password', '']);
    }
    assert.deepEqual(areaQueries, []);
    missingPin = true;
    await page.goto(`${origin}/customer/profile?sub=addresses`);
    await page.waitForSelector('.account-map .leaflet-container');
    assert.deepEqual(areaQueries, ['Phường Phước Long B, Thành phố Thủ Đức, Thành phố Hồ Chí Minh']);
    assert.equal(await page.$('.account-map .leaflet-marker-icon'), null);
    assert.match(await page.$eval('.account-map button', el => el.innerText), /ước tính/);
    await page.click('.account-map button');
    await page.waitForSelector('#customer-address-modal-title');
    assert.deepEqual(writes, []);
    assert.deepEqual(errors.filter(error => error !== 'WebSocket closed without opened.'), []);
  } finally { await browser.close(); }
});
