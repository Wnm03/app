'use strict';
// Audit lanjutan, kelompok R3: temuan 58, 60, 61.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { loadSource } = require('./helpers/loadSource');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const parseDecStr = (s) => { const t = String(s).trim(); return parseFloat(t.indexOf(',') > -1 ? t.replace(/\./g, '').replace(',', '.') : (/^\d{1,3}(\.\d{3})+$/.test(t) ? t.replace(/\./g, '') : t)); };

function goldCtx(assets) {
  const toasts = []; const st = { saves: 0, saveResult: undefined };
  const D = { assets: assets || [], accounts: [], debts: [], transactions: [] };
  const G = loadSource(['modules/shared/kalkulator-input.js', 'modules/asset/aset-emas-impor.js'], {
    parseDecStr, D, sameId: (a, b) => String(a) === String(b), toast: (m) => toasts.push(m),
    save: () => { st.saves++; return st.saveResult; }, uid: () => 'u' + Math.random(), todayStr: () => '2026-11-29', window: {},
    closeModal() {}, renderKekayaanBersih() {}, hitungZakatMaal() {}, document: { getElementById: () => null, addEventListener() {} },
    fmtFull: (n) => String(n), Aset: { renderList() {} },
  }, ['GoldImport']).GoldImport;
  return { G, D, toasts, st };
}

test('R3-61: "Total Rp 999.000" tidak jadi kadar 999 (default 750); kadar eksplisit tetap terbaca', () => {
  const { G } = goldCtx();
  assert.equal(G._parseBlock('Nota 18-7-2020\nTotal Rp 999.000\nB: 4,13 g').kadar, 750);
  assert.equal(G._parseBlock('Nota 18-7-2020\nTotal Rp 700.000\nB: 4,13 g').kadar, 750);
  assert.equal(G._parseBlock('Nota 18-7-2020\nkadar 916\nTotal Rp 700.000\nB: 4,13 g').kadar, 916);
});
test('R3-61: xlsx kadar karat 18 jadi 750 dan total "3.118.000" terbaca', () => {
  const { G } = goldCtx();
  const r = G._parseXLSXRow({ 'Kadar (‰)': 18, 'Berat (gram)': 3, 'Total Harga Riil (Rp)': '3.118.000', Tanggal: '01-02-2024' });
  assert.equal(r.kadar, 750);
  assert.equal(r.total, 3118000);
  assert.equal(G._parseXLSXRow({ 'Kadar (‰)': 1800, 'Berat (gram)': 3, 'Total Harga Riil (Rp)': 1000 }).kadar, 1800);
});
test('R3-61: commit menolak nilai 1e15, berat negatif, kadar 1800, tanggal "2020-99-99" dan melaporkan alasannya', () => {
  const { G, D, toasts, st } = goldCtx();
  G.parsed = [
    { kadar: 750, berat: 3, total: 1e15, tanggal: '', jenis: 'C', nama: '', hargaPerGram: 0 },
    { kadar: 750, berat: -3, total: 1000, tanggal: '', jenis: 'C', nama: '', hargaPerGram: 0 },
    { kadar: 1800, berat: 3, total: 1000, tanggal: '', jenis: 'C', nama: '', hargaPerGram: 0 },
    { kadar: 750, berat: 3, total: 1000, tanggal: '2020-99-99', jenis: 'C', nama: '', hargaPerGram: 0 },
  ];
  G.commit();
  assert.equal(D.assets.length, 0);
  assert.equal(st.saves, 0);
  assert.ok(/lolos validasi/.test(toasts[toasts.length - 1]));
});
test('R3-61: baris valid masuk, impor ulang yang sama ditandai duplikat', () => {
  const { G, D, toasts } = goldCtx();
  const row = () => ({ kadar: 750, berat: 3, total: 3118000, tanggal: '2024-02-01', jenis: 'C', nama: 't', hargaPerGram: 1039333 });
  G.parsed = [row(), { kadar: 1800, berat: 3, total: 1000, tanggal: '', jenis: 'C', nama: '', hargaPerGram: 0 }];
  G.commit();
  assert.equal(D.assets.length, 1);
  assert.ok(/1 aset emas berhasil/.test(toasts[toasts.length - 1]));
  G.parsed = [row()];
  G.commit();
  assert.equal(D.assets.length, 1);
  assert.ok(/duplikat/.test(toasts[toasts.length - 1]));
});
test('R3-61: save() gagal -> data dikembalikan; tab basi -> tidak menulis', () => {
  const a = goldCtx();
  a.st.saveResult = false;
  a.G.parsed = [{ kadar: 750, berat: 3, total: 3118000, tanggal: '', jenis: 'C', nama: '', hargaPerGram: 0 }];
  a.G.commit();
  assert.equal(a.D.assets.length, 0);
  assert.ok(/dikembalikan/.test(a.toasts[a.toasts.length - 1]));
  const src = read('modules/asset/aset-emas-impor.js');
  const i = src.indexOf('commit(){');
  assert.ok(src.slice(i, i + 400).includes('_financeMutationBlockedByStaleState'));
});

test('R3-60: nominal "500.000" pada nilai 1.200.000 jadi porsi 41,67 (dulu 0,04); teks tak terbaca ditolak', () => {
  const toasts = [];
  const els = { investOwnerPorsi0: { value: '' } };
  const UI = loadSource(['modules/shared/kalkulator-input.js', 'modules/asset/investasi-view.js'], {
    D: { assets: [], accounts: [], debts: [], transactions: [] }, sameId: (a, b) => String(a) === String(b),
    toast: (m) => toasts.push(m), window: {}, document: { getElementById: (id) => els[id] || null, addEventListener() {} },
  }, ['InvestmentUI']).InvestmentUI;
  UI._ownersHoldingValue = () => 1200000;
  UI.updateOwnersTotal = () => {}; UI._updateOwnerQuotaDisplay = () => {}; UI._applyRemainingShare = () => {};
  UI._ownersDraft = [{ porsi: 0 }];
  UI.onOwnerNominalInput(0, '500.000');
  assert.ok(Math.abs(UI._ownersDraft[0].porsi - 41.6666666667) < 1e-6);
  UI._ownersDraft = [{ porsi: 10 }];
  UI.onOwnerNominalInput(0, '12abc34');
  assert.equal(UI._ownersDraft[0].porsi, 10);
  assert.ok(toasts.length >= 1);
});

test('R3-58: edit holding memvalidasi unit/avgPrice sebelum updateHolding dan memanggil _syncTitipanDebt', () => {
  const s = read('modules/asset/investasi-list-view.js');
  const iVal = s.indexOf('Audit #58');
  const iUpd = s.indexOf('Investment.updateHolding(InvestmentListUI.editId');
  assert.ok(iVal > 0 && iVal < iUpd);
  assert.ok(/h\.avgPrice = avgPrice;\s*if \(typeof Investment\._syncTitipanDebt === 'function'\) Investment\._syncTitipanDebt\(h\);/.test(s));
});
