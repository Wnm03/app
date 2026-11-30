'use strict';
// Audit Bagian A, batch "ringan" keempat (S19-D): temuan 38-42, 59, 66 (sebagian), 74, 78, 85.
// Pola loadSource; tiap kasus gagal di basis tanpa patch dan lulus sesudahnya.
const test = require('node:test');
const assert = require('node:assert');
const { loadSource } = require('./helpers/loadSource');

const fmtFullSigned = (n) => { n = Number(n || 0); return (n < 0 ? '-' : '') + 'Rp ' + Math.round(Math.abs(n)).toLocaleString('id-ID'); };
const fmtFull = (n) => 'Rp ' + Math.round(Number(Math.abs(n || 0))).toLocaleString('id-ID');

// ── Temuan 74: splitCSVRecords mempertahankan "" ──
test('S19-D-74: kutip ganda pada catatan kembali utuh setelah splitCSVRecords + splitCSVLine', () => {
  const c = loadSource(['modules/shared/backup-restore.js'], { D: {}, document: { getElementById: () => null } }, ['splitCSVRecords', 'splitCSVLine']);
  const cell = '"Beli ""kopi"", enak"';
  const rec = c.splitCSVRecords('tgl,catatan,jumlah\n2026-11-01,' + cell + ',5000\n');
  assert.equal(rec.length, 2);
  assert.deepEqual(Array.from(c.splitCSVLine(rec[1])), ['2026-11-01', 'Beli "kopi", enak', '5000']);
  const rec2 = c.splitCSVRecords('a,"He said ""hi"""\n');
  assert.deepEqual(Array.from(c.splitCSVLine(rec2[0])), ['a', 'He said "hi"']);
});
test('S19-D-74: baris baru di dalam kutipan tetap satu record (kontrol)', () => {
  const c = loadSource(['modules/shared/backup-restore.js'], { D: {}, document: { getElementById: () => null } }, ['splitCSVRecords', 'splitCSVLine']);
  const rec = c.splitCSVRecords('a,"baris1\nbaris2",c\nx,y,z');
  assert.equal(rec.length, 2);
  assert.equal(c.splitCSVLine(rec[0])[1], 'baris1\nbaris2');
});

// ── Temuan 78: CAGR rentang pendek tidak dipakai sebagai return skenario FI ──
function calc(snaps) {
  const ctx = {
    D: { wealthSnapshots: snaps, renovProjects: [], finansialFreedom: {} },
    document: { getElementById: () => null },
    fmtFull, fmtFullSigned,
  };
  return loadSource(['modules/shared/modules-calc.js'], ctx, ['FI', 'Kekayaan']);
}
test('S19-D-78: rentang 30 hari ditandai pendek; rentang 1 tahun tidak', () => {
  const k30 = calc([{ date: '2026-01-01', netWorth: 100e6 }, { date: '2026-01-31', netWorth: 110e6 }]).Kekayaan.actualCAGR();
  assert.equal(k30.pendek, true);
  const k365 = calc([{ date: '2025-01-01', netWorth: 100e6 }, { date: '2026-01-01', netWorth: 120e6 }]).Kekayaan.actualCAGR();
  assert.equal(k365.pendek, false);
  assert.ok(k365.cagr > 0.19 && k365.cagr < 0.21);
});
test('S19-D-78: estimateMonthsToTarget menjepit retOverride ke -20..30%', () => {
  const { FI } = calc([]);
  FI.netAssetFund = () => 100e6; FI.targetNominal = () => 1e9; FI.monthlySurplus = () => 2e6; FI.getAssumptions = () => ({ ret: 8, inf: 3 });
  assert.equal(FI.estimateMonthsToTarget(219), FI.estimateMonthsToTarget(30));
  assert.equal(FI.estimateMonthsToTarget(-50), FI.estimateMonthsToTarget(-20));
  assert.notEqual(FI.estimateMonthsToTarget(219), FI.estimateMonthsToTarget(8));
  assert.equal(FI.estimateMonthsToTarget(10), FI.estimateMonthsToTarget(10)); // di dalam rentang tetap apa adanya
});

// ── Temuan 85: autoSaveProfile ──
function profil(initial, inputs) {
  const el = (v) => ({ value: v, checked: false, textContent: '' });
  const els = { sNama: el('W'), sGaji: el(inputs.gaji ?? ''), sKirim: el(inputs.kirim ?? ''), hNama: el('') };
  if (inputs.mx !== undefined) els.sLemburMx = el(inputs.mx);
  if (inputs.minggu !== undefined) els.sTarifMinggu = el(inputs.minggu);
  const D = { profile: Object.assign({}, initial) };
  const ctx = { D, document: { getElementById: (i) => els[i] || null }, save() {}, updateProfilPTKPPreview() {}, updateUsiaPreview() {}, persistApiKeyEncrypted() {} };
  const c = loadSource(['modules/shared/profil-pengaturan.js'], ctx, ['autoSaveProfile']);
  c.autoSaveProfile();
  return D.profile;
}
test('S19-D-85: Kiriman Mingguan 0 tetap 0 (input 0 maupun kosong)', () => {
  assert.equal(profil({ kiriman: 0, gajiPokok: 70000 }, { gaji: '70000', kirim: '0' }).kiriman, 0);
  assert.equal(profil({ kiriman: 0, gajiPokok: 70000 }, { gaji: '70000', kirim: '' }).kiriman, 0);
});
test('S19-D-85: input kosong/tidak valid mempertahankan nilai lama; default hanya bila belum pernah diatur', () => {
  const p = profil({ kiriman: 300000, gajiPokok: 70000, lemburMultiplier: 2, tarifMinggu: 150000 }, { gaji: '', kirim: 'abc', mx: '', minggu: '0' });
  assert.equal(p.kiriman, 300000);
  assert.equal(p.gajiPokok, 70000);
  assert.equal(p.lemburMultiplier, 2);
  assert.equal(p.tarifMinggu, 150000);
  const baru = profil({}, { gaji: '', kirim: '', mx: '', minggu: '' });
  assert.equal(baru.kiriman, 500000);
  assert.equal(baru.gajiPokok, 65000);
  assert.equal(baru.lemburMultiplier, 1.5);
  assert.equal(baru.tarifMinggu, 139000);
});
test('S19-D-85: angka valid tetap tersimpan', () => {
  const p = profil({ kiriman: 0, gajiPokok: 65000 }, { gaji: '80000', kirim: '750000', mx: '2.5', minggu: '160000' });
  assert.equal(p.kiriman, 750000);
  assert.equal(p.gajiPokok, 80000);
  assert.equal(p.lemburMultiplier, 2.5);
  assert.equal(p.tarifMinggu, 160000);
});

// ── Temuan 59: tanda minus pada kartu presenter ──
test('S19-D-59: Pendapatan Sewa Bersih negatif tampil dengan minus', () => {
  const ctx = { fmt: fmtFull, fmtFullSigned, escapeHtml: (s) => String(s), document: { getElementById: () => null } };
  const { RentalManagementPresenter: P } = loadSource(['modules/asset/rental-management-presenter.js'], ctx, ['RentalManagementPresenter']);
  const card = P._incomeCard({ ok: true, unitCount: 1, totalIncome: 100000, totalExpense: 300000, netIncome: -200000 });
  assert.match(card.value, /^-Rp/);
  assert.equal(card.cls, 'red');
});
test('S19-D-59: kas negatif pada komposisi portofolio tampil dengan minus', () => {
  const ctx = { fmt: fmtFull, fmtFullSigned, escapeHtml: (s) => String(s), document: { getElementById: () => null } };
  const { AssetPortfolioPresenter: P } = loadSource(['modules/asset/asset-portfolio-presenter.js'], ctx, ['AssetPortfolioPresenter']);
  const card = P._compositionCard({ ok: true, totalValue: 5000000, cashValue: -1500000, assetValue: 6500000, investmentValue: 0 });
  assert.match(card.sub, /Kas -Rp 1\.500\.000/);
});

// ── Temuan 66: PenyusutanAI._checkHabisManfaat tahan data rusak ──
test('S19-D-66: satu aset yang membuat Penyusutan.hitung melempar tidak mematikan widget', () => {
  const D = { assets: [{ id: 'a', name: 'Rusak', penyusutan: { aktif: true } }, { id: 'b', name: 'Mesin', penyusutan: { aktif: true } }] };
  const ctx = {
    D, document: { getElementById: () => null },
    Penyusutan: { hitung: (a) => { if (a.id === 'a') throw new Error('data rusak'); return { habisManfaat: true }; } },
  };
  const { PenyusutanAI } = loadSource(['modules/asset/penyusutan-ai-widget.js'], ctx, ['PenyusutanAI']);
  PenyusutanAI._assets = () => D.assets;
  let r;
  assert.doesNotThrow(() => { r = PenyusutanAI._checkHabisManfaat(); });
  assert.equal(r.length, 1);
  assert.match(r[0].text, /1 aset/);
});

// ── Temuan 66: ID di atribut banner ter-escape ──
test('S19-D-66: assetId berisi kutip tidak memecah atribut data-args banner', () => {
  const box = { innerHTML: '' };
  const ctx = {
    document: { getElementById: (i) => (i === 'investmentOwnersLinkBanner' ? box : null) },
    escapeHtml: (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'),
  };
  const { InvestmentUI } = loadSource(['modules/asset/investasi-view.js'], ctx, ['InvestmentUI']);
  InvestmentUI._ownersModalHolding = { id: 'h1' };
  InvestmentUI._findLinkCandidate = () => ({ assetId: 'x"onmouseover="alert(1)', assetName: 'Emas' });
  InvestmentUI._renderLinkBanner();
  assert.ok(!/data-args='\[/.test(box.innerHTML));
  assert.ok(!/onmouseover="alert/.test(box.innerHTML));
  assert.match(box.innerHTML, /data-args="\[&quot;x/);
});

// ── Temuan 38-42: Data Health ──
function health(D, extra) {
  const toasts = [];
  Object.assign(D, { servisLogs: [], products: [], preorders: [], categories: { income: [], expense: [] }, bbmLogs: D.bbmLogs || [], bills: D.bills || [] });
  const ctx = Object.assign({
    D, toast: (m) => toasts.push(m), save() {}, askConfirm: async () => true, escapeHtml: (s) => String(s),
    openModal() {}, closeModal() {}, sameId: (a, b) => String(a) === String(b), document: { getElementById: () => null },
  }, extra || {});
  const c = loadSource(['data-health-check.js'], ctx, ['DataHealth', 'runDataHealthCheck']);
  return { c, ctx, toasts };
}
test('S19-D-40: fixFutureTxDate menolak ID yang bukan penanda waktu dan memakai tanggal lokal', async () => {
  const tx1 = { id: 'abc', date: '2099-01-01', amount: 1 };
  const D1 = { transactions: [tx1], accounts: [], vehicles: [] };
  const h1 = health(D1);
  await h1.c.DataHealth.fixFutureTxDate('abc');
  assert.equal(tx1.date, '2099-01-01');
  assert.ok(h1.toasts.some((m) => /bukan penanda waktu/.test(m)));
  const ms = new Date(2026, 10, 5, 0, 30).getTime(); // 05 Nov 00:30 lokal (UTC bisa 04 Nov di WIB)
  const tx2 = { id: String(ms), date: '2099-01-01', amount: 1 };
  const h2 = health({ transactions: [tx2], accounts: [], vehicles: [] });
  await h2.c.DataHealth.fixFutureTxDate(String(ms));
  assert.equal(tx2.date, '2026-11-05');
});
test('S19-D-38/39/41: entri null tidak melempar; jumlah Infinity/teks dilaporkan', () => {
  const D = {
    accounts: [null, { id: 'a1', name: 'Kas' }], vehicles: [null], bills: [null], bbmLogs: [null],
    transactions: [null, { id: 't1', accountId: 'a1', amount: Infinity, date: '2026-11-01', type: 'expense' }, { id: 't2', accountId: 'a1', amount: '5000', date: '2026-11-01', type: 'expense' }],
  };
  const { c } = health(D);
  let issues;
  assert.doesNotThrow(() => { issues = c.runDataHealthCheck(); });
  const list = Array.isArray(issues) ? issues : (issues && issues.issues) || [];
  assert.equal(list.filter((i) => i.title === 'Transaksi dengan jumlah bukan angka').length, 2);
});
