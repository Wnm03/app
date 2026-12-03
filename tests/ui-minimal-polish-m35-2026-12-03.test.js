'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
test('M35: list-clamp.js terpasang di index, app_production, dan sw.js', () => {
  assert.ok(read('index.html').includes('modules/shared/list-clamp.js?v=' + (read('index.html').match(/list-clamp\.js\?v=(\d+)/) || [])[1]));
  assert.ok(read('app_production.html').includes('modules/shared/list-clamp.js?v=' + (read('index.html').match(/list-clamp\.js\?v=(\d+)/) || [])[1]));
  assert.ok(read('sw.js').includes("'./modules/shared/list-clamp.js'"));
});
test('M35: CSS menyembunyikan item dan target hanya daftar panjang Etalase/Servis', () => {
  assert.match(read('modern-ui-layer.css'), /\[data-lc-hidden\] \{ display: none !important; \}/);
  const js = read('modules/shared/list-clamp.js');
  for (const id of ['productList', 'stockRekoWidgetList', 'priceRekoWidgetList', 'sparepartCatList', 'stockList']) assert.ok(js.includes(id + ':'), id);
  assert.ok(!js.includes('innerHTML'), 'tidak boleh menulis innerHTML');
});
test('M35: perilaku di DOM tiruan - sembunyikan setelah N, tombol, buka/ringkas', () => {
  const kids = []; let btn = null;
  const el = { id: 'productList', parentNode: null, children: kids, attrs: {}, nextElementSibling: null,
    getAttribute(k) { return this.attrs[k] === undefined ? null : this.attrs[k]; }, setAttribute(k, v) { this.attrs[k] = v; }, removeAttribute(k) { delete this.attrs[k]; } };
  el.parentNode = { insertBefore(n) { btn = n; el.nextElementSibling = n; n.parentNode = el.parentNode; }, removeChild() { btn = null; el.nextElementSibling = null; } };
  for (let i = 0; i < 20; i++) { const a = {}; kids.push({ classList: { contains: () => false }, hasAttribute: (k) => k in a, setAttribute: (k) => { a[k] = ''; }, removeAttribute: (k) => { delete a[k]; }, _a: a }); }
  const doc = { body: {}, getElementById: (id) => (id === 'productList' ? el : null), createElement: () => ({ classList: { contains: (c) => c === 'lc-more' }, attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return this.attrs[k]; }, addEventListener() {} }), addEventListener() {} };
  const win = { requestAnimationFrame: (f) => f() };
  global.window = win; global.document = doc; global.MutationObserver = function () { this.observe = () => {}; };
  delete require.cache[require.resolve('../modules/shared/list-clamp.js')];
  require('../modules/shared/list-clamp.js');
  assert.ok(win.ListClamp);
  win.ListClamp.apply();
  assert.strictEqual(kids.filter((k) => 'data-lc-hidden' in k._a).length, 8);
  assert.ok(btn && btn.textContent.includes('(20)'));
  win.ListClamp.expand('productList');
  assert.strictEqual(kids.filter((k) => 'data-lc-hidden' in k._a).length, 0);
  win.ListClamp.collapse('productList');
  assert.strictEqual(kids.filter((k) => 'data-lc-hidden' in k._a).length, 8);
  delete global.window; delete global.document; delete global.MutationObserver;
});
