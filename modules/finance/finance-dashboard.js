// modules/finance/finance-dashboard.js — Finance Dashboard & AI Hook Foundation
// (Sesi 75, Batch 6). Lihat docs/BATCH_PLAN.md § Batch 6.
//
// FINANCE_DASHBOARD_CARD_NAV_TARGETS (S690 — Audit "kartu klik->sumber data"):
// tujuan navigasi 4 kartu inti #findashGrid. MURNI DATA (0 logic navigasi
// baru), format {page,tab,subtab,goTo} SAMA PERSIS pola
// ASSET_MAINTENANCE_CARD_NAV_TARGETS (asset-maintenance-presenter.js,
// S252) & CARD_NAV_TARGETS lain (Shop/Vehicle presenter) — dieksekusi lewat
// dashHubNavigateToFeature() yang SUDAH ADA. Sebelum sesi ini 4 kartu ini
// TIDAK punya onClick sama sekali (satu2nya di file ini yang belum, sisanya
// _sparepartCards() sudah lewat goSparepart() dari sesi lain) — kelewat dari
// batch S250-252 yang sudah cover Asset/Shop/Vehicle. Semua target VERIFIKASI
// manual ada di index.html/app_production.html, 0 tab/subtab/container baru:
//   netWorth  -> Keuangan > Laporan > Ringkasan (panel Saldo Akun + Aset
//                Keluarga, komponen pembentuk Kekayaan Bersih; findashGrid
//                sendiri juga ada di subtab ini, jadi kartu ini scroll ke
//                dirinya + komponen di atasnya)
//   cashFlow  -> Keuangan > Laporan > Arus Kas & Kategori (subtab aruskas,
//                match langsung dgn angka "Arus Kas Bulan Ini")
//   budget    -> Keuangan > Anggaran (tab top-level 'budget', KEU_TAB_IDX)
//   health    -> Dashboard Hub > #financialHealthScoreWrap (panel breakdown
//                skor kesehatan yg sudah dibuat khusus, S98 — target paling
//                presisi dari 4 kartu ini)
const FINANCE_DASHBOARD_CARD_NAV_TARGETS = Object.freeze({
  netWorth: { page: 'keuangan', tab: 'laporan', subtab: 'ringkasan' },
  cashFlow: { page: 'keuangan', tab: 'laporan', subtab: 'aruskas' },
  budget: { page: 'keuangan', tab: 'budget' },
  health: { page: 'dashboard-hub', goTo: 'financialHealthScoreWrap' },
});
//
// PRINSIP (RULE #1 sesi ini): UI HANYA presenter. 100% REUSE
// FinanceIntelligence.summary() (modules/finance/finance-intelligence.js,
// Sesi 74) — TIDAK ada rumus baru, TIDAK menghitung ulang cashflow/budget/
// income-vs-expense/health score, TIDAK membaca D langsung utk angka apa
// pun (satu-satunya pembacaan D langsung di file ini murni presentasional:
// totalSaldoAkun()/totalDebtValue() utk Net Worth Card, KEDUANYA fungsi yang
// SUDAH ADA & juga dipakai FinanceIntelligence.healthScore() sendiri — bukan
// duplikasi rumus, cuma dipanggil ulang apa adanya krn FinanceIntelligence
// tidak expose angka net worth mentah sbg field summary()).
//
// Dipanggil dari renderKeuangan() (DIPINDAH dari DashboardHub.render() di Sesi 133; pola "tambahan murni" sama persis
// EIEDashboard.render()/DashboardHubAnalytics.render() — lihat komentar di
// dashboard-hub.js). Live-wiring renderDashboard() DIHAPUS di Sesi 134 (gap fix,
// sudah dobel dgn renderKeuangan(), lihat CHANGELOG.md Sesi 134), TIDAK ada mekanisme render baru.
//
// AI Hook (getAIHook()): satu pintu masuk read-only utk konsumen AI/briefing
// masa depan (ai-chat.js dst) — WRAPPER TIPIS ke FinanceIntelligence.summary(),
// 0 logic tambahan, 0 transformasi data. Nama "hook" di sini murni istilah
// UI (titik akses data), BUKAN React hook / lifecycle hook apa pun.

// AUDIT Sesi T2 (RENCANA-KERJA-toggle-hitungkas-dan-proyeksi-kas.md, Track 1): file ini
// terdaftar di scope T2 ("titik laporan utama Dashboard"), TAPI per RULE #1 di header file
// (100% REUSE FinanceIntelligence.summary(), 0 pembacaan D langsung utk angka apa pun kecuali
// totalSaldoAkun()/totalDebtValue() di _netWorthCard()) — 0 baris di file ini yang perlu diubah:
//   - _netWorthCard(): sudah otomatis ikut guard tx.hitungKas (Sesi T1) krn totalSaldoAkun()
//     memanggil recalcAccBalance() (modules/finance/akun.js) yang sudah di-guard sesi T1.
//   - _cashFlowCard()/_budgetCard()/_healthCard(): angkanya dari FinanceIntelligence.summary()
//     (incomeVsExpense()/budgetSummary()/healthScore(), modules/finance/finance-intelligence.js)
//     — jalur query TERPISAH dari dashCtx renderDashboard(), BELUM di-guard sesi ini. Disengaja
//     ditinggal ke sesi laporan sekunder (Sesi T4+ per RENCANA KERJA) supaya tiap file laporan
//     diaudit dulu satu-satu sebelum diubah (0 regresi tak terduga), bukan luput/lupa.
const FinanceDashboard = {

  // getAIHook() — reuse 100% FinanceIntelligence.summary(). Guard: kalau
  // FinanceIntelligence belum dimuat (urutan load / dipakai headless di
  // test), balikin {ok:false} alih-alih throw (pola sama persis
  // cashflowSummary()/budgetSummary() di finance-intelligence.js sendiri).
  getAIHook() {
    if (typeof FinanceIntelligence === 'undefined') {
      return { ok: false, reason: 'FinanceIntelligence belum dimuat' };
    }
    return { ok: true, ...FinanceIntelligence.summary() };
  },

  render() {
    const el = document.getElementById('findashGrid');
    if (!el) return; // container belum ada di halaman ini, aman diam2.

    const hook = this.getAIHook();
    if (!hook.ok) {
      el.__lastGridHtml = null;
      el.innerHTML = '<div class="empty"><div class="empty-text">Data finance intelligence belum tersedia</div></div>';
      return;
    }

    const cards = [
      this._nextStepsCard(),
      this._netWorthCard(),
      this._cashFlowCard(hook.cashflow),
      this._budgetCard(hook.budget),
      this._allocationCard(hook.cashflow),
      this._auditCard(),
      ...this._sparepartCards(),
    ];

    const html = cards.map((c) => `
      <div class="findash-card${c.onClick ? ' u-pointer' : ''}"${c.wide ? ' style="grid-column:1/-1"' : ''}${c.onClick ? ` data-action="${escapeHtml(c.onClick.action)}" data-args="${escapeHtml(JSON.stringify(c.onClick.args))}"` : ''}>
        <div class="findash-card-icon">${c.icon}</div>
        <div class="findash-card-body">
          <div class="findash-card-label">${escapeHtml(c.label)}</div>
          <div class="findash-card-val${c.cls ? ' ' + c.cls : ''}">${escapeHtml(c.value)}</div>
          ${c.sub ? `<div class="findash-card-sub">${escapeHtml(c.sub)}</div>` : ''}
          ${Array.isArray(c.items) ? c.items.map((t) => `<div class="findash-card-sub">${escapeHtml(t)}</div>`).join('') : ''}
        </div>
      </div>
    `).join('');

    // S2741: grid murni tampilan — lewati penulisan ulang bila HTML identik dgn render terakhir.

    if (el.__lastGridHtml === html && el.firstChild) return;

    el.__lastGridHtml = html;

    el.innerHTML = html;
  },

  // nextSteps(limit) — S3110: "Langkah Berikutnya" = prioritas teratas (default 3) yang DIRANGKUM dari sumber
  // yang sudah ada (cek akhir bulan getCashProjection30Hari, tagihan jatuh tempo <=3 hari, FinancialRiskDashboardAPI).
  // 0 rumus keuangan baru: hanya memilih & mengurutkan. Pure/read-only, tiap sumber di-guard (tidak pernah throw).
  // Urutan (rank kecil = lebih mendesak): 1 akhir bulan kurang, 2 saldo diproyeksi minus / defisit / arus kas minus,
  // 3 tagihan <=3 hari, 4 anggaran lewat batas, 5 DSR tinggi, 6 dana darurat, 7 sisanya.
  nextSteps(limit) {
    const max = Number.isFinite(limit) && limit > 0 ? limit : 3;
    const money = (n) => (typeof fmt === 'function') ? fmt(n) : ('Rp ' + Math.round(n || 0));
    const out = [];
    let akhirBulanKurang = false;
    try {
      if (typeof getCashProjection30Hari === 'function') {
        const p = getCashProjection30Hari();
        if (p && typeof p.sisaSetelahCadangan === 'number' && p.sisaSetelahCadangan < 0) {
          akhirBulanKurang = true;
          out.push({ rank: 1, icon: '🚨', text: `Saldo akhir bulan kurang ${money(-p.sisaSetelahCadangan)} untuk tagihan tgl 1 & 5 — sisihkan atau tunda pengeluaran.` });
        } else if (p && typeof p.lowest === 'number' && p.lowest < 0) {
          out.push({ rank: 2, icon: '⚠️', text: `Saldo diproyeksi minus (terendah ${money(p.lowest)}) dalam 30 hari — cek Proyeksi Kas.` });
        }
      }
    } catch (e) { /* sumber gagal -> lewati */ }
    try {
      const now = new Date(); now.setHours(0, 0, 0, 0);
      const lim = new Date(now); lim.setDate(lim.getDate() + 3); lim.setHours(23, 59, 59, 999);
      const due = (D.bills || []).filter((b) => {
        const d = new Date(b.nextDue);
        if (!(d >= now && d <= lim)) return false;
        return !(typeof getBillPaidThisPeriodInfo === 'function' && getBillPaidThisPeriodInfo(b) != null);
      });
      if (due.length) out.push({ rank: 3, icon: '🧾', text: `${due.length} tagihan jatuh tempo ≤3 hari (${money(due.reduce((a, b) => a + (b.amount || 0), 0))}).` });
    } catch (e) { /* lewati */ }
    try {
      if (typeof FinancialRiskDashboardAPI !== 'undefined') {
        const RANK = { cashflow_negative: 2, deficit: 2, budget_over: 4, debt_dsr_high: 5, risk_emergency_fund_low: 6 };
        const ICON = { 2: '⚠️', 4: '📊', 5: '💳', 6: '🛟', 7: '📌' };
        FinancialRiskDashboardAPI.riskFactors().forEach((f) => {
          const rank = RANK[f.code] || 7;
          if (akhirBulanKurang && rank === 2) return; // sudah tercakup "akhir bulan kurang"
          if (!f.message) return;
          out.push({ rank, icon: ICON[rank] || '📌', text: f.message });
        });
      }
    } catch (e) { /* lewati */ }
    return out.sort((a, b) => a.rank - b.rank).slice(0, max);
  },

  _nextStepsCard() {
    const steps = this.nextSteps(3);
    if (!steps.length) {
      return { icon: '🧭', label: 'Langkah Berikutnya', value: 'Tidak ada yang mendesak', cls: 'green', wide: true };
    }
    return {
      icon: '🧭', label: 'Langkah Berikutnya', value: `${steps.length} prioritas`, cls: steps[0].rank <= 2 ? 'red' : 'orange', wide: true,
      items: steps.map((x, i) => `${i + 1}. ${x.icon} ${x.text}`),
    };
  },

  // _allocationCard() — satu presenter untuk Salary Protection & Surplus Allocation.
  // API read-only; status berbasis proyeksi bulanan, bukan kas bebas aktual.
  _allocationCard(cashflow) {
    const money = (n) => (typeof fmt === 'function') ? fmt(n) : ('Rp ' + Math.round(n || 0));
    if (typeof FinanceAllocationAPI === 'undefined' || typeof FinanceAllocationAPI.summary !== 'function') {
      return { icon: '🛡️', label: 'Alokasi Dana Aman', value: 'Belum tersedia', sub: 'API rekomendasi belum dimuat' };
    }
    const result = FinanceAllocationAPI.summary(cashflow);
    if (!result || !result.ok) {
      return { icon: '🛡️', label: 'Alokasi Dana Aman', value: 'Data belum cukup', sub: (result && result.reason) || 'Periksa saldo, transaksi, dan tagihan' };
    }
    const labels = {
      DEFICIT: { value: 'Defisit proyeksi', cls: 'red' },
      NO_FREE_CASH: { value: 'Kas proyeksi impas', cls: 'orange' },
      SURPLUS: { value: 'Surplus proyeksi', cls: 'green' },
    };
    const state = labels[result.status] || { value: 'Data belum cukup', cls: 'orange' };
    const projected = Number.isFinite(result.projectedEndingBalance) ? `Saldo akhir proyeksi: ${(result.projectedEndingBalance < 0 ? '-' : '') + money(Math.abs(result.projectedEndingBalance))}. ` : '';
    const actual = result.actualFreeCashVerified
      ? (result.investmentAllowed
        ? `Kas setelah kewajiban dan cadangan: ${money(result.safeInvestableAmount)}. `
        : `Nominal investasi aman: ${money(result.safeInvestableAmount || 0)}. `)
      : `Investasi dikunci: ${result.actualCashReason || 'kas bebas aktual belum terverifikasi'}. `;
    const first = Array.isArray(result.recommendations) ? result.recommendations[0] : null;
    const sub = `${projected}${actual}${first ? first.title + ': ' + first.detail : 'Periksa data kas dan kewajiban.'} Investasi otomatis: tidak.`;
    return { icon: '🛡️', label: 'Alokasi Dana Aman', value: state.value, cls: state.cls, sub };
  },

  // _auditCard() — entry point Audit Keuangan 30 Menit Phase A.
  // Hanya navigasi ke presenter read-only; tidak menghitung angka di sini.
  _auditCard() {
    return {
      icon: '🔎',
      label: 'Audit Keuangan 30 Menit',
      value: 'Mulai audit',
      sub: 'Ringkasan 30 hari · top kategori · transaksi kecil',
      onClick: { action: 'openFinancialAudit30Menit', args: [] },
    };
  },

  // _sparepartCards() — Tahap 8D: integrasi Dashboard Keuangan + Sparepart.
  // 100% REUSE Sparepart.calcFinanceStats() (modules/vehicle/sparepart-
  // servis.js, dipanggil dgn D.partsStock/D.servisLogs apa adanya, 0 rumus
  // baru di sini) — file ini HANYA presenter, sama prinsip RULE #1 di
  // header file. Tiap kartu klik -> goToList() (fungsi yang sudah ada,
  // modules/finance/filter-laporan.js) membuka #page-carnotes tab Servis
  // (tempat Dashboard Sparepart & Stok Sparepart berada).
  _sparepartCards() {
    const money = (n) => (typeof fmt === 'function') ? fmt(n) : ('Rp ' + Math.round(n || 0));
    if (typeof Sparepart === 'undefined' || typeof Sparepart.calcFinanceStats !== 'function') return [];
    const stats = Sparepart.calcFinanceStats(D.partsStock, D.servisLogs);
    const trendSub = (tren) => {
      if (!tren.length) return undefined;
      const last = tren[tren.length - 1];
      const prev = tren.length > 1 ? tren[tren.length - 2] : null;
      if (!prev || prev.total <= 0) return last.label;
      const pct = Math.round(((last.total - prev.total) / prev.total) * 100);
      return `${last.label}: ${pct >= 0 ? '▲' : '▼'}${Math.abs(pct)}% vs ${prev.label}`;
    };
    const goSparepart = (targetId) => ({ action: 'goToList', args: [targetId, 'carnotes', 4, null, 'servis'] });
    // S3109: 6 kartu sparepart diringkas jadi 1 (detail lengkap tetap di Dashboard Sparepart, tab Servis).
    const tren = stats.trenPembelianBulanan || [];
    return [
      {
        icon: '🔧', label: 'Sparepart', value: money(stats.totalNilaiStok),
        sub: `Stok · beli ${money(stats.totalPembelian)} · terpakai ${money(stats.totalNilaiTerpakai)}${tren.length ? ' · ' + trendSub(tren) : ''}`,
        onClick: goSparepart('sparepartDashboard'),
      },
    ];
  },

  // _netWorthCard() — BUG FIX (S268, SSOT Dashboard/Net Worth audit): card
  // ini sebelumnya menghitung "Kekayaan Bersih" sendiri lewat totalSaldoAkun()
  // - totalDebtValue() SAJA (tanpa aset/inventori bisnis/piutang, & tanpa
  // utangJT/cicilan) — beda dari SATU-SATUNYA rumus resmi Net Worth project
  // ini, `Kekayaan.currentNetWorth()` (modules/shared/modules-calc.js), yang
  // juga dipakai panel "Kekayaan Bersih" lain (renderBersih()), wealth
  // snapshot, actualCAGR, & AssetPortfolioAPI. Akibatnya kartu berlabel
  // "Kekayaan Bersih" di Finance Dashboard bisa tampilkan ANGKA BERBEDA dari
  // panel Kekayaan Bersih lain utk data yang sama. Sekarang reuse
  // `Kekayaan.currentNetWorth()` apa adanya (0 rumus baru) supaya
  // Dashboard/Report/Home konsisten (SSOT).
  _netWorthCard() {
    const money = (n) => (typeof fmt === 'function') ? fmt(n) : ('Rp ' + Math.round(n || 0));
    const onClick = { action: 'dashHubNavigateToFeature', args: [FINANCE_DASHBOARD_CARD_NAV_TARGETS.netWorth] };
    if (typeof Kekayaan === 'undefined' || typeof Kekayaan.currentNetWorth !== 'function'
      || typeof totalSaldoAkun !== 'function' || typeof totalDebtValue !== 'function') {
      return { icon: '💰', label: 'Kekayaan Bersih', value: '—', cls: '', onClick };
    }
    const saldo = (typeof saldoPribadiSafe==='function'?saldoPribadiSafe():totalSaldoAkun());
    // S2896 (lanjutan): label "Utang" memakai SSOT FI.totalDebt() (Buku Utang + cicilan + utang jatuh tempo) — sama dgn rumus Kekayaan Bersih & baris "Kewajiban/utang" di Beranda. Sebelumnya hanya Buku Utang (totalDebtValue) sehingga angkanya beda dari kartu lain.
    const debt = (typeof FI !== 'undefined' && FI && typeof FI.totalDebt === 'function') ? FI.totalDebt() : totalDebtValue();
    const net = Kekayaan.currentNetWorth();
    return {
      icon: '💰',
      label: 'Kekayaan Bersih',
      value: (net < 0 ? '-' : '') + money(Math.abs(net)),
      cls: net < 0 ? 'red' : 'green',
      sub: `Saldo ${(saldo < 0 ? '-' : '') + money(Math.abs(saldo))} · Utang ${money(debt)}`, // S2844: saldo negatif tampil dgn tanda minus (fmt() memakai nilai mutlak)
      onClick,
    };
  },

  // _cashFlowCard(cf) — cf = FinanceIntelligence.summary().cashflow, dipakai
  // APA ADANYA (currentMonth.net dari incomeVsExpense() bulan berjalan,
  // projected dari computeCashflowForecast() — 0 recompute di sini).
  _cashFlowCard(cf) {
    const money = (n) => (typeof fmt === 'function') ? fmt(n) : ('Rp ' + Math.round(n || 0));
    const onClick = { action: 'dashHubNavigateToFeature', args: [FINANCE_DASHBOARD_CARD_NAV_TARGETS.cashFlow] };
    if (!cf || !cf.ok) {
      return { icon: '💸', label: 'Arus Kas', value: '—', cls: '', sub: cf && cf.reason, onClick };
    }
    const net = cf.currentMonth.net;
    const projected = cf.projected;
    return {
      icon: '💸',
      label: 'Arus Kas Bulan Ini',
      value: (net < 0 ? '-' : '') + money(Math.abs(net)),
      cls: net < 0 ? 'red' : 'green',
      sub: (() => {
        // Proyeksi saldo 30 hari: acuan tunggal getCashProjection30Hari() (gaji mingguan, jatah istri, tagihan tgl 1 & 5); fallback rumus lama.
        let ps = projected;
        if (typeof getCashProjection30Hari === 'function') { try { const p30 = getCashProjection30Hari(); if (p30 && p30.saldoProyeksi != null) ps = p30.saldoProyeksi; } catch (e) { /* pakai fallback */ } }
        return ps != null ? `Proyeksi saldo 30 hari: ${(ps < 0 ? '-' : '') + money(Math.abs(ps))}` : undefined;
      })(),
      onClick,
    };
  },

  // _budgetCard(bs) — bs = FinanceIntelligence.summary().budget, dipakai APA
  // ADANYA (totalUsed/totalLimit/overallPct/overCount dari Budget.getUsed()/
  // getEffectiveLimit() — 0 recompute di sini).
  _budgetCard(bs) {
    const money = (n) => (typeof fmt === 'function') ? fmt(n) : ('Rp ' + Math.round(n || 0));
    const onClick = { action: 'dashHubNavigateToFeature', args: [FINANCE_DASHBOARD_CARD_NAV_TARGETS.budget] };
    if (!bs || !bs.ok) {
      return { icon: '📊', label: 'Anggaran', value: '—', cls: '', sub: bs && bs.reason, onClick };
    }
    const pct = Math.round((bs.overallPct || 0) * 100);
    return {
      icon: '📊',
      label: 'Pemakaian Anggaran',
      value: pct + '%',
      cls: bs.overCount > 0 ? 'red' : (pct >= 80 ? 'orange' : 'green'),
      sub: `${money(bs.totalUsed)} dari ${money(bs.totalLimit)}${bs.overCount > 0 ? ` · ${bs.overCount} lewat batas` : ''}`,
      onClick,
    };
  },

};
