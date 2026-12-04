'use strict';
// tests/cash-projection-30hari.test.js — getCashProjection30Hari(): proyeksi saldo rolling 30 hari
// berbasis gaji mingguan (Sabtu), jatah mingguan istri (D.profile.kiriman) dan tagihan rutin tgl 1 & 5.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadSource } = require('./helpers/loadSource');

// 2026-12-04 = Jumat. Jendela 30 hari = 4 Des .. 2 Jan -> Sabtu: 5,12,19,26 Des + 2 Jan = 5.
const NOW = '2026-12-04T09:00:00';
function makeD(over) {
  return Object.assign({
    transactions: [], workDays: [], accounts: [],
    profile: { tipeGaji: 'mingguanTetap', gajiPokokMingguan: 1000000, kiriman: 300000 },
    bills: [
      { id: 'b1', name: 'Wifi', amount: 200000, freq: 'bulanan', kind: 'tagihan', nextDue: '2026-12-05' },
      { id: 'b2', name: 'Cicilan', amount: 500000, freq: 'bulanan', kind: 'tagihan', nextDue: '2027-01-01' },
    ],
  }, over || {});
}
function run(D, extra) {
  const ctx = loadSource(['modules/finance/tagihan-kalender.js', 'modules/finance/cash-projection.js'],
    Object.assign({ D, totalSaldoAkun: () => 2000000 }, extra || {}));
  return ctx.getCashProjection30Hari({ now: NOW });
}

test('30 hari: 5 Sabtu x gaji mingguan, jatah istri, tagihan tgl 1 & 5 masuk jendela', () => {
  const r = run(makeD());
  assert.equal(r.saturdayCount, 5);
  assert.equal(r.totalGaji, 5000000);
  assert.equal(r.totalKiriman, 1500000);
  assert.equal(r.totalTagihan, 700000);          // Wifi 5 Des + Cicilan 1 Jan
  assert.equal(r.tagihanAwalBulan, 700000);
  assert.equal(r.saldoProyeksi, 2000000 + 5000000 - 1500000 - 700000);
});

test('akhir bulan: saldo 31 Des dikurangi cadangan tagihan tgl 1 & 5 bulan depan', () => {
  const r = run(makeD());
  assert.equal(r.saldoAkhirBulan, 2000000 + 4000000 - 1200000 - 200000);
  assert.equal(r.cadangan, 700000);               // Cicilan 1 Jan + Wifi 5 Jan
  assert.equal(r.sisaSetelahCadangan, r.saldoAkhirBulan - 700000);
});

test('jatah istri minggu ini sudah tercatat -> tidak dihitung dua kali', () => {
  const D = makeD({ transactions: [{ type: 'expense', category: 'Kiriman istri', amount: 300000, date: '2026-12-03', accountId: 'x' }] });
  const r = run(D);
  assert.equal(r.kirimanSudahMingguIni, true);
  assert.equal(r.totalKiriman, 1200000);
});

test('gaji minggu ini sudah tercatat -> Sabtu itu tidak diestimasi lagi', () => {
  const D = makeD({ transactions: [{ type: 'income', category: 'Penghasilan', subcategory: 'Gaji toko', amount: 1000000, date: '2026-12-02', accountId: 'x' }] });
  const r = run(D);
  assert.equal(r.totalGaji, 4000000);
});

test('absensi belum di-reset: minggu berjalan memakai nominal pending (bukan estimasi)', () => {
  const D = makeD({ profile: { tipeGaji: 'harian', kiriman: 0 }, workDays: [{ date: '2026-12-01', total: 150000 }, { date: '2026-12-02', total: 150000 }], gajiMingguanHistory: [{ total: 900000 }, { total: 1100000 }] });
  const r = run(D);
  const pend = r.events.filter(e => e.type === 'gaji' && e.source === 'pending');
  assert.equal(pend.length, 1);
  assert.equal(pend[0].amount, 300000);
  assert.equal(r.weeklyEstimate, 1000000);        // rata-rata riwayat utk 4 Sabtu sisanya
  assert.equal(r.totalGaji, 300000 + 4 * 1000000);
});

test('bulananTetap: gaji masuk di tanggal gajian dalam jendela, bukan per Sabtu', () => {
  const D = makeD({ profile: { tipeGaji: 'bulananTetap', gajiBulananTetap: 6000000, gajiBulananTanggal: 25, kiriman: 0 } });
  const r = run(D);
  assert.equal(r.totalGaji, 6000000);
});

test('saldo terendah dihitung berurutan tanggal', () => {
  const D = makeD({ profile: { tipeGaji: 'harian', kiriman: 0 }, bills: [{ id: 'b', name: 'Besar', amount: 3000000, freq: 'sekali', kind: 'tagihan', nextDue: '2026-12-10' }] });
  const r = run(D);
  assert.equal(r.lowest, 2000000 - 3000000);
});

// --- S3111: skenario "bagaimana kalau" ---
function runOpt(D, opt) {
  const ctx = loadSource(['modules/finance/tagihan-kalender.js', 'modules/finance/cash-projection.js'],
    { D, totalSaldoAkun: () => 2000000 });
  return ctx.getCashProjection30Hari(Object.assign({ now: NOW }, opt));
}
test('skenario gajiFactor 0.8: gaji masa depan turun 20%, tagihan & jatah istri tidak berubah', () => {
  const base = runOpt(makeD(), {});
  const r = runOpt(makeD(), { gajiFactor: 0.8 });
  assert.equal(r.totalGaji, 4000000);
  assert.equal(r.totalKiriman, base.totalKiriman);
  assert.equal(r.totalTagihan, base.totalTagihan);
  assert.equal(r.saldoProyeksi, base.saldoProyeksi - 1000000);
});
test('skenario skipGajiWeeks 2: dua gajian terdekat hilang', () => {
  const r = runOpt(makeD(), { skipGajiWeeks: 2 });
  assert.equal(r.totalGaji, 3000000);
  assert.equal(r.saldoAkhirBulan, runOpt(makeD(), {}).saldoAkhirBulan - 2000000);
});
test('skenario default (tanpa opsi) identik dengan sebelumnya; faktor tak valid diabaikan', () => {
  const base = runOpt(makeD(), {});
  assert.equal(runOpt(makeD(), { gajiFactor: -1, skipGajiWeeks: 'x' }).saldoProyeksi, base.saldoProyeksi);
});
test('skenario tidak mengubah gaji minggu lalu yang belum di-reset', () => {
  const D = makeD({ workDays: [{ date: '2026-11-25', total: 900000 }], profile: { tipeGaji: 'harian', kiriman: 0 } });
  const a = runOpt(D, {});
  const b = runOpt(D, { gajiFactor: 0.5, skipGajiWeeks: 5 });
  const lalu = (r) => r.events.filter((e) => e.type === 'gaji' && /minggu lalu/.test(e.label)).reduce((s, e) => s + e.amount, 0);
  assert.ok(lalu(a) > 0, 'fixture harus menghasilkan gaji minggu lalu');
  assert.equal(lalu(a), lalu(b));
});
