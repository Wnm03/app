'use strict';
// Temuan 2-4 audit proyeksi kas (build 3108):
//  T2 pembagi rata-rata bulan berjalan jujur (cfMonthDivisor)
//  T3 pembayaran tagihan (billLinkId) tidak dihitung dobel di `projected`
//  T4 DSR (WorthIt.incomeAvg) menghormati hitungKas:false + pembagi sama;
//     Risk Dashboard tidak menghitung satu masalah dua kali.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadSource } = require('./helpers/loadSource');

function forecastCtx(transactions, bills) {
  const now = new Date();
  const from = new Date(now.getFullYear(), now.getMonth() - 2, 1);
  const D = { transactions, accounts: [], bills: bills || [] };
  return loadSource(['modules/finance/tx-list-cashflow.js'], {
    D,
    BudgetReko: { monthsAvailable: () => 3, effectiveMonths: () => 3, rangeFrom: () => from },
    CashflowProjSettings: { get: () => ({}) },
    totalSaldoAkun: () => 1000,
    curMonth: now.getMonth(),
    curYear: now.getFullYear(),
  });
}
function dayBefore() {
  const n = new Date();
  return new Date(n.getFullYear(), n.getMonth(), Math.max(1, n.getDate() - 1)).toISOString().slice(0, 10);
}

test('T2 cfMonthDivisor: bulan penuh + porsi bulan berjalan, lantai 1', () => {
  const ctx = forecastCtx([]);
  const f = ctx.cfMonthDivisor;
  assert.equal(f(3, new Date(2026, 11, 31)), 3);                 // akhir bulan = 3 bulan penuh
  assert.ok(Math.abs(f(3, new Date(2026, 11, 4)) - (2 + 4 / 31)) < 1e-12);
  assert.ok(Math.abs(f(3, new Date(2026, 11, 1)) - (2 + 1 / 31)) < 1e-12);
  assert.equal(f(1, new Date(2026, 11, 4)), 1);                  // lantai: months=1 tetap /1
  assert.equal(f(0, new Date(2026, 11, 4)), 1);                  // input tak valid aman
  assert.ok(Math.abs(f(6, new Date(2026, 1, 14)) - (5 + 14 / 28)) < 1e-12); // Februari 28 hari
});

test('T3 projected tidak mengurangi pembayaran tagihan dua kali', () => {
  const date = dayBefore();
  const ctx = forecastCtx([
    { type: 'income', amount: 3000, date },
    { type: 'expense', amount: 600, date },                      // belanja biasa
    { type: 'expense', amount: 400, date, billLinkId: 'b1' },    // bayar tagihan
  ], []);
  const r = ctx.computeCashflowForecast({ months: 3 });
  assert.ok(Math.abs(r.expAvg - 1000 / r.divisor) < 1e-9, 'expAvg tetap total (tampilan lain)');
  assert.ok(Math.abs(r.expAvgOperasional - 600 / r.divisor) < 1e-9, 'operasional tanpa bayar tagihan');
  assert.ok(Math.abs(r.projected - (1000 + 3000 / r.divisor - 600 / r.divisor)) < 1e-9);
});

test('T3 tagihan yang belum dibayar tetap dikurangkan sekali lewat billsDue', () => {
  const date = dayBefore();
  const due = new Date(); due.setDate(due.getDate() + 5);
  const ctx = forecastCtx([{ type: 'expense', amount: 400, date, billLinkId: 'b1' }],
    [{ amount: 500, nextDue: due.toISOString().slice(0, 10) }]);
  const r = ctx.computeCashflowForecast({ months: 3 });
  assert.equal(r.billsDue, 500);
  assert.ok(Math.abs(r.projected - (1000 - 500)) < 1e-9);       // bayar-tagihan lama TIDAK ikut dikurangkan lagi
});

test('T4 WorthIt.incomeAvg: hitungKas:false dikecualikan dan pembagi mengikuti cfMonthDivisor', () => {
  const date = dayBefore();
  const D = { transactions: [
    { type: 'income', amount: 3000, date },
    { type: 'income', amount: 9999, date, hitungKas: false },
  ], bills: [] };
  const cf = forecastCtx([]);
  const w = loadSource(['modules/finance/worthit.js'], { D, FI: { effectiveMonths: () => 3 }, cfMonthDivisor: cf.cfMonthDivisor }, ['WorthIt']);
  const div = cf.cfMonthDivisor(3, new Date());
  assert.ok(Math.abs(w.WorthIt.incomeAvg() - 3000 / div) < 1e-9);
});

function riskCtx({ debt = [], health = [], cash = [], dd = { isDanaDarurat: true, amount: 100, saved: 100 } }) {
  return loadSource(['modules/finance/financial-risk-dashboard-api.js'], {
    D: { targets: [dd] },
    DebtOptimizerAPI: { debtRecommendation: () => debt },
    FinancialHealthScoreAPI: { financialHealthRecommendation: () => health },
    FinanceIntelligence: { insights: () => cash },
  }, ['FinancialRiskDashboardAPI']).FinancialRiskDashboardAPI;
}

test('T4 risiko: komponen skor kesehatan yang topiknya sudah ada di sumber asli tidak dihitung lagi', () => {
  const api = riskCtx({
    debt: [{ type: 'warning', code: 'debt_dsr_high', message: 'DSR tinggi' }],
    health: [
      { type: 'warning', code: 'health_score_overall', message: 'Skor 50' },
      { type: 'warning', code: 'health_component_low', component: 'debt', message: 'Rasio Utang rendah' },
      { type: 'warning', code: 'health_component_low', component: 'budget', message: 'Anggaran rendah' },
      { type: 'warning', code: 'health_component_low', component: 'savings', message: 'Tabungan rendah' },
    ],
    cash: [{ type: 'warning', code: 'budget_over', message: '2 anggaran lewat' }],
  });
  const codes = api.riskFactors().map((i) => i.code + ':' + (i.component || ''));
  assert.deepEqual(Array.from(codes).sort(), ['budget_over:', 'debt_dsr_high:', 'health_component_low:savings']);
  assert.equal(api.riskLevel().count, 3);
});

test('T4 risiko: skor keseluruhan tetap tampil kalau tidak ada penjelas lain', () => {
  const api = riskCtx({ health: [{ type: 'warning', code: 'health_score_overall', message: 'Skor 40' }] });
  assert.equal(api.riskFactors().length, 1);
});
