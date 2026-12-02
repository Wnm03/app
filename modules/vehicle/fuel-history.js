// fuel-history.js — Fuel History (TASK-141, Fuel Intelligence Card).
//
// PRINSIP: UI HANYA presenter. 100% REUSE FuelStorage.recent() (sesi ini
// — sendiri 100% reuse D.bbmLogs apa adanya) utk daftar catatan isi BBM
// terbaru. Tap 1 baris membuka bbmModal (BBM.openModal(), car-notes.js,
// SUDAH ADA) utk lihat/edit detail — TIDAK ada form/CRUD baru di sini,
// murni daftar ringkas. Markup reuse class tx-item/tx-icon/tx-info/
// tx-name/tx-meta/tx-amount (SUDAH ADA, dipakai BBM.renderList() sendiri)
// apa adanya — 0 class CSS baru.
const FuelHistory = {

// render(vehicleId) — isi #fuelIntelHistoryList dengan sampai 8 catatan
// BBM terbaru kendaraan ini. Silent (kosongkan diam-diam) kalau container
// belum ada di halaman (pola sama persis presenter lain di project ini).
render(vehicleId) {
  const el = document.getElementById('fuelIntelHistoryList');
  if (!el) return;
  if (typeof FuelStorage === 'undefined') { el.innerHTML = ''; return; }
  const rows = FuelStorage.recent(vehicleId, 8);
  if (!rows.length) {
    el.innerHTML = '<div class="empty"><div class="empty-text">Belum ada catatan BBM</div></div>';
    return;
  }
  // BUGFIX (audit pola sama S601/S608 "0 reaksi"): _row(b) TANPA try/catch --
  // 1 baris error bikin SELURUH .map() throw sebelum el.innerHTML ke-assign,
  // daftar tetap nampilin render sukses SEBELUMNYA (tap = 0 reaksi).
  el.innerHTML = rows.map((b) => {
    try { return this._row(b); }
    catch (err) {
      if (typeof console !== 'undefined' && console.error) console.error('[FuelHistory.render] gagal render baris', b && b.id, err);
      return '<div class="tx-item u-pointer" style="opacity:.55"><div class="tx-info"><div class="tx-name">⚠️ Gagal menampilkan catatan ini</div></div></div>';
    }
  }).join('');
},

// _row(b) — 1 baris riwayat, format & data-action SAMA PERSIS baris
// BBM.renderList() (car-notes.js) supaya tap-nya membuka modal edit yang
// sama, cuma daftarnya lebih ringkas (8 terbaru, tanpa pagination/hapus
// inline — hapus/edit didelegasikan ke bbmModal yang terbuka).
_row(b) {
  const money = (typeof fmt === 'function') ? fmt(b.cost) : ('Rp ' + Math.round(b.cost || 0));
  // S2595: data BBM legacy dapat berisi null/string untuk KM. Format hanya angka valid.
  const kmValue = b && b.km != null && b.km !== '' && Number.isFinite(Number(b.km)) ? Number(b.km) : null;
  const km = kmValue !== null ? kmValue.toLocaleString('id-ID') + ' km' : '(km tidak dicatat)';
  return `<div class="tx-item u-pointer" data-action="openBbmModal" data-args="${escapeHtml(JSON.stringify([b.id]))}">
    <div class="tx-icon" style="background:var(--accent4-soft)">${(typeof FeatureIcons!=='undefined')?FeatureIcons.render('⛽',{size:20}):'⛽'}</div>
    <div class="tx-info"><div class="tx-name">${km} · ${b.liter}L</div><div class="tx-meta">${escapeHtml(b.date)}${b.spbu ? ' · ' + escapeHtml(b.spbu) : ''}${b.fullTank ? ' · Full Tank' : ' · Isi sebagian'}</div></div>
    <div class="tx-amount red">${money}</div>
  </div>`;
},

};
