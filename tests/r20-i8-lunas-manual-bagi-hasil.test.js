'use strict';
/** R20 T11/I8 — utang bagi hasil renovasi tidak boleh ditandai lunas manual sebelum Pencairan Final; membuka kembali tetap boleh. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadSource } = require('./helpers/loadSource');
const sameId = (a, b) => String(a) === String(b);

function ctx(D) {
  const inputs = { debtName: 'home in', debtNilai: '1588100' };
  const el = (id) => ({ value: inputs[id] !== undefined ? inputs[id] : '', checked: false, style: {}, classList: { add() {}, remove() {}, contains: () => false }, matches: () => false, closest: () => null, querySelector: () => null, querySelectorAll: () => [], setAttribute() {}, getAttribute: () => null });
  const writer = { updateById(_k, id, fn) { fn(D.debts.find((x) => sameId(x.id, id))); }, ensure() {} };
  return loadSource(['modules/finance/piutang-utang.js'], {
    D, sameId, save: () => true, toast: (m) => { D._toast = m; }, closeModal() {}, escapeHtml: String, fmt: String, fmtFull: String,
    withSaveGuard: (_a, _b, fn) => fn(), parsePzNum: (x) => Number(String(x).replace(/[^0-9.-]/g, '')) || 0, BillDebtPiutangCanonicalWriter: writer, document: { getElementById: el, querySelectorAll: () => [], querySelector: () => null },
    renderKekayaanBersih() {}, hitungZakatMaal() {}, renderBillList() {}, checkBills() {},
  }, ['Debt']).Debt;
}
const mkD = (pencairan) => ({
  debts: [{ id: 'b1', name: 'home in', nilai: 1588100, lunas: false, linkedOwnerId: 'h1', renovBagiProjectId: 'p1', renovBagiOwnerId: 'h1' }],
  renovProjects: [pencairan ? { id: 'p1', pencairanFinal: { kunci: true } } : { id: 'p1' }], bills: [], piutang: [], transactions: [],
});

test('I8: lunas manual ditolak bila proyek belum pencairan final', () => {
  const D = mkD(false); const Debt = ctx(D);
  Debt.editId = 'b1'; Debt._lunasState = true;
  assert.equal(Debt._saveInner(), false);
  assert.equal(D.debts[0].lunas, false);
  assert.match(D._toast, /belum dicairkan/);
});

test('I8: lunas manual diterima setelah pencairan final', () => {
  const D = mkD(true); const Debt = ctx(D);
  Debt.editId = 'b1'; Debt._lunasState = true;
  assert.equal(Debt._saveInner(), true);
  assert.equal(D.debts[0].lunas, true);
});

test('I8: membuka kembali (lunas -> belum) tetap boleh walau belum pencairan', () => {
  const D = mkD(false); D.debts[0].lunas = true; const Debt = ctx(D);
  Debt.editId = 'b1'; Debt._lunasState = false;
  assert.equal(Debt._saveInner(), true);
  assert.equal(D.debts[0].lunas, false);
});

test('I8: proyek yatim (tidak ditemukan) tidak diblokir', () => {
  const D = mkD(false); D.renovProjects = []; const Debt = ctx(D);
  Debt.editId = 'b1'; Debt._lunasState = true;
  assert.equal(Debt._saveInner(), true);
});
