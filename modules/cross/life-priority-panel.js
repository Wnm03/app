// modules/cross/life-priority-panel.js — Priority Panel (Sesi 89, Batch
// 8, direfaktor Sesi 90 — Personal Decision Center Foundation). Lihat
// docs/BATCH_PLAN.md § Batch 8.
//
// PRINSIP (RULE #1 sesi ini): UI HANYA presenter. 100% REUSE
// PriorityEngine.getItems() (modules/cross/priority-engine.js, Sesi 90 —
// sendiri 100% reuse LifeDashboardSummaryAPI.summary()) — TIDAK ada
// rumus/skoring baru, TIDAK memfilter s.finance/s.vehicle sendiri lagi
// (filter+urutan SEKARANG hidup di PriorityEngine, dipindah dari sini
// Sesi 90 supaya TIDAK duplicate logic dgn DecisionCenterAPI yang sesi
// ini juga konsumsi PriorityEngine yang sama — lihat komentar
// priority-engine.js § CATATAN REFAKTOR).
//
// Pola SILENT-kalau-kosong sama persis sebelumnya (& VehicleAlertPanel)
// — panel ini murni "hal yang perlu perhatian SEKARANG", tidak nambah
// ruang kosong kalau tidak ada.
//
// Dipanggil dari UnifiedDashboardHome.render() (modules/cross/
// unified-dashboard-home.js) — TIDAK ada mekanisme render baru.
const LifePriorityPanel = {

  // _vehicleIcon(type) — pemetaan tipe reminder ('service'/'tax'/'fuel')
  // ke emoji, MURNI presentasional (pola sama persis VehicleAlertPanel.
  // _icon(), tipe itu sendiri sudah ada di tiap item PriorityEngine.
  // getItems() — duplikasi kecil disengaja, scope sempit, sama pola dgn
  // Option (C) LifeOS Life Object jump-to-source).
  _vehicleIcon(type) {
    return { service: '🔧', tax: '📋', fuel: '⛽' }[type] || '⛔';
  },

  // S18-CROSS-02: ikon per-kind. Sebelumnya semua kind non-finance dipaksa lewat _vehicleIcon()
  // sehingga tagihan/piutangUtang/shopRestock/danaTitipan/financialRisk/zakat tampil ⛔.
  // Ikon kendaraan HANYA untuk kind 'vehicle'; kind lain pakai peta kecil, fallback netral 📌.
  _itemIcon(item) {
    if (item && item.kind === 'vehicle') return this._vehicleIcon(item.vehicleType);
    const kindIcons = { tagihan: '🧾', piutangUtang: '🤝', shopRestock: '📦', danaTitipan: '🏦', financialRisk: '⚠️', zakat: '🕌' };
    return kindIcons[item && item.kind] || '📌';
  },

  // _row(item) — 1 baris presentasi dari 1 item PriorityEngine.getItems()
  // apa adanya (kind/severity/message/name sudah final dari layer
  // bawah), MURNI pemetaan ke markup — TIDAK ada logic keputusan.
  _row(item) {
    if (item.kind === 'finance') {
      return `
      <div class="u-fs12 u-lh15 u-t2 u-mb6" style="border-left:3px solid var(--accent4);padding-left:8px;">
        💰 Anggaran "${escapeHtml(item.name)}" sudah melebihi limit.
      </div>
    `;
    }
    const color = item.severity === 'overdue' ? 'var(--accent4)' : 'var(--accent3)';
    return `
      <div class="u-fs12 u-lh15 u-t2 u-mb6" style="border-left:3px solid ${color};padding-left:8px;">
        ${this._itemIcon(item)} ${escapeHtml(item.message)}
      </div>
    `;
  },

  render() {
    const el = document.getElementById('lifePriorityBody');
    if (!el) return; // container belum ada di halaman ini, aman diam2.

    if (typeof PriorityEngine === 'undefined') { el.innerHTML = ''; return; }
    const p = PriorityEngine.getItems();
    if (!p.ok || !p.items.length) { el.innerHTML = ''; return; }

    // BUGFIX (audit pola sama S601/S608 "0 reaksi"): _row() TANPA try/catch --
    // 1 item error bikin SELURUH .map() throw sebelum el.innerHTML ke-assign,
    // panel tetap nampilin render sukses SEBELUMNYA (tap = 0 reaksi).
    const rows = p.items.map((item) => {
      try { return this._row(item); }
      catch (err) {
        if (typeof console !== 'undefined' && console.error) console.error('[LifePriorityPanel.render] gagal render baris', item && item.kind, err);
        return '';
      }
    }).join('');

    // S702 (fitur collapse, permintaan eksplisit user): judul "📌
    // Prioritas Hidup Pribadi" DIPINDAH ke markup statis (.dashhub-cat-head
    // di index.html/app_production.html) supaya card ini bisa collapse
    // (tap header) sama seperti kartu lain — 100% reuse
    // toggleCardCollapse(), 0 rumus baru.
    el.innerHTML = rows;
  },

};
