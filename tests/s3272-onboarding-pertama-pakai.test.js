'use strict';
// S3272 — 4 perbaikan momen pertama pakai (audit browser pengguna baru, build 3271).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const read = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

test('S3272-1: dialog kustom berada di atas layar onboarding & PIN, dan dipindah ke <body> bila induknya tersembunyi', () => {
  const css = read('styles.css');
  assert.match(css, /#infoModalOverlay[^{]*#pinPromptModalOverlay\{z-index:960 !important;\}/);
  const z = (n) => Number(new RegExp('--z-' + n + ':(\\d+)').exec(css)[1]);
  assert.ok(960 > z('onboard') && 960 > z('security') && 960 < z('toast') && 960 < z('scanner'));
  const nav = read('modules/shared/modal-navigasi.js');
  const fn = nav.slice(nav.indexOf('function _openDialogOverlay(el){'), nav.indexOf("el.classList.add('open');", nav.indexOf('function _openDialogOverlay(el){')));
  assert.match(fn, /document\.body\.appendChild\(el\)/);
});

test('S3272-2: finishOnboard mereset scroll & nav; scrollTabBarIntoView tidak menggulung halaman bila tab di luar layar vertikal', () => {
  const ob = read('modules/shared/onboarding.js');
  assert.match(ob, /showMain\(\);[\s\S]{0,400}scrollRoot[\s\S]{0,120}scrollTop=0[\s\S]{0,120}nav-hidden/);
  const nav = read('modules/shared/modal-navigasi.js');
  const fn = nav.slice(nav.indexOf('function scrollTabBarIntoView(el){'), nav.indexOf('function _cancelDialogQueue'));
  assert.match(fn, /_vertOff/);
  assert.match(fn, /if\(_vertOff\)\{[\s\S]*scrollLeft[\s\S]*\}else\{[\s\S]*scrollIntoView/);
});

test('S3272-3: auto-backup dilewati untuk profil tanpa data', () => {
  const br = read('modules/shared/backup-restore.js');
  assert.match(br, /function _hasBackupWorthyData\(\)/);
  assert.match(br, /function _autoBackupIfOverdue\(\)\{\nif\(_autoBackupTriggered\|\|!_hasBackupWorthyData\(\)\)return;/);
});

test('S3272-4: refreshAfterMutation mengenali Beranda (page-dashboard-hub) dan hanya halaman .active yang dianggap terlihat', () => {
  const h = read('modules/shared/features-helpers-global-security.js');
  const fn = h.slice(h.indexOf('function refreshAfterMutation(opts)'), h.indexOf('function save(opts)'));
  assert.match(fn, /contains\('page'\)&&!el\.classList\.contains\('active'\)/);
  assert.match(fn, /isVisible\('page-dashboard-hub'\)/);
  assert.ok(!/isVisible\('page-dashboard'\)\)\{/.test(fn));
});
