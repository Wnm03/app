'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('sw.js: precache JS/CSS memakai ?v=build, HTML/ikon tidak', () => {
  const sw = read('sw.js');
  const m = sw.match(/\nPRECACHE_URLS\.forEach\(.+;\n/);
  assert.ok(m, 'baris pemberian versi precache hilang');
  const list = ['./a.js', './app.css', './index.html', './i.png'];
  new Function('PRECACHE_URLS', 'BUILD_VERSION', m[0])(list, '7');
  assert.deepStrictEqual(list, ['./a.js?v=7', './app.css?v=7', './index.html', './i.png']);
});

const mengamati = (src) => /new MutationObserver\([\s\S]*subtree\s*:\s*true/.test(src);
test('format-tema: tanpa observer subtree (pemicu CPU terus-menerus)', () => {
  assert.strictEqual(mengamati(read('modules/shared/format-tema.js')), false);
});
test('kontrol negatif: observer subtree terdeteksi', () => {
  assert.strictEqual(mengamati('new MutationObserver(f).observe(document.body,{subtree:true})'), true);
});
