'use strict';
// S3360 — petunjuk satu baris saat akun form Dana Titipan pindah otomatis mengikuti pemilik (aturan S2893).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'modules/finance/titipan-expense-ui.js'), 'utf8');

test('S3360-1: _syncAccountToOwner menampilkan petunjuk hanya bila akun benar-benar berpindah', () => {
  const fn = src.slice(src.indexOf('_syncAccountToOwner() {'), src.indexOf('_showAccAutoHint(accEl) {'));
  assert.match(fn, /const before = accEl\.value;/);
  assert.match(fn, /_showAccAutoHint\(acc != null && String\(acc\) !== String\(before\) \? accEl : null\)/);
});

test('S3360-2: petunjuk disembunyikan saat pengguna memilih akun sendiri dan saat modal dibuka', () => {
  assert.match(src, /onAccountPick\(\) \{ this\._accTouched = true; this\._showAccAutoHint\(null\);/);
  assert.match(src, /this\._accTouched = false; this\._showAccAutoHint\(null\);/);
});

test('S3360-3: _showAccAutoHint mengisi elemen status di template dan aman bila DOM tak lengkap', () => {
  const start = src.indexOf('_showAccAutoHint(accEl) {');
  const end = src.indexOf('  // S2893 \u2014 onAccountPick()');
  const code = '(function(){const o={' + src.slice(start, end).replace(/},\s*$/, '}') + '};return o._showAccAutoHint;})()';
  const hint = { style: { display: 'none' }, textContent: '' };
  const accEl = { options: [{ text: 'Akun Budi' }], selectedIndex: 0 };
  const doc = { getElementById: (id) => (id === 'titipanExpenseAccAutoHint' ? hint : null) };
  const fn = new Function('document', 'return ' + code)(doc);
  fn(accEl);
  assert.match(hint.textContent, /Akun Budi/);
  assert.strictEqual(hint.style.display, '');
  fn(null);
  assert.strictEqual(hint.style.display, 'none');
  assert.doesNotThrow(() => new Function('document', 'return ' + code)({ getElementById: () => null })(accEl));
});

test('S3360-4: template modal memuat elemen petunjuk (gap-check)', () => {
  const m = fs.readFileSync(path.join(__dirname, '..', 'modules/shared/modals.js'), 'utf8');
  assert.match(m, /id=\\"titipanExpenseAccAutoHint\\"/);
});
