'use strict';
// S3110: blok "Langkah Berikutnya" (FinanceDashboard.nextSteps) = prioritas teratas dari sumber yang sudah ada.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadSource } = require('./helpers/loadSource');

function ctx(extra = {}) {
  return loadSource(['modules/finance/finance-dashboard.js'], {
    D: { bills: [], partsStock: [], servisLogs: [] },
    fmt: (n) => 'Rp ' + Math.round(n || 0),
    ...extra,
  }, ['FinanceDashboard']).FinanceDashboard;
}
const risk = (list) => ({ riskFactors: () => list });
const day = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };

test('tanpa sumber apa pun -> kosong, kartu "Tidak ada yang mendesak" (tidak throw)', () => {
  const fd = ctx();
  assert.equal(fd.nextSteps().length, 0);
  const c = fd._nextStepsCard();
  assert.equal(c.value, 'Tidak ada yang mendesak');
  assert.equal(c.wide, true);
});

test('urutan prioritas + batas 3 + akhir bulan kurang paling atas', () => {
  const fd = ctx({
    getCashProjection30Hari: () => ({ sisaSetelahCadangan: -250000, lowest: 100 }),
    D: { bills: [{ amount: 100000, nextDue: day(2) }], partsStock: [], servisLogs: [] },
    FinancialRiskDashboardAPI: risk([
      { code: 'risk_emergency_fund_low', message: 'Dana Darurat belum tercapai' },
      { code: 'budget_over', message: '2 anggaran lewat batas' },
      { code: 'debt_dsr_high', message: 'DSR tinggi' },
    ]),
  });
  const s = fd.nextSteps();
  assert.equal(s.length, 3);
  assert.deepEqual(Array.from(s.map((x) => x.rank)), [1, 3, 4]);
  assert.match(s[0].text, /kurang Rp 250000/);
  const c = fd._nextStepsCard();
  assert.equal(c.items.length, 3);
  assert.equal(c.cls, 'red');
});

test('peringatan arus kas minus tidak dobel kalau akhir bulan kurang sudah tampil', () => {
  const fd = ctx({
    getCashProjection30Hari: () => ({ sisaSetelahCadangan: -1 }),
    FinancialRiskDashboardAPI: risk([{ code: 'cashflow_negative', message: 'Proyeksi minus' }]),
  });
  const s = fd.nextSteps();
  assert.equal(s.length, 1);
  assert.equal(s[0].rank, 1);
});

test('tagihan yang sudah dibayar periode ini tidak dihitung; sumber yang throw dilewati', () => {
  const fd = ctx({
    getBillPaidThisPeriodInfo: () => ({ paid: true }),
    D: { bills: [{ amount: 5, nextDue: day(1) }], partsStock: [], servisLogs: [] },
    getCashProjection30Hari: () => { throw new Error('x'); },
    FinancialRiskDashboardAPI: { riskFactors: () => { throw new Error('y'); } },
  });
  assert.equal(fd.nextSteps().length, 0);
});

test('limit kustom dan kode risiko tak dikenal masuk rank 7', () => {
  const fd = ctx({ FinancialRiskDashboardAPI: risk([{ code: 'health_component_low', message: 'Tabungan rendah' }, { code: 'x', message: 'lain' }]) });
  assert.equal(fd.nextSteps(1).length, 1);
  assert.equal(fd.nextSteps()[0].rank, 7);
});

test('S3111: kartu Proyeksi Kas memuat blok uji skenario (gaji turun / tanpa gaji)', () => {
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'modules/shared/modules-render.js'), 'utf8');
  assert.match(src, /gajiFactor:0\.8/);
  assert.match(src, /skipGajiWeeks:2/);
  assert.match(src, /\$\{skenarioHtml\}/);
});
