// modules/finance/financial-risk-dashboard-presenter.js — Financial Risk
// Dashboard Presenter (Sesi 99, Batch 10). Target sesi: Financial Risk
// Dashboard — lihat catatan lengkap di modules/finance/
// financial-risk-dashboard-api.js.
//
// PRINSIP (RULE #1 sesi ini): UI HANYA presenter. 100% REUSE
// `FinancialRiskDashboardAPI.summary()` (modules/finance/
// financial-risk-dashboard-api.js, sesi ini — sendiri 100% reuse
// DebtOptimizerAPI/FinancialHealthScoreAPI/FinanceIntelligence/status
// Dana Darurat) — TIDAK ada rumus baru, TIDAK menghitung ulang faktor
// risiko/level apa pun, TIDAK membaca D/modul sumber langsung. Pola SAMA
// PERSIS `FinancialHealthScorePresenter.render()` (Sesi 98 — 3 kartu,
// container `findash-grid` generik yang sama).
//
// Dipanggil dari renderKeuangan() (DIPINDAH dari DashboardHub.render() di Sesi 133; pola "tambahan murni" sama
// persis FinancialHealthScorePresenter.render() — lihat komentar di
// dashboard-hub.js). Live-wiring renderDashboard() DIHAPUS di Sesi 134 (gap fix,
// sudah dobel dgn renderKeuangan(), lihat CHANGELOG.md Sesi 134), TIDAK ada mekanisme render baru.
// CSS TIDAK baru — reuse penuh class findash-grid/findash-card (grid
// generik, sudah dipakai FinanceDashboard/.../FinancialHealthScorePresenter/dst).
//
// FINRISK_NAV_TARGETS (S254A — Batch Finance Navigation Consistency) —
// tujuan navigasi tiap kartu #financialRiskDashboardGrid. MURNI DATA (0
// logic navigasi baru), format {page,goTo} SAMA PERSIS format target
// dashHubNavigateToFeature() yang SUDAH ADA (dashboard-hub.js). Nama
// disendirikan per-file supaya tidak bentrok dgn const global lain (lihat
// kasus S251/S253). Ketiga kartu murni komposit lintas-domain (debt/
// health/cashflow/emergency fund) — TIDAK ada 1 halaman/daftar spesifik
// per faktor, jadi target = container section-nya sendiri
// (financialRiskDashboardWrap, dashboard-hub, TERVERIFIKASI ADA di
// index.html/app_production.html), pola sama persis
// VEHICLE_ANALYTICS_NAV_TARGETS.total/trend (self-scroll utk kartu
// komposit).
const FINRISK_NAV_TARGETS = Object.freeze({
  self: { page: 'keuangan', tab: 'laporan', goTo: 'financialRiskDashboardWrap' },
});
const FinancialRiskDashboardPresenter = {

  // DOMAIN_LABELS — pemetaan label tampilan (Bahasa Indonesia) per
  // `domain` (murni presentasi, sama pola dgn LABELS di
  // FinancialHealthScoreAPI.componentBreakdown() — bukan logic baru).
  DOMAIN_LABELS: {
    debt: 'Utang',
    health: 'Kesehatan Finansial',
    cashflow_budget: 'Arus Kas & Anggaran',
    emergency_fund: 'Dana Darurat',
  },

  render() {
    const el = document.getElementById('financialRiskDashboardGrid');
    if (!el) return; // container belum ada di halaman ini, aman diam2.

    if (typeof FinancialRiskDashboardAPI === 'undefined') {
      el.__lastGridHtml = null;
      el.innerHTML = '<div class="empty"><div class="empty-text">Data risiko finansial belum tersedia</div></div>';
      return;
    }

    const s = FinancialRiskDashboardAPI.summary();
    if (!s.ok) {
      el.__lastGridHtml = null;
      el.innerHTML = '<div class="empty"><div class="empty-text">Data risiko finansial belum tersedia</div></div>';
      return;
    }

    const cards = [
      this._levelCard(s.riskLevel),
      this._topFactorCard(s.riskFactors),
      this._breakdownCard(s.riskFactors),
      this._petaCard(s.register, s.registerRingkas),
      this._stabilitasCard(),
      this._proteksiCard(),
    ];

    // S254A (Batch Finance Navigation Consistency): SELURUH kartu
    // clickable lewat mekanisme SAMA PERSIS FinanceDashboard.render()/
    // VehicleAnalyticsPresenter.render() — tiap kartu carry field
    // onClick:{action,args} sendiri (ditempel di masing2 _xxxCard() di
    // bawah), template di sini CUMA mengecek `c.onClick` (0 logic
    // navigasi baru, 0 percabangan per-index, JANGAN openCard(index)).
    const html = cards.map((c) => `
      <div class="findash-card${c.onClick ? ' u-pointer' : ''}"${c.onClick ? ` data-action="${escapeHtml(c.onClick.action)}" data-args="${escapeHtml(JSON.stringify(c.onClick.args))}"` : ''}>
        <div class="findash-card-icon">${c.icon}</div>
        <div class="findash-card-body">
          <div class="findash-card-label">${escapeHtml(c.label)}</div>
          <div class="findash-card-val${c.cls ? ' ' + c.cls : ''}">${escapeHtml(c.value)}</div>
          ${c.sub ? `<div class="findash-card-sub">${escapeHtml(c.sub)}</div>` : ''}
        </div>
      </div>
    `).join('');
    // S2741: grid murni tampilan — lewati penulisan ulang bila HTML identik dgn render terakhir.
    if (el.__lastGridHtml === html && el.firstChild) return;
    el.__lastGridHtml = html;
    el.innerHTML = html;
  },

  // _levelCard(rl) — rl = FinancialRiskDashboardAPI.summary().riskLevel,
  // dipakai APA ADANYA (count/level/label — 0 recompute).
  _levelCard(rl) {
    const onClick = { action: 'dashHubNavigateToFeature', args: [FINRISK_NAV_TARGETS.self] };
    if (!rl) {
      return { icon: '🛡️', label: 'Tingkat Risiko Finansial', value: '—', cls: '', onClick };
    }
    const cls = rl.level === 'low' ? 'green' : rl.level === 'medium' ? 'orange' : 'red';
    return {
      icon: '🛡️',
      label: 'Tingkat Risiko Finansial',
      value: rl.label,
      cls,
      sub: `${rl.count} faktor risiko terdeteksi`,
      onClick,
    };
  },

  // _topFactorCard(rf) — rf = FinancialRiskDashboardAPI.summary().riskFactors
  // (array, dipakai APA ADANYA — 0 recompute). Menampilkan faktor
  // pertama sbg highlight (pola sama RetirementPlannerPresenter/
  // FinancialHealthScorePresenter), sisanya dihitung sbg `sub`.
  _topFactorCard(rf) {
    const onClick = { action: 'dashHubNavigateToFeature', args: [FINRISK_NAV_TARGETS.self] };
    if (!Array.isArray(rf) || !rf.length) {
      return { icon: '⚠️', label: 'Faktor Risiko Utama', value: 'Tidak ada faktor risiko terdeteksi', cls: 'green', sub: '', onClick };
    }
    const main = rf[0];
    return {
      icon: '⚠️',
      label: 'Faktor Risiko Utama',
      value: main.message,
      cls: 'red',
      sub: rf.length > 1 ? `+${rf.length - 1} faktor lain` : '',
      onClick,
    };
  },

  // _petaCard(reg, ringkas) — S3127. Kartu "Peta Risiko": ringkasan per tingkat; ketuk -> modal penjelasan awam (openPetaRisikoModal).
  _petaCard(reg, ringkas) {
    const onClick = (typeof openPetaRisikoModal === 'function')
      ? { action: 'openPetaRisikoModal', args: [] }
      : { action: 'dashHubNavigateToFeature', args: [FINRISK_NAV_TARGETS.self] };
    const base = { icon: '🧭', label: 'Peta Risiko (ketuk untuk penjelasan)', onClick };
    if (!Array.isArray(reg) || !reg.length || !ringkas) return Object.assign(base, { value: '—', cls: '', sub: '' });
    const cls = ringkas.tinggi > 0 ? 'red' : (ringkas.sedang > 0 ? 'orange' : 'green');
    const top = reg.filter((r) => r.level === 'high').slice(0, 3).map((r) => r.label);
    return Object.assign(base, {
      value: ringkas.tinggi + ' tinggi · ' + ringkas.sedang + ' sedang · ' + ringkas.rendah + ' rendah',
      cls,
      sub: (top.length ? 'Paling perlu perhatian: ' + top.join(', ') + '.' : 'Tidak ada risiko tinggi.') + (ringkas.belum ? ' ' + ringkas.belum + ' belum bisa dinilai (data kurang).' : ''),
    });
  },

  // _stabilitasCard() — S3113. Informasional (TIDAK menambah hitungan faktor risiko). Sumber: getIncomeStability()
  // (cash-projection.js, baca-saja). Gagal/belum cukup data -> kartu tetap tampil dgn alasan, tidak throw.
  _stabilitasCard() {
    const onClick = { action: 'dashHubNavigateToFeature', args: [FINRISK_NAV_TARGETS.self] };
    const base = { icon: '📈', label: 'Stabilitas Penghasilan', onClick };
    if (typeof getIncomeStability !== 'function') return Object.assign(base, { value: '—', cls: '', sub: '' });
    let st;
    try { st = getIncomeStability(); } catch (e) { st = null; }
    if (!st || !st.ok) return Object.assign(base, { value: '—', cls: '', sub: st && st.reason ? st.reason : 'Data belum tersedia' });
    const LBL = { stabil: 'Stabil', cukup: 'Cukup stabil', fluktuatif: 'Fluktuatif' };
    const cls = st.level === 'stabil' ? 'green' : st.level === 'cukup' ? 'orange' : 'red';
    const bln = st.rekomendasiBulanMin < st.rekomendasiBulan ? st.rekomendasiBulanMin + '–' + st.rekomendasiBulan : String(st.rekomendasiBulan);
    const parts = ['Variasi ' + Math.round(st.cv * 100) + '% dalam ' + st.months.length + ' bulan'];
    if (st.levelTanpaPuncak && st.levelTanpaPuncak !== st.level) {
      parts.push('tanpa bulan tertinggi (' + st.high.ym + ', ' + fmtFull(st.high.total) + ') penghasilan ' + LBL[st.levelTanpaPuncak].toLowerCase());
    }
    parts.push('saran dana darurat ' + bln + ' bulan pengeluaran' + (st.rekomendasiNominal ? ' (sampai ' + fmtFull(st.rekomendasiNominal) + ')' : ''));
    if (st.ddTarget) parts.push('terkumpul ' + fmtFull(st.ddSaved || 0) + ' dari target ' + fmtFull(st.ddTarget));
    return Object.assign(base, { value: LBL[st.level], cls, sub: parts.join(' · ') });
  },

  // _proteksiCard() — S3113. Informasional. Sumber: getProteksiStatus() (cash-projection.js): bukti tidak langsung dari
  // tagihan/transaksi, BUKAN data polis. "Belum terlihat" tidak berarti tidak punya proteksi.
  _proteksiCard() {
    // S3114: kartu membuka modal "Polis & Proteksi" (catat BPJS/polis resmi); bila modal belum dimuat, jatuh ke navigasi lama.
    const onClick = (typeof openPolisModal === 'function')
      ? { action: 'openPolisModal', args: [] }
      : { action: 'dashHubNavigateToFeature', args: [FINRISK_NAV_TARGETS.self] };
    const base = { icon: '🏥', label: 'Status Proteksi', onClick };
    if (typeof getProteksiStatus !== 'function') return Object.assign(base, { value: '—', cls: '', sub: '' });
    let p;
    try { p = getProteksiStatus(); } catch (e) { p = null; }
    if (!p) return Object.assign(base, { value: '—', cls: '', sub: '' });
    const value = 'BPJS ' + (p.bpjs.ada ? 'terlihat' : 'belum terlihat') + ' · Asuransi ' + (p.asuransi.ada ? 'terlihat' : 'belum terlihat');
    const cls = p.lengkap ? 'green' : 'orange';
    const dariPolis = (p.polis && p.polis.total > 0);
    const sub = (p.pesan ? p.pesan + ' ' : '') + (dariPolis
      ? 'Dari polis yang Anda catat' + (p.polis.premiPerBulan > 0 ? ' (≈ ' + fmtFull(p.polis.premiPerBulan) + '/bulan)' : '') + '. Ketuk untuk kelola.'
      : 'Dari tagihan/transaksi, bukan data polis. Ketuk untuk catat polis.');
    return Object.assign(base, { value, cls, sub });
  },

  // _breakdownCard(rf) — rf = FinancialRiskDashboardAPI.summary().riskFactors
  // (array, dipakai APA ADANYA — 0 recompute). Menghitung jumlah faktor
  // per `domain` murni presentasional (count sederhana, bukan rumus
  // baru), pola sama RetirementPlannerPresenter menampilkan sub-count.
  _breakdownCard(rf) {
    const onClick = { action: 'dashHubNavigateToFeature', args: [FINRISK_NAV_TARGETS.self] };
    if (!Array.isArray(rf) || !rf.length) {
      return { icon: '🗂️', label: 'Sebaran Risiko', value: 'Belum ada data', cls: '', sub: '', onClick };
    }
    const counts = {};
    rf.forEach((f) => {
      counts[f.domain] = (counts[f.domain] || 0) + 1;
    });
    const parts = Object.keys(counts).map((k) => `${this.DOMAIN_LABELS[k] || k} ${counts[k]}`);
    return {
      icon: '🗂️',
      label: 'Sebaran Risiko',
      value: parts.join(' · '),
      cls: '',
      sub: `${rf.length} total faktor`,
      onClick,
    };
  },

};


// ---------------------------------------------------------------------------
// S3127 — Modal "Peta Risiko": tiap risiko dijelaskan dengan kartu 5 baris (Artinya apa / Angka Anda / Kenapa penting /
// Langkah kecil / Batas) + glosarium istilah. Teks penjelasan statis per id risiko; angka & langkah dari
// FinancialRiskDashboardAPI.riskRegister() (tidak dihitung ulang di sini).
// ---------------------------------------------------------------------------
const FINRISK_PENJELASAN = {
  arus_kas: ['Selisih uang masuk dan uang keluar tiap bulan.', 'Kalau terus minus, tabungan habis atau terpaksa berutang.'],
  dana_darurat: ['Tabungan khusus untuk keadaan mendesak, bukan untuk belanja biasa.', 'Tanpa ini, satu kejadian (sakit, kehilangan penghasilan) bisa memaksa menjual aset atau berutang.'],
  konsentrasi_aset: ['Seberapa besar kekayaan bertumpu pada satu jenis aset.', 'Aset yang sulit dicairkan (tanah, kendaraan) tidak menolong saat butuh uang cepat.'],
  proteksi: ['Perlindungan agar biaya sakit atau musibah tidak menghabiskan tabungan keluarga.', 'Satu rawat inap besar bisa menghabiskan dana darurat bertahun-tahun.'],
  penghasilan: ['Seberapa rata pemasukan dari bulan ke bulan.', 'Penghasilan yang naik-turun menyulitkan perencanaan dan butuh cadangan lebih besar.'],
  cicilan: ['Berapa bagian pemasukan yang habis untuk membayar cicilan.', 'Cicilan terlalu besar menyisakan sedikit ruang bila ada kebutuhan mendadak.'],
  utang_tanpa_jadwal: ['Utang yang belum punya tanggal pelunasan jelas.', 'Utang tanpa jadwal mudah terlupa lalu menumpuk di saat yang tidak tepat.'],
  kualitas_data: ['Seberapa lengkap dan benar catatan di aplikasi.', 'Nasihat hanya sebaik datanya; data yang bolong membuat kesimpulan bisa meleset.'],
  kapasitas_risiko: ['Kecocokan keberanian mengambil risiko investasi dengan kemampuan menanggung rugi.', 'Berani saja tidak cukup; kalau kas tipis, kerugian kecil pun bisa memaksa menjual di harga buruk.'],
};
const FINRISK_BATAS = {
  lengkap: 'Dihitung dari data yang tercatat di aplikasi.',
  sebagian: 'Sebagian datanya perkiraan (rata-rata beberapa bulan terakhir atau bukti tidak langsung).',
  kosong: 'Data belum cukup, jadi belum bisa dinilai.',
};
const FINRISK_GLOSARIUM = [
  ['Dana darurat', 'Uang yang disimpan khusus untuk kejadian mendesak. Patokan umum: 3–6 bulan pengeluaran.'],
  ['Likuiditas', 'Mudah tidaknya sesuatu diubah jadi uang tunai. Tabungan sangat likuid; tanah tidak.'],
  ['Konsentrasi', 'Kekayaan menumpuk di satu jenis aset. Makin menumpuk, makin besar akibatnya bila aset itu bermasalah.'],
  ['DSR (rasio cicilan)', 'Persentase pemasukan yang habis untuk cicilan. Di bawah 30% dianggap aman.'],
  ['Premi', 'Uang yang dibayar rutin untuk asuransi.'],
  ['Uang pertanggungan (UP)', 'Jumlah uang yang dibayarkan asuransi saat klaim.'],
  ['Nisab & haul', 'Batas minimum harta yang wajib dizakati (nisab) dan syarat dimiliki selama satu tahun (haul).'],
  ['Kebebasan finansial (FI) & SWR', 'FI: aset cukup membiayai hidup dari hasilnya. SWR: persentase aset yang aman ditarik tiap tahun, umumnya sekitar 4%.'],
  ['PTKP', 'Penghasilan Tidak Kena Pajak: batas penghasilan setahun yang belum dikenai pajak penghasilan.'],
  ['NAV', 'Harga satu unit reksa dana pada hari tertentu.'],
];

function _petaRisikoEnsureModal() {
  if (document.getElementById('petaRisikoModal')) return;
  document.body.insertAdjacentHTML('beforeend', `
<div class="overlay" id="petaRisikoModal" role="dialog" aria-modal="true" aria-labelledby="petaRisikoModal-title">
  <div class="modal">
    <div class="modal-handle"></div>
    <div class="modal-title" id="petaRisikoModal-title"><span>Peta Risiko</span><button class="modal-close" data-action="closeModal" data-args='["petaRisikoModal"]' aria-label="Tutup">✕</button></div>
    <div id="petaRisikoBody"></div>
  </div>
</div>`);
}

function renderPetaRisikoBody() {
  const el = document.getElementById('petaRisikoBody');
  if (!el) return;
  const esc = (x) => escapeHtml(String(x == null ? '' : x));
  let reg = [];
  try { reg = (typeof FinancialRiskDashboardAPI !== 'undefined') ? FinancialRiskDashboardAPI.riskRegister() : []; } catch (e) { reg = []; }
  if (!reg.length) { el.innerHTML = '<div class="u-fs11 u-t2">Data risiko belum tersedia.</div>'; return; }
  const dot = { high: '🔴', medium: '🟠', low: '🟢', unknown: '⚪' };
  const cards = reg.map((r) => {
    const pj = FINRISK_PENJELASAN[r.id] || ['', ''];
    return `<div style="border:1px solid var(--border);border-radius:8px;padding:8px 10px;margin-bottom:8px">
<div class="u-flex u-jcb u-fs12"><b>${esc(r.icon)} ${esc(r.label)}</b><span>${dot[r.level] || ''} ${esc(r.levelLabel)}</span></div>
<div class="u-fs11 u-mt4"><b>Artinya:</b> ${esc(pj[0])}</div>
<div class="u-fs11"><b>Angka Anda:</b> ${esc(r.alasan)}</div>
<div class="u-fs11"><b>Kenapa penting:</b> ${esc(pj[1])}</div>
<div class="u-fs11"><b>Langkah kecil:</b> ${esc(r.langkah)}</div>
<div class="u-fs11 u-t2"><b>Batas:</b> ${esc(FINRISK_BATAS[r.yakin] || FINRISK_BATAS.lengkap)}</div>
</div>`;
  }).join('');
  const gl = FINRISK_GLOSARIUM.map((g) => `<details class="u-mb4"><summary class="u-fs11"><b>${esc(g[0])}</b></summary><div class="u-fs11 u-t2">${esc(g[1])}</div></details>`).join('');
  el.innerHTML = `<div class="u-hint10">Urutan dari yang paling perlu perhatian. Ini perkiraan dari data yang tercatat di aplikasi, bukan nasihat investasi berlisensi; untuk keputusan besar, konsultasikan ke perencana keuangan.</div>${cards}<div style="font-size:12px;font-weight:700;margin:10px 0 6px">Istilah yang sering muncul</div>${gl}`;
}

function openPetaRisikoModal() {
  _petaRisikoEnsureModal();
  renderPetaRisikoBody();
  openModal('petaRisikoModal');
}
