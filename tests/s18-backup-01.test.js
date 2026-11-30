'use strict';
// S18-BACKUP-01 (harness h4): importCarData() — save()=false -> snapshot dipulihkan, pesan gagal, tanpa hasil sukses; stale -> ditolak.
const test = require('node:test');
const assert = require('node:assert');
const { loadSource } = require('./helpers/loadSource');

function setup({ saveResult = true, stale = false, file } ) {
  const toasts = [];
  const els = { carImportResult: { innerHTML: '' }, carImportVehicle: { value: 'v1' } };
  const D = { vehicles: [{ id: 'v1', name: 'Vario', emoji: '🏍️', fuelState: { liters: 1 } }], bbmLogs: [], servisLogs: [], transactions: [], partsStock: [], sparepartCats: [], fuelStateHistory: [], accounts: [{ id: 'a1', name: 'Kas' }] };
  let reconciled = 0;
  const ctx = {
    D, toast: (m) => toasts.push(m), uid: () => 'new1', save: () => saveResult, escapeHtml: (s) => String(s),
    document: { getElementById: (i) => els[i] || null },
    FileReader: class { readAsText(f) { this.onload({ target: { result: f.text } }); } },
    _financeMutationBlockedByStaleState: () => { if (stale) toasts.push('stale'); return stale; },
    reconcileFuelStateFromLogs: (id) => { reconciled++; const v = D.vehicles.find((x) => x.id === id); if (v) v.fuelState = { liters: 99 }; },
    FinanceTxSOT: { replaceSnapshot(s) { D.transactions = s; } }, StockCommandSOT: { replaceSnapshot(s) { D.partsStock = s; } },
    renderCnTab() {},
  };
  const c = loadSource(['modules/shared/backup-restore.js'], ctx, ['importCarData']);
  c.importCarData({ target: { files: [file], value: 'x' } });
  return { D, toasts, els, reconciled: () => reconciled };
}
const jsonFile = { name: 'car.json', size: 100, text: JSON.stringify({ bbmLogs: [{ id: 'n1', date: '2026-11-01', liter: 5, total: 50000, km: 1000, vehicleId: 'v1' }] }) };

test('S18-BACKUP-01: JSON, save()=false -> BBM dipulihkan, state BBM turunan dipulihkan, pesan gagal, tanpa sukses', () => {
  const { D, toasts, els } = setup({ saveResult: false, file: jsonFile });
  assert.strictEqual(D.bbmLogs.length, 0, 'bbmLogs dipulihkan');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(D.vehicles[0].fuelState)), { liters: 1 }, 'fuelState turunan dipulihkan');
  assert.ok(/Gagal import/.test(els.carImportResult.innerHTML), els.carImportResult.innerHTML);
  assert.ok(!/Import selesai/.test(els.carImportResult.innerHTML));
  assert.ok(!toasts.some((t) => /Import Car Notes selesai/.test(t)));
});
test('S18-BACKUP-01: kontrol — save() sukses -> data masuk, hasil sukses', () => {
  const { D, toasts, els } = setup({ saveResult: true, file: jsonFile });
  assert.strictEqual(D.bbmLogs.length, 1);
  assert.ok(/Import selesai/.test(els.carImportResult.innerHTML));
  assert.ok(toasts.some((t) => /Import Car Notes selesai/.test(t)));
});
test('S18-BACKUP-01: state stale lintas-tab -> ditolak sebelum mutasi', () => {
  const { D, els, reconciled } = setup({ stale: true, file: jsonFile });
  assert.strictEqual(D.bbmLogs.length, 0);
  assert.strictEqual(reconciled(), 0);
  assert.ok(/dibatalkan/.test(els.carImportResult.innerHTML));
});

const csvFile = { name: 'car.csv', size: 100, text: 'tanggal,jenis,jumlah,liter,km\n2026-11-01,BBM,50000,5,1000' };

test('S18-BACKUP-01: CSV, save()=false -> BBM & state turunan dipulihkan, pesan gagal, tanpa sukses', () => {
  const { D, toasts, els } = setup({ saveResult: false, file: csvFile });
  assert.strictEqual(D.bbmLogs.length, 0, 'bbmLogs dipulihkan');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(D.vehicles[0].fuelState)), { liters: 1 }, 'fuelState turunan dipulihkan');
  assert.ok(/Gagal import/.test(els.carImportResult.innerHTML), els.carImportResult.innerHTML);
  assert.ok(!toasts.some((t) => /Import Car Notes selesai/.test(t)));
});

test('S18-BACKUP-01: CSV kontrol — save() sukses -> data masuk', () => {
  const { D, els } = setup({ saveResult: true, file: csvFile });
  assert.strictEqual(D.bbmLogs.length, 1, els.carImportResult.innerHTML);
});
