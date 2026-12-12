'use strict';
// S3276 — pengunci source-contract: onboarding menanyakan uang tunai awal supaya pengeluaran pertama tidak membuat saldo minus tanpa peringatan.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const ob = fs.readFileSync(path.join(root, 'modules/shared/onboarding.js'), 'utf8');
test('S3276: ada input ob_saldo opsional (placeholder, bukan value)', () => {
  assert.match(html, /id="ob_saldo"[^>]*placeholder="mis\. 200000 \(boleh kosong\)"(?![^>]*value=)/);
  assert.match(html, /for="ob_saldo"/);
});
test('S3276: finishOnboard menulis baseBalance dan balance akun Cash', () => {
  assert.match(ob, /ob_saldo/);
  assert.match(ob, /cash\.baseBalance=saldoAwal;cash\.balance=saldoAwal;/);
  assert.match(ob, /Math\.max\(0,parseInt\(/);
});
test('S3276: saldo kosong/0 tidak menyentuh akun (guard saldoAwal>0)', () => {
  assert.match(ob, /if\(saldoAwal>0\)/);
});
