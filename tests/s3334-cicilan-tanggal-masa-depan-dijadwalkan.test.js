'use strict';
// S3334: cicilan tenor>=2 dengan tanggal cicilan ke-1 di masa depan dijadwalkan (tanpa transaksi langsung).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const rd = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const tb = rd('modules/finance/transaksi-b.js');
const tr = rd('modules/finance/transaksi.js');

test('S3334: cabang jadwal dipakai untuk tenor 1 ATAU tenor>=2 bertanggal masa depan', () => {
  assert.match(tb, /const _cicilanFuture=tenor>=2&&!!date&&typeof todayStr==='function'&&date>todayStr\(\);/);
  assert.match(tb, /if\(tenor===1\|\|_cicilanFuture\)\{/);
  const i = tb.indexOf('if(tenor===1||_cicilanFuture){');
  const j = tb.indexOf("const sisaTenor=tenor-1;", i);
  const blk = tb.slice(i, j);
  assert.match(blk, /sisaTenor:tenor,/, 'sisaTenor penuh -> dikenali sbg belum pernah dibayar (sisaTenor===tenor)');
  assert.match(blk, /nextDue:due,/);
  assert.equal(/FinanceTxSOT\.create\(/.test(blk), false, 'tidak ada transaksi langsung di cabang jadwal');
  assert.match(blk, /\breturn;\s*\}/);
});

test('S3334: pembayaran langsung tenor>=2 (tanggal hari ini/lampau) tidak berubah', () => {
  const j = tb.indexOf("const sisaTenor=tenor-1;");
  assert.ok(j > 0);
  assert.match(tb.slice(j, j + 2500), /FinanceTxSOT\.create\(_cicilanNewTx\)/);
});

test('S3334: pratinjau menjelaskan jadwal untuk tanggal masa depan', () => {
  assert.match(tr, /Tanggal di masa depan: cicilan ke-1 dijadwalkan jatuh tempo/);
});

test('S3334: tagihan-kalender mengenali sisaTenor===tenor sebagai belum pernah dibayar', () => {
  assert.match(rd('modules/finance/tagihan-kalender.js'), /b\.sisaTenor===b\.tenor/);
});
