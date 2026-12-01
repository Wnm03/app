'use strict';
// R9 — temuan #44 + #51: satu populasi aset SELF yang belum pindah/tertaut
// ke Holding dan satu kalkulasi porsi sendiri dipakai Dashboard, Performa,
// Laporan, Insight, Penyusutan, serta proyeksi nilai.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadSource } = require('./helpers/loadSource');

function makeCtx(D, extra = {}) {
  const els = Object.create(null);
  const document = {
    getElementById(id) {
      if (!els[id]) els[id] = {
        id, textContent: '', innerHTML: '',
        classList: { add() {}, remove() {}, toggle() {} },
        style: {},
      };
      return els[id];
    },
  };
  const ctx = loadSource([
    'modules/shared/ownership-engine.js',
    'modules/shared/multi-owner-engine.js',
    'modules/asset/aset-owners.js',
    'modules/asset/aset.js',
    'modules/asset/aset-reports.js',
    'modules/asset/aset-misc.js',
    'modules/asset/penyusutan-ai-widget.js',
  ], {
    D,
    document,
    todayStr: () => '2026-11-29',
    // Waktu dibekukan ke 29 Nov 2026 (sama dengan todayStr) supaya nilai penyusutan harapan tidak bergeser tiap bulan.
    Date: class extends Date { constructor(...a) { a.length ? super(...a) : super(2026, 10, 29, 12); } static now() { return new Date(2026, 10, 29, 12).getTime(); } },
    dateToISO: (d) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`,
    fmt: (n) => `Rp${Math.round(n || 0)}`,
    fmtFull: (n) => `Rp${Math.round(n || 0)}`,
    fmtFullSigned: (n) => `${n >= 0 ? '+' : ''}Rp${Math.round(n || 0)}`,
    escapeHtml: (s) => String(s),
    sameId: (a,b) => String(a) === String(b),
    parsePzNum: (v) => Number(v),
    parseDecStr: (v) => Number(v),
    save: () => true,
    toast: () => {},
    uid: () => 'test-id',
    ...extra,
  }, ['Aset','OwnershipEngine','MultiOwnerEngine','isAssetOwnershipSelf','Penyusutan','LaporanAset','AssetInsight','PenyusutanAI','predictAssetValue']);
  return { ctx, els };
}

function owners60() {
  return [
    { ownerId: 'SELF', ownerName: 'Saya', porsi: 60, isSelf: true },
    { ownerId: 'OTHER', ownerName: 'Mitra', porsi: 40, isSelf: false },
  ];
}

function fixture() {
  return {
    assets: [
      { id:'shared', name:'Aset Patungan', jenis:'Tanah', nilai:1000000, modalInvestasi:800000, tanggal:'2025-01-01', owners:owners60(), penyusutan:{aktif:true,metode:'garisLurus',umurManfaatTahun:4,nilaiResidu:0} , accountId:'acc1' },
      { id:'migrated', name:'Sudah Holding', jenis:'Saham', nilai:500000, modalInvestasi:400000, zakatable:true, _migratedToInvestmentId:'h1' },
      { id:'linked', name:'Tertaut Holding', jenis:'Emas', nilai:250000, modalInvestasi:200000, investmentId:'h2' },
      { id:'investor', name:'Milik Investor', jenis:'Rumah/Bangunan', nilai:300000, modalInvestasi:200000, ownership:'INVESTOR', penyusutan:{aktif:true,metode:'manual'}, accountId:'acc2' },
    ],
    accounts:[{id:'acc1',name:'Akun aset'},{id:'acc2',name:'Akun investor'}],
    transactions:[
      {id:'t1',accountId:'acc1',type:'income',amount:1000},
      {id:'t2',accountId:'acc1',type:'income',amount:'2000'},
      {id:'t3',accountId:'acc1',type:'income',amount:9000,hitungKas:false},
      {id:'t4',accountId:'acc1',type:'expense',amount:'500'},
      {id:'t5',accountId:'acc2',type:'income',amount:7000},
    ],
  };
}

test('#44: totalValue dan investmentPerformance memakai nilai + modal porsi sendiri, serta mengecualikan aset yang sudah di Holding', () => {
  const D = fixture();
  const { ctx } = makeCtx(D);
  const perf = ctx.Aset.investmentPerformance();
  assert.equal(ctx.Aset.totalValue(), 600000);
  assert.equal(perf.holdingsCount, 1);
  assert.equal(perf.totalNilai, 600000);
  assert.equal(perf.totalModal, 480000);
  assert.equal(perf.gain, 120000);
  assert.equal(perf.tracked[0].buku, 480000);
});

test('#44: Dashboard Aset menghitung porsi pasar, porsi modal, dan kategori dengan basis yang sama', () => {
  const D = fixture();
  const { ctx, els } = makeCtx(D);
  ctx.Aset.renderDashboard();
  assert.equal(els.assetDashTotal.textContent, 'Rp600000');
  assert.equal(els.assetDashBuku.textContent, 'Rp480000');
  assert.match(els.assetDashKategori.innerHTML, /Rp600000/);
});

test('#51: Laporan Aset memakai populasi SSOT dan porsi sendiri untuk daftar, nilai, ringkasan, dan penyusutan', () => {
  const D = fixture();
  const { ctx } = makeCtx(D);
  const report = ctx.LaporanAset.build();
  assert.deepEqual(report.daftarAset.map(a => a.id), ['shared']);
  assert.equal(report.daftarAset[0].nilai, 600000);
  assert.equal(report.nilaiAset.totalPasar, 600000);
  assert.equal(report.nilaiAset.totalBuku, 480000);
  assert.equal(report.ringkasanKekayaan.jumlahAset, 1);
  assert.equal(report.penyusutan.jumlahAktif, 1);
  assert.equal(Math.round(report.penyusutan.totalBukuSekarang), 260000);
  assert.equal(Math.round(report.penyusutan.totalAkumulasi), 220000);
});

test('#51: kartu Penyusutan hanya merender populasi aset sendiri dan menampilkan nilai buku porsi sendiri', () => {
  const D = fixture();
  const { ctx, els } = makeCtx(D);
  ctx.Penyusutan.renderList();
  assert.match(els.assetPenyusutanList.innerHTML, /Aset Patungan/);
  assert.doesNotMatch(els.assetPenyusutanList.innerHTML, /Milik Investor|Sudah Holding|Tertaut Holding/);
  assert.match(els.assetPenyusutanList.innerHTML, /Nilai Buku Sekarang \(porsi sendiri\): Rp260000/);
  assert.equal(Math.round(Number(els.assetPenyusutanTotalBuku.textContent.replace(/\D/g,''))), 260000);
});

test('#51: Insight dan predictAssetValue konsisten dengan totalValue untuk aset patungan', () => {
  const D = fixture();
  const { ctx, els } = makeCtx(D);
  const insights = ctx.AssetInsight.compute();
  assert.ok(insights.some(s => /Aset Patungan/.test(s)));
  assert.deepEqual(ctx.PenyusutanAI._assets().map(a => a.id), ['shared']);
  ctx.AssetInsight.render();
  assert.match(els.assetInsightBody.innerHTML, /Rp600000/);
  assert.match(els.assetInsightBody.innerHTML, /Total nilai 1 aset tercatat/);
  const forecast = ctx.predictAssetValue({assetId:'shared',monthsAhead:12});
  assert.equal(forecast.nilaiSaatIni, 600000);
  assert.equal(Math.round(forecast.nilaiPrediksi), 140000);
});

test('#51: riwayat laporan hanya memakai akun dari populasi aset sendiri, angka dijumlah numerik, dan hitungKas:false dikecualikan', () => {
  const D = fixture();
  const { ctx } = makeCtx(D);
  const history = ctx.LaporanAset.riwayatTransaksi();
  assert.equal(history.akunTertaut.length, 1);
  assert.equal(history.akunTertaut[0].totalMasuk, 3000);
  assert.equal(history.akunTertaut[0].totalKeluar, 500);
  assert.equal(history.totalTx, 3);
});
