'use strict';
// tests/s3114-polis-pajak-skenario.test.js
// S3114: (1) getDanaMusiman membaca nominal pajak/uji kendaraan yang SUDAH ada (biayaTahunan, biayaLimaTahun, biayaUji),
//        (2) skenario pengeluaran tak terduga di getCashProjection30Hari, (3) data polis resmi (D.profile.polis)
//        -> getProteksiStatus + CRUD di modules/finance/polis-proteksi.js. 2026-12-04 = Jumat.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadSource } = require('./helpers/loadSource');

const NOW = '2026-12-04T09:00:00';
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
function load(D, extra) {
  return loadSource(['modules/finance/tagihan-kalender.js', 'modules/finance/cash-projection.js'],
    Object.assign({ D, totalSaldoAkun: () => 0, isAliranKlienSafe: () => false }, extra || {}));
}
function loadPolis(D, extra) {
  const saved = { n: 0 };
  const api = loadSource(['modules/finance/tagihan-kalender.js', 'modules/finance/cash-projection.js', 'modules/finance/polis-proteksi.js'],
    Object.assign({ D, totalSaldoAkun: () => 0, isAliranKlienSafe: () => false, save: () => { saved.n++; }, uid: (() => { let i = 0; return () => 'p' + (++i); })() }, extra || {}));
  api.__saved = saved;
  return api;
}

// ---------- (1) Dana musiman membaca nominal pajak kendaraan ----------
test('dana musiman: pajak tahunan dgn biayaTahunan -> ikut dihitung (bukan "belum ada nominal")', () => {
  const D = { bills: [], vehicles: [{ id: 'v1', name: 'Vario 125', pajakTahunanTgl: '2027-08-08', biayaTahunan: 229500, pajakLimaTahunTgl: '2027-08-08', biayaLimaTahun: 0 }] };
  const r = load(D).getDanaMusiman({ now: NOW });
  assert.equal(r.items.length, 1);
  assert.equal(r.items[0].amount, 229500);
  assert.equal(r.items[0].months, 9);                       // 4 Des 2026 -> 8 Agu 2027 = 8,1 bulan -> 9
  assert.equal(Math.round(r.perBulan), Math.round(229500 / 9));
  assert.equal(r.tanpaNominal.length, 0);                   // 5 tahunan sama tanggal -> tidak dobel
});

test('dana musiman: 5 tahunan beda tanggal & tanpa biaya -> tanpaNominal; uji kelayakan bernominal ikut', () => {
  const D = { bills: [], vehicles: [{ id: 'v2', name: 'Grandmax', pajakLimaTahunTgl: '2027-03-01', biayaLimaTahun: 0, ujiKelayakanTgl: '2027-02-10', biayaUji: 90000 }] };
  const r = load(D).getDanaMusiman({ now: NOW });
  assert.equal(r.items.length, 1);
  assert.match(r.items[0].name, /uji kelayakan/i);
  assert.equal(r.tanpaNominal.length, 1);
  assert.equal(r.tanpaNominal[0].label, 'pajak 5 tahunan');
});

test('dana musiman: tanggal lewat atau <31 hari tidak ikut', () => {
  const D = { bills: [], vehicles: [{ id: 'v3', name: 'X', ujiKelayakanTgl: '2026-09-11', biayaUji: 90000, pajakTahunanTgl: '2026-12-20', biayaTahunan: 300000 }] };
  const r = load(D).getDanaMusiman({ now: NOW });
  assert.equal(r.items.length, 0);
  assert.equal(r.tanpaNominal.length, 0);
});

test('dana musiman: pajak yang sudah diikat ke Tagihan (taxLink) tidak dihitung dobel dari kendaraan', () => {
  const D = {
    bills: [{ name: 'STNK Tahunan - Vario 125', amount: 229500, freq: 'sekali', nextDue: '2027-08-08', taxLink: { key: 'vehtax:v1:tahunan' } }],
    vehicles: [{ id: 'v1', name: 'Vario 125', pajakTahunanTgl: '2027-08-08', biayaTahunan: 229500 }],
  };
  const r = load(D).getDanaMusiman({ now: NOW });
  assert.equal(r.items.length, 1);
  assert.equal(r.total, 229500);
});

test('dana musiman: polis tahunan (jatuh tempo perpanjangan) ikut; dilewati bila sudah ada tagihan bernama sama', () => {
  const D = {
    bills: [{ name: 'Premi AIA', amount: 2400000, freq: 'tahunan', nextDue: '2027-05-01' }],
    vehicles: [],
    profile: { polis: [
      { id: 'a', jenis: 'jiwa', nama: 'AIA', premi: 2400000, freq: 'tahunan', berakhir: '2027-05-01' },
      { id: 'b', jenis: 'kesehatan', nama: 'Prudential', premi: 1800000, freq: 'tahunan', berakhir: '2027-06-01' },
      { id: 'c', jenis: 'kesehatan', nama: 'Allianz', premi: 100000, freq: 'bulanan', berakhir: '2027-06-01' },
    ] },
  };
  const r = load(D).getDanaMusiman({ now: NOW });
  const names = r.items.map(i => i.name).join('|');
  assert.match(names, /Premi AIA/);
  assert.match(names, /Prudential/);
  assert.doesNotMatch(names, /Allianz/);                    // bulanan tidak masuk dana musiman
  assert.equal(r.items.filter(i => /AIA/.test(i.name)).length, 1);   // tidak dobel
});

// ---------- (2) Skenario pengeluaran tak terduga ----------
test('proyeksi 30 hari: pengeluaranTakTerduga mengurangi saldo proyeksi, akhir bulan, dan saldo terendah', () => {
  const D = { bills: [], vehicles: [], transactions: [], workDays: [], profile: { tipeGaji: 'bulananTetap', gajiBulananTetap: 0, kiriman: 0 }, debts: [], accounts: [] };
  const env = load(D, { totalSaldoAkun: () => 10000000, saldoPribadiSafe: () => 10000000 });
  const a = env.getCashProjection30Hari({ now: NOW });
  const b = env.getCashProjection30Hari({ now: NOW, pengeluaranTakTerduga: 2500000 });
  assert.equal(a.saldoProyeksi - b.saldoProyeksi, 2500000);
  assert.equal(a.saldoAkhirBulan - b.saldoAkhirBulan, 2500000);
  assert.equal(a.sisaSetelahCadangan - b.sisaSetelahCadangan, 2500000);
  assert.equal(b.totalDarurat, 2500000);
  assert.equal(a.totalDarurat, 0);
  assert.equal(b.lowest, 10000000 - 2500000);
});

test('proyeksi 30 hari: pengeluaranTakTerduga tidak valid (negatif/NaN) diabaikan', () => {
  const D = { bills: [], vehicles: [], transactions: [], workDays: [], profile: { tipeGaji: 'bulananTetap', gajiBulananTetap: 0, kiriman: 0 }, debts: [], accounts: [] };
  const env = load(D, { totalSaldoAkun: () => 5000000, saldoPribadiSafe: () => 5000000 });
  const a = env.getCashProjection30Hari({ now: NOW });
  assert.equal(env.getCashProjection30Hari({ now: NOW, pengeluaranTakTerduga: -1 }).saldoProyeksi, a.saldoProyeksi);
  assert.equal(env.getCashProjection30Hari({ now: NOW, pengeluaranTakTerduga: 'abc' }).saldoProyeksi, a.saldoProyeksi);
});

test('kartu Proyeksi Kas: baris skenario pengeluaran tak terduga memakai rata-rata pengeluaran bulanan', () => {
  const src = read('modules/shared/modules-render.js');
  assert.match(src, /pengeluaranTakTerduga/);
  assert.match(src, /Pengeluaran tak terduga/);
  assert.match(src, /suggestEmergencyFundTarget/);
});

// ---------- (3) Polis resmi ----------
test('proteksi: tanpa polis -> perilaku lama (deteksi tidak langsung) tidak berubah', () => {
  const D = { bills: [{ name: 'bpjs', amount: 72500, freq: 'bulanan' }], transactions: [], profile: { tanggungan: 2 } };
  const r = load(D).getProteksiStatus({ now: NOW });
  assert.equal(r.bpjs.ada, true);
  assert.equal(r.bpjs.sumber, 'tagihan');
  assert.equal(r.asuransi.ada, false);
  assert.match(r.pesan, /2 tanggungan/);
  assert.equal(r.polis.total, 0);
});

test('proteksi: polis jiwa aktif -> asuransi terdaftar (sumber polis), pesan "belum terlihat" hilang', () => {
  const D = { bills: [], transactions: [], profile: { tanggungan: 2, polis: [{ id: 'a', jenis: 'jiwa', nama: 'AIA', premi: 200000, freq: 'bulanan', berakhir: '2030-01-01', pertanggungan: 500000000 }] } };
  const r = load(D).getProteksiStatus({ now: NOW });
  assert.equal(r.asuransi.ada, true);
  assert.equal(r.asuransi.sumber, 'polis');
  assert.equal(r.polis.aktif, 1);
  assert.equal(r.polis.premiPerBulan, 200000);
  assert.equal(r.polis.pertanggunganJiwa, 500000000);
  assert.doesNotMatch(r.pesan, /belum terlihat tagihan\/pembayaran asuransi/);
});

test('proteksi: polis BPJS terdaftar menggantikan deteksi dari tagihan', () => {
  const D = { bills: [], transactions: [], profile: { polis: [{ id: 'b', jenis: 'bpjs', nama: 'BPJS Kesehatan Kelas 2', premi: 51000, freq: 'bulanan', berakhir: '' }] } };
  const r = load(D).getProteksiStatus({ now: NOW });
  assert.equal(r.bpjs.ada, true);
  assert.equal(r.bpjs.sumber, 'polis');
});

test('proteksi: polis kedaluwarsa tidak dihitung aktif dan memunculkan peringatan; segera berakhir (<=60 hari) ditandai', () => {
  const D = { bills: [], transactions: [], profile: { polis: [
    { id: 'a', jenis: 'jiwa', nama: 'Lama', premi: 100000, freq: 'bulanan', berakhir: '2026-10-01' },
    { id: 'b', jenis: 'kesehatan', nama: 'Hampir habis', premi: 150000, freq: 'bulanan', berakhir: '2027-01-15' },
  ] } };
  const r = load(D).getProteksiStatus({ now: NOW });
  assert.equal(r.polis.aktif, 1);
  assert.equal(r.polis.berakhir.length, 1);
  assert.equal(r.polis.berakhir[0].nama, 'Lama');
  assert.equal(r.polis.segera.length, 1);
  assert.equal(r.polis.segera[0].nama, 'Hampir habis');
  assert.equal(r.polis.segera[0].hari, 42);
  assert.match(r.pesan, /Hampir habis/);
  assert.match(r.pesan, /Lama/);
});

test('proteksi: premi tahunan dikonversi ke per bulan; polis kendaraan tidak dihitung sebagai asuransi pribadi', () => {
  const D = { bills: [], transactions: [], profile: { polis: [
    { id: 'a', jenis: 'kesehatan', nama: 'X', premi: 2400000, freq: 'tahunan', berakhir: '2027-12-01' },
    { id: 'k', jenis: 'kendaraan', nama: 'Mobil', premi: 1200000, freq: 'tahunan', berakhir: '2027-12-01' },
  ] } };
  const r = load(D).getProteksiStatus({ now: NOW });
  assert.equal(r.polis.premiPerBulan, 300000);              // (2.400.000 + 1.200.000) / 12
  const only = load({ bills: [], transactions: [], profile: { polis: [D.profile.polis[1]] } }).getProteksiStatus({ now: NOW });
  assert.equal(only.asuransi.ada, false);
});

test('proteksi: baca-saja', () => {
  const D = { bills: [], transactions: [], profile: { polis: [{ id: 'a', jenis: 'jiwa', nama: 'A', premi: 1, freq: 'bulanan', berakhir: '2027-01-01' }] } };
  const before = JSON.stringify(D);
  load(D).getProteksiStatus({ now: NOW });
  assert.equal(JSON.stringify(D), before);
});

// ---------- CRUD polis ----------
test('CRUD polis: tambah valid -> tersimpan di D.profile.polis, save() dipanggil', () => {
  const D = { profile: {}, bills: [], transactions: [] };
  const env = loadPolis(D);
  const r = env.tambahPolis({ jenis: 'jiwa', nama: ' AIA Life ', premi: '250.000', freq: 'bulanan', berakhir: '2035-01-01', pertanggungan: '500.000.000' });
  assert.equal(r.ok, true);
  assert.equal(D.profile.polis.length, 1);
  assert.equal(D.profile.polis[0].nama, 'AIA Life');
  assert.equal(D.profile.polis[0].premi, 250000);
  assert.equal(D.profile.polis[0].pertanggungan, 500000000);
  assert.equal(env.__saved.n, 1);
});

test('CRUD polis: validasi — nama kosong, jenis salah, premi negatif, tanggal rusak ditolak tanpa menulis', () => {
  const D = { profile: {} };
  const env = loadPolis(D);
  assert.equal(env.tambahPolis({ jenis: 'jiwa', nama: '', premi: 1000, freq: 'bulanan' }).ok, false);
  assert.equal(env.tambahPolis({ jenis: 'xx', nama: 'A', premi: 1000, freq: 'bulanan' }).ok, false);
  assert.equal(env.tambahPolis({ jenis: 'jiwa', nama: 'A', premi: -5, freq: 'bulanan' }).ok, false);
  assert.equal(env.tambahPolis({ jenis: 'jiwa', nama: 'A', premi: 1000, freq: 'bulanan', berakhir: '31/12/2030' }).ok, false);
  assert.equal(env.tambahPolis({ jenis: 'jiwa', nama: 'A', premi: 1000, freq: 'mingguan' }).ok, false);
  assert.equal(D.profile.polis, undefined);
  assert.equal(env.__saved.n, 0);
});

test('CRUD polis: ubah dan hapus berdasarkan id; id tidak ada -> gagal', () => {
  const D = { profile: { polis: [{ id: 'a', jenis: 'jiwa', nama: 'A', premi: 1000, freq: 'bulanan', berakhir: '' }] } };
  const env = loadPolis(D);
  assert.equal(env.ubahPolis('a', { jenis: 'kesehatan', nama: 'B', premi: 2000, freq: 'tahunan', berakhir: '2028-01-01' }).ok, true);
  assert.equal(D.profile.polis[0].nama, 'B');
  assert.equal(D.profile.polis[0].jenis, 'kesehatan');
  assert.equal(D.profile.polis[0].id, 'a');
  assert.equal(env.ubahPolis('zzz', { jenis: 'jiwa', nama: 'A', premi: 1, freq: 'bulanan' }).ok, false);
  assert.equal(env.hapusPolis('a').ok, true);
  assert.equal(D.profile.polis.length, 0);
  assert.equal(env.hapusPolis('a').ok, false);
});

test('CRUD polis: backup lama tanpa D.profile.polis tetap aman (tidak error)', () => {
  const env = loadPolis({ profile: {}, bills: [], transactions: [] });
  assert.doesNotThrow(() => env.getProteksiStatus({ now: NOW }));
  const env2 = loadPolis({ bills: [], transactions: [] });                 // tanpa profile sama sekali
  assert.doesNotThrow(() => env2.getProteksiStatus({ now: NOW }));
});

// ---------- Kaitan sumber / tampilan ----------
test('kartu Status Proteksi: bisa diklik membuka modal polis; teks sumber membedakan polis vs deteksi', () => {
  const src = read('modules/finance/financial-risk-dashboard-presenter.js');
  assert.match(src, /openPolisModal/);
  assert.match(src, /data polis/i);
});

test('file polis-proteksi.js terdaftar di build.js setelah cash-projection.js', () => {
  const b = read('scripts/build.js');
  const i = b.indexOf("'modules/finance/cash-projection.js'");
  const j = b.indexOf("'modules/finance/polis-proteksi.js'");
  assert.ok(i > 0 && j > i, 'polis-proteksi.js harus terdaftar setelah cash-projection.js');
});

test('polis-proteksi.js: modal dibuat lewat JS (tanpa mengubah MODAL_HTML), semua aksi punya fungsi global', () => {
  const src = read('modules/finance/polis-proteksi.js');
  for (const fn of ['openPolisModal', 'savePolisForm', 'hapusPolisUi', 'tambahPolis', 'ubahPolis', 'hapusPolis']) {
    assert.match(src, new RegExp('function ' + fn + '\\('), fn + ' harus function global');
  }
  assert.match(src, /polisModal/);
  assert.match(src, /escapeHtml/);
});

// ---------- Rekomendasi tambahan: uang pertanggungan jiwa vs penghasilan tahunan ----------
function incomeTx(perMonth) {
  const tx = [{ type: 'income', date: '2026-05-02', amount: perMonth, category: 'Gaji' }];
  ['2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11'].forEach(m => tx.push({ type: 'income', date: m + '-10', amount: perMonth, category: 'Gaji' }));
  return tx;
}
test('proteksi: UP jiwa dibandingkan penghasilan tahunan; di bawah 10x dan ada tanggungan -> catatan', () => {
  const D = { bills: [], targets: [], transactions: incomeTx(3000000), profile: { tanggungan: 2, polis: [{ id: 'j', jenis: 'jiwa', nama: 'AIA', premi: 100000, freq: 'bulanan', berakhir: '', pertanggungan: 100000000 }] } };
  const r = load(D).getProteksiStatus({ now: NOW });
  assert.equal(Math.round(r.upJiwa.kelipatan * 10) / 10, 2.8);          // 100 jt / (3 jt x 12)
  assert.match(r.pesan, /2,8x penghasilan tahunan/);
});
test('proteksi: UP jiwa >= 10x penghasilan tahunan -> tidak ada catatan; tanpa UP -> upJiwa null', () => {
  const mk = (up) => ({ bills: [], targets: [], transactions: incomeTx(3000000), profile: { tanggungan: 2, polis: [{ id: 'j', jenis: 'jiwa', nama: 'AIA', premi: 1, freq: 'bulanan', berakhir: '', pertanggungan: up }] } });
  const r = load(mk(500000000)).getProteksiStatus({ now: NOW });
  assert.ok(r.upJiwa.kelipatan >= 10);
  assert.doesNotMatch(r.pesan, /penghasilan tahunan/);
  assert.equal(load(mk(0)).getProteksiStatus({ now: NOW }).upJiwa, null);
});
