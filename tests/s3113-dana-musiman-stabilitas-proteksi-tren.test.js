'use strict';
// tests/s3113-dana-musiman-stabilitas-proteksi-tren.test.js
// getDanaMusiman(), getIncomeStability(), getProteksiStatus(), getNetWorthTrend() (modules/finance/cash-projection.js)
// + kaitan tampilannya (kartu Proyeksi Kas, Risk Dashboard, baris tren Kekayaan). 2026-12-04 = Jumat.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadSource } = require('./helpers/loadSource');

const NOW = '2026-12-04T09:00:00';
function load(D, extra) {
  return loadSource(['modules/finance/tagihan-kalender.js', 'modules/finance/cash-projection.js'],
    Object.assign({ D, totalSaldoAkun: () => 0, isAliranKlienSafe: () => false }, extra || {}));
}
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

// ---------- Dana musiman ----------
test('dana musiman: tagihan tahunan 6 bulan lagi -> nominal / jumlah bulan', () => {
  const D = { bills: [{ name: 'Uang sekolah', amount: 6000000, freq: 'tahunan', nextDue: '2027-06-15' }], vehicles: [] };
  const r = load(D).getDanaMusiman({ now: NOW });
  assert.equal(r.items.length, 1);
  assert.equal(r.items[0].months, 7);                       // 4 Des -> 15 Jun = 6,4 bulan -> dibulatkan ke atas
  assert.equal(Math.round(r.perBulan), Math.round(6000000 / 7));
  assert.equal(r.total, 6000000);
});

test('dana musiman: jatuh tempo dalam 30 hari tidak dihitung (sudah di proyeksi 30 hari)', () => {
  const D = { bills: [{ name: 'Asuransi', amount: 1200000, freq: 'tahunan', nextDue: '2026-12-20' }], vehicles: [] };
  const r = load(D).getDanaMusiman({ now: NOW });
  assert.equal(r.items.length, 0);
  assert.equal(r.perBulan, 0);
});

test('dana musiman: bulanan/mingguan tidak ikut; sekali bayar ikut; di luar 12 bulan tidak ikut', () => {
  const D = { bills: [
    { name: 'Wifi', amount: 200000, freq: 'bulanan', nextDue: '2027-03-05' },
    { name: 'Servis besar', amount: 3000000, freq: 'sekali', nextDue: '2027-03-04' },
    { name: 'Terlalu jauh', amount: 9000000, freq: 'sekali', nextDue: '2028-06-01' },
  ], vehicles: [] };
  const r = load(D).getDanaMusiman({ now: NOW });
  assert.equal(JSON.stringify(r.items.map(i => i.name)), JSON.stringify(['Servis besar']));
});

test('dana musiman: sisihan minimal 1 bulan (jatuh tempo 31-33 hari lagi)', () => {
  const D = { bills: [{ name: 'Zakat', amount: 500000, freq: 'sekali', nextDue: '2027-01-05' }], vehicles: [] };
  const r = load(D).getDanaMusiman({ now: NOW });
  assert.equal(r.items[0].months, 2);
  assert.ok(r.items[0].months >= 1);
});

test('dana musiman: pajak kendaraan tanpa nominal -> tanpaNominal, nominal tidak ditebak', () => {
  const D = { bills: [], vehicles: [{ name: 'Vario 125', pajakTahunanTgl: '2027-08-08', pajakLimaTahunTgl: '2027-08-08' }, { name: 'xenia' }] };
  const r = load(D).getDanaMusiman({ now: NOW });
  assert.equal(r.items.length, 0);
  assert.equal(r.perBulan, 0);
  assert.equal(r.tanpaNominal.length, 1);                   // tanggal sama dgn pajak 5 tahunan tidak dobel
  assert.equal(r.tanpaNominal[0].name, 'Vario 125');
});

test('dana musiman: ada tagihan tahunan bernama pajak/stnk -> pajak kendaraan tidak dobel di "belum ada nominal"', () => {
  const D = { bills: [{ name: 'Pajak STNK Vario', amount: 400000, freq: 'tahunan', nextDue: '2027-08-08' }], vehicles: [{ name: 'Vario 125', pajakTahunanTgl: '2027-08-08' }] };
  const r = load(D).getDanaMusiman({ now: NOW });
  assert.equal(r.items.length, 1);
  assert.equal(r.tanpaNominal.length, 0);
  assert.equal(r.adaPajakBill, true);
});

test('dana musiman: baca-saja (D tidak berubah)', () => {
  const D = { bills: [{ name: 'X', amount: 1000000, freq: 'tahunan', nextDue: '2027-05-01' }], vehicles: [] };
  const before = JSON.stringify(D);
  load(D).getDanaMusiman({ now: NOW });
  assert.equal(JSON.stringify(D), before);
});

// ---------- Stabilitas penghasilan ----------
const inc = (date, amount, over) => Object.assign({ type: 'income', date, amount, category: 'Gaji' }, over || {});
function monthlyTx(vals) { // vals untuk Jun..Nov 2026 (6 bulan penuh sebelum Des)
  const months = ['2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11'];
  return vals.map((v, i) => inc(months[i] + '-10', v));
}

test('stabilitas: penghasilan hampir sama tiap bulan -> stabil, saran 3 bulan', () => {
  const D = { transactions: [inc('2026-05-02', 3000000)].concat(monthlyTx([3000000, 3100000, 2950000, 3050000, 3000000, 3020000])), targets: [] };
  const r = load(D).getIncomeStability({ now: NOW });
  assert.equal(r.ok, true);
  assert.equal(r.level, 'stabil');
  assert.equal(r.rekomendasiBulan, 3);
  assert.equal(r.months.length, 6);
});

test('stabilitas: naik-turun besar -> fluktuatif, saran 9 bulan; pembanding tanpa bulan tertinggi', () => {
  const D = { transactions: [inc('2026-05-02', 3000000)].concat(monthlyTx([2600000, 3500000, 3600000, 2500000, 3100000, 9800000])), targets: [] };
  const r = load(D).getIncomeStability({ now: NOW });
  assert.equal(r.level, 'fluktuatif');
  assert.equal(r.rekomendasiBulan, 9);
  assert.equal(r.high.ym, '2026-11');
  assert.equal(r.levelTanpaPuncak, 'stabil');                // satu bulan besar yang menyebabkan fluktuatif
  assert.equal(r.rekomendasiBulanMin, 3);
});

test('stabilitas: bulan berjalan tidak ikut, hitungKas:false dan aliran klien dikecualikan', () => {
  const tx = [inc('2026-05-02', 3000000)].concat(monthlyTx([3000000, 3000000, 3000000, 3000000, 3000000, 3000000]));
  tx.push(inc('2026-12-02', 99000000));                      // bulan berjalan
  tx.push(inc('2026-10-12', 50000000, { hitungKas: false }));
  tx.push(inc('2026-09-12', 40000000, { klien: true }));
  const r = load({ transactions: tx, targets: [] }, { isAliranKlienSafe: (t) => !!t.klien }).getIncomeStability({ now: NOW });
  assert.equal(r.level, 'stabil');
  assert.ok(r.months.every(m => m.total === 3000000));
});

test('stabilitas: data kurang dari 3 bulan penuh -> ok:false dengan alasan', () => {
  const D = { transactions: [inc('2026-10-02', 3000000), inc('2026-11-10', 3000000)], targets: [] };
  const r = load(D).getIncomeStability({ now: NOW });
  assert.equal(r.ok, false);
  assert.match(r.reason, /3 bulan/);
});

test('stabilitas: tanpa pemasukan sama sekali -> ok:false', () => {
  const r = load({ transactions: [], targets: [] }).getIncomeStability({ now: NOW });
  assert.equal(r.ok, false);
});

test('stabilitas: memakai suggestEmergencyFundTarget() dan target dana darurat bila ada', () => {
  const D = { transactions: [inc('2026-05-02', 3000000)].concat(monthlyTx([3000000, 3000000, 3000000, 3000000, 3000000, 3000000])), targets: [{ isDanaDarurat: true, amount: 20000000, saved: 5000000 }] };
  const r = load(D, { suggestEmergencyFundTarget: ({ months }) => ({ ok: true, monthlyExpenseAvg: 2000000, targetAmount: 2000000 * months }) }).getIncomeStability({ now: NOW });
  assert.equal(r.rekomendasiNominal, 6000000);
  assert.equal(r.ddTarget, 20000000);
  assert.equal(r.ddSaved, 5000000);
});

// ---------- Status proteksi ----------
test('proteksi: BPJS dari tagihan aktif; asuransi belum terlihat + ada tanggungan -> pesan', () => {
  const D = { bills: [{ name: 'bpjs', amount: 72500, freq: 'bulanan' }], transactions: [], profile: { tanggungan: 2 } };
  const r = load(D).getProteksiStatus({ now: NOW });
  assert.equal(r.bpjs.ada, true);
  assert.equal(r.bpjs.sumber, 'tagihan');
  assert.equal(r.asuransi.ada, false);
  assert.equal(r.lengkap, false);
  assert.match(r.pesan, /2 tanggungan/);
});

test('proteksi: terdeteksi dari transaksi 120 hari terakhir; transaksi lama diabaikan', () => {
  const D = { bills: [], profile: {}, transactions: [
    { type: 'expense', date: '2026-11-20', amount: 300000, subcategory: 'Asuransi' },
    { type: 'expense', date: '2026-03-01', amount: 72500, subcategory: 'Bpjs' },
  ] };
  const r = load(D).getProteksiStatus({ now: NOW });
  assert.equal(r.asuransi.ada, true);
  assert.equal(r.asuransi.sumber, 'transaksi');
  assert.equal(r.bpjs.ada, false);
});

test('proteksi: keduanya terlihat -> lengkap, tanpa pesan', () => {
  const D = { bills: [{ name: 'BPJS Kesehatan' }, { name: 'Asuransi jiwa' }], transactions: [], profile: { tanggungan: 2 } };
  const r = load(D).getProteksiStatus({ now: NOW });
  assert.equal(r.lengkap, true);
  assert.equal(r.pesan, '');
});

// ---------- Tren kekayaan bersih ----------
const snap = (date, nw, over) => Object.assign({ id: date, date, netWorth: nw }, over || {});

test('tren: rata-rata per bulan dan arah dari snapshot terakhir', () => {
  const D = { wealthSnapshots: [snap('2026-09-01', 100000000), snap('2026-10-01', 102000000), snap('2026-11-01', 101000000), snap('2026-12-01', 104000000)] };
  const r = load(D).getNetWorthTrend({ now: NOW });
  assert.equal(r.ok, true);
  assert.equal(r.delta, 4000000);
  assert.equal(r.span, 3);
  assert.equal(Math.round(r.rataPerBulan), Math.round(4000000 / 3));
  assert.equal(r.deltaTerakhir, 3000000);
  assert.equal(r.arah, 'naik');
  assert.equal(r.naikBulan, 2);
});

test('tren: snapshot awal 0/negatif dibuang; lonjakan >50% membuang titik sebelumnya', () => {
  const D = { wealthSnapshots: [snap('2026-07-05', 0), snap('2026-08-02', 28000000), snap('2026-09-01', 330000000), snap('2026-10-01', 332000000), snap('2026-11-01', 331000000)] };
  const r = load(D).getNetWorthTrend({ now: NOW });
  assert.equal(r.ok, true);
  assert.equal(r.points.length, 3);
  assert.equal(r.lonjakanDiabaikan, '2026-09-01');
  assert.equal(r.delta, 1000000);
});

test('tren: kurang dari 2 snapshot sebanding -> ok:false', () => {
  const r = load({ wealthSnapshots: [snap('2026-11-01', 100000000)] }).getNetWorthTrend({ now: NOW });
  assert.equal(r.ok, false);
  const r2 = load({ wealthSnapshots: [snap('2026-10-01', 10000000), snap('2026-11-01', 100000000)] }).getNetWorthTrend({ now: NOW });
  assert.equal(r2.ok, false);                                // satu-satunya pasangan melonjak >50%
});

test('tren: satu snapshot per bulan (yang terakhir) dan urutan input diabaikan', () => {
  const D = { wealthSnapshots: [snap('2026-11-20', 103000000), snap('2026-10-01', 100000000), snap('2026-11-01', 101000000)] };
  const r = load(D).getNetWorthTrend({ now: NOW });
  assert.equal(r.points.length, 2);
  assert.equal(r.last.netWorth, 103000000);
});

// ---------- Kaitan tampilan ----------
test('sumber: kartu Proyeksi Kas memuat blok dana musiman, dipanggil dengan guard', () => {
  const src = read('modules/shared/modules-render.js');
  assert.match(src, /typeof getDanaMusiman==='function'/);
  assert.match(src, /\$\{musimanHtml\}/);
});

test('sumber: Risk Dashboard menampilkan kartu stabilitas & proteksi tanpa menambah faktor risiko', () => {
  const src = read('modules/finance/financial-risk-dashboard-presenter.js');
  assert.match(src, /this\._stabilitasCard\(\)/);
  assert.match(src, /this\._proteksiCard\(\)/);
  const api = read('modules/finance/financial-risk-dashboard-api.js');
  // S3127: riskRegister() (Peta Risiko, daftar TERPISAH) memang membaca getIncomeStability/getProteksiStatus; yang tetap dilarang
  // adalah menambah mereka ke riskFactors()/riskLevel() (hitungan faktor risiko lama tidak boleh berubah).
  const seg = api.slice(api.indexOf('riskFactors() {'), api.indexOf('riskLevel(factors)'));
  assert.ok(seg.length > 100);
  assert.doesNotMatch(seg, /getIncomeStability|getProteksiStatus/);
});

test('sumber: Kekayaan.renderSnapshots memanggil renderTrendLine (tanpa mengubah HTML)', () => {
  const src = read('modules/shared/modules-calc.js');
  assert.match(src, /renderTrendLine\(listEl\)\{/);
  assert.match(src, /Kekayaan\.renderTrendLine\(listEl\)/);
});
