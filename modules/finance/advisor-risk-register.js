// modules/finance/advisor-risk-register.js — S3127 (audit penasihat profesional A4 + A5).
//
// AdvisorFacts   : satu pembaca READ-ONLY yang mengumpulkan fakta lintas-domain (arus kas, cadangan, aset,
//                  proteksi, penghasilan, utang, titipan, kelengkapan data) dari fungsi yang SUDAH ada. Tidak ada rumus
//                  keuangan baru: setiap sumber dipanggil apa adanya dan dijaga (typeof) supaya modul yang belum dimuat
//                  tidak membuat error -- fakta itu jadi keyakinan 'kosong' / level 'unknown'.
// RiskRegisterAPI: register risiko BERBOBOT (Rendah/Sedang/Tinggi/Belum bisa dinilai) dengan kalimat awam
//                  (angka -> artinya -> kenapa penting -> langkah kecil). Menggantikan hitungan jumlah peringatan
//                  untuk penasihat; FinancialRiskDashboardAPI tetap dipakai apa adanya.
// Murni baca-saja: tidak menulis D / save(), tidak menyentuh DOM.
const ADVISOR_LEVEL_LABEL = { high: 'Tinggi', medium: 'Sedang', low: 'Rendah', unknown: 'Belum bisa dinilai' };
const ADVISOR_LEVEL_RANK = { high: 3, medium: 2, unknown: 1.5, low: 1 };
const ADVISOR_ILIKUID_JENIS = ['Tanah', 'Rumah/Bangunan', 'Kendaraan', 'Properti'];

function _advRp(n) {
  const v = Math.round(Number(n) || 0);
  if (typeof fmtFull === 'function') return fmtFull(v);
  return 'Rp ' + v.toLocaleString('id-ID');
}
function _advPct(n) { return Math.round(n) + '%'; }
function _advBln(n) { return (Math.round(n * 10) / 10).toString().replace('.', ','); }
function _advSafe(fn, fallback) { try { return fn(); } catch (e) { void e; return fallback; } }

const AdvisorFacts = {

  // Arus kas rata-rata bulanan (computeCashflowForecast, tx-list-cashflow.js) -- incAvg/expAvg sudah final di sana.
  arusKas() {
    if (typeof computeCashflowForecast !== 'function') return { ok: false };
    const cf = _advSafe(() => computeCashflowForecast(), null);
    if (!cf || !(cf.expAvg > 0)) return { ok: false };
    return { ok: true, incAvg: cf.incAvg || 0, expAvg: cf.expAvg, net: (cf.incAvg || 0) - cf.expAvg, saldoNow: cf.saldoNow || 0, bulan: cf.months || null };
  },

  // Cadangan: dana darurat dalam BULAN pengeluaran + target bulan (6 bila ada tanggungan, 3 bila tidak -- patokan umum).
  cadangan() {
    if (typeof getDanaDaruratStatus !== 'function') return { ok: false };
    const s = _advSafe(() => getDanaDaruratStatus(), null);
    if (!s) return { ok: false };
    const tanggungan = Number((D.profile || {}).tanggungan) || 0;
    return Object.assign({ ok: true, tanggungan, targetBulan: tanggungan > 0 ? 6 : 3 }, s);
  },

  // Aset: porsi aset sulit dicairkan (tanah/rumah/kendaraan) terhadap total harta (kas positif + aset + investasi).
  aset() {
    if (typeof D === 'undefined' || !D || !Array.isArray(D.assets)) return { ok: false };
    const selfFilter = typeof isAssetOwnershipSelf === 'function' ? isAssetOwnershipSelf : () => true;
    const sv = (a) => (typeof MultiOwnerEngine !== 'undefined' && typeof MultiOwnerEngine.selfOwnedValue === 'function')
      ? MultiOwnerEngine.selfOwnedValue(a, Number(a.nilai) || 0) : (Number(a.nilai) || 0);
    const list = D.assets.filter(selfFilter).filter((a) => !a._migratedToInvestmentId && !a.investmentId);
    const ilikuid = list.filter((a) => ADVISOR_ILIKUID_JENIS.indexOf(a.jenis) >= 0).reduce((s, a) => s + sv(a), 0);
    let total = list.reduce((s, a) => s + sv(a), 0);
    let kas = 0, investasi = 0;
    if (typeof AssetPortfolioAPI !== 'undefined') {
      const pc = _advSafe(() => AssetPortfolioAPI.portfolioComposition(), null);
      if (pc && pc.ok) { kas = Math.max(0, pc.cashValue || 0); investasi = pc.investmentValue || 0; total = Math.max(0, pc.assetValue || 0) + investasi + kas; }
    }
    if (!(total > 0)) return { ok: false, jumlah: list.length };
    return { ok: true, jumlah: list.length, total, ilikuid, ilikuidPct: ilikuid / total * 100, kas, investasi };
  },

  proteksi() {
    if (typeof getProteksiStatus !== 'function') return { ok: false };
    const s = _advSafe(() => getProteksiStatus(), null);
    return s ? { ok: true, tanggungan: s.tanggungan, bpjs: !!(s.bpjs && s.bpjs.ada), asuransi: !!(s.asuransi && s.asuransi.ada), polisTercatat: s.polis ? s.polis.total : 0, lengkap: !!s.lengkap } : { ok: false };
  },

  penghasilan() {
    if (typeof getIncomeStability !== 'function') return { ok: false };
    const s = _advSafe(() => getIncomeStability(), null);
    if (!s || !s.ok) return { ok: false, reason: s && s.reason };
    return { ok: true, level: s.level, levelTanpaPuncak: s.levelTanpaPuncak, cv: s.cv, mean: s.mean, bulan: s.months.length };
  },

  // Utang cicilan: DSR dari DebtOptimizerAPI._dsr() (DebtStrategy.computeDSR) apa adanya.
  utang() {
    if (typeof DebtOptimizerAPI === 'undefined' || typeof DebtOptimizerAPI._dsr !== 'function') return { ok: false };
    const d = _advSafe(() => DebtOptimizerAPI._dsr(), null);
    if (!d || !d.ok || !(d.incAvg > 0) || typeof d.pct !== 'number') return { ok: false };
    return { ok: true, pct: d.pct, cicilan: d.totalCicilan || 0, incAvg: d.incAvg };
  },

  // Kewajiban dana titipan (utang aktif bertaut pemilik titipan): total, ada tidaknya jadwal, dan yang lewat jatuh tempo.
  titipan() {
    if (typeof D === 'undefined' || !D || !Array.isArray(D.debts)) return { ok: false };
    const today = (typeof todayStr === 'function') ? todayStr() : new Date().toISOString().slice(0, 10);
    const list = D.debts.filter((x) => x && !x.lunas && (x.linkedOwnerId || /titipan/i.test(String(x.catatan || '') + ' ' + String(x.name || ''))));
    const total = list.reduce((s, x) => s + (Number(x.nilai) || 0), 0);
    const tanpaJadwal = list.filter((x) => !x.jatuhTempo && !(Number(x.cicilanBulanan) > 0)).length;
    const lewat = list.filter((x) => x.jatuhTempo && String(x.jatuhTempo).slice(0, 10) < today).length;
    return { ok: true, jumlah: list.length, total, tanpaJadwal, lewat };
  },

  // Kelengkapan data: seberapa kuat dasar nasihat. Tiap cek punya bobot (total 100) dan tindakan pengisian.
  kelengkapan() {
    if (typeof D === 'undefined' || !D) return { ok: false, persen: 0, kosong: [], cek: [] };
    const p = D.profile || {};
    const tanggungan = Number(p.tanggungan) || 0;
    const polis = _advSafe(() => getPolisRingkas(), { total: 0 });
    const bulanData = _advSafe(() => FI.monthsOfDataAvailable(), (D.transactions || []).length >= 30 ? 3 : 0);
    const akunNegatif = (D.accounts || []).filter((a) => a && a.includeInBalance !== false && a.jenis !== 'hutang' &&
      (typeof recalcAccBalance === 'function' ? recalcAccBalance(a.id) : Number(a.balance)) < 0);
    const cek = [
      { id: 'tanggalLahir', bobot: 10, ok: !!p.tanggalLahir, tindakan: 'Isi tanggal lahir di Profil (dipakai untuk rencana pensiun & usia).' },
      { id: 'tanggungan', bobot: 5, ok: typeof p.tanggungan === 'number', tindakan: 'Isi jumlah tanggungan di Profil.' },
      { id: 'polis', bobot: 15, ok: !!(polis && polis.total > 0), tindakan: 'Catat BPJS/polis di "Polis & Proteksi" (walau hanya BPJS).' },
      { id: 'danaDarurat', bobot: 15, ok: (D.targets || []).some((t) => t && t.isDanaDarurat && t.amount > 0), tindakan: 'Buat Target Dana Darurat.' },
      { id: 'riwayat', bobot: 10, ok: bulanData >= 3, tindakan: 'Catat transaksi minimal 3 bulan agar rata-rata bisa dipercaya.' },
      { id: 'saldoAkun', bobot: 10, ok: akunNegatif.length === 0, tindakan: 'Periksa saldo awal akun yang bernilai minus (' + akunNegatif.map((a) => a.name).join(', ') + ').' },
      { id: 'anggaran', bobot: 5, ok: (D.budgets || []).length > 0, tindakan: 'Buat minimal satu Anggaran bulanan.' },
      { id: 'aset', bobot: 10, ok: (D.assets || []).length > 0 || (D.investments || []).length > 0, tindakan: 'Catat aset/investasi yang dimiliki.' },
      { id: 'pendidikan', bobot: 10, ok: tanggungan === 0 || (D.eduFunds || []).length > 0, tindakan: 'Buat Dana Pendidikan untuk tanggungan.' },
      { id: 'pensiun', bobot: 10, ok: !!(D.pensiun && D.pensiun.aktif), tindakan: 'Aktifkan perencana Pensiun (perlu tanggal lahir).' },
    ];
    const persen = cek.reduce((s, c) => s + (c.ok ? c.bobot : 0), 0);
    return { ok: true, persen, cek, kosong: cek.filter((c) => !c.ok).sort((a, b) => b.bobot - a.bobot) };
  },

  snapshot() {
    return {
      arusKas: this.arusKas(), cadangan: this.cadangan(), aset: this.aset(), proteksi: this.proteksi(),
      penghasilan: this.penghasilan(), utang: this.utang(), titipan: this.titipan(), kelengkapan: this.kelengkapan(),
    };
  },
};

const RiskRegisterAPI = {

  _item(id, icon, label, level, keyakinan, f) {
    return Object.assign({ id, icon, label, level, levelLabel: ADVISOR_LEVEL_LABEL[level], keyakinan }, f);
  },
  _unknown(id, icon, label, artinya, langkah) {
    return this._item(id, icon, label, 'unknown', 'kosong', { angka: 'Data belum cukup', artinya, kenapa: 'Tanpa data ini penasihat tidak bisa menilai.', langkah });
  },

  _arusKas(f) {
    const a = f.arusKas;
    if (!a.ok) return this._unknown('arus_kas', '💸', 'Arus kas', 'Belum bisa dihitung apakah uang masuk cukup untuk uang keluar.', 'Catat pemasukan & pengeluaran beberapa bulan.');
    const rasio = a.net / a.expAvg;
    const level = a.net < 0 ? (rasio <= -0.1 || a.saldoNow < a.expAvg ? 'high' : 'medium') : (rasio >= 0.1 ? 'low' : 'medium');
    const angka = 'Rata-rata masuk ' + _advRp(a.incAvg) + ', keluar ' + _advRp(a.expAvg) + ' per bulan (' + (a.net < 0 ? 'minus ' : 'sisa ') + _advRp(Math.abs(a.net)) + ')';
    return this._item('arus_kas', '💸', 'Arus kas', level, 'lengkap', {
      angka,
      artinya: a.net < 0 ? 'Rata-rata uang keluar lebih besar dari uang masuk, jadi tabungan/saldo terkikis tiap bulan.' : 'Uang masuk masih lebih besar dari uang keluar.',
      kenapa: a.net < 0 ? 'Kalau dibiarkan, saldo habis dan akhirnya harus berutang.' : 'Sisa ini yang bisa dialihkan ke dana darurat dan tujuan lain.',
      langkah: a.net < 0 ? 'Cari 1–2 pos pengeluaran terbesar yang bisa dipangkas, atau tambah pemasukan rutin.' : 'Sisihkan sisa bulanan ke dana darurat lebih dulu.',
    });
  },

  _cadangan(f) {
    const c = f.cadangan;
    if (!c.ok) return this._unknown('cadangan', '🚨', 'Dana darurat', 'Belum bisa dinilai apakah ada bantalan saat penghasilan terhenti.', 'Buat Target Dana Darurat.');
    if (c.bulanCakup == null) {
      return this._item('cadangan', '🚨', 'Dana darurat', c.aman ? 'low' : 'medium', 'sebagian', {
        angka: c.ada ? 'Terkumpul ' + _advRp(c.saved) + ' dari target ' + _advRp(c.target) : 'Belum ada target dana darurat',
        artinya: 'Dana darurat adalah uang tunai cadangan untuk kebutuhan mendesak atau saat penghasilan terhenti.',
        kenapa: 'Tanpa cadangan, kejadian mendadak memaksa berutang.', langkah: 'Catat pengeluaran beberapa bulan agar kecukupan dalam "bulan" bisa dihitung.',
      });
    }
    const r = c.bulanCakup / c.targetBulan;
    const level = r >= 1 ? 'low' : r >= 0.5 ? 'medium' : 'high';
    return this._item('cadangan', '🚨', 'Dana darurat', level, 'lengkap', {
      angka: 'Cukup untuk ±' + _advBln(c.bulanCakup) + ' bulan pengeluaran (' + _advRp(c.saved) + (c.target > 0 ? ' dari target ' + _advRp(c.target) + ', ' + _advPct(c.pct) : '') + '); patokan ' + c.targetBulan + ' bulan' + (c.tanggungan > 0 ? ' karena ada ' + c.tanggungan + ' tanggungan' : ''),
      artinya: 'Kalau penghasilan berhenti hari ini, uang cadangan hanya bertahan sekitar ' + _advBln(c.bulanCakup) + ' bulan.',
      kenapa: 'Makin pendek bantalan, makin besar risiko berutang saat sakit, kehilangan kerja, atau ada kebutuhan mendadak.',
      langkah: 'Sisihkan angka kecil tetap tiap gajian ke Dana Darurat sampai ' + c.targetBulan + ' bulan pengeluaran.',
    });
  },

  _aset(f) {
    const a = f.aset;
    if (!a.ok) return this._unknown('aset', '🏠', 'Susunan harta', 'Belum bisa dinilai seberapa mudah harta dicairkan.', 'Catat aset dan investasi.');
    const level = a.ilikuidPct >= 80 ? 'high' : a.ilikuidPct >= 60 ? 'medium' : 'low';
    return this._item('aset', '🏠', 'Susunan harta (likuiditas)', level, 'lengkap', {
      angka: _advPct(a.ilikuidPct) + ' harta berupa tanah/rumah/kendaraan (sulit dicairkan cepat) dari total ' + _advRp(a.total),
      artinya: 'Harta Anda besar di atas kertas, tetapi sebagian besar tidak bisa jadi uang tunai dalam waktu singkat.',
      kenapa: 'Saat butuh uang cepat, menjual tanah/rumah memakan waktu dan bisa rugi harga.',
      langkah: 'Jangan jual aset untuk kebutuhan kecil; bangun dana darurat tunai dan sisihkan sebagian ke aset yang mudah dicairkan (mis. reksa dana pasar uang, emas).',
    });
  },

  _proteksi(f) {
    const p = f.proteksi;
    if (!p.ok) return this._unknown('proteksi', '🏥', 'Proteksi (BPJS/asuransi)', 'Belum bisa dinilai apakah keluarga terlindungi saat sakit atau musibah.', 'Catat BPJS/polis di Polis & Proteksi.');
    const resmi = p.polisTercatat > 0;
    let level;
    if (p.bpjs && p.asuransi) level = 'low';
    else if (p.tanggungan > 0) level = 'high';
    else level = p.bpjs || p.asuransi ? 'medium' : 'high';
    return this._item('proteksi', '🏥', 'Proteksi (BPJS/asuransi)', level, resmi ? 'lengkap' : 'sebagian', {
      angka: 'BPJS ' + (p.bpjs ? 'terlihat' : 'belum terlihat') + ', asuransi ' + (p.asuransi ? 'terlihat' : 'belum terlihat') + ', ' + p.tanggungan + ' tanggungan, polis tercatat ' + p.polisTercatat,
      artinya: 'Proteksi menanggung biaya besar saat sakit, kecelakaan, atau meninggal agar tabungan tidak habis.',
      kenapa: p.tanggungan > 0 ? 'Ada ' + p.tanggungan + ' orang yang bergantung pada penghasilan Anda.' : 'Satu kejadian sakit bisa menghabiskan tabungan bertahun-tahun.',
      langkah: 'Pastikan BPJS aktif dan catat di Polis & Proteksi. "Belum terlihat" belum tentu "tidak punya" (bisa dibayar kantor), jadi cek dulu lalu catat.',
    });
  },

  _penghasilan(f) {
    const s = f.penghasilan;
    if (!s.ok) return this._unknown('penghasilan', '📈', 'Kestabilan penghasilan', 'Belum bisa dinilai naik-turunnya penghasilan.', 'Catat pemasukan minimal 3 bulan penuh.');
    const level = s.level === 'fluktuatif' ? 'high' : s.level === 'cukup' ? 'medium' : 'low';
    const catatan = (s.levelTanpaPuncak && s.levelTanpaPuncak !== s.level) ? ' Tanpa bulan tertinggi, penghasilan tergolong ' + s.levelTanpaPuncak + '.' : '';
    return this._item('penghasilan', '📈', 'Kestabilan penghasilan', level, 'lengkap', {
      angka: 'Variasi ' + Math.round(s.cv * 100) + '% dalam ' + s.bulan + ' bulan, rata-rata ' + _advRp(s.mean) + '/bulan',
      artinya: s.level === 'stabil' ? 'Penghasilan relatif sama tiap bulan.' : 'Penghasilan naik-turun antar bulan.' + catatan,
      kenapa: 'Penghasilan yang naik-turun butuh bantalan dana darurat lebih tebal dan anggaran yang berpatokan pada bulan terendah.',
      langkah: 'Susun anggaran dari penghasilan bulan yang paling rendah; anggap bulan besar sebagai bonus untuk dana darurat.',
    });
  },

  _utang(f) {
    const u = f.utang;
    if (!u.ok) return this._unknown('utang', '💳', 'Beban cicilan', 'Belum bisa dinilai beban cicilan terhadap penghasilan.', 'Catat cicilan dan penghasilan.');
    const level = u.pct > 35 ? 'high' : u.pct > 30 ? 'medium' : 'low';
    return this._item('utang', '💳', 'Beban cicilan', level, 'lengkap', {
      angka: 'Cicilan ' + _advRp(u.cicilan) + ' per bulan = ' + _advPct(u.pct) + ' dari penghasilan rata-rata',
      artinya: 'Bagian penghasilan yang sudah "terpakai" untuk membayar cicilan tiap bulan (batas aman sekitar 30–35%).',
      kenapa: 'Makin besar bagian cicilan, makin sempit ruang untuk kebutuhan dan tabungan.',
      langkah: level === 'low' ? 'Pertahankan; hindari menambah cicilan baru sebelum dana darurat penuh.' : 'Tunda cicilan baru dan percepat pelunasan utang berbunga tertinggi.',
    });
  },

  _titipan(f) {
    const t = f.titipan;
    if (!t.ok) return this._unknown('titipan', '🤝', 'Kewajiban dana titipan', 'Belum bisa dinilai kewajiban ke pemilik dana titipan.', 'Catat dana titipan di Buku Utang.');
    if (t.jumlah === 0) return this._item('titipan', '🤝', 'Kewajiban dana titipan', 'low', 'lengkap', { angka: 'Tidak ada kewajiban titipan aktif', artinya: 'Tidak ada uang milik orang lain yang sedang Anda pegang/pakai.', kenapa: 'Uang titipan yang terpakai tanpa rencana pengembalian bisa merusak kepercayaan.', langkah: 'Tidak ada langkah khusus.' });
    const level = t.lewat > 0 ? 'high' : 'medium';
    return this._item('titipan', '🤝', 'Kewajiban dana titipan', level, 'sebagian', {
      angka: _advRp(t.total) + ' dari ' + t.jumlah + ' catatan; ' + t.tanpaJadwal + ' belum punya jadwal kembali' + (t.lewat ? ', ' + t.lewat + ' sudah lewat jatuh tempo' : ''),
      artinya: 'Ini uang milik orang lain yang Anda pakai/putarkan dan suatu saat harus dikembalikan.',
      kenapa: 'Tanpa jadwal, mudah terlupa dan bisa menekan kas pada saat pemilik meminta kembali.',
      langkah: 'Sepakati tanggal/cicilan kembali untuk tiap catatan dan pastikan sebagian ada di aset yang mudah dicairkan.',
    });
  },

  _data(f) {
    const k = f.kelengkapan;
    if (!k.ok) return this._unknown('data', '🧾', 'Kelengkapan data', 'Data aplikasi belum bisa dibaca.', 'Muat ulang aplikasi.');
    const level = k.persen < 50 ? 'high' : k.persen < 80 ? 'medium' : 'low';
    return this._item('data', '🧾', 'Kelengkapan data', level, 'lengkap', {
      angka: 'Data ' + k.persen + '% lengkap' + (k.kosong.length ? '; paling berpengaruh: ' + k.kosong.slice(0, 3).map((c) => c.tindakan.replace(/\.$/, '')).join(' · ') : ''),
      artinya: 'Makin lengkap data, makin bisa dipercaya nasihat yang diberikan.',
      kenapa: 'Data kosong atau salah (mis. saldo minus) membuat nasihat meleset.',
      langkah: k.kosong.length ? k.kosong[0].tindakan : 'Pertahankan pencatatan rutin.',
    });
  },

  // register() — daftar risiko urut dari yang paling berat, ringkasan keseluruhan, dan kelengkapan data.
  register() {
    const f = AdvisorFacts.snapshot();
    const items = [this._arusKas(f), this._cadangan(f), this._proteksi(f), this._aset(f), this._penghasilan(f), this._utang(f), this._titipan(f), this._data(f)]
      .sort((a, b) => ADVISOR_LEVEL_RANK[b.level] - ADVISOR_LEVEL_RANK[a.level]);
    const tinggi = items.filter((i) => i.level === 'high').length;
    const sedang = items.filter((i) => i.level === 'medium').length;
    const inti = items.filter((i) => ['arus_kas', 'cadangan', 'proteksi'].indexOf(i.id) >= 0 && i.level === 'high').length;
    const level = (inti > 0 || tinggi >= 3) ? 'high' : (tinggi > 0 || sedang >= 2) ? 'medium' : 'low';
    return { ok: true, items, overall: { level, label: ADVISOR_LEVEL_LABEL[level], tinggi, sedang, rendah: items.filter((i) => i.level === 'low').length, tidakDiketahui: items.filter((i) => i.level === 'unknown').length }, kelengkapan: f.kelengkapan };
  },

  // chatText() — teks ringkas untuk prompt penasihat AI (tiap risiko 1 baris: level, angka, langkah).
  chatText() {
    const r = _advSafe(() => this.register(), null);
    if (!r || !r.ok) return 'Register risiko belum tersedia.';
    const baris = r.items.map((i) => '- ' + i.label + ': ' + i.levelLabel.toUpperCase() + ' (keyakinan data ' + i.keyakinan + ') — ' + i.angka + '. Langkah: ' + i.langkah);
    return 'Tingkat risiko keseluruhan: ' + r.overall.label + ' (' + r.overall.tinggi + ' tinggi, ' + r.overall.sedang + ' sedang). Kelengkapan data ' + r.kelengkapan.persen + '%.\n' + baris.join('\n');
  },
};
