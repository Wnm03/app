// modules/cross/personal-overview-presenter.js — Personal Overview
// Presenter (Sesi 89, Batch 8). Lihat docs/BATCH_PLAN.md § Batch 8.
//
// PRINSIP (RULE #1 sesi ini): UI HANYA presenter. 100% REUSE
// LifeDashboardSummaryAPI.summary() (modules/cross/
// life-dashboard-summary-api.js, sesi ini) — TIDAK ada rumus baru, TIDAK
// menyusun teks briefing di file ini (teksnya APA ADANYA dari
// UnifiedAIBriefing lewat LifeDashboardSummaryAPI), TIDAK membaca D
// langsung sama sekali. Pola SILENT sama persis UnifiedBriefingPresenter
// (Sesi 88) — body dikosongkan kalau tidak ada apa pun buat diceritakan.
//
// Dipanggil dari UnifiedDashboardHome.render() (modules/cross/
// unified-dashboard-home.js, sesi ini) — TIDAK ada mekanisme render baru.
const PersonalOverviewPresenter = {

  render() {
    const el = document.getElementById('personalOverviewBody');
    if (!el) return; // container belum ada di halaman ini, aman diam2.

    if (typeof LifeDashboardSummaryAPI === 'undefined') { el.innerHTML = ''; return; }
    const s = LifeDashboardSummaryAPI.summary();
    if (!s.ok) { el.innerHTML = ''; return; }

    // S18-CROSS-01: UnifiedAIBriefing (lapisan bawah) hanya menghitung anggaran+kendaraan, sehingga kalimat
    // "Tidak ada hal mendesak..." / "N hal butuh perhatian (...)" di teksnya bisa menyangkal priorityCount gabungan
    // di bawah. UnifiedAIBriefing TIDAK boleh membaca PriorityEngine/LifeDashboardSummaryAPI (siklus, lihat S116),
    // jadi di lapisan ATAS ini kalimat "mendesak" milik briefing disaring dan priorityCount (seluruh modul) dipakai
    // sebagai SATU-SATUNYA sumber hitungan. Label diganti dari "Finance & Vehicle" menjadi "seluruh modul".
    const _briefParts = (s.briefing && s.briefing.ok && Array.isArray(s.briefing.parts))
      ? s.briefing.parts.filter((p) => !/^(Tidak ada hal mendesak|\d+ hal butuh perhatian)/.test(p)).join(' ')
      : ((s.briefing && s.briefing.ok) ? s.briefing.text : '');
    const briefText = _briefParts;
    const priorityLine = s.priorityCount > 0
      ? `⚠️ ${s.priorityCount} hal butuh perhatian dari seluruh modul.`
      : '✅ Semua aman, tidak ada yang mendesak saat ini.';

    if (!briefText && !s.priorityCount) { el.innerHTML = ''; return; }

    // S702 (fitur collapse, permintaan eksplisit user): judul "👤
    // Ringkasan Hidup Pribadi" DIPINDAH ke markup statis (.dashhub-cat-head
    // di index.html/app_production.html) supaya card ini bisa collapse
    // (tap header) sama seperti kartu lain — 100% reuse
    // toggleCardCollapse(), 0 rumus baru.
    el.innerHTML = (briefText ? `<div class="u-fs12 u-lh15 u-t2 u-mb6">${escapeHtml(briefText)}</div>` : '')
      + `<div class="u-fs12 u-lh15 u-t2">${priorityLine}</div>`;
  },

};
