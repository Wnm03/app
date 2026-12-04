'use strict';
// S3084 PERF T2 (bagian murah): preload bundle + smoke-test.js hanya mode dev.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const html = read('index.html');

test('index.html: preload bundle A dgn URL identik dgn yang ditulis bundle-load-guard; bundle B tidak di-preload', () => {
  const pre = html.match(/<link rel="preload" as="script" href="(app-bundle-a\.min\.js\?v=\d+)">/);
  const guard = html.match(/data-guard-src="(app-bundle-a\.min\.js\?v=\d+)"/);
  assert.ok(pre && guard);
  assert.equal(pre[1], guard[1]);
  assert.doesNotMatch(html, /rel="preload"[^>]+app-bundle-b\.min\.js/);
});

test('index.html: preload berada sebelum stylesheet dan sebelum guard bundle A', () => {
  const iPre = html.indexOf('rel="preload" as="script"');
  assert.ok(iPre > 0);
  assert.ok(iPre < html.indexOf('<link rel="stylesheet"'));
  assert.ok(iPre < html.indexOf('data-guard-id="appBundleAScript"'));
});

test('index.html: smoke-test.js tidak lagi dimuat statis', () => {
  assert.ok(!/<script[^>]+smoke-test\.js/.test(html));
});

test('boot-early.js: smoke-test hanya dimuat di mode dev, kondisi sama dgn isDevMode() smoke-test.js', () => {
  const boot = read('modules/shared/boot-early.js');
  const smoke = read('modules/shared/smoke-test.js');
  assert.match(boot, /modules\/shared\/smoke-test\.js/);
  for (const cond of ["get('dev')==='1'", "localStorage.getItem('kw_dev')==='1'", "location.protocol==='file:'", "location.hostname==='localhost'", "location.hostname==='127.0.0.1'"]) {
    assert.ok(boot.includes(cond), 'boot-early memuat kondisi dev: ' + cond);
  }
  for (const cond of ["get('dev') === '1'", "getItem('kw_dev') === '1'", "location.protocol === 'file:'", "location.hostname === 'localhost'", "location.hostname === '127.0.0.1'"]) {
    assert.ok(smoke.includes(cond), 'smoke-test.js masih memuat kondisi dev: ' + cond);
  }
});

test('boot-early.js: loader smoke-test tidak jalan saat bukan dev (perilaku)', () => {
  const boot = read('modules/shared/boot-early.js');
  const block = boot.slice(boot.indexOf('// S3084 PERF'));
  // S3088: mode dev kini memuat smoke-test.js DAN perf-marks.js (urutan tidak dijamin); produksi tetap tidak memuat apa pun.
  const DEV_LOAD = ['modules/shared/perf-marks.js?v=3084', 'modules/shared/smoke-test.js?v=3084'];
  const run = (loc, ls) => {
    const calls = [];
    const fn = new Function('location', 'localStorage', 'URLSearchParams', 'document', '_loadScriptOnce', block);
    fn(loc, { getItem: (k) => ls[k] || null }, URLSearchParams,
      { currentScript: { src: 'http://x/modules/shared/boot-early.js?v=3084' }, addEventListener: (e, cb) => { if (e === 'DOMContentLoaded') cb(); } },
      (src) => { calls.push(src); return Promise.resolve(); });
    return calls.sort();
  };
  assert.deepEqual(run({ search: '', protocol: 'https:', hostname: 'app.example.com' }, {}), []);
  assert.deepEqual(run({ search: '?dev=1', protocol: 'https:', hostname: 'app.example.com' }, {}), DEV_LOAD);
  assert.deepEqual(run({ search: '', protocol: 'https:', hostname: 'app.example.com' }, { kw_dev: '1' }), DEV_LOAD);
  assert.deepEqual(run({ search: '', protocol: 'http:', hostname: 'localhost' }, {}), DEV_LOAD);
});

test('sw.js: smoke-test.js tidak diprecache', () => {
  assert.ok(!read('sw.js').includes('smoke-test.js'));
});
