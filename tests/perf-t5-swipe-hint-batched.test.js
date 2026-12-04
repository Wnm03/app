'use strict';
// S3085 PERF T5 (bagian aman): sapuan swipe-hint memisahkan fase baca & tulis layout.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const src = fs.readFileSync(path.join(__dirname, '..', 'modules/shared/pwa-ux-performance.js'), 'utf8');
const start = src.indexOf('const all=function(){raf=0;');
const end = src.indexOf('const sched=', start);
const allSrc = src.slice(start, end);

test('all(): tidak lagi forEach(upd) (baca/tulis bergantian)', () => {
  assert.ok(start > 0 && end > start);
  assert.doesNotMatch(allSrc, /forEach\(upd\)/);
});

test('all(): semua pembacaan layout terjadi sebelum toggle class pertama', () => {
  assert.ok(allSrc.indexOf('scrollWidth') < allSrc.indexOf('classList.toggle'));
  assert.ok(allSrc.indexOf('scrollLeft') < allSrc.indexOf('classList.toggle'));
});

test('all(): perilaku identik dgn upd() pada elemen tiruan (hasil toggle sama, urutan baca-semua-dulu)', () => {
  const log = [];
  const mk = (name, sw, cw, sl) => {
    const cls = new Set();
    return { name, classList: { toggle(c, on) { log.push('W:' + name); on ? cls.add(c) : cls.delete(c); } }, cls,
      get scrollWidth() { log.push('R:' + name); return sw; }, get clientWidth() { return cw; }, get scrollLeft() { return sl; } };
  };
  const els = [mk('a', 500, 300, 0), mk('b', 500, 300, 200), mk('c', 300, 300, 0), mk('d', 600, 300, 150)];
  const SEL = 'x';
  const document = { querySelectorAll: () => els };
  const upd = (el) => { const max = el.scrollWidth - el.clientWidth, x = Math.abs(el.scrollLeft), more = max > 2; el.classList.toggle('sw-hint-r', more && x < max - 2); el.classList.toggle('sw-hint-l', more && x > 2); };
  // jalankan versi baru
  let raf = 1;
  new Function('document', 'SEL', 'raf', allSrc.replace('const all=', 'return ').replace(/;\s*$/, ''))(document, SEL, raf)();
  const got = els.map((e) => [...e.cls].sort().join(','));
  const newLog = log.slice();
  // bandingkan dgn upd() lama pada elemen baru
  log.length = 0;
  const els2 = [mk('a', 500, 300, 0), mk('b', 500, 300, 200), mk('c', 300, 300, 0), mk('d', 600, 300, 150)];
  els2.forEach(upd);
  assert.deepEqual(got, els2.map((e) => [...e.cls].sort().join(',')));
  assert.deepEqual(got, ['sw-hint-r', 'sw-hint-l', '', 'sw-hint-l,sw-hint-r']);
  // versi baru: semua R: sebelum W: pertama
  assert.ok(newLog.lastIndexOf('R:d') < newLog.indexOf('W:a'));
});
