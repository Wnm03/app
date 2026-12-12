'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const rd = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('S3218: ukuran data Pengaturan dihitung saat idle, bukan memblokir buka halaman', () => {
  const s = rd('modules/shared/modules-render-b.js');
  assert.match(s, /requestIdleCallback\(renderStorageUsage/);
  assert.match(s, /requestIdleCallback\(_fsApply/);
  assert.doesNotMatch(s, /\nrenderStorageUsage\(\);\nupdateDebugConsoleBtn\(\);/);
});

test('S3218: tren BBM memakai Intl.DateTimeFormat yang di-cache', () => {
  const s = rd('car-notes.js');
  assert.match(s, /BBM\._fMon\|\|\(BBM\._fMon=new Intl\.DateTimeFormat/);
  const seg = s.slice(s.indexOf('renderTrend(logs){'), s.indexOf('renderList(){'));
  assert.doesNotMatch(seg, /toLocaleDateString/);
});

test('S3218: initChat mengisi bubble konteks berat via placeholder saat idle', () => {
  const s = rd('ai-chat.js');
  assert.match(s, /id="chatInitExtra"/);
  assert.match(s, /requestIdleCallback\(_fillExtra/);
  const init = s.slice(s.indexOf('function initChat()'), s.indexOf('function chatInputEnterSend'));
  assert.ok(init.indexOf('_fillExtra') < init.indexOf("innerHTML=html"), 'closure dibuat sebelum render awal');
});
