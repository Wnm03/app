'use strict';
// S3359 — (1) auto-scroll ~25px saat app dibuka; (2) judul kartu Widget terdorong ke tengah.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const read = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

function loadFn(rect, scrollCalls){
  const src = read('modules/shared/modal-navigasi.js');
  const start = src.indexOf('function scrollTabBarIntoView(el){');
  const end = src.indexOf('function _cancelDialogQueue');
  const code = src.slice(start, end) + '\nreturn scrollTabBarIntoView;';
  const sandboxWin = { innerHeight: 800 };
  const fn = new Function('window', 'requestAnimationFrame', 'setTimeout', code)(sandboxWin, (f) => f(), () => 0);
  const bar = { scrollWidth: 900, clientWidth: 300, scrollLeft: 0 };
  const el = {
    parentElement: bar, offsetLeft: 400, offsetWidth: 80,
    getBoundingClientRect: () => rect,
    scrollIntoView: () => { scrollCalls.push('page'); },
    classList: { add() {}, remove() {} }, offsetWidth_: 0,
  };
  return { fn, el, bar };
}

test('S3359-1: tab terpotong sebagian di bawah/atas-dekat TIDAK menggulung halaman (hanya bar tab ke samping)', () => {
  const calls = [];
  const { fn, el, bar } = loadFn({ top: 20, bottom: 780 }, calls);
  fn(el);
  assert.strictEqual(calls.length, 0);
  assert.ok(bar.scrollLeft > 0);
});

test('S3359-1b: tab di luar layar sebelah atas (top<0) tetap digulung ke tampilan', () => {
  const calls = [];
  const { fn, el } = loadFn({ top: -40, bottom: -10 }, calls);
  fn(el);
  assert.deepStrictEqual(calls, ['page']);
});

test('S3359-2: judul kartu ber-ikon dirata-kiri dan grup tombol didorong ke kanan', () => {
  const css = read('modern-ui-layer.css');
  assert.match(css, /\.card-title:has\(> svg\.ico:first-child ~ \*\)\{justify-content:flex-start\}/);
  assert.match(css, /\.card-title > svg\.ico:first-child ~ \*:last-child\{margin-left:auto;flex-shrink:0\}/);
});
