'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const EMO = /[\u{1F300}-\u{1FAFF}☀-➿⭐✅❌]/u;

test('S3227: judul kartu/label stat/menu Lainnya tidak lagi berawalan emoji', () => {
  const html = read('index.html');
  const re = /class="[^"]*\b(?:card-title|stat-label|keu-more-ico|keu-fab-action-icon)\b[^"]*"[^>]*>\s*(\S)/gu;
  let m, bad = [];
  while ((m = re.exec(html))) if (EMO.test(m[1])) bad.push(m[0].slice(0, 80));
  assert.deepEqual(bad, []);
});

test('S3227: setiap <use href="#i-..."> punya <symbol> di sprite', () => {
  const html = read('index.html');
  const ids = new Set([...html.matchAll(/<symbol id="(i-[a-z-]+)"/g)].map((m) => m[1]));
  const used = [...html.matchAll(/<use href="#(i-[a-z-]+)"/g)].map((m) => m[1]);
  assert.ok(used.length > 80);
  assert.deepEqual([...new Set(used)].filter((u) => !ids.has(u)), []);
  const hub = read('modules/dashboard-hub/dashboard-hub-overview.js');
  for (const m of hub.matchAll(/_dhoIco\('([a-z-]+)'\)/g)) assert.ok(ids.has('i-' + m[1]), m[1]);
});

test('S3227: dashboard hub tanpa emoji dekoratif', () => {
  const hub = read('modules/dashboard-hub/dashboard-hub-overview.js');
  const meta = hub.slice(hub.indexOf('const DOMAIN_META') >= 0 ? hub.indexOf('const DOMAIN_META') : 0, 3000);
  assert.ok(!EMO.test(meta.split('\n').filter((l) => /icon:/.test(l)).join('\n')));
  assert.ok(!/Halo, ' \+ nama \+ ' /.test(read('modules/dashboard-hub/dashboard-hub.js')));
});

test('S3228-S3229: CSS tanpa kapital pada label, hero datar, FAB datar', () => {
  const css = read('modern-ui-layer.css');
  assert.match(css, /\.qs-section-title[^{]*\{ text-transform: none; letter-spacing: 0; \}/);
  assert.match(css, /\.dashhub-hero-balance-val \{ background: none;/);
  assert.match(css, /\.nav-fab-icon \{ background: var\(--accent\);/);
  assert.doesNotMatch(css.slice(css.indexOf('#txListYearNav .month-nav-label')), /!important[\s\S]{0,0}S3227/);
});

test('S3227: aksi cepat Dashboard Hub memakai ikon garis', () => {
  const html = read('index.html');
  const blk = html.slice(html.indexOf('id="dashHubQuickActions"'), html.indexOf('id="dashHubQuickActions"') + 2600);
  const icons = [...blk.matchAll(/<span class="dashhub-qa-icon">([\s\S]*?)<\/span>/g)].map((m) => m[1]);
  assert.ok(icons.length >= 4);
  for (const i of icons) assert.ok(/<svg class="ico"/.test(i) && !EMO.test(i), i);
});

test('S3230: empty-state/chip/tombol pengaturan di index.html tanpa emoji awalan', () => {
  const html = read('index.html');
  const re = /class="[^"]*\b(?:empty-icon|chip-btn|card-setting-btn)\b[^"]*"[^>]*>\s*(\S)/gu;
  let m; const bad = [];
  while ((m = re.exec(html))) if (EMO.test(m[1])) bad.push(m[0].slice(0, 60));
  assert.deepEqual(bad, []);
  assert.match(read('modern-ui-layer.css'), /\.empty-icon > svg\.ico \{ width: 28px;/);
});

test('S3231: kartu aksi domain memakai ikon garis; label statistik tanpa kapital', () => {
  const html = read('index.html');
  const re = /<button class="pwa-action-card[^"]*"[^>]*><span>([\s\S]*?)<\/span><b>/g;
  let m, n = 0;
  while ((m = re.exec(html))) { n++; assert.ok(!EMO.test(m[1]), m[1]); }
  assert.ok(n >= 6);
  assert.match(read('modern-ui-layer.css'), /\.shop-lbl[^{]*\{ text-transform: none; letter-spacing: 0; \}/);
});
