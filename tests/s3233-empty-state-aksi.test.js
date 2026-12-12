'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('S3233: empty state piutang, utang, transaksi, tagihan punya tombol aksi', () => {
  const pu = read('modules/finance/piutang-utang.js');
  assert.match(pu, /Belum ada piutang tercatat<\/div><button class="btn btn-ghost btn-sm empty-cta" type="button" data-action="openPiutangModal">/);
  assert.match(pu, /Belum ada utang tercatat<\/div><button class="btn btn-ghost btn-sm empty-cta" type="button" data-action="openDebtModal">/);
  const rb = read('modules/shared/modules-render-b.js');
  assert.match(rb, /\$\{hasFilter\?'':`<button class="btn btn-ghost btn-sm empty-cta" type="button" data-action="openTxModal" data-args='\["expense"\]'>Catat transaksi<\/button>`\}/);
  const mr = read('modules/shared/modules-render.js');
  assert.match(mr, /\$\{\(isFiltering\|\|navBrowsing\)\?'':'<button class="btn btn-ghost btn-sm empty-cta" type="button" data-action="openBillModal">Tambah tagihan<\/button>'\}/);
});

test('S3233: tombol aksi hanya saat data memang kosong (bukan saat difilter)', () => {
  const rb = read('modules/shared/modules-render-b.js');
  assert.ok(rb.includes("hasFilter?'Tidak ada transaksi yang cocok dengan filter'"));
  assert.match(read('modern-ui-layer.css'), /\.empty-cta \{ margin-top: 12px; \}/);
});
