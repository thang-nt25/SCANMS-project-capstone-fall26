import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const source = readFileSync(new URL('../src/utils/public-url.ts', import.meta.url), 'utf8')
  .replace('import.meta.env.VITE_PUBLIC_APP_URL', 'undefined')
  .replaceAll('import.meta.env.DEV', 'false');
const module = { exports: {} };
vm.runInNewContext(ts.transpileModule(source, { compilerOptions: {
  module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
} }).outputText, { module, exports: module.exports, URL });
const { publicOrigin, publicWebsiteUrl, publicShareUrl } = module.exports;
test('missing, invalid and local configuration use the purchased public domain', () => {
  for (const value of [undefined, '', 'invalid', 'http://localhost:5173', 'http://127.0.0.1:3000', 'http://[::1]:5173', 'javascript:alert(1)'])
    assert.equal(publicOrigin(value), 'https://scanms.io.vn');
  assert.equal(publicOrigin('https://www.scanms.io.vn/'), 'https://www.scanms.io.vn');
});
test('historical local links retain tracking query and hash on the public domain', () => {
  assert.equal(publicShareUrl('http://localhost:5173/r/abc?via=qr&utm_source=tiktok#details'), 'https://scanms.io.vn/r/abc?via=qr&utm_source=tiktok#details');
  assert.equal(publicWebsiteUrl('/shop/sora'), 'https://scanms.io.vn/shop/sora');
});
test('third party destinations stay unchanged', () => {
  assert.equal(publicShareUrl('https://www.youtube.com/watch?v=abc'), 'https://www.youtube.com/watch?v=abc');
});

test('local referral preview is unavailable in production', () => {
  assert.equal(module.exports.localReferralPreview('abc'), undefined);
});

test('development referral preview only targets the current loopback web origin', () => {
  const devSource = source.replace('if (!false ||', 'if (!true ||');
  const fixture = { exports: {} };
  const location = { hostname: 'localhost', origin: 'http://localhost:5173' };
  vm.runInNewContext(ts.transpileModule(devSource, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
  } }).outputText, { module: fixture, exports: fixture.exports, URL, window: { location } });
  assert.equal(fixture.exports.localReferralPreview('a/b'), 'http://localhost:5173/r/a%2Fb?via=qr&preview=local');
  location.hostname = 'scanms.io.vn';
  location.origin = 'https://scanms.io.vn';
  assert.equal(fixture.exports.localReferralPreview('abc'), undefined);
});
