'use strict';
// R4, verifikasi temuan ringan yang ternyata SUDAH ditutup di S19-C/S19-D tetapi belum punya tes perilaku:
// #9 (catatan transfer tanpa escape ganda), #42 (satu cek gagal tidak membungkam cek lain), #53 (batas residu/tarif/modal).
// Ini kunci regresi: lulus di kode sekarang; kode S18 asli tidak punya perbaikannya.
const test = require('node:test');
const assert = require('node:assert');
const { loadSource } = require('./helpers/loadSource');

// ── #9 saveTransfer menyimpan catatan mentah ──
test('R4-9: nama akun berisi & disimpan mentah di catatan transfer (tanpa &amp;)', async () => {
  const els = { trFrom: { value: 'a1' }, trTo: { value: 'a2' }, trAmt: { value: '1000' }, trDate: { value: '2026-11-01' }, trNote: { value: '' } };
  const created = [];
  const D = { accounts: [{ id: 'a1', name: 'Kas' }, { id: 'a2', name: 'BCA & Co' }], transactions: [] };
  const c = loadSource(['modules/finance/tx-transfer.js'], {
    D, document: { getElementById: (i) => els[i] || null }, toast() {}, save() {}, closeModal() {}, uid: (() => { let n = 0; return () => 'u' + (++n); })(),
    evalAmtExpr() {}, escapeHtml: (s) => String(s).replace(/&/g, '&amp;'), fmtFull: (n) => String(n), askConfirm: async () => true,
    FinanceTxSOT: { createMany: (rows) => created.push(...rows) }, AIBus: { emit() {} },
  }, ['saveTransfer']);
  await c.saveTransfer();
  assert.equal(created.length, 2);
  assert.ok(created[0].note.includes('BCA & Co'));
  assert.ok(!created[0].note.includes('&amp;'));
});

// ── #42 data health: satu cek melempar, cek lain tetap jalan ──
function health(D, extra) {
  Object.assign(D, { servisLogs: [], products: [], preorders: [], categories: { income: [], expense: [] }, bbmLogs: D.bbmLogs || [], bills: D.bills || [] });
  const ctx = Object.assign({
    D, toast() {}, save() {}, askConfirm: async () => true, escapeHtml: (s) => String(s),
    openModal() {}, closeModal() {}, sameId: (a, b) => String(a) === String(b), document: { getElementById: () => null },
  }, extra || {});
  return loadSource(['data-health-check.js'], ctx, ['DataHealth', 'runDataHealthCheck']);
}
test('R4-42: cek pertama melempar -> tampil sebagai isu dan cek tanggal masa depan tetap jalan', () => {
  const D = { accounts: [], vehicles: [], transactions: [{ id: 'x1', date: '2099-01-01', amount: 10, type: 'expense' }] };
  const c = health(D, { TitipanReconcile: { checkPinjamUtangLinkage() { throw new Error('D.debts rusak'); } } });
  const r = c.runDataHealthCheck();
  const list = Array.isArray(r) ? r : (r && r.issues) || [];
  assert.ok(list.some((i) => i.title === 'Pemeriksaan dilewati karena error' && /D\.debts rusak/.test(i.detail)));
  assert.ok(list.some((i) => i.title === 'Transaksi bertanggal jauh di masa depan'));
});

// ── #53 batas penyusutan ──
test('R4-53: residu > harga tidak menaikkan nilai buku; tarif negatif/>100 dijepit; modalInvestasi 0 dianggap tidak ada', () => {
  const { Penyusutan } = loadSource(['modules/asset/aset-reports.js'], { D: { assets: [] }, document: { getElementById: () => null } }, ['Penyusutan']);
  const gl = Penyusutan.garisLurus(1000000, 2000000, 4, '2020-01-01', '2026-01-01');
  assert.ok(gl.nilaiBuku <= 1000000);
  const sm = Penyusutan.saldoMenurun(1000000, -5, 0, '2020-01-01', '2026-01-01');
  assert.equal(sm.nilaiBuku, 1000000);
  const big = Penyusutan.saldoMenurun(1000000, 500, 0, '2020-01-01', '2026-01-01');
  assert.ok(big.nilaiBuku >= 0 && big.nilaiBuku <= 1000000);
  assert.equal(Penyusutan.hargaPerolehan({ modalInvestasi: 0, hargaBeli: 1000, jumlahUnit: 2 }), 2000);
});
