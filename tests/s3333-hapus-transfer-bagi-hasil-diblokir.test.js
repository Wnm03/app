'use strict';
// T2-10: hapus transfer bagi hasil proyek Renovasi diblokir dari layar Transaksi.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const src = fs.readFileSync(path.join(__dirname, '..', 'modules/finance/tx-list-cashflow.js'), 'utf8');

test('T2-10: delTx memblokir transfer yang transferPairId-nya ada di pencairanFinal.rows', () => {
  const i = src.indexOf('S3333 (T2-10, sebelum dialog konfirmasi)');
  assert.ok(i > 0, 'penanda blokir ada');
  const blk = src.slice(i, i + 1100);
  assert.match(blk, /pencairanFinal\.rows/);
  assert.match(blk, /transferPairId/);
  assert.match(blk, /return;\}\}/);
  // blokir harus berada SEBELUM dialog konfirmasi hapus, cascade atomic & penghapusan pasangan
  assert.ok(i < src.indexOf("askConfirm('Hapus transaksi ini?')"));
  assert.ok(i < src.indexOf('let pairedTx=null;'));
  assert.ok(i < src.indexOf('FinanceCrossEntityAtomic.begin'));
});

test('T2-10: logika blokir (dijalankan) hanya menolak transfer bagi hasil', () => {
  const m = src.match(/if\(_t10&&\(_t10\.type==='transfer_out'[^\n]*_bhp[^\n]*\n/);
  assert.ok(m);
  function run(D, t) {
    let toasted = null, returned = false;
    const toast = (msg) => { toasted = msg; };
    const f = new Function('_t10', 'D', 'toast', 'return (function(){' + m[0].replace(/return;/g, 'return "BLOCK";') + ' return "OK";})();');
    returned = f(t, D, toast) === 'BLOCK';
    return { returned, toasted };
  }
  const D = { renovProjects: [{ id: 1, name: 'Renov', pencairanFinal: { rows: [{ transferPairId: 55 }] } }] };
  assert.equal(run(D, { type: 'transfer_out', transferPairId: 55 }).returned, true);
  assert.equal(run(D, { type: 'transfer_in', transferPairId: '55' }).returned, true);
  assert.equal(run(D, { type: 'transfer_out', transferPairId: 99 }).returned, false);
  assert.equal(run(D, { type: 'expense', transferPairId: 55 }).returned, false);
  assert.equal(run({ renovProjects: [] }, { type: 'transfer_out', transferPairId: 55 }).returned, false);
});
