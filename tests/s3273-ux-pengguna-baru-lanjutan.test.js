'use strict';
// S3273 — lanjutan audit pengguna baru: label bulan, checklist akun, isian onboarding.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const read = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

test("S3273-1: renderPageContent keuangan merender tab default 'ringkasan' (label bulan tidak kosong)", () => {
  assert.match(read('modules/shared/modules-render.js'), /if\(tab==='kelola'\|\|tab==='ringkasan'\)/);
});
test('S3273-2: checklist "Tambah akun" tidak tercoret hanya karena akun bawaan', () => {
  const s = read('modules/dashboard-hub/dashboard-hub-overview.js');
  assert.match(s, /const hasAcc = [^\n]*acc_cash[^\n]*acc_seabank[^\n]*Number\(a\.balance\) !== 0/);
});
test('S3273-3: onboarding memakai placeholder (bukan nilai terisi) untuk gaji & kiriman; fallback tetap ada', () => {
  for (const f of ['index.html', 'app_production.html']) {
    const h = read(f);
    assert.match(h, /id="ob_gaji"[^>]*placeholder="mis\. 65000"(?![^>]*value=)/);
    assert.match(h, /id="ob_kirim"[^>]*placeholder="mis\. 500000"(?![^>]*value=)/);
  }
  const ob = read('modules/shared/onboarding.js');
  assert.match(ob, /parseInt\(document\.getElementById\('ob_gaji'\)\.value\)\|\|65000/);
  assert.match(ob, /if\(!gaji&&!kirim\)/);
});
