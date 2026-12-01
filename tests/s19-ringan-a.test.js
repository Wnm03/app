'use strict';
// Audit Bagian A, batch "ringan" (S19-A): temuan 1, 14, 15, 16, 19, 28, 49, 89, 98.
// Pola loadSource; tiap kasus gagal di basis tanpa patch dan lulus sesudahnya.
// Tanggal LOKAL (toISOString() memakai UTC: tengah malam WIB tanggal 1 jatuh ke bulan sebelumnya).
const __ymd = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const test = require('node:test');
const assert = require('node:assert');
const { loadSource } = require('./helpers/loadSource');

// ── Temuan 49: Panel Rebalance Porsi, '+' ganda menyisipkan 0/NaN dan mode Manual mati ──
function rebalanceHtml(method) {
  const box = { innerHTML: '' };
  const ctx = {
    D: { assets: [] },
    document: { getElementById: (i) => (i === 'assetOwnersRebalanceBox' ? box : null) },
    escapeHtml: (s) => String(s),
    calculateRebalance: () => ({ ok: true, adjustments: [{ index: 1, from: 60, to: 40 }] }),
    window: {},
  };
  const { Aset } = loadSource(['modules/asset/aset-owners.js', 'modules/asset/aset.js'], ctx, ['Aset']);
  Aset._ownersReadOnly = false;
  Aset._ownersDraft = [{ ownerName: 'A', porsi: 70 }, { ownerName: 'B', porsi: 60 }];
  Aset._rebalancePending = { editedIndex: 0, method, manualIndex: null };
  Aset._renderRebalancePanel();
  return box.innerHTML;
}

test('S19-A-49: mode manual memuat <select> dan tidak memuat NaN', () => {
  const html = rebalanceHtml('manual');
  assert.ok(html.includes('<select'), 'dropdown pemilik tampil pada mode manual');
  assert.ok(!html.includes('NaN'), 'tidak ada NaN di panel');
});

test('S19-A-49: mode proporsional tidak menyisipkan angka 0 setelah </div>', () => {
  const html = rebalanceHtml('proporsional');
  assert.ok(!html.includes('</div>0<'), 'tidak ada "0" nyasar');
  assert.ok(!html.includes('<select'), 'dropdown hanya untuk mode manual');
});

// ── Temuan 14 & 15: Pensiun.avgSurplus menyaring "Catatan saja"; rekoPersen 0 dihormati ──
function loadPensiun(D) {
  const ctx = { D, window: {}, isAliranKlienSafe: () => false, recalcAccBalance: () => 0, console };
  return loadSource(['modules/shared/modules-calc.js'], ctx, ['Pensiun']).Pensiun;
}
function todayIso() {
  const n = new Date();
  return n.getFullYear() + '-' + String(n.getMonth() + 1).padStart(2, '0') + '-01';
}

test('S19-A-14: avgSurplus tidak menghitung transaksi "Catatan saja" (hitungKas:false)', () => {
  const date = todayIso();
  const D = {
    accounts: [], pensiun: { rekoBulan: 1 },
    transactions: [
      { id: 1, type: 'income', amount: 1000000, date },
      { id: 2, type: 'income', amount: 9000000, date, hitungKas: false },
      { id: 3, type: 'expense', amount: 400000, date },
    ],
  };
  const P = loadPensiun(D);
  P.monthsOfDataAvailable = () => 1;
  const r = P.avgSurplus();
  assert.strictEqual(r.surplus, 600000, 'hanya transaksi yang masuk kas');
});

test('S19-A-15: rekoPersen 0 tidak berubah jadi 20', () => {
  const P = loadPensiun({ accounts: [], transactions: [], pensiun: { rekoPersen: 0 } });
  assert.strictEqual(P.rekomendasiKontribusi().pct, 0);
});

test('S19-A-15: rekoPersen kosong/NaN tetap default 20', () => {
  const P = loadPensiun({ accounts: [], transactions: [], pensiun: {} });
  assert.strictEqual(P.rekomendasiKontribusi().pct, 20);
  const P2 = loadPensiun({ accounts: [], transactions: [], pensiun: { rekoPersen: 'abc' } });
  assert.strictEqual(P2.rekomendasiKontribusi().pct, 20);
});

// ── Temuan 16: incomeVsExpense menyaring "Catatan saja" ──
test('S19-A-16: incomeVsExpense tidak menghitung hitungKas:false', () => {
  const n = new Date();
  const date = n.getFullYear() + '-' + String(n.getMonth() + 1).padStart(2, '0') + '-15';
  const D = {
    accounts: [{ id: 1, name: 'Kas' }],
    transactions: [
      { id: 1, type: 'income', amount: 1000000, date, accountId: 1 },
      { id: 2, type: 'income', amount: 5000000, date, accountId: 1, hitungKas: false },
      { id: 3, type: 'expense', amount: 300000, date, accountId: 1, hitungKas: false },
      { id: 4, type: 'expense', amount: 200000, date, accountId: 1 },
    ],
  };
  const ctx = { D, window: {}, console, isAliranKlienSafe: () => false, curMonth: n.getMonth(), curYear: n.getFullYear() };
  const FI = loadSource(['modules/finance/finance-intelligence.js'], ctx, ['FinanceIntelligence']).FinanceIntelligence;
  FI._isTxAccountSelf = () => true;
  const r = FI.incomeVsExpense({ from: new Date(n.getFullYear(), n.getMonth(), 1), to: new Date(n.getFullYear(), n.getMonth() + 1, 0, 23, 59, 59) });
  assert.strictEqual(r.income, 1000000);
  assert.strictEqual(r.expense, 200000);
});

// ── Temuan 19: _overview memakai filter cicilan aktif yang sama dengan DSR (sisaTenor > 0) ──
test('S19-A-19: cicilan dengan sisaTenor 0 tidak menambah Cicilan/bln', () => {
  const D = {
    bills: [
      { kind: 'cicilan', amount: 500000, sisaTenor: 3 },
      { kind: 'cicilan', amount: 700000, sisaTenor: 0 },
    ],
  };
  const ctx = {
    D, window: {}, console,
    Debt: { totalValue: () => 0, totalCicilanBulanan: () => 0 },
    DebtStrategy: { activeDebts: () => [] },
  };
  const API = loadSource(['modules/finance/debt-optimizer-api.js'], ctx, ['DebtOptimizerAPI']).DebtOptimizerAPI;
  const o = API._overview();
  assert.strictEqual(o.totalCicilanBulanan, 500000);
  assert.strictEqual(o.totalValue, 1500000);
});

// ── Temuan 28: checkPendingOwnerReview memakai field transaksi yang benar ──
test('S19-A-28: checkPendingOwnerReview mengembalikan date/amount/note', () => {
  const D = { transactions: [{ id: 9, accountId: 2, date: '2026-11-01', amount: 250000, note: 'titip', _deductionOwnerReviewNeeded: true }] };
  const ctx = { D, window: {}, console };
  const R = loadSource(['modules/finance/titipan-reconcile.js'], ctx, ['TitipanReconcile']).TitipanReconcile;
  const r = R.checkPendingOwnerReview();
  assert.strictEqual(r.pending.length, 1);
  assert.strictEqual(r.pending[0].tanggal, '2026-11-01');
  assert.strictEqual(r.pending[0].jumlah, 250000);
  assert.strictEqual(r.pending[0].catatan, 'titip');
});

// ── Temuan 89: hari tanpa belanja tidak diputus oleh pengeluaran "Catatan saja" ──
test('S19-A-89: isNoSpendDay mengabaikan pengeluaran hitungKas:false dan aliran klien', () => {
  const D = {
    transactions: [
      { type: 'expense', date: '2026-11-10', amount: 50000, hitungKas: false },
      { type: 'expense', date: '2026-11-11', amount: 50000 },
      { type: 'expense', date: '2026-11-12T08:30:00', amount: 50000 },
      { type: 'expense', date: '2026-11-13', amount: 50000, _klien: true },
    ],
  };
  const ctx = { D, window: {}, console, isAliranKlienSafe: (t) => !!t._klien, Etalase: { totalModalStok: () => 0 }, dateToISO: (d) => __ymd(d) };
  const c = loadSource(['pajak-aset-ui-wrappers.js'], ctx, ['isNoSpendDay']);
  assert.strictEqual(c.isNoSpendDay('2026-11-10'), true, 'catatan saja bukan belanja');
  assert.strictEqual(c.isNoSpendDay('2026-11-11'), false, 'belanja biasa memutus');
  assert.strictEqual(c.isNoSpendDay('2026-11-12'), false, 'tanggal ber-jam tetap dikenali');
  assert.strictEqual(c.isNoSpendDay('2026-11-13'), true, 'aliran klien bukan belanja pribadi');
});

// ── Temuan 98: jamKerjaNormal <= 0 / > 24 tidak dipakai sebagai ambang lembur ──
test('S19-A-98: _computeDay memakai default 7 jam bila jamKerjaNormal tidak valid', () => {
  const ctx = { D: { tukangWorkers: [] }, window: {}, console, getWeekRange: () => ({}), timeToMinutes: (s) => { const [h, m] = s.split(':').map(Number); return h * 60 + m; } };
  const T = loadSource(['modules/business/tukang-absensi.js'], ctx, ['Tukang']).Tukang;
  const base = { upahJam: 10000, upahLemburJam: 15000 };
  const ok = T._computeDay({ ...base, jamKerjaNormal: 7 }, '08:00', '17:00', '', '');
  for (const bad of [-3, 0, 30]) {
    const r = T._computeDay({ ...base, jamKerjaNormal: bad }, '08:00', '17:00', '', '');
    assert.strictEqual(r.upah, ok.upah, 'jamKerjaNormal ' + bad + ' diperlakukan sebagai 7');
    assert.strictEqual(r.jamLembur, ok.jamLembur);
  }
});

// ── Temuan 1: openCatatan(edit) tidak crash bila tombol simpan/batal tidak ada di modal ──
test('S19-A-1: openCatatan mode edit membuka modal walau #catatanSaveBtn/#catatanCancelEditBtn tidak ada', () => {
  const els = {
    catatanTitle: { textContent: '' }, catatanDate: { value: '' }, catatanText: { value: '' },
  };
  let opened = null;
  const D = { catatan: { anak: [{ id: 5, date: '2026-11-01', text: 'catatan' }] } };
  const ctx = {
    D, window: {}, console, document: { getElementById: (i) => els[i] || null },
    openModal: (id) => { opened = id; }, renderCatatanAnakList() {}, todayStr: () => '2026-11-29',
  };
  let fn;
  try { fn = loadSource(['modules/finance/transaksi.js'], ctx, ['openCatatan']).openCatatan; } catch (e) { fn = null; }
  assert.ok(fn, 'openCatatan termuat');
  assert.doesNotThrow(() => fn('anak', 5));
  assert.strictEqual(opened, 'catatanModal');
  assert.strictEqual(els.catatanText.value, 'catatan');
});
