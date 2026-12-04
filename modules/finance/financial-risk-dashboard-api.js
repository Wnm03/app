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

// summary() — satu pintu masuk gabungan (dipakai presenter), murni
// memanggil ke-2 fungsi di atas, TIDAK ada logic tambahan. `ok` selalu
// true (berbeda dari planner2 lain yang bergantung ke 1 sumber wajib —
// di sini TIDAK ada sumber tunggal yang wajib, kalau ke-4 sumber
// sekalipun belum dimuat, riskFactors() tetap balikin array kosong &
// riskLevel() tetap balikin 'Rendah' apa adanya, bukan gagal).
summary() {
  const riskFactors = this.riskFactors();
  const riskLevel = this.riskLevel(riskFactors);
  return { ok: true, riskFactors, riskLevel };
},

};
