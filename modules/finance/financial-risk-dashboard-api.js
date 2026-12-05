// modules/finance/financial-risk-dashboard-api.js — Financial Risk
// Dashboard API (Sesi 99, Batch 10). Target sesi: Financial Risk
// Dashboard — Risk Factors, Risk Level, Presenter.
//
// PRINSIP (RULE #1 sesi ini): 100% REUSE fungsi rekomendasi/insight yang
// SUDAH ADA di domain finance — TIDAK ada rumus keuangan baru, TIDAK
// duplikasi logic (threshold DSR/budget/cashflow/skor kesehatan SUDAH
// final di modul masing2, dibaca ulang apa adanya di sini, TIDAK
// dihitung ulang), TIDAK framework baru, TIDAK mengubah struktur data D
// (file ini TIDAK pernah membaca D langsung, murni membaca ulang hasil
// 4 sumber di bawah):
//   - DebtOptimizerAPI.debtRecommendation()      (debt-optimizer-api.js,
//     Sesi 96 — DSR/payoff, threshold pct>35/>30 SUDAH final di sana)
//   - FinancialHealthScoreAPI.financialHealthRecommendation()
//     (financial-health-score-api.js, Sesi 98 — skor komposit &
//     komponen lemah, threshold score/pct SUDAH final di sana)
//   - FinanceIntelligence.insights()             (finance-intelligence.js,
//     Sesi 74 — defisit bulanan/anggaran lewat batas/proyeksi arus kas
//     minus, threshold SUDAH final di sana)
//   - _emergencyFundRisk()                       (helper di file ini —
//     status "Dana Darurat 3-6 Bulan" dari D.targets, threshold `saved
//     >= amount`; sebelumnya dibaca dari TanggaKeuangan.compute() [fitur
//     "Tangga Ternak Uang", sudah dihapus], logic dipindah ke sini apa
//     adanya, 0 perubahan threshold)
//
// Risk Factors di bawah BUKAN hasil hitungan baru — murni MEMFILTER
// item bertipe 'warning' dari ke-3 fungsi rekomendasi/insight di atas +
// satu status non-'warning' (Dana Darurat) yang dibungkus jadi bentuk
// item yang sama (domain/icon/type/code/message) tanpa mengubah pesan
// aslinya (Dana Darurat) atau menghitung ulang klasifikasi
// warning/positive/info (DebtOptimizer/FinancialHealthScore/
// FinanceIntelligence) — pola sama persis `recommendation`/`insights`
// yang sudah ada di planner2 lain, sekadar digabung lintas-domain di
// sini.
//
// Risk Level di bawah SATU-SATUNYA "logic" baru sesi ini — murni
// KATEGORISASI dari JUMLAH riskFactors() (0/1-2/3+ -> Rendah/Sedang/
// Tinggi), bentuk yang SAMA PERSIS dipakai `financialHealthRecommendation()`
// (financial-health-score-api.js, kategorisasi score>=80/>=60/<60 ->
// positive/info/warning) — bukan rumus finansial baru, murni klasifikasi
// atas angka (count) yang sudah final.
//
// Semua fungsi di bawah PURE (read-only) — tidak pernah memanggil save()
// atau menulis ke D/localStorage, tidak menyentuh DOM. TIDAK ada UI di
// file ini — presenternya (FinancialRiskDashboardPresenter) ada di file
// terpisah, sesi ini juga, 100% konsumsi objek ini.
const FinancialRiskDashboardAPI = {

// _debtRisk() — helper internal: reuse `DebtOptimizerAPI.
// debtRecommendation()` apa adanya, filter type==='warning' saja. Guard
// (DebtOptimizerAPI belum dimuat / gagal dipanggil) -> array kosong,
// pola sama persis guard `typeof X==='undefined'` di planner2 lain,
// TIDAK pernah throw.
_debtRisk() {
  if (typeof DebtOptimizerAPI === 'undefined') return [];
  let items;
  try {
    items = DebtOptimizerAPI.debtRecommendation();
  } catch (e) {
    return [];
  }
  return (Array.isArray(items) ? items : [])
    .filter((i) => i && i.type === 'warning')
    .map((i) => ({ domain: 'debt', icon: '📕', ...i }));
},

// _healthRisk() — helper internal: reuse `FinancialHealthScoreAPI.
// financialHealthRecommendation()` apa adanya, filter type==='warning'
// saja. Guard sama pola dgn _debtRisk().
_healthRisk() {
  if (typeof FinancialHealthScoreAPI === 'undefined') return [];
  let items;
  try {
    items = FinancialHealthScoreAPI.financialHealthRecommendation();
  } catch (e) {
    return [];
  }
  return (Array.isArray(items) ? items : [])
    .filter((i) => i && i.type === 'warning')
    .map((i) => ({ domain: 'health', icon: '❤️', ...i }));
},

// _cashflowBudgetRisk() — helper internal: reuse `FinanceIntelligence.
// insights()` apa adanya, filter type==='warning' saja (defisit bulanan/
// anggaran lewat batas/proyeksi arus kas minus). Guard sama pola dgn
// _debtRisk().
_cashflowBudgetRisk() {
  if (typeof FinanceIntelligence === 'undefined') return [];
  let items;
  try {
    items = FinanceIntelligence.insights();
  } catch (e) {
    return [];
  }
  return (Array.isArray(items) ? items : [])
    .filter((i) => i && i.type === 'warning')
    .map((i) => ({ domain: 'cashflow_budget', icon: '💸', ...i }));
},

// _emergencyFundRisk() — helper internal: cek status "Dana Darurat 3-6
// Bulan" langsung dari D.targets (isDanaDarurat, saved>=amount) — logic
// & threshold SAMA PERSIS dgn bekas step 3 TanggaKeuangan.compute()
// (fitur "Tangga Ternak Uang" sudah dihapus, lihat CHANGELOG; logic Dana
// Darurat ini dipindah ke sini SEBELUM file dihapus supaya Financial
// Risk Dashboard tidak kehilangan faktor risiko ini). Dibungkus jadi 1
// item warning kalau belum tercapai. Guard sama pola dgn _debtRisk().
_emergencyFundRisk() {
  let dd;
  try {
    dd = (D.targets || []).find(t => t.isDanaDarurat);
  } catch (e) {
    return [];
  }
  // FIX (BUG-013, audit 2026-08): dulu pakai `dd.saved` mentah -- untuk Target Dana
  // Darurat yang tertaut ke akun (dd.accountId), `dd.saved` adalah snapshot manual yang
  // BISA STALE (saldo akun sebenarnya sudah naik lewat transaksi, tapi field `saved`
  // tidak ikut ter-update tanpa ada aksi eksplisit -- lihat DanaDaruratAI.updateSaved()/
  // baris 417 modules-calc.js: "Target ini tertaut ke akun, saldo ikut otomatis dari
  // akunnya" -- yang "otomatis" itu maksudnya HARUS dibaca lewat recalcAccBalance(),
  // bukan dari field `saved`). Akibatnya Financial Risk Dashboard bisa salah nampilin
  // "Dana Darurat belum tercapai" padahal saldo akun real sudah capai/lewat target.
  // Fix: reuse pola SAMA PERSIS DanaDaruratAI.currentSaved() (modules-calc.js) /
  // invest-ai-widget.js._checkDanaDarurat() -- kalau dd.accountId ada & recalcAccBalance
  // tersedia, baca saldo real-time; kalau tidak (saldo manual), tetap fallback ke
  // dd.saved apa adanya (0 regresi untuk target Dana Darurat yang belum tertaut akun).
  const saved = (dd && dd.accountId && typeof recalcAccBalance === 'function')
    ? recalcAccBalance(dd.accountId)
    : (dd ? (dd.saved || 0) : 0);
  const done = !!(dd && dd.amount && saved >= dd.amount);
  if (done) return [];
  const note = dd ? (Math.min(100, Math.round((saved / (dd.amount || 1)) * 100)) + '% dari target') : 'Belum ada Target Dana Darurat';
  // A2 (LANGKAH-SESI-IMPLEMENTASI.md Kelompok A, lanjutan A1): tambahan field
  // `suggestedAmount` -- reuse `suggestEmergencyFundTarget()` (A1,
  // modules/finance/tx-list-cashflow.js) APA ADANYA, 0 hitungan baru di sini.
  // Guard typeof (pola sama persis guard _debtRisk()/_healthRisk()/
  // _cashflowBudgetRisk() di file ini) supaya aman kalau tx-list-cashflow.js
  // belum ter-load ATAU hasilnya {ok:false} (mis. data pengeluaran historis
  // belum cukup) -- di kedua kasus itu suggestedAmount jatuh ke `null`, TIDAK
  // pernah throw, dan TIDAK mengubah logic risk (done/pesan warning) yang
  // sudah ada sama sekali.
  let suggestedAmount = null;
  if (typeof suggestEmergencyFundTarget === 'function') {
    try {
      const suggestion = suggestEmergencyFundTarget();
      if (suggestion && suggestion.ok) suggestedAmount = suggestion.targetAmount;
    } catch (e) {
      // biarkan null, pola sama guard try/catch _debtRisk() dkk di atas.
    }
  }
  return [{
    domain: 'emergency_fund',
    icon: '🚨',
    type: 'warning',
    code: 'risk_emergency_fund_low',
    message: `Dana Darurat belum tercapai — ${note}.`,
    suggestedAmount,
  }];
},

// riskFactors() — Risk Factors. Gabungan APA ADANYA dari ke-4 helper di
// atas (0 recompute, 0 logic tambahan selain filter+gabung).
riskFactors() {
  const debt = this._debtRisk();
  const health = this._healthRisk();
  const cashBudget = this._cashflowBudgetRisk();
  const emergency = this._emergencyFundRisk();
  // T4b (temuan 4, risiko ganda): komponen skor kesehatan (budget/debt/cashflow) hanya
  // RINGKASAN dari sumber yang sama dgn debt/cashflow_budget -- dulu satu masalah dihitung
  // 2x (mis. DSR tinggi + "Rasio Utang rendah", anggaran lewat batas + "Kepatuhan Anggaran
  // rendah"). Komponen dibuang kalau topiknya sudah ada warning dari sumber aslinya.
  const covered = new Set();
  if (debt.length) covered.add('debt');
  cashBudget.forEach((i) => {
    if (i.code === 'budget_over') covered.add('budget');
    if (i.code === 'cashflow_negative' || i.code === 'deficit') covered.add('cashflow');
  });
  let healthKept = health.filter((i) => !(i.code === 'health_component_low' && covered.has(i.component)));
  const others = debt.length + cashBudget.length + emergency.length + healthKept.filter((i) => i.code !== 'health_score_overall').length;
  // Skor keseluruhan = rangkuman semua komponen; kalau sudah ada faktor lain yg menjelaskan,
  // jangan dihitung sebagai faktor tambahan. Kalau tidak ada penjelas lain, tetap ditampilkan.
  if (others > 0) healthKept = healthKept.filter((i) => i.code !== 'health_score_overall');
  return [...debt, ...healthKept, ...cashBudget, ...emergency];
},

// riskLevel() — Risk Level. Derivatif murni dari riskFactors() milik
// file ini sendiri — kategorisasi sederhana atas JUMLAH faktor risiko
// (0 -> Rendah, 1-2 -> Sedang, 3+ -> Tinggi), pola sama persis
// kategorisasi score->label di `financialHealthRecommendation()`
// (financial-health-score-api.js) — 0 rumus baru.
riskLevel(factors) {
  const list = Array.isArray(factors) ? factors : this.riskFactors();
  const count = list.length;
  const level = count === 0 ? 'low' : count <= 2 ? 'medium' : 'high';
  const label = count === 0 ? 'Rendah' : count <= 2 ? 'Sedang' : 'Tinggi';
  return { count, level, label };
},

// ---------------------------------------------------------------------------
// S3127 — riskRegister(): PETA RISIKO berbobot (audit penasihat A4/A5). riskLevel() di atas hanya menghitung JUMLAH
// peringatan; register ini menilai 9 risiko hidup-keuangan satu per satu (Rendah/Sedang/Tinggi/Belum bisa dinilai),
// masing-masing dengan alasan + langkah kecil dalam bahasa awam dan tingkat keyakinan data (lengkap/sebagian/kosong).
// 100% REUSE sumber yang sudah ada (0 rumus keuangan baru; hanya klasifikasi ambang): computeCashflowForecast,
// getDanaDaruratStatus, getProteksiStatus, getIncomeStability, DebtOptimizerAPI.dsr, DebtStrategy.activeDebts,
// Aset/Investment self-owned, recalcAccBalance. Murni baca-saja; tiap sumber di-guard -> 'unknown', tidak pernah throw.
// Ambang (patokan umum, bukan aturan baku): dana darurat 3 bln (6 bln bila ada tanggungan); konsentrasi >=50% sedang,
// >=70% tinggi; DSR >30% sedang, >35% tinggi (sama dgn DebtOptimizer); defisit >10% pemasukan = tinggi.
// ---------------------------------------------------------------------------
riskRegister() {
  const LV = ['low', 'medium', 'high'];
  const LBL = ['Rendah', 'Sedang', 'Tinggi'];
  const rp = (n) => (typeof fmtFull === 'function' ? fmtFull(Math.round(n)) : 'Rp ' + Math.round(n));
  const safe = (fn) => { try { return fn(); } catch (e) { return null; } };
  const mk = (id, label, icon, score, alasan, langkah, yakin, extra) => Object.assign({
    id, label, icon, score,
    level: score == null ? 'unknown' : LV[score],
    levelLabel: score == null ? 'Belum bisa dinilai' : LBL[score],
    alasan, langkah, yakin: yakin || 'lengkap',
  }, extra || {});
  const prof = (typeof D !== 'undefined' && D && D.profile) ? D.profile : {};
  const tanggungan = Number(prof.tanggungan) || 0;
  const out = [];

  // 1. Arus kas
  const cf = (typeof computeCashflowForecast === 'function') ? safe(() => computeCashflowForecast()) : null;
  let cashScore = null;
  if (cf && (cf.incAvg > 0 || cf.expAvg > 0)) {
    const net = cf.incAvg - cf.expAvg;
    const ratio = cf.incAvg > 0 ? -net / cf.incAvg : 1;
    cashScore = net >= 0 ? 0 : (ratio <= 0.10 ? 1 : 2);
    out.push(mk('arus_kas', 'Arus kas bulanan', '💸', cashScore,
      net >= 0
        ? 'Rata-rata pemasukan ' + rp(cf.incAvg) + ' dan pengeluaran ' + rp(cf.expAvg) + ' per bulan: masih ada sisa ' + rp(net) + '.'
        : 'Rata-rata pemasukan ' + rp(cf.incAvg) + ' lebih kecil dari pengeluaran ' + rp(cf.expAvg) + ' per bulan: kurang ' + rp(-net) + ' tiap bulan.',
      net >= 0 ? 'Pertahankan, dan sisihkan sisanya untuk dana darurat.' : 'Cari 2–3 pengeluaran terbesar yang bisa ditunda, atau tambah pemasukan, sampai pemasukan ≥ pengeluaran.',
      'sebagian'));
  } else {
    out.push(mk('arus_kas', 'Arus kas bulanan', '💸', null, 'Belum cukup transaksi pemasukan/pengeluaran untuk dinilai.', 'Catat transaksi harian beberapa minggu dulu.', 'kosong'));
  }

  // 2. Dana darurat
  const dd = (typeof getDanaDaruratStatus === 'function') ? safe(() => getDanaDaruratStatus()) : null;
  let ddScore = null;
  if (!dd || !dd.ada) {
    ddScore = dd ? 2 : null;
    out.push(mk('dana_darurat', 'Dana darurat', '🚨', ddScore, dd ? 'Belum ada target dana darurat di aplikasi.' : 'Data dana darurat belum tersedia.',
      'Buat target dana darurat: uang khusus yang hanya dipakai saat darurat (sakit, kehilangan penghasilan).', 'kosong'));
  } else {
    const targetBulan = tanggungan > 0 ? 6 : 3;
    if (dd.bulanCakup != null) {
      const r = dd.bulanCakup / targetBulan;
      ddScore = r >= 1 ? 0 : (r >= 0.5 ? 1 : 2);
    } else {
      ddScore = dd.pct >= 100 ? 0 : (dd.pct >= 50 ? 1 : 2);
    }
    out.push(mk('dana_darurat', 'Dana darurat', '🚨', ddScore,
      'Dana darurat ' + rp(dd.saved) + (dd.target > 0 ? ' dari target ' + rp(dd.target) + ' (' + dd.pct + '%)' : '') +
      (dd.bulanCakup != null ? ', cukup untuk ±' + dd.bulanCakup.toFixed(1).replace('.', ',') + ' bulan pengeluaran' : '') +
      '. Patokan umum ' + targetBulan + ' bulan' + (tanggungan > 0 ? ' karena ada ' + tanggungan + ' tanggungan' : '') + '.',
      ddScore === 0 ? 'Pertahankan; jangan dipakai untuk hal bukan darurat.' : 'Sisihkan rutin dari pemasukan (walau kecil) sampai mencapai patokan.',
      dd.bulanCakup != null ? 'lengkap' : 'sebagian'));
  }

  // 3. Konsentrasi aset
  const conc = safe(() => {
    const selfF = (typeof isAssetOwnershipSelf === 'function') ? isAssetOwnershipSelf : () => true;
    const val = (a) => (typeof MultiOwnerEngine !== 'undefined' && typeof MultiOwnerEngine.selfOwnedValue === 'function') ? MultiOwnerEngine.selfOwnedValue(a, Number(a.nilai) || 0) : (Number(a.nilai) || 0);
    const g = {};
    (D.assets || []).filter(selfF).filter((a) => !a._migratedToInvestmentId && !a.investmentId).forEach((a) => { const k = a.jenis || 'Lainnya'; g[k] = (g[k] || 0) + (val(a) || 0); });
    const inv = (typeof Investment !== 'undefined' && typeof Investment.selfOwnedTotalValue === 'function') ? (Investment.selfOwnedTotalValue() || 0) : 0;
    if (inv > 0) g['Investasi'] = (g['Investasi'] || 0) + inv;
    const total = Object.keys(g).reduce((t, k) => t + (g[k] > 0 ? g[k] : 0), 0);
    const top = Object.keys(g).sort((a, b) => g[b] - g[a])[0];
    return total > 0 ? { total, top, v: g[top], pct: g[top] / total * 100 } : null;
  });
  if (conc) {
    const illiquid = /tanah|properti|rumah|bangunan|kios|kendaraan/i.test(conc.top);
    const sc = conc.pct >= 70 ? 2 : (conc.pct >= 50 ? 1 : 0);
    out.push(mk('konsentrasi_aset', 'Terlalu menumpuk di satu jenis aset', '🧺', sc,
      Math.round(conc.pct) + '% kekayaan (aset + investasi) ada di ' + conc.top + ' (' + rp(conc.v) + ' dari ' + rp(conc.total) + ').' + (illiquid ? ' Jenis ini sulit dicairkan cepat saat butuh uang.' : ''),
      sc === 0 ? 'Sudah cukup tersebar.' : 'Jangan menjual aset untuk ini; arahkan tambahan tabungan ke bentuk yang mudah dicairkan (kas/dana darurat/reksa dana pasar uang).',
      'lengkap', { persen: Math.round(conc.pct), jenis: conc.top }));
  } else {
    out.push(mk('konsentrasi_aset', 'Terlalu menumpuk di satu jenis aset', '🧺', null, 'Belum ada aset/investasi bernilai yang tercatat.', 'Catat aset di Buku Aset.', 'kosong'));
  }

  // 4. Proteksi
  const pr = (typeof getProteksiStatus === 'function') ? safe(() => getProteksiStatus()) : null;
  if (pr) {
    const adaPolis = !!(pr.polis && pr.polis.total > 0);
    const sc = pr.lengkap ? 0 : ((!pr.asuransi.ada && tanggungan > 0) ? 2 : 1);
    out.push(mk('proteksi', 'Perlindungan (BPJS/asuransi)', '🏥', sc,
      'Tanggungan ' + tanggungan + ' orang. BPJS ' + (pr.bpjs.ada ? 'terlihat' : 'belum terlihat') + ', asuransi ' + (pr.asuransi.ada ? 'terlihat' : 'belum terlihat') +
      (adaPolis ? '.' : ' (hanya dari tagihan/transaksi, belum ada polis yang dicatat). "Belum terlihat" belum tentu berarti tidak punya.'),
      sc === 0 ? 'Pastikan polis tidak berakhir.' : 'Catat BPJS/polis di Polis & Proteksi. Kalau memang belum punya, prioritaskan perlindungan kesehatan dan jiwa untuk yang ditanggung.',
      adaPolis ? 'lengkap' : 'sebagian'));
  } else {
    out.push(mk('proteksi', 'Perlindungan (BPJS/asuransi)', '🏥', null, 'Data proteksi belum tersedia.', 'Catat polis di Polis & Proteksi.', 'kosong'));
  }

  // 5. Kestabilan penghasilan
  const st = (typeof getIncomeStability === 'function') ? safe(() => getIncomeStability()) : null;
  if (st && st.ok) {
    const sc = st.level === 'stabil' ? 0 : (st.level === 'cukup' ? 1 : 2);
    out.push(mk('penghasilan', 'Kestabilan penghasilan', '📈', sc,
      'Pemasukan bulanan naik-turun sekitar ±' + Math.round(st.cv * 100) + '% dalam ' + st.months.length + ' bulan (' + ({ stabil: 'stabil', cukup: 'cukup stabil', fluktuatif: 'tidak menentu' })[st.level] + ').',
      sc === 0 ? 'Pertahankan.' : 'Siapkan dana darurat lebih tebal (saran ' + st.rekomendasiBulan + ' bulan pengeluaran) dan jangan membuat komitmen bulanan sebesar bulan pemasukan tertinggi.', 'lengkap'));
  } else {
    out.push(mk('penghasilan', 'Kestabilan penghasilan', '📈', null, 'Butuh minimal 3 bulan data pemasukan' + (st && st.reason ? ' (' + st.reason + ')' : '') + '.', 'Catat pemasukan tiap kali terima.', 'kosong'));
  }

  // 6. Beban cicilan (DSR)
  const dsr = (typeof DebtOptimizerAPI !== 'undefined') ? safe(() => DebtOptimizerAPI.dsr()) : null;
  if (dsr && dsr.ok) {
    if (!(dsr.totalCicilan > 0)) {
      out.push(mk('cicilan', 'Beban cicilan', '📕', 0, 'Tidak ada cicilan rutin tercatat.', 'Pertahankan; hindari cicilan konsumtif baru.'));
    } else {
      const pct = Number(dsr.pct) || 0;
      const sc = pct > 35 ? 2 : (pct > 30 ? 1 : 0);
      out.push(mk('cicilan', 'Beban cicilan', '📕', sc,
        'Cicilan rutin ≈ ' + rp(dsr.totalCicilan) + '/bulan atau ±' + Math.round(pct) + '% dari pemasukan. Patokan aman: di bawah 30%.',
        sc === 0 ? 'Aman; jaga jangan sampai naik.' : 'Lunasi cicilan paling mahal dulu dan tunda cicilan baru.'));
    }
  } else {
    out.push(mk('cicilan', 'Beban cicilan', '📕', null, 'Data cicilan belum tersedia.', 'Catat utang/cicilan di menu Utang.', 'kosong'));
  }

  // 7. Utang tanpa jadwal (utang aktif menurut aplikasi, tanpa cicilan bulanan & tanpa jatuh tempo)
  const unscheduled = safe(() => {
    if (typeof DebtStrategy === 'undefined' || typeof DebtStrategy.activeDebts !== 'function') return null;
    const list = DebtStrategy.activeDebts() || [];
    const free = list.filter((d) => !(Number(d.cicilanBulanan) > 0) && !d.jatuhTempo);
    const total = free.reduce((t, d) => t + (Number(d.nilai) || 0), 0);
    const saldo = (typeof saldoPribadiSafe === 'function') ? saldoPribadiSafe() : (typeof totalSaldoAkun === 'function' ? totalSaldoAkun() : 0);
    const inv = (typeof Investment !== 'undefined' && typeof Investment.selfOwnedTotalValue === 'function') ? (Investment.selfOwnedTotalValue() || 0) : 0;
    return { n: free.length, total, liquid: Math.max(0, saldo) + inv };
  });
  if (unscheduled) {
    const { n, total, liquid } = unscheduled;
    const sc = total <= 0 ? 0 : (liquid <= 0 || total >= liquid ? 2 : (total >= liquid * 0.5 ? 1 : 0));
    out.push(mk('utang_tanpa_jadwal', 'Utang tanpa jadwal pelunasan', '🗓️', sc,
      n === 0 ? 'Semua utang aktif punya jadwal, atau tidak ada utang aktif.' : n + ' utang (' + rp(total) + ') belum punya cicilan bulanan atau tanggal jatuh tempo. Dana yang bisa langsung dipakai ±' + rp(liquid) + '.',
      sc === 0 ? 'Tetap beri tanggal jatuh tempo agar tidak terlupa.' : 'Beri tanggal/cicilan untuk tiap utang agar tidak menumpuk di waktu yang sama.'));
  }

  // 8. Kualitas & kelengkapan data
  const kosong = [];
  const neg = safe(() => (D.accounts || []).filter((a) => a && typeof recalcAccBalance === 'function' && recalcAccBalance(a.id) < 0).map((a) => a.name));
  if (neg && neg.length) kosong.push('saldo akun minus (' + neg.join(', ') + ') — periksa saldo awal/pemasukan yang belum dicatat');
  if (!prof.tanggalLahir) kosong.push('tanggal lahir (untuk rencana pensiun)');
  if (!(pr && pr.polis && pr.polis.total > 0)) kosong.push('polis/BPJS resmi');
  if (tanggungan > 0 && !(typeof D !== 'undefined' && D && Array.isArray(D.eduFunds) && D.eduFunds.length)) kosong.push('dana pendidikan anak');
  if (!(dd && dd.ada)) kosong.push('target dana darurat');
  const CEK = 5;
  const kScore = kosong.length === 0 ? 0 : (kosong.length <= 2 ? 1 : 2);
  out.push(mk('kualitas_data', 'Kelengkapan & kebenaran data', '🧩', kScore,
    kosong.length === 0 ? 'Data pokok sudah lengkap.' : kosong.length + ' hal belum beres: ' + kosong.join('; ') + '. Selama itu, nasihat aplikasi kurang pasti.',
    kosong.length === 0 ? 'Pertahankan.' : 'Lengkapi satu per satu, mulai dari yang paling mudah.', 'lengkap',
    { kelengkapan: { persen: Math.round((CEK - Math.min(CEK, kosong.length)) / CEK * 100), kosong } }));

  // 9. Kecocokan profil risiko investasi dengan kemampuan menanggung rugi
  const prRisk = (typeof D !== 'undefined' && D && D.assetAllocation) ? D.assetAllocation.risk : null;
  if (prRisk) {
    const agresif = String(prRisk).toLowerCase() === 'agresif';
    const sc = !agresif ? 0 : ((ddScore === 2 || cashScore === 2) ? 2 : ((ddScore === 1 || cashScore === 1) ? 1 : 0));
    out.push(mk('kapasitas_risiko', 'Profil investasi vs kemampuan menanggung rugi', '⚖️', sc,
      agresif ? 'Profil investasi Anda "agresif"' + (sc > 0 ? ', tetapi cadangan kas/arus kas belum kuat sehingga kemampuan menanggung kerugian lebih kecil dari keinginan.' : ' dan kondisi kas mendukung.')
        : 'Profil investasi Anda "' + prRisk + '".',
      sc === 0 ? 'Selaras.' : 'Perkuat dana darurat dulu sebelum menambah investasi berisiko tinggi, atau turunkan profil sementara.'));
  }

  const key = (x) => (x.score == null ? 1.5 : x.score);
  return out.map((x, i) => ({ x, i })).sort((a, b) => key(b.x) - key(a.x) || a.i - b.i).map((o) => o.x);
},

// registerRingkas(reg) — hitung jumlah per tingkat dari riskRegister().
registerRingkas(reg) {
  const list = Array.isArray(reg) ? reg : this.riskRegister();
  return {
    tinggi: list.filter((r) => r.level === 'high').length,
    sedang: list.filter((r) => r.level === 'medium').length,
    rendah: list.filter((r) => r.level === 'low').length,
    belum: list.filter((r) => r.level === 'unknown').length,
  };
},

// summary() — satu pintu masuk gabungan (dipakai presenter), murni
// memanggil ke-2 fungsi di atas, TIDAK ada logic tambahan. `ok` selalu
// true (berbeda dari planner2 lain yang bergantung ke 1 sumber wajib —
// di sini TIDAK ada sumber tunggal yang wajib, kalau ke-4 sumber
// sekalipun belum dimuat, riskFactors() tetap balikin array kosong &
// riskLevel() tetap balikin 'Rendah' apa adanya, bukan gagal).
summary() {
  const riskFactors = this.riskFactors();
  const riskLevel = this.riskLevel(riskFactors);
  let register = [];
  try { register = this.riskRegister(); } catch (e) { register = []; }
  return { ok: true, riskFactors, riskLevel, register, registerRingkas: this.registerRingkas(register) };
},

};
