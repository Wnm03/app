'use strict';
// Audit Bagian A, batch "ringan" kedua (S19-C): temuan 21, 22, 33, 62, 63, 64, 65, 79, 86, 94.
// Pola loadSource; tiap kasus gagal di basis tanpa patch dan lulus sesudahnya.
const test = require('node:test');
const assert = require('node:assert');
const { loadSource } = require('./helpers/loadSource');

// ── Temuan 21: filter tersimpan (proyek/sumber/servis) membuka panel ──
function panelOpenedFor(prefs) {
  const panel = { style: { display: 'none' } };
  const els = { keuFilterPanel: panel };
  const ctx = {
    D: { accounts: [], categories: { income: [], expense: [] } },
    localStorage: { getItem: () => JSON.stringify(prefs), setItem() {} }, populateSubSelect() {},
    document: { getElementById: (id) => els[id] || null, querySelectorAll: () => [] },
    window: {},
  };
  const { loadKeuFilterPrefsIntoDOM } = loadSource(['modules/finance/filter-laporan.js'], ctx, ['loadKeuFilterPrefsIntoDOM']);
  loadKeuFilterPrefsIntoDOM();
  return panel.style.display === 'block';
}
test('S19-C-21: filter proyek/sumber/serviceCategory/serviceComponent membuka panel', () => {
  for (const k of ['proyek', 'sumber', 'serviceCategory', 'serviceComponent']) {
    assert.equal(panelOpenedFor({ [k]: 'x' }), true, k);
  }
});
test('S19-C-21: tanpa filter aktif panel tetap tertutup (kontrol)', () => {
  assert.equal(panelOpenedFor({ proyek: 'semua', sumber: 'semua' }), false);
});

// ── Temuan 22: pesan toast Renovasi tidak ter-escape ganda ──
test('S19-C-22: nama item/proyek berisi & tampil apa adanya di toast', () => {
  const toasts = [];
  const els = {
    txAddRenov: { checked: true }, txRenovPanel: { style: { display: 'block' } },
    txRenovProject: { value: 'p1', options: [] }, txAmt: { value: '1000' },
    txDate: { value: '2026-11-01' }, txAcc: { value: 'a1' },
  };
  const D = { renovProjects: [{ id: 'p1', name: 'Dapur & Kamar', items: [] }] };
  const ctx = {
    D, window: {}, document: { getElementById: (id) => els[id] || null },
    sameId: (a, b) => String(a) === String(b), evalAmtExpr() {}, uid: () => 'i1', todayStr: () => '2026-11-01',
    save: () => true, closeModal() {}, renderDashboard() {}, toast: (m) => toasts.push(m),
    escapeHtml: (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;'),
  };
  const api = loadSource(['modules/finance/tx-renov.js'], ctx, ['handleTxRenovBelumDibeli', 'setTxRenovStatus']);
  api.setTxRenovStatus('belum');
  const r = api.handleTxRenovBelumDibeli('Cat & Plafon', 'Renovasi');
  assert.ok(r);
  assert.ok(toasts.length === 1, 'satu toast');
  assert.ok(toasts[0].includes('Cat & Plafon') && toasts[0].includes('Dapur & Kamar'));
  assert.ok(!toasts[0].includes('&amp;'), 'tidak ter-escape ganda');
});

// ── Temuan 33: TitipanSync.reconcileAccounts menjaga saldo NaN / negatif ──
function syncWith(balance, existingDebts) {
  const D = { accounts: [{ id: 'acc1', name: 'Rek' }], assets: [], debts: existingDebts || [] };
  const writer = {
    add: (k, v) => D[k].push(v),
    updateById: (k, id, fn) => { const i = D[k].find((x) => x.id === id); if (i) fn(i); },
    replace: (k, arr) => { D[k] = arr; },
  };
  const ctx = {
    D, window: {}, recalcAccBalance: () => balance, uid: () => 'd1', todayStr: () => '2026-11-29',
    MultiOwnerEngine: { getOwners: () => ({ ok: true, owners: [{ ownerId: 'o1', ownerName: 'Budi', porsi: 50, isSelf: false }] }) },
    BillDebtPiutangCanonicalWriter: writer,
  };
  const { TitipanSync } = loadSource(['modules/finance/titipan-sync.js'], ctx, ['TitipanSync']);
  TitipanSync.reconcileAccounts();
  return D.debts;
}
test('S19-C-33: saldo NaN tidak membuat utang bernilai NaN', () => {
  const debts = syncWith(NaN, []);
  assert.ok(debts.every((d) => Number.isFinite(d.nilai)), JSON.stringify(debts));
});
test('S19-C-33: saldo NaN membiarkan utang yang sudah ada apa adanya', () => {
  const debts = syncWith(NaN, [{ id: 'x', name: 'Budi', nilai: 500, lunas: false, linkedAccountId: 'acc1', linkedOwnerId: 'o1' }]);
  assert.equal(debts.length, 1);
  assert.equal(debts[0].nilai, 500);
  assert.equal(debts[0].lunas, false);
});
test('S19-C-33: saldo negatif menghasilkan nilai 0 dan lunas', () => {
  const debts = syncWith(-1000, []);
  assert.equal(debts.length, 1);
  assert.equal(debts[0].nilai, 0);
  assert.equal(debts[0].lunas, true);
});
test('S19-C-33: saldo normal tetap dihitung (kontrol)', () => {
  const debts = syncWith(1000, []);
  assert.equal(debts[0].nilai, 500);
  assert.equal(debts[0].lunas, false);
});

// ── Temuan 62: GoldZakat hanya menghitung emas SELF, bukan migrasi/tertaut Holding ──
test('S19-C-62: emas INVESTOR, migrasi, dan tertaut Holding tidak ikut', () => {
  const emas = (o) => Object.assign({ jenis: 'Emas/Logam Mulia', goldKadar: 999, goldBeratGram: 10, nilai: 1000, modalInvestasi: 900 }, o);
  const D = { assets: [emas({ id: 1 }), emas({ id: 2, owner: 'INVESTOR' }), emas({ id: 3, _migratedToInvestmentId: 'h1' }), emas({ id: 4, investmentId: 'h2' }), emas({ id: 5, goldKadar: 0, nilai: 777 })] };
  const ctx = { D, window: {}, isAssetOwnershipSelf: (a) => a.owner !== 'INVESTOR' };
  const { GoldZakat } = loadSource(['modules/asset/aset-emas-impor.js'], ctx, ['GoldZakat']);
  assert.equal(GoldZakat._goldAssetsLengkap().length, 1);
  assert.equal(GoldZakat.totalGramApaAdanya(), 10);
  assert.equal(GoldZakat._goldAssetsTanpaData().length, 1);
  assert.equal(GoldZakat.totalNilaiSekarang(1000), Math.round(10 * 0.999 * 1000 * 1e6) / 1e6 + 777);
});

// ── Temuan 63: AsetKeluarga.carNotes dan PropertyManagementAPI hanya aset SELF ──
test('S19-C-63: carNotes tidak menghitung aset kendaraan INVESTOR', () => {
  const D = {
    vehicles: [{ id: 'v1' }],
    assets: [{ id: 1, jenis: 'Kendaraan', nilai: 1000000 }, { id: 2, jenis: 'Kendaraan', nilai: 500000, owner: 'INVESTOR' }],
  };
  const ctx = { D, window: {}, isVehicleOwnershipSelf: () => true, isAssetOwnershipSelf: (a) => a.owner !== 'INVESTOR' };
  const { AsetKeluarga } = loadSource(['modules/asset/aset-keluarga.js'], ctx, ['AsetKeluarga']);
  const r = AsetKeluarga.carNotes();
  assert.equal(r.jumlahKendaraan, 1);
  assert.equal(r.jumlahAsetKendaraan, 1);
  assert.equal(r.nilaiTercatat, 1000000);
});
test('S19-C-63: portfolioValue properti tidak menghitung aset INVESTOR', () => {
  const D = { assets: [{ id: 1, jenis: 'Rumah', nilai: 500e6 }, { id: 2, jenis: 'Rumah', nilai: 500e6, owner: 'INVESTOR' }] };
  const ctx = { D, window: {}, PajakAset: { JENIS_PROPERTI: ['Rumah'] }, isAssetOwnershipSelf: (a) => a.owner !== 'INVESTOR' };
  const { PropertyManagementAPI } = loadSource(['modules/asset/property-management-api.js'], ctx, ['PropertyManagementAPI']);
  const r = PropertyManagementAPI.portfolioValue();
  assert.equal(r.count, 1);
  assert.equal(r.totalValue, 500e6);
});

// ── Temuan 64: allocationBreakdown dengan kas negatif ──
test('S19-C-64: kas negatif tidak membuat persen kategori lain > 100', () => {
  const { AssetPortfolioAPI } = loadSource(['modules/asset/asset-portfolio-api.js'], { D: { assets: [] }, window: {} }, ['AssetPortfolioAPI']);
  AssetPortfolioAPI.portfolioComposition = () => ({ ok: true, cashValue: -5e6, assetValue: 100e6, investmentValue: 0, totalValue: 95e6 });
  const r = AssetPortfolioAPI.allocationBreakdown();
  const fisik = r.breakdown.find((x) => x.category === 'Aset Fisik');
  const kas = r.breakdown.find((x) => x.category === 'Kas / Akun');
  assert.equal(fisik.pct, 100);
  assert.equal(kas.pct, 0);
  assert.equal(kas.negatif, true);
  assert.ok(r.breakdown.every((x) => x.pct >= 0 && x.pct <= 100));
});

// ── Temuan 65: CAGR hanya untuk umur >= 1 tahun; InvestAI dana darurat tanpa NaN ──
function loadInvestment(today) {
  const ctx = { D: { investments: [] }, window: {}, todayStr: () => today };
  return loadSource(['modules/asset/investasi.js'], ctx, ['Investment']).Investment;
}
test('S19-C-65: kenaikan 1% dalam 1 hari tidak jadi CAGR ribuan persen', () => {
  const Inv = loadInvestment('2026-11-29');
  Inv.holdingCost = () => 100; Inv.holdingValue = () => 101;
  assert.equal(Inv.holdingYieldPct({ purchaseDate: '2026-11-28' }), null);
  assert.equal(Inv.holdingYieldPct({ purchaseDate: '2026-06-01' }), null);
});
test('S19-C-65: umur >= 1 tahun tetap dihitung (kontrol)', () => {
  const Inv = loadInvestment('2026-01-01');
  Inv.holdingCost = () => 100; Inv.holdingValue = () => 110;
  const y = Inv.holdingYieldPct({ purchaseDate: '2025-01-01' });
  assert.ok(Math.abs(y - 10) < 1e-9, String(y));
});
test('S19-C-65: InvestAI dana darurat dengan saved undefined tidak menulis NaN (kontrol)', () => {
  const ctx = { D: { targets: [{ isDanaDarurat: true, amount: 1000 }] }, window: {} };
  const { InvestAI } = loadSource(['modules/asset/invest-ai-widget.js'], ctx, ['InvestAI']);
  const r = InvestAI._checkDanaDarurat();
  assert.ok(r.every((x) => !String(x.text).includes('NaN')));
});

// ── Temuan 79: Self Reward dibatasi 0..100 / 0..365 ──
test('S19-C-79: persen dan hari tenggang dijepit ke batas atas', () => {
  const ctx = { D: { selfReward: { level1Pct: 5, level2Pct: 50, level3Pct: 500, graceDaysUtang: 9999, graceDaysTagihan: 3 } }, window: {}, save() {} };
  const { SelfReward } = loadSource(['modules/self-reward/self-reward-engine.js'], ctx, ['SelfReward']);
  const s = SelfReward.getSettings();
  assert.equal(s.level3Pct, 100);
  assert.equal(s.graceDaysUtang, 365);
  assert.equal(s.level2Pct, 50);
  assert.equal(s.graceDaysTagihan, 3);
  assert.equal(SelfReward.maxRewardForLevel(3, 1000000), 1000000);
});

// ── Temuan 86: kartu cicilan tanpa NaN% / persen negatif ──
function cicilanHtml(b) {
  const ctx = {
    D: {}, window: {}, escapeHtml: (s) => String(s == null ? '' : s), fmt: (n) => String(n), fmtFull: (n) => String(n),
    todayStr: () => '2026-11-29', CAT_ICON: {}, Kategori: {}, getBillPaidThisPeriodInfo: () => null, getBillAnomalyInfo: () => null, billFilterBulan: 'all', billFilterTahun: 'all',
  };
  const { renderBillItemHtml } = loadSource(['modules/shared/modules-render.js'], ctx, ['renderBillItemHtml']);
  const base = { id: 'b1', name: 'Motor', kind: 'cicilan', amount: 100, freq: 'bulanan', _dateForFilter: '2026-12-01', nextDue: '2026-12-01' };
  return renderBillItemHtml(Object.assign(base, b), new Date('2026-11-29'), {});
}
test('S19-C-86: sisaTenor undefined tidak menampilkan NaN', () => {
  const html = cicilanHtml({ tenor: 12 });
  assert.ok(!html.includes('NaN'), 'tanpa NaN');
});
test('S19-C-86: sisaTenor melebihi tenor tidak menampilkan angka/persen negatif', () => {
  const html = cicilanHtml({ tenor: 12, sisaTenor: 15 });
  assert.ok(!html.includes('ke--'), 'tidak "ke--3"');
  assert.ok(!html.includes('-25%'), 'tidak persen negatif');
});
test('S19-C-86: sisaTenor normal tetap tampil (kontrol)', () => {
  const html = cicilanHtml({ tenor: 12, sisaTenor: 9 });
  assert.ok(html.includes('Cicilan ke-3 dari 12x') && html.includes('25%'));
});

// ── Temuan 94: harga item Renovasi dibulatkan ke rupiah utuh ──
test('S19-C-94: saveItem membulatkan harga 100,4 menjadi 100', () => {
  const vals = {
    renovItemName: 'Keramik', renovItemUkuran: '', renovItemHarga: '100.4', renovItemHargaTotal: '', renovItemCat: 'Bahan',
    renovItemAcc: 'a1', renovItemTglBayar: '2026-11-29', renovItemNote: '',
  };
  const el = (id) => (id === 'renovItemHargaTotalToggle' ? { checked: false } : { value: vals[id] || '', style: {}, checked: false });
  const p = { id: 'p1', name: 'Rumah', items: [] };
  const ctx = {
    D: { renovProjects: [p], accounts: [{ id: 'a1' }] }, window: {}, document: { getElementById: el },
    sameId: (a, b) => String(a) === String(b), evalAmtExpr() {}, uid: () => 'i1', todayStr: () => '2026-11-29',
    save: () => true, closeModal() {}, toast() {}, refreshAfterMutation() {}, askConfirm: async () => true,
  };
  const { Renov } = loadSource(['modules/home/renovasi.js'], ctx, ['Renov']);
  Renov.curId = 'p1'; Renov.editItemId = null; Renov.render = () => {}; Renov.openDetail = () => {};
  Renov.saveItem();
  assert.equal(p.items.length, 1);
  assert.equal(p.items[0].harga, 100);
});
