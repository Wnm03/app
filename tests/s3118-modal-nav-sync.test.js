// S3118 — modal Holding (dan modal mana pun) tidak boleh melempar user ke Beranda setelah showPage() terprogram.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.resolve(__dirname, '..');
const src = fs.readFileSync(path.join(ROOT, 'modules/shared/modal-navigasi.js'), 'utf8');
const bundleB = fs.readFileSync(path.join(ROOT, 'app-bundle-b.min.js'), 'utf8');

test('S3118: _mainAppNavSync ada, tanpa push, hanya replaceState untuk halaman utama', () => {
  const m = src.match(/function _mainAppNavSync\(name\)\{[\s\S]*?\n\}\n/);
  assert.ok(m, '_mainAppNavSync tidak ditemukan');
  assert.match(m[0], /_MAIN_APP_NAV_PAGES\.has\(target\)/);
  assert.match(m[0], /history\.replaceState\(/);
  assert.doesNotMatch(m[0], /pushState/);
  assert.match(m[0], /st\.__mainAppNav===target\)return/);
});

test('S3118: showPage menyelaraskan state hanya untuk panggilan terprogram (tanpa el, bukan fromHistory)', () => {
  assert.match(src, /_mainAppNavPush\(name\);\s*\}\s*else if\(!_mainAppNavPopInProgress&&!\(opts&&opts\.fromHistory\)\)\{\s*_mainAppNavSync\(name\);\s*\}/);
});

test('S3118: kontrak lama utuh (push hanya saat ada el; popstate tetap memakai fromHistory)', () => {
  assert.match(src, /if\(!_mainAppNavPopInProgress&&!\(opts&&opts\.fromHistory\)&&el\)\{\s*_mainAppNavPush\(name\);\s*\}/);
  assert.match(src, /showPage\(target,null,\{fromHistory:true\}\)/);
});

test('S3118: Bundle-B membawa perbaikan yang sama', () => {
  assert.match(bundleB, /function _mainAppNavSync\(/);
  assert.match(bundleB, /_mainAppNavSync\(name\)|_mainAppNavSync\(\w+\)/);
});
