// dashboard-hub.js — Dashboard Feature Hub (blueprint-dashboard-hub.md §5)
// Dipindah ke modules/dashboard-hub/dashboard-hub.js (Sesi 11 restrukturisasi folder — lihat
// docs/FILE-MAP.md & RENCANA-SESI.md; isi & nama file TIDAK berubah, cuma lokasi folder).
//
// STATUS (update v1.0-stabilization, build v234): sejak Tahap 4, halaman ini
// SUDAH jadi landing page default (satu-satunya class="page active" saat
// startup, lihat tests/dashboard-hub-default-landing.test.js) & tombol
// Beranda di bottom-nav sudah menunjuk ke sini. page-dashboard lama TIDAK
// dihapus — tetap ada di DOM (cuma tidak aktif), krn sebagian shortcut (mis.
// "Saldo Akun") datanya belum dipindah ke hub. Entry cadangan "🧭 Buka
// Dashboard Hub" di Pengaturan > Diagnostik juga masih sengaja dipertahankan
// (peninggalan Tahap 1, kini jadi jalur akses cadangan) — lihat catatan di
// index.html/app_production.html & tests/dashboard-hub-default-landing.test.js.
// Semua navigasi kartu fitur REUSE showPage/setKeuanganTab/setShopTab/
// setCnTab/setPajakTab/setSettingsTab/toggleStgGroup yang sudah ada — tidak
// menulis ulang logic halaman manapun (blueprint §5, §7).
//
// PENTING — Opsi 1 (keputusan sesi lampau, DIAMENDEMEN 2x): semula
// dashboard-hub-registry.js TIDAK diubah, semua kategori tanpa nav-item
// sendiri (Bisnis, Aset, Personal, Backup) dinavigasikan ke tab/kartu di
// salah satu dari 7 page ber-nav-item. Sesi berikutnya kategori "Aset"
// DIPISAH jadi page:'aset' TERSENDIRI (lihat page-aset di
// index.html/app_production.html), awalnya TANPA nav-item bottom-nav
// sendiri. Sesi INI: nav-item bottom-nav slot index 3 (dulu "AI") DIGANTI
// jadi "Aset" — jadi sekarang page:'aset' PUNYA nav-item sendiri, dan
// page:'ai' yang TIDAK LAGI punya nav-item sendiri (dibuka murni lewat
// showPage('ai', null) dari widget/kartu AI). FEATURE_REGISTRY[].navIdx
// TETAP index KATEGORI taksonomi §1 (0-9), BUKAN index nav-item bottom-nav —
// memakai cat.navIdx langsung ke showPage(page, navItems[cat.navIdx]) akan
// salah highlight nav-item utk kategori yang tidak py nav-item sendiri.
// Sebagai gantinya dipakai lookup lokal PAGE_NAV_IDX di bawah, dikunci ke
// NAMA PAGE (target.page), bukan ke kategori.

const PAGE_NAV_IDX = {
  dashboard: 0,
  'dashboard-hub': 0,
  keuangan: 1,
  shop: 2,
  aset: 3,
  carnotes: 4,
  pajak: 5,
  // 'ai' SENGAJA tidak dimasukkan lagi: slot nav-item index 3 sudah diganti
  // jadi "Aset" (lihat index.html/app_production.html bottom-nav). Halaman
  // 'ai' sekarang murni dibuka lewat showPage('ai', null) dari kartu
  // Dashboard Hub / widget AI, TIDAK punya nav-item bottom-nav sendiri.
  // navItems[PAGE_NAV_IDX['ai']] otomatis jadi undefined -> showPage()
  // dipanggil dgn el=null, aman (lihat showPage() di modal-navigasi.js).
  //
  // 'settings' JUGA SENGAJA tidak dimasukkan lagi (sesi ini): nav-item
  // "Setelan" di bottom-nav sudah dihapus, Pengaturan sekarang dibuka lewat
  // ikon ⚙️ icon-only di header (sebelah tombol Backup) supaya bottom-nav
  // cukup 6 slot & halaman Pengaturan sendiri jadi split-tab (bukan
  // accordion, lihat .stg-tabpanel & setSettingsTab() di
  // pengaturan-search.js). navItems[PAGE_NAV_IDX['settings']] otomatis jadi
  // undefined -> showPage() dipanggil dgn el=null, aman, sama seperti 'ai'.
};

// Index tombol tab (.cn-tab) sesuai URUTAN DOM asli di tiap halaman —
// diverifikasi lewat grep ke index.html (lihat komentar TAB REFERENSI di
// dashboard-hub-registry.js untuk daftar tab yang valid per page).
const KEU_TAB_IDX = { kelola: 0, tagihan: 1, budget: 2, utangpiutang: 3, asetproyek: 4, laporan: 5 };
// BUGFIX (Sesi 264, ditemukan sewaktu audit navigasi shop Business
// Intelligence): 'laporan'/'bi' TIDAK ADA di peta ini sejak dulu — padahal
// #page-shop sudah py 8 tab (bukan 6) sejak tab Laporan (lama) & tab
// Business Intelligence (Sesi 250) ditambahkan. Akibatnya
// dashHubNavigateToFeature({page:'shop', tab:'laporan'/'bi', ...}) selalu
// resolve ke `tabs[undefined]` -> setShopTab(t, undefined) -> crash di
// `el.classList.add('active')` (lihat cobek-io.js). Ditambahkan sesuai
// urutan DOM asli 8 tombol #page-shop .cn-tab (index.html).
const SHOP_TAB_IDX = { kasir: 0, jual: 1, etalase: 2, produsen: 3, riwayat: 4, pelanggan: 5, laporan: 6, bi: 7 };
// BUGFIX (Sesi 158, ditemukan sewaktu wiring deep-link sub-tab baru):
// CN_TAB_IDX dulu {bbm:0, servis:1} — stale sejak Sesi 157 (page-carnotes
// jadi 4 tab: insight/bbm/servis/pajak, BUKAN 2 lagi). Efeknya cosmetic
// (pane yang ditampilkan tetap benar krn setCnTab() pakai `t`, bukan
// index tombol -- tapi tombol yang di-marking `active` SALAH, mis. target
// tab:'bbm' malah menyalakan tombol index 0 = "Insight AI"). Diperbaiki
// jadi urutan DOM asli 4 tab (lihat komentar "Sesi 157" di
// app_production.html/index.html).
const CN_TAB_IDX = { insight: 0, bbm: 1, servis: 2, pajak: 3 };
const PAJAK_TAB_IDX = { zakat: 0, pajak: 1 };
// ASET_TAB_IDX — `investasi:4` ditambah Sesi 469 (sebelumnya hilang dari
// map ini walau tab "💹 Investasi" sudah ada sejak Sesi 466 — tanpa entry
// ini `dashHubNavigateToFeature({page:'aset',tab:'investasi'})` tetap JALAN
// lewat fallback `setAsetTab()` sendiri (idx dicari ulang dari
// ASET_TAB_ORDER kalau `el` undefined), tapi map ini didaftarkan lengkap
// supaya konsisten dgn pola KEU_TAB_IDX/SHOP_TAB_IDX dkk & tidak
// menyesatkan pembaca kode berikutnya.
const ASET_TAB_IDX = { ringkasan: 0, buku: 1, analisis: 2, manajemen: 3, investasi: 4 };
// Sub-tab nested DI DALAM tab 'laporan' (page keuangan) — lihat setLaporanTab
// di tx-list-cashflow.js & catatan split 2026-07-17 di CLAUDE.md.
const LAPORAN_SUBTAB_IDX = { ringkasan: 0, aruskas: 1, transaksi: 2, titipan: 3 };
// Sub-tab nested DI DALAM tab 'kelola' (page keuangan) — lihat setKelolaTab
// di tx-list-cashflow.js & catatan split 2026-07-17 (bagian ke-3) di CLAUDE.md.
const KELOLA_SUBTAB_IDX = { ringkasan: 0, transaksi: 1, pengaturan: 2 };
// Sub-tab nested DI DALAM tab 'pajak' (page pajak) — lihat setPjkTab di
// features-sheets-pwa-selftest.js & catatan split 2026-07-17 (bagian ke-4)
// di CLAUDE.md.
const PJK_SUBTAB_IDX = { pph21: 0, pbb: 1 };
// Sub-tab nested DI DALAM tab 'insight' (page carnotes) — lihat
// setCnInsightTab di vehicle-core.js & catatan split Sesi 158.
const CNI_SUBTAB_IDX = { ringkasan: 0, rekomendasi: 1 };
// Sub-tab nested DI DALAM tab 'bbm' (page carnotes) — lihat setCnBbmTab
// di vehicle-core.js & catatan split Sesi 158.
const CNB_SUBTAB_IDX = { ringkasan: 0, analisis: 1 };

// Resolve string action ("openTxModal" atau "WorthIt.open") jadi pemanggilan
// fungsi nyata, dgn `this` yg benar kalau namespaced (pola sama dgn
// dispatcher data-action global di features-helpers-global-security.js).
// Tahap 3, Langkah 8 — helper murni baca-saja, dipakai render() utk state
// awal ★ tiap kartu. Sengaja guarded (typeof check): file ini juga dipakai
// tests/dashboard-hub.test.js tanpa DashboardHubFavorit di-inject, harus
// tetap aman (dianggap "tidak ada yang difavoritkan"), bukan throw.
function _dashHubIsFav(key) {
  if (typeof DashboardHubFavorit === 'undefined') return false;
  return DashboardHubFavorit.getFavoritKeys().indexOf(key) !== -1;
}

function _dashHubCallAction(name) {
  if (!name) return;
  const path = String(name).split('.');
  let owner = window, fn = window;
  for (const p of path) { owner = fn; fn = fn ? fn[p] : undefined; }
  if (typeof fn === 'function') fn.call(owner);
  else console.warn('DashboardHub: action tidak ditemukan:', name);
}

// BUGFIX (goTo ke widget di sub-tab Dashboard Hub yang sedang tidak aktif):
// beberapa target.goTo (mis. advisorCard/lifeBalanceCard/refleksiCard/
// dashFiCard ada di dalam #dashboardHubPinnedWrap -- tab "Widget"; lifeOSWrap
// ada di dalam grup "Insight") hidup di DALAM container yang di-toggle
// u-dnone oleh DashboardHub.applySectionTab() (lihat SECTION_GROUPS di
// method itu). Kalau user sedang di sub-tab lain (mis. "Fitur") lalu klik
// kartu yang goTo-nya ada di sub-tab "Widget", scrollIntoView() ke elemen
// yang leluhurnya u-dnone TIDAK melakukan apa-apa (elemen tidak
// ter-render/invisible) -- showPage() di atas SUDAH keburu reset scroll ke
// 0 duluan, jadi user cuma mendarat di paling atas halaman (Hero/Tangga
// Ternak Uang yang SELALU tampil di atas subtab), terlihat seperti "semua
// kartu Fitur mengarah ke Tangga Keuangan". Peta di bawah 100% REUSE
// (bukan duplikasi keputusan baru) daftar SECTION_GROUPS yang sudah ada di
// DashboardHub.applySectionTab() -- kalau salah satu daftar itu berubah,
// peta ini WAJIB disamakan lagi.
const DASHHUB_GOTO_SECTION_MAP = {
  dashHubFavoritSection: 'fitur',
  dashHubMainGridCard: 'fitur',
  dashboardHubPinnedWrap: 'widget',
  eieWrap: 'insight',
  crossDashWrap: 'insight',
  crossBriefWrap: 'insight',
  crossInsightWrap: 'insight',
  personalOverviewWrap: 'insight',
  crossWidgetsWrap: 'insight',
  lifePriorityWrap: 'insight',
};

// Jalan naik dari elemen goTo lewat parentElement sampai ketemu id yang
// terdaftar di DASHHUB_GOTO_SECTION_MAP (atau habis/null kalau memang
// goTo-nya bukan bagian dari section manapun -- mis. Hero/Tangga Keuangan
// yang memang selalu tampil, tidak butuh switch tab apa pun).
function _dashHubResolveGoToSection(goToId) {
  let el = document.getElementById(goToId);
  while (el) {
    if (Object.prototype.hasOwnProperty.call(DASHHUB_GOTO_SECTION_MAP, el.id)) {
      return DASHHUB_GOTO_SECTION_MAP[el.id];
    }
    el = el.parentElement;
  }
  return null;
}

function dashHubNavigateToFeature(target) {
  if (!target) return;
  if (!target.page) {
    // Fitur modal-only (mis. WorthIt.open), tidak attach ke page manapun.
    if (target.action) _dashHubCallAction(target.action);
    return;
  }
  const navItems = document.querySelectorAll('.nav-item');
  showPage(target.page, navItems[PAGE_NAV_IDX[target.page]] || null);

  if (target.tab) {
    if (target.page === 'keuangan') {
      const tabs = document.querySelectorAll('#page-keuangan .cn-tab');
      setKeuanganTab(target.tab, tabs[KEU_TAB_IDX[target.tab]]);
      if (target.tab === 'laporan' && target.subtab) {
        const subtabs = document.querySelectorAll('#keuanganTab-laporan .lap-subtab');
        setLaporanTab(target.subtab, subtabs[LAPORAN_SUBTAB_IDX[target.subtab]]);
      } else if (target.tab === 'kelola' && target.subtab) {
        const subtabs = document.querySelectorAll('#keuanganTab-kelola .kel-subtab');
        setKelolaTab(target.subtab, subtabs[KELOLA_SUBTAB_IDX[target.subtab]]);
      }
    } else if (target.page === 'shop') {
      const tabs = document.querySelectorAll('#page-shop .cn-tab');
      setShopTab(target.tab, tabs[SHOP_TAB_IDX[target.tab]]);
    } else if (target.page === 'carnotes') {
      const tabs = document.querySelectorAll('#page-carnotes .cn-tab');
      setCnTab(target.tab, tabs[CN_TAB_IDX[target.tab]]);
      if (target.tab === 'insight' && target.subtab) {
        const subtabs = document.querySelectorAll('#cnTab-insight .cni-subtab');
        setCnInsightTab(target.subtab, subtabs[CNI_SUBTAB_IDX[target.subtab]]);
      } else if (target.tab === 'bbm' && target.subtab) {
        const subtabs = document.querySelectorAll('#cnTab-bbm .cnb-subtab');
        setCnBbmTab(target.subtab, subtabs[CNB_SUBTAB_IDX[target.subtab]]);
      }
    } else if (target.page === 'pajak') {
      const tabs = document.querySelectorAll('#page-pajak .cn-tab');
      setPajakTab(target.tab, tabs[PAJAK_TAB_IDX[target.tab]]);
      if (target.tab === 'pajak' && target.subtab) {
        const subtabs = document.querySelectorAll('#pajakTab-pajak .pjk-subtab');
        setPjkTab(target.subtab, subtabs[PJK_SUBTAB_IDX[target.subtab]]);
      }
    } else if (target.page === 'aset') {
      const tabs = document.querySelectorAll('#page-aset .cn-tab');
      setAsetTab(target.tab, tabs[ASET_TAB_IDX[target.tab]]);
    }
  }

  if (target.group) {
    const g = document.getElementById(target.group);
    if (g && g.classList.contains('stg-tabpanel') && typeof setSettingsTab === 'function') {
      if (g.classList.contains('u-dnone')) setSettingsTab(g.dataset.tab);
    } else if (g && typeof toggleStgGroup === 'function' && !g.classList.contains('open')) {
      toggleStgGroup(target.group);
    }
  }

  // goTo/action dijadwalkan sedikit belakangan (pola sama dgn goToList() di
  // filter-laporan.js) supaya DOM halaman tujuan sempat selesai dirender.
  setTimeout(() => {
    if (target.goTo) {
      if (target.page === 'dashboard-hub' && typeof DashboardHub !== 'undefined' && typeof DashboardHub.setSectionTab === 'function') {
        const section = _dashHubResolveGoToSection(target.goTo);
        if (section) DashboardHub.setSectionTab(section);
      }
      const el = document.getElementById(target.goTo);
      if (el) {
        // S2742: kartu yang dilipat ke "Lainnya" (Laporan Keuangan) harus terbuka dulu supaya bisa di-scroll.
        const lipat = typeof el.closest === 'function' ? el.closest('details.kb-lainnya') : null;
        if (lipat && !lipat.open) lipat.open = true;
        // Kartu Pengaturan lipat (.card-collapse): buka dulu agar target goTo terlihat & bisa difokus.
        const kartuLipat = typeof el.closest === 'function' ? el.closest('.card-collapse') : null;
        if (kartuLipat && !kartuLipat.classList.contains('open') && typeof toggleSingleCardCollapse === 'function') toggleSingleCardCollapse(kartuLipat.id);
        // M36: kartu yang tertutup bawaan (CARD_COLLAPSE_DEFAULT_CLOSED, mis. Dana Kelolaan) dibuka sementara agar target goTo terlihat.
        // Hanya class yang dilepas; pilihan user di cardCollapsePrefs tidak ditulis.
        let cbody = el.id ? document.getElementById(el.id + '-cbody') : null;
        if (!cbody && typeof el.closest === 'function') cbody = el.closest('.card-collapse-body.collapsed');
        if (cbody && cbody.classList.contains('collapsed')) {
          cbody.classList.remove('collapsed');
          const chevEl = document.getElementById(cbody.id.replace(/-cbody$/, '-chev'));
          if (chevEl) chevEl.classList.remove('collapsed');
        }
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        el.classList.remove('flash-highlight');
        void el.offsetWidth;
        el.classList.add('flash-highlight');
        setTimeout(() => el.classList.remove('flash-highlight'), 1200);
      }
    }
    if (target.action) _dashHubCallAction(target.action);
  }, 150);
}

// ================== HERO CARD (Sprint 1 Tahap 2, lihat HERO-CARD.md) ==================
// DashboardHubHero — MURNI TAMPILAN, tidak ada business logic baru. Nilai yang
// ditampilkan (nama profil, saldo semua akun, pemasukan/pengeluaran bulan
// berjalan) dibaca dari D.profile/D.transactions yang sudah ada:
//   - totalSaldoAkun() (akun.js) dipakai APA ADANYA, tanpa duplikasi logic saldo.
//   - Agregasi pemasukan/pengeluaran bulan berjalan memakai pola yang SAMA
//     PERSIS dengan yang sudah dipakai berulang di app ini (mis.
//     renderDashboard() di modules/shared/modules-render-b.js,
//     FinCoach.renderDash() di features-aiwidget-reminder-gdrive-search.js):
//     filter D.transactions ke bulan+tahun berjalan, jumlahkan per type. Ini
//     BUKAN aturan bisnis baru — cuma baca ulang data yang sudah dihitung
//     dengan cara yang sama di banyak tempat lain.
// Semua akses ke D/totalSaldoAkun/fmt di-guard pakai typeof check (pola sama
// dengan _dashHubIsFav() di atas) supaya file ini tetap aman dipakai
// tests/dashboard-hub.test.js yang me-load dashboard-hub.js sendirian tanpa
// D/akun.js/format-tema.js ikut di-load.
// _dashHubMonthTxShared() — SATU-SATUNYA tempat filter+agregasi transaksi
// bulan berjalan dihitung untuk seluruh baris Dashboard Hub (Hero, Summary,
// Analytics). Sebelumnya logika ini di-copy-paste identik 3x (lihat
// DASHBOARD-DEDUP.md) karena masing-masing Tahap sengaja tidak menyentuh
// Tahap sebelumnya — risikonya kalau satu diedit tanpa yang lain, angka yang
// tampil di 3 tempat itu bisa jadi beda-beda padahal sama-sama mengklaim
// "Bulan Ini". Konsolidasi ini TIDAK mengubah signature/perilaku
// _dashHubHeroMonthTx()/_dashHubSummaryMonthTx()/_dashHubAnalyticsMonthTx()
// (nama & bentuk return per fungsi tetap sama, cuma isinya sekarang
// delegasi ke sini) — DashboardHubHero/Summary/Analytics tetap 3 object
// terpisah seperti sebelumnya (lihat test "...tetap terpisah dari...").
let _dashHubMonthTxCache = { version: null, src: null, month: -1, year: -1, value: null };
function _dashHubMonthTxShared() {
  if (typeof D === 'undefined' || !Array.isArray(D.transactions)) return { inc: 0, exp: 0, count: 0 };
  const now = new Date(), m = now.getMonth(), y = now.getFullYear();
  // save() advances _saveStateVersion on every mutation. Reuse the aggregate
  // across Hero/Ticker/Summary/Analytics during the same mutation state instead
  // of scanning D.transactions once per widget. The fallback still remains
  // correct in isolated tests that do not load persistence state.
  const version = typeof _saveStateVersion === 'number' ? _saveStateVersion : null;
  if (version !== null && _dashHubMonthTxCache.version === version &&
      _dashHubMonthTxCache.src === D.transactions && _dashHubMonthTxCache.month === m &&
      _dashHubMonthTxCache.year === y && _dashHubMonthTxCache.value) {
    return _dashHubMonthTxCache.value;
  }
  let inc = 0, exp = 0, count = 0;
  for (const t of D.transactions) {
    if (t && t.hitungKas === false) continue;
    const d = new Date(t && t.date);
    if (d.getMonth() !== m || d.getFullYear() !== y) continue;
    if (t.type === 'income' && !(typeof isAliranKlienSafe==='function'&&isAliranKlienSafe(t))) { inc += Number(t.amount) || 0; count++; }
    else if (t.type === 'expense' && !(typeof isAliranKlienSafe==='function'&&isAliranKlienSafe(t))) { exp += Number(t.amount) || 0; count++; }
  }
  inc += (typeof pencairanKlienBulanSafe === 'function' ? pencairanKlienBulanSafe(y + '-' + String(m + 1).padStart(2, '0')) : 0);
  const value = { inc, exp, count };
  if (version !== null) _dashHubMonthTxCache = { version, src: D.transactions, month: m, year: y, value };
  return value;
}

function _dashHubHeroMonthTx() {
  const { inc, exp } = _dashHubMonthTxShared();
  return { inc, exp };
}

// Tren arus kas 30 hari + pembanding pengeluaran vs bulan lalu (periode tanggal sama). Murni tampilan, SVG inline, offline.
function _dashHubTrend30() {
  if (typeof D === 'undefined' || !Array.isArray(D.transactions)) return null;
  const DAY = 86400000, now = new Date(), y = now.getFullYear(), m = now.getMonth(), dom = now.getDate();
  const t0 = new Date(y, m, dom).getTime(), pm = new Date(y, m - 1, 1);
  const net = new Array(30).fill(0);
  let expNow = 0, expPrev = 0, any = false;
  for (const t of D.transactions) {
    if (!t || t.hitungKas === false || (t.type !== 'income' && t.type !== 'expense')) continue;
    if (typeof isAliranKlienSafe === 'function' && isAliranKlienSafe(t)) continue;
    const p = String(t.date || '').slice(0, 10).split('-').map(Number);
    if (p.length < 3 || !p[0] || !p[1] || !p[2]) continue;
    const a = Number(t.amount) || 0;
    const idx = 29 - Math.round((t0 - new Date(p[0], p[1] - 1, p[2]).getTime()) / DAY);
    if (idx >= 0 && idx < 30) { net[idx] += t.type === 'income' ? a : -a; any = true; }
    if (t.type === 'expense' && p[2] <= dom) {
      if (p[0] === y && p[1] - 1 === m) expNow += a;
      else if (p[0] === pm.getFullYear() && p[1] - 1 === pm.getMonth()) expPrev += a;
    }
  }
  if (!any) return null;
  const cum = []; let c = 0;
  for (const v of net) { c += v; cum.push(c); }
  return { cum, total: c, expNow, expPrev, pct: expPrev > 0 ? (expNow - expPrev) / expPrev * 100 : null };
}

function _dashHubTrendHtml(tr, money) {
  const mn = Math.min(0, ...tr.cum), mx = Math.max(0, ...tr.cum), rg = (mx - mn) || 1;
  const W = 120, H = 32, pad = 3;
  const pts = tr.cum.map((v, i) => [(i / 29 * W).toFixed(1), (H - pad - (v - mn) / rg * (H - 2 * pad)).toFixed(1)]);
  const line = pts.map((q, i) => (i ? 'L' : 'M') + q[0] + ' ' + q[1]).join('');
  const last = pts[pts.length - 1], zero = (H - pad - (0 - mn) / rg * (H - 2 * pad)).toFixed(1);
  const tone = tr.total >= 0 ? 'green' : 'red';
  let delta = '';
  if (tr.pct !== null) {
    const up = tr.pct > 0.5, down = tr.pct < -0.5;
    delta = '<span class="dhh-delta ' + (up ? 'red' : (down ? 'green' : '')) + '"><svg class="ico" aria-hidden="true"><use href="#i-trend"/></svg> Pengeluaran ' +
      (up ? '+' : (down ? '\u2212' : '')) + Math.abs(Math.round(tr.pct)) + '% vs tgl sama bln lalu</span>';
  }
  return '<svg class="dhh-spark ' + tone + '" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" role="img" aria-label="Tren arus kas 30 hari">' +
    '<line x1="0" x2="' + W + '" y1="' + zero + '" y2="' + zero + '" class="dhh-spark-zero"/><path d="' + line + '" class="dhh-spark-line"/></svg>' +
    '<div class="dhh-trend-txt"><span class="dhh-cap">Arus kas 30 hari</span><b class="' + tone + '">' + (tr.total >= 0 ? '+' : '\u2212') + money(Math.abs(tr.total)) + '</b>' + delta + '</div>';
}

// S3403: ubin fitur yang modulnya MASIH KOSONG (belum ada data pertama) tidak
// lagi memenuhi grid; diganti satu baris chip kecil "＋ <nama>" di kategori yang
// sama. Chip membuka langsung form/layar pembuat data pertama (bukan layar
// daftar kosong). Begitu data pertama ada, ubin kembali tampil biasa.
// Hanya tiga fitur ini yang didaftarkan; pencarian & Favorit TIDAK terpengaruh
// (fitur yang sudah difavoritkan tetap tampil sebagai ubin).
const DASHHUB_EMPTY_MODULES = {
  'per-edufund': { has: () => typeof D !== 'undefined' && Array.isArray(D.eduFunds) && D.eduFunds.length > 0, add: { action: 'EduFund.openModal' } },
  'per-pengingat': { has: () => typeof D !== 'undefined' && Array.isArray(D.reminders) && D.reminders.length > 0, add: { action: 'openReminderModal' } },
  'ai-chat': { has: () => typeof D !== 'undefined' && Array.isArray(D.chatHistory) && D.chatHistory.length > 0, add: { page: 'ai', goTo: 'chatInput' } },
};
function _dashHubIsEmptyModule(f) {
  const p = f && DASHHUB_EMPTY_MODULES[f.key];
  if (!p) return false;
  try { if (p.has()) return false; } catch (e) { return false; }
  return !_dashHubIsFav(f.key);
}

const DashboardHubHero = {
  renderFeatureGrid() {
    const el = document.getElementById('dashboardHubGrid');
    if (!el) return;
    if (typeof FEATURE_REGISTRY === 'undefined' || !FEATURE_REGISTRY.length) {
      el.innerHTML = '';
      const mainGridCountEl0 = document.getElementById('dashHubMainGridCount');
      if (mainGridCountEl0) mainGridCountEl0.textContent = '0';
      return;
    }
    let _visibleTotal = 0;
    el.innerHTML = FEATURE_REGISTRY.map(cat => {
      const collapseKey = `dashHubCat-${cat.key}`;
      const emptyFeats = cat.features.filter(_dashHubIsEmptyModule);
      const shownFeats = cat.features.filter(f => emptyFeats.indexOf(f) === -1);
      _visibleTotal += shownFeats.length;
      const startRow = emptyFeats.length ? `<div class="dashhub-start-row u-flex u-aic u-gap6 u-mt8" style="flex-wrap:wrap"><span class="u-fs11 u-t2">Belum dipakai:</span>${emptyFeats.map(f => `<button type="button" class="btn btn-ghost btn-sm" data-action="DashboardHub.addFirst" data-args='${escapeHtml(JSON.stringify([f.key]))}' aria-label="Mulai ${escapeHtml(f.label)}">＋ ${escapeHtml(f.label)}</button>`).join('')}</div>` : '';
      return `
      <div class="dashhub-cat" id="dashHubCat-${escapeHtml(cat.key)}">
        <div class="dashhub-cat-head" data-action="toggleCardCollapse" data-args='${escapeHtml(JSON.stringify([collapseKey, '$event']))}'>
          <div class="dashhub-cat-icon">${(typeof FeatureIcons !== 'undefined') ? FeatureIcons.render(cat.icon) : cat.icon}</div>
          <div>
            <div class="dashhub-cat-label">${escapeHtml(cat.label)}<span class="dashhub-cat-badge">${shownFeats.length}</span></div>
            <div class="dashhub-cat-desc">${escapeHtml(cat.desc)}</div>
          </div>
          <span class="card-collapse-toggle" id="${collapseKey}-chev" data-action="toggleCardCollapse" data-args='${escapeHtml(JSON.stringify([collapseKey, '$event']))}' aria-label="Buka/tutup kategori">▾</span>
        </div>
        <div class="card-collapse-body" id="${collapseKey}-cbody">
          <div class="dashhub-feature-grid dashhub-feature-grid--icon">
            ${shownFeats.map(f => `
              <div class="dashhub-feature-card dashhub-feature-card--icon" data-action="DashboardHub.open" data-args='${escapeHtml(JSON.stringify([f.key]))}' title="${escapeHtml(f.desc || '')}">
                <div class="dashhub-fav-star${_dashHubIsFav(f.key) ? ' is-fav' : ''}" data-stop data-action="DashboardHubFavoritView.toggle" data-args='${escapeHtml(JSON.stringify([f.key]))}' role="button" tabindex="0" aria-label="${_dashHubIsFav(f.key) ? 'Hapus dari favorit: ' + escapeHtml(f.label) : 'Tambah ke favorit: ' + escapeHtml(f.label)}">★</div>
                <div class="dashhub-feature-icon">${(typeof FeatureIcons !== 'undefined') ? FeatureIcons.render(f.icon || cat.icon) : (f.icon || cat.icon)}</div>
                <div class="dashhub-feature-name">${escapeHtml(f.label)}</div>
              </div>
            `).join('')}
          </div>
          ${startRow}
        </div>
      </div>
    `;
    }).join('');

    if (typeof applyOneCardCollapsePref === 'function') {
      FEATURE_REGISTRY.forEach(cat => applyOneCardCollapsePref(`dashHubCat-${cat.key}`));
    }
    const mainGridCountEl = document.getElementById('dashHubMainGridCount');
    if (mainGridCountEl) {
      mainGridCountEl.textContent = String(_visibleTotal);
    }
  },

  render() {
    const greetEl = document.getElementById('dashHubHeroGreet');
    const dateEl = document.getElementById('dashHubHeroDate');
    const saldoEl = document.getElementById('dashHubHeroSaldo');
    const incEl = document.getElementById('dashHubHeroInc');
    const expEl = document.getElementById('dashHubHeroExp');
    if (!greetEl || !dateEl || !saldoEl || !incEl || !expEl) return;

    const nama = (typeof D !== 'undefined' && D.profile && D.profile.nama) ? D.profile.nama : 'W';
    greetEl.textContent = 'Halo, ' + nama;

    dateEl.textContent = new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

    const money = (n) => (typeof fmt === 'function') ? fmt(n) : ('Rp ' + Math.round(n || 0));
    const saldo = ((typeof saldoPribadiSafe==='function'||typeof totalSaldoAkun==='function')?(typeof saldoPribadiSafe==='function'?saldoPribadiSafe():totalSaldoAkun()):null);
    saldoEl.textContent = saldo === null ? '—' : (saldo < 0 ? '-' : '') + money(Math.abs(saldo));
    const _saldoTone = saldo === null ? '' : (typeof moneyTone === 'function' ? moneyTone(saldo) : (saldo < 0 ? 'red' : (saldo > 0 ? 'green' : '')));
    saldoEl.className = 'dashhub-hero-balance-val' + (_saldoTone ? ' ' + _saldoTone : '');
    if (typeof catatanHubSaldoKlienSafe === 'function') catatanHubSaldoKlienSafe(saldoEl);
    if (typeof catatanHubTitipanSafe === 'function') catatanHubTitipanSafe(saldoEl);
    if (typeof catatanHubTalanganSafe === 'function') catatanHubTalanganSafe(saldoEl);

    const { inc, exp } = _dashHubHeroMonthTx();
    incEl.textContent = money(inc);
    expEl.textContent = money(exp);

    const trEl = document.getElementById('dashHubHeroTrend');
    if (trEl) {
      const tr = _dashHubTrend30();
      trEl.hidden = !tr;
      trEl.innerHTML = tr ? _dashHubTrendHtml(tr, money) : '';
    }
  },
};

// ================== TICKER STRIP MODERN (RENCANA-MODERNISASI-UI.md, Sesi
// s636 — pilot Beranda, tema "modern" s635) ==================
// DashboardHubTickerModern — MURNI TAMPILAN, tidak ada business logic baru.
// Reuse persis pola _dashHubSummaryMonthTx()/_dashHubAnalyticsMonthTx() di
// atas: _dashHubTickerModernMonthTx() SENGAJA menduplikasi pemanggilan
// _dashHubMonthTxShared() (bukan memanggil Summary/Analytics langsung)
// supaya keduanya (constraint: tidak diubah) tetap 0 tersentuh oleh
// tambahan sesi ini — alasan sama persis dgn komentar di atas
// DashboardHubSummary/DashboardHubAnalytics. Elemen target
// (#dashHubTickerModern) SELALU di-render apa adanya di sini; visibilitas
// (hanya tampak di tema "modern") 100% didelegasikan ke CSS
// (.dashhub-ticker di styles.css), bukan dicek di JS -- pola yang sama
// dgn cara .dashhub-summary-grid disembunyikan lewat CSS (lihat catatan
// DASHBOARD-DEDUP.md di index.html), supaya render tetap 1 jalur simpel
// tanpa percabangan tema di JS. Semua akses ke D/fmt/escapeHtml di-guard
// pakai typeof check (pola sama dgn presenter lain di file ini) supaya
// file ini tetap aman dipakai test yang me-load dashboard-hub.js
// sendirian.
function _dashHubTickerModernMonthTx() {
  return _dashHubMonthTxShared();
}

const DashboardHubTickerModern = {
  render() {
    const el = document.getElementById('dashHubTickerModern');
    if (!el) return;

    const money = (n) => (typeof fmt === 'function') ? fmt(n) : ('Rp ' + Math.round(n || 0));
    const esc = (s) => (typeof escapeHtml === 'function') ? escapeHtml(s) : String(s);
    const { inc, exp, count } = _dashHubTickerModernMonthTx();
    const net = inc - exp;

    const items = [
      { label: 'Masuk', value: money(inc), cls: 'green' },
      { label: 'Keluar', value: money(exp), cls: 'red' },
      { label: 'Arus kas bersih', value: (net < 0 ? '-' : '') + money(Math.abs(net)), cls: net < 0 ? 'red' : 'green' },
      { label: 'Transaksi', value: String(count), cls: '' },
    ];

    __kwDashHubSetHTMLIfChanged(el, items.map((i) => `
      <div class="bill-stat-pill">
        <span class="stat-label">${esc(i.label)}</span>
        <span class="stat-val${i.cls ? ' ' + i.cls : ''}">${esc(i.value)}</span>
      </div>
    `).join(''));
  },
};

// S1812: avoid redundant DOM writes when a render produces identical HTML.
// This preserves synchronous rendering while preventing unnecessary style/layout work.
function __kwDashHubSetHTMLIfChanged(el, html){
  if(!el || el.innerHTML===html)return false;
  el.innerHTML=html;
  return true;
}

// ================== READ-ONLY ATTENTION SUMMARY (N5) ==================
// Presentation-only card. No new finance/service formula, no transaction scan,
// and no persistence. Existing readers are consumed as-is.
const DashboardAttentionReadOnly = {
  _serviceCount() {
    if (typeof D === 'undefined' || !Array.isArray(D.vehicles) || !Array.isArray(D.sparepartCats)
      || typeof computeServiceUrgency !== 'function') return 0;
    let count=0;
    for (const v of D.vehicles) {
      const cats=D.sparepartCats.filter(c=>c && (!c.vehicleId || String(c.vehicleId)===String(v.id)));
      for (const cat of cats) {
        try {
          const u=computeServiceUrgency({vehicleId:v.id,cat});
          if (u && (u.status==='terlewat'||u.status==='jatuh_tempo'||u.status==='segera')) count++;
        } catch(e) { void e; }
      }
    }
    return count;
  },
  read() {
    const items=[];
    if (typeof getBillStats==='function') {
      try {
        const b=getBillStats();
        if (b && b.overdueCount>0) items.push(`${b.overdueCount} tagihan lewat jatuh tempo`);
        else if (b && b.soonCount>0) items.push(`${b.soonCount} tagihan segera jatuh tempo`);
      } catch(e) { void e; }
    }
    const serviceCount=this._serviceCount();
    if(serviceCount>0)items.push(`${serviceCount} item servis perlu perhatian`);
    const hist=(typeof D!=='undefined'&&Array.isArray(D.backupHistory))?D.backupHistory:[];
    const latest=hist[0];
    if(latest && latest.status!=='success')items.push(`Backup terakhir: ${latest.status}`);
    return items;
  },
  render() {
    const el=document.getElementById('dashHubAttentionBody');
    const wrap=document.getElementById('dashHubAttentionWrap');
    if(!el)return;
    const items=this.read();
    el.innerHTML=items.length?items.map(x=>`<div class="u-fs12 u-lh15 u-mb6">${escapeHtml(x)}</div>`).join(''):'<div class="u-fs12 u-t2">Tidak ada perhatian khusus saat ini.</div>';
    if(wrap)wrap.style.display=items.length?'':'none';
  },
};

// ================== DASHBOARD OWNERSHIP SUMMARY (Sesi 236) ==================
// DashboardHubOwnershipSummary — MURNI TAMPILAN, 0 kalkulasi/engine baru.
// Kartu kecil di Dashboard yang menampilkan hitungan 5 tipe kepemilikan
// (SELF/INVESTOR/CUSTOMER/FAMILY/THIRD_PARTY). Reuse PENUH
// OwnershipSettingsPresenter.summary() (S229-230, sudah menggabungkan
// D.accounts/assets/investments/vehicles & memanggil
// OwnershipEngine.countByType() apa adanya) — TIDAK ada agregasi/rumus
// baru di sini, TIDAK ada perubahan apa pun di OwnershipEngine atau
// OwnershipSettingsPresenter. `ORDER` di bawah CUMA urutan tampilan kartu
// ini (spesifikasi eksplisit SELF/INVESTOR/CUSTOMER/FAMILY/THIRD_PARTY,
// beda dari urutan internal OwnershipEngine.TYPES) — label tetap 100%
// dari OwnershipEngine.label(), angka tetap 100% dari summary().counts.
// Guard typeof (pola sama persis OwnershipSettingsPresenter.render()) ->
// container/presenter belum ada = aman diam2, tidak throw.
const DASHHUB_OWNERSHIP_SUMMARY_ORDER = ['SELF', 'INVESTOR', 'CUSTOMER', 'FAMILY', 'THIRD_PARTY'];

const DashboardHubOwnershipSummary = {
  render() {
    const el = document.getElementById('dashHubOwnershipSummaryList');
    if (!el) return;
    if (typeof OwnershipSettingsPresenter === 'undefined') {
      el.innerHTML = '<div class="u-hint10">Ownership Engine belum tersedia.</div>';
      return;
    }
    const s = OwnershipSettingsPresenter.summary();
    if (!s.ok) {
      el.innerHTML = '<div class="u-hint10">Ownership Engine belum tersedia.</div>';
      return;
    }
    const esc = typeof escapeHtml === 'function' ? escapeHtml : String;
    const row = (t) => {
      const label = (typeof OwnershipEngine !== 'undefined') ? OwnershipEngine.label(t) : t;
      const count = s.counts[t] || 0;
      return '<div class="setting-item"><div><div class="setting-label">' + esc(label) + '</div></div>'
        + '<div class="u-fs14 u-fw600">' + count + '</div></div>';
    };

    // UX (sesi ini): kategori bernilai 0 (mis. Investor/Pelanggan/Keluarga
    // semua 0) makan tempat scroll tanpa info baru. Kategori >0 SELALU
    // tampil langsung; kategori 0 disembunyikan di balik toggle "Lihat
    // semua kategori", pola collapse yang SUDAH ADA (sama persis dgn
    // card-collapse-toggle/toggleCardCollapse() dipakai ~40+ kartu lain di
    // app ini, lihat modal-navigasi.js) -- 0 mekanisme collapse baru.
    // Kalau semua kategori kebetulan 0 atau semua kebetulan >0, toggle
    // tidak ada gunanya (tidak ada yg perlu disembunyikan) -> tampilkan
    // semua apa adanya, tanpa toggle.
    const filled = DASHHUB_OWNERSHIP_SUMMARY_ORDER.filter((t) => (s.counts[t] || 0) > 0);
    const zero = DASHHUB_OWNERSHIP_SUMMARY_ORDER.filter((t) => (s.counts[t] || 0) === 0);

    if (!filled.length || !zero.length) {
      el.innerHTML = DASHHUB_OWNERSHIP_SUMMARY_ORDER.map(row).join('');
      return;
    }

    el.innerHTML = filled.map(row).join('')
      + '<div class="setting-item">'
      + '<div class="setting-label u-t2">Lihat semua kategori</div>'
      + '<span class="card-collapse-toggle collapsed" id="dashHubOwnershipZero-chev" data-action="toggleCardCollapse" data-args=\'["dashHubOwnershipZero","$event"]\' aria-label="Buka/tutup bagian">▾</span>'
      + '</div>'
      + '<div class="card-collapse-body collapsed" id="dashHubOwnershipZero-cbody">'
      + zero.map(row).join('')
      + '</div>';
    // Konsistensi persistence collapse (audit UI/UX sesi ini): kartu lain yang
    // pakai card-collapse-toggle/toggleCardCollapse() sudah reuse
    // applyOneCardCollapsePref() (localStorage cardCollapsePrefs) supaya state
    // buka/tutup diingat lintas render/reload -- baris ini sebelumnya kelewat
    // di kartu ini (markup selalu mulai dari class "collapsed" apa pun pref
    // tersimpan). 0 mekanisme baru, guard typeof pola sama pemanggil lain.
    if (typeof applyOneCardCollapsePref === 'function') applyOneCardCollapsePref('dashHubOwnershipZero');
  },
};

const DashboardHub = {
  _defaultSectionTab() {
    return (typeof DashboardSettings !== 'undefined' && typeof DashboardSettings.getDefaultTab === 'function')
      ? DashboardSettings.getDefaultTab() : 'ringkasan';
  },

  _currentSectionTab() {
    const allowed = ['ringkasan', 'fitur', 'widget', 'insight'];
    try {
      const saved = typeof localStorage !== 'undefined' ? localStorage.getItem('dashHubSectionTab') : null;
      return allowed.includes(saved) ? saved : this._defaultSectionTab();
    } catch (_e) {
      return this._defaultSectionTab();
    }
  },

  renderSection(tab) {
    if (tab !== 'insight') this._insightRenderToken = (this._insightRenderToken || 0) + 1; // batalkan antrean Insight yang belum selesai
    const safe = (name, fn) => {
      try { fn(); } catch (e) { console.warn('DashboardHub: section presenter "' + name + '" gagal dirender:', e); }
    };
    if (tab === 'ringkasan') {
      // Slim mode: Hero + Ticker sudah menjadi financial header. Summary/Analytics
      // hanya mengulang angka yang sama, sehingga tidak dirender di Dashboard Hub.
      // Pantau Domain: arus kas, kekayaan bersih, tagihan, anggaran, kesehatan
      // finansial, kendaraan, shop, zakat (DashboardHubOverview, read-only).
      safe('DashboardHubOverview', () => { if (typeof DashboardHubOverview !== 'undefined') DashboardHubOverview.renderTiles(); });
      return;
    }
    if (tab === 'fitur') {
      // The feature registry/grid is the heaviest static DOM block on the Hub.
      // Own it exclusively from the active `fitur` section so opening or
      // refreshing Ringkasan/Widget/Insight does not rebuild dozens of cards
      // that are immediately hidden by CSS.
      safe('DashboardHubFeatureGrid', () => { if(typeof DashboardHubHero!=='undefined'&&typeof DashboardHubHero.renderFeatureGrid==='function') DashboardHubHero.renderFeatureGrid(); });
      safe('DashboardHubFavoritView', () => { if (typeof DashboardHubFavoritView !== 'undefined') DashboardHubFavoritView.render(); });
      return;
    }
    if (tab === 'widget') {
      // renderDashboard() is already the caller here. Disable its Hub live
      // wiring for this invocation to avoid a second deferred render of the
      // same section (renderDashboard -> live wiring -> renderDashboard).
      if (typeof renderDashboard === 'function') safe('renderDashboardWidgets', () => renderDashboard({ hubLive: false }));
      return;
    }
    if (tab === 'insight') {
      // Slim Insight: hanya presenter lintas-domain yang punya fungsi unik di
      // Dashboard Hub. LifeOS/Shop/EIE/UnifiedDashboardHome tetap tersedia di
      // modul masing-masing tetapi tidak dihitung ulang saat tab Insight dibuka.
      // CrossDashboardCard ("Total Perhatian Gabungan") DIHAPUS dari Hub: hanya menghitung anggaran+kendaraan
      // sehingga angkanya kontradiktif dengan kartu "Perlu Perhatian" lintas-domain di atas.
      // AUDIT-UI Q3: Insight dulu satu long task ±1,8 dtk. Presenter pertama (tren) tetap sinkron
      // supaya ada konten di frame pertama; sisanya dijalankan berurutan, masing-masing di macrotask
      // sendiri (yield ke browser antar presenter). Token membatalkan antrean bila user pindah tab
      // atau render ulang -- tidak ada render basi yang menimpa.
      const token = (this._insightRenderToken = (this._insightRenderToken || 0) + 1);
      const steps = [
        () => safe('CrossInsightPresenter', () => { if (typeof CrossInsightPresenter !== 'undefined') CrossInsightPresenter.render(); }),
        () => safe('UnifiedBriefingPresenter', () => { if (typeof UnifiedBriefingPresenter !== 'undefined') UnifiedBriefingPresenter.render(); }),
        () => safe('FinancialAuditDashboardInsight', () => {
          if (typeof renderFinancialAuditInsightWhenVisible === 'function') renderFinancialAuditInsightWhenVisible();
        }),
        // Decision Center adalah satu-satunya sumber prioritas/rekomendasi yang
        // dipertahankan di Hub. Presenter lain yang mengulang data prioritas tidak
        // dijalankan di sini.
        () => safe('DecisionCenterHome', () => { if (typeof DecisionCenterHome !== 'undefined') DecisionCenterHome.render(); }),
        // Briefing bersifat sekunder: default collapsed, tetapi preferensi user
        // yang tersimpan tetap dihormati.
        () => { if (typeof applyOneCardCollapsePref === 'function') applyOneCardCollapsePref('crossBriefWrap'); },
        // P3 (S3087): LifeOS dirender hanya di sini (sebelumnya tiap kunjungan Hub di semua tab).
        // render() sudah early-exit bila toggle Life OS mati (default).
        () => { if (typeof LifeOSHome !== 'undefined' && typeof LifeOSHome.render === 'function') Promise.resolve(LifeOSHome.render()).catch((e) => console.warn('DashboardHub: Life OS render gagal:', e)); },
      ];
      safe('DashboardHubTrend', () => { if (typeof DashboardHubOverview !== 'undefined') DashboardHubOverview.renderTrend(); });
      const runNext = (i) => {
        if (token !== this._insightRenderToken) return;
        if (i >= steps.length) return;
        steps[i]();
        if (typeof setTimeout === 'function') setTimeout(() => runNext(i + 1), 0); else runNext(i + 1);
      };
      runNext(0);
      return;
    }
  },

  render() {
    // S1920 — Mobile dashboard shell integrity: the Hero + Quick Actions are
    // canonical always-visible blocks. If a stale class/style/hidden attribute
    // leaked from an older render or cached DOM snapshot, repair it before any
    // section-specific renderer runs. This is idempotent and presentation-only.
    ['dashHubHeroCard', 'dashHubQuickActions'].forEach(id => {
      const primary = document.getElementById(id);
      if (!primary) return;
      primary.classList.remove('u-dnone');
      primary.style.removeProperty('display');
      primary.removeAttribute('hidden');
    });

    const activeSection = this._currentSectionTab();
    // P3 (S3087): #lifeOSWrap hanya terlihat di tab Insight (lihat daftar section per tab).
    // Visibilitas (class u-dnone) tetap diterapkan tiap render karena murah; isi LifeOS
    // (async, store + adapter) hanya dihitung saat tab Insight aktif -- lihat renderSection('insight').
    if (typeof LifeOSHome !== 'undefined' && typeof LifeOSHome.applyVisibility === 'function') {
      try { LifeOSHome.applyVisibility(); } catch (e) { console.warn('DashboardHub: Life OS visibilitas gagal:', e); }
    }
    const el = document.getElementById('dashboardHubGrid');
    if (!el) return;
    if (typeof FEATURE_REGISTRY === 'undefined' || !FEATURE_REGISTRY.length) {
      el.innerHTML = '';
      const mainGridCountEl0 = document.getElementById('dashHubMainGridCount');
      if (mainGridCountEl0) mainGridCountEl0.textContent = '0';
      return;
    }

    // LifeOS (section terpisah, lihat #lifeOSWrap di index.html/
    // app_production.html & lifeos/ui/lifeos-home.js). Tambahan murni —
    // tidak mengubah baris manapun di atas.

    // Favorit (Tahap 3, Langkah 7-8, lihat dashboard-hub-favorit-view.js).
    // Tambahan murni, pola sama dgn LifeOSHome.render() di atas — tidak
    // mengubah baris manapun sebelum ini.

    // Hero Card (Sprint 1 Tahap 2, lihat HERO-CARD.md). Tambahan murni, pola
    // sama dgn LifeOSHome.render()/DashboardHubFavoritView.render() di atas —
    // tidak mengubah baris manapun sebelum ini.
    if (typeof DashboardHubHero !== 'undefined') DashboardHubHero.render();
    // RENCANA-MODERNISASI-UI s636: tambahan murni, pola sama dgn
    // DashboardHubHero.render() di atas -- tidak mengubah baris lain.
    // Visibilitas 100% didelegasikan ke CSS (lihat komentar di atas
    // DashboardHubTickerModern), jadi dipanggil selalu tanpa cek tema.
    if (typeof DashboardHubTickerModern !== 'undefined') DashboardHubTickerModern.render();
    // Pusat Perhatian lintas-domain (PriorityEngine, dikelompokkan per domain).
    // Fallback ke kartu lama (tagihan/servis/backup) kalau presenter baru belum dimuat.
    if (typeof DashboardHubOverview !== 'undefined') DashboardHubOverview.renderAttention();
    else if (typeof DashboardAttentionReadOnly !== 'undefined') DashboardAttentionReadOnly.render();

    // Render only the active Hub section. Hidden Insight/Widget presenters are
    // intentionally lazy and will be populated when the user opens that tab.
    this.renderSection(activeSection);

    // Summary Cards (Sprint 1 Tahap 5, lihat DASHBOARD-SUMMARY.md). Tambahan
    // murni, pola sama dgn DashboardHubHero.render() di atas — tidak
    // mengubah baris manapun sebelum ini.

    // Dashboard Analytics (Sprint 1 Tahap 7, lihat DASHBOARD-ANALYTICS.md).
    // Tambahan murni, pola sama dgn DashboardHubSummary.render() di atas —
    // tidak mengubah baris manapun sebelum ini.

    // Finance Dashboard/Forecast/Budget Reco/Cashflow Proj/Financial
    // Goal/Invest Planner/Debt Optimizer/Retirement Planner/Health
    // Score/Risk Dashboard (Sesi 75/91-99, Batch 6/10) — DIPINDAH (Sesi
    // 133, permintaan eksplisit user "pindahkan insight AI ke tab
    // masing-masing fitur") ke renderKeuangan() (modules/shared/
    // modules-render.js), karena seluruhnya domain Keuangan (single-
    // feature) — bukan lintas-domain. Container HTML (#findashWrap dst)
    // ikut dipindah ke #page-keuangan (index.html/app_production.html).
    // TIDAK ada logic/rumus yang diubah, murni pindah LOKASI pemanggilan
    // render() + LOKASI container HTML. Presenter/API-nya sendiri 0
    // perubahan.

    // Property Management Foundation (S102, Batch 10 — presenter+UI
    // ditambahkan Sesi 132, lihat modules/asset/
    // property-management-presenter.js & #propertyManagementWrap di
    // index.html/app_production.html — audit menemukan API-nya sudah
    // ada sejak S102 tapi belum pernah dipanggil dari mana pun).
    // Tambahan murni, pola sama dgn FinancialRiskDashboardPresenter.
    // render() di atas — tidak mengubah baris manapun sebelum ini. 100%
    // reuse PropertyManagementAPI.summary() (S102), UI hanya presenter.
    // Property/Rental Management, Asset Portfolio, Asset Maintenance
    // (S101-104) — DIPINDAH (pola sama Sesi 133 Finance/Vehicle) ke tab
    // "Manajemen" di #page-aset (lihat renderPageContent('aset'),
    // modules/shared/modules-render.js). Container-nya sudah tidak ada
    // di Dashboard Hub, jadi panggilan .render() di sini juga dipindah
    // (bukan cuma disembunyikan) — fungsi presenter sendiri 0 perubahan.

    // Vehicle Dashboard/Insight/Brief/Alert/Insight Feed/Analytics/
    // Decision/Automation (Sesi 77-83, Batch 7) — DIPINDAH (Sesi 133,
    // permintaan eksplisit user "pindahkan insight AI ke tab masing-
    // masing fitur") ke renderCnTab() (modules/shared/modules-
    // render.js), karena seluruhnya domain Kendaraan/Car Notes (single-
    // feature) — bukan lintas-domain. Container HTML (#vehdashWrap dst)
    // ikut dipindah ke #page-carnotes (index.html/app_production.html).
    // TIDAK ada logic/rumus yang diubah, murni pindah LOKASI pemanggilan
    // render() + LOKASI container HTML. Presenter/API-nya sendiri 0
    // perubahan.

    // Finance & Vehicle Cross Integration Foundation (Sesi 87, Batch 8,
    // lihat #crossDashWrap/#crossInsightWrap di index.html/
    // app_production.html). Tambahan murni, pola sama dgn
    // VehicleAutomationPresenter.render() di atas — tidak mengubah baris
    // manapun sebelum ini. 100% reuse CrossAIHook.getAIHook() (gabungan
    // FinanceDashboard.getAIHook()+VehicleAIHook.fleetSummary()) +
    // FinanceIntelligence.insights()/VehicleIntelligence.insights(), UI
    // hanya presenter.

    // Unified AI Briefing Foundation (Sesi 88, Batch 8, lihat
    // #crossBriefWrap di index.html/app_production.html). Tambahan murni,
    // pola sama dgn CrossDashboardCard.render() di atas — tidak mengubah
    // baris manapun sebelum ini. 100% reuse UnifiedAIBriefing.generate()
    // (sendiri 100% reuse UnifiedSummaryAPI.summary() -> CrossAIHook.
    // getAIHook()), UI hanya presenter.

    // Personal Life Dashboard Foundation (Sesi 89, Batch 8, lihat
    // #personalOverviewWrap/#crossWidgetsWrap/#lifePriorityWrap di
    // index.html/app_production.html). Tambahan murni, pola sama dgn
    // UnifiedBriefingPresenter.render() di atas — tidak mengubah baris
    // manapun sebelum ini. 100% reuse LifeDashboardSummaryAPI.summary()
    // (sesi ini, sendiri 100% reuse UnifiedSummaryAPI.summary() +
    // UnifiedAIBriefing.generate(), Sesi 88), UI hanya presenter. Satu
    // panggilan (UnifiedDashboardHome.render()) yang di dalamnya
    // memanggil PersonalOverviewPresenter/CrossModuleWidgets/
    // LifePriorityPanel — lihat unified-dashboard-home.js.

    // Personal Decision Center Foundation (Sesi 90, Batch 8, lihat
    // #recommendationPanelWrap/#actionQueueWrap di index.html/
    // app_production.html). Tambahan murni, pola sama dgn
    // UnifiedDashboardHome.render() di atas — tidak mengubah baris
    // manapun sebelum ini. 100% reuse DecisionCenterAPI.summary() (sesi
    // ini, sendiri 100% reuse LifeDashboardSummaryAPI.summary() +
    // PriorityEngine.getItems(), Sesi 90, + FinanceIntelligence.
    // insights()/VehicleIntelligence.insights() difilter type==='warning'
    // — field final, bukan rule baru), UI hanya presenter. Satu
    // panggilan (DecisionCenterHome.render()) yang di dalamnya memanggil
    // RecommendationPanel/ActionQueue — lihat decision-center-home.js.

    // Economic Intelligence Engine (fase 2, lihat
    // Economic-Intelligence-Engine-Technical-Design.md & #eieWrap di
    // index.html/app_production.html). Tambahan murni, pola sama dgn
    // DashboardHubAnalytics.render() di atas — tidak mengubah baris
    // manapun sebelum ini. Async & self-guarded (try/catch di dalam
    // EIEDashboard.render()), jadi tidak memblokir render kartu lain.

    // Dana Kelolaan / Managed Funds Foundation (S195, lihat
    // #danaKelolaanWrap di index.html/app_production.html). Tambahan
    // murni, pola sama dgn PropertyManagementPresenter.render() di atas —
    // tidak mengubah baris manapun sebelum ini. 100% reuse
    // DanaKelolaan.summary() (S195, sendiri 100% reuse OwnershipEngine +
    // nilai akun/aset/investasi/shop yang sudah ada), UI hanya presenter.
    // Dana Kelolaan / Shop Business Engine / Pengiriman Shop / Alur Bisnis
    // Shop — DIPINDAH (dedup, permintaan user "cek dashboard dobel") ke
    // KHUSUS tab Shop -> Laporan/Statistik (Laporan.renderTab(), modules/
    // shop/cobek-order.js), karena angkanya 100% sama & sudah dirender di
    // sana juga (ShopBusinessEnginePresenter.renderTab()/TripPresenter.
    // renderTab()/BusinessFlowPresenter.renderTab()/DanaKelolaanPresenter.
    // renderStatistik()). Container-nya (#danaKelolaanWrap/
    // #shopBusinessEngineWrap/#tripPresenterWrap/#businessFlowWrap) di
    // Dashboard Hub disembunyikan via CSS (lihat styles.css), fungsi
    // .render() presenter TETAP ada (tidak dihapus) supaya test lama
    // (mis. shop-business-engine-integration.test.js) tetap lolos — pola
    // sama persis DASHBOARD-DEDUP.md fix #1.

    // Tab switcher "Semua Fitur"/"Pinned Widgets" (dashHubMainTabsRow) sudah
    // DIHAPUS 2026-07-17 — #dashHubMainGridCard & #dashboardHubPinnedWrap
    // sekarang cuma ditumpuk berurutan (masing-masing sudah collapsible
    // sendiri), tidak perlu toggle terpisah lagi.

    // Sub-tab Dashboard Hub (Fase 1, lihat CLAUDE.md "Split tab 🧭 Dashboard
    // Hub" & #dashHubSectionTabBtn-* di index.html/app_production.html).
    // Tambahan murni, dipanggil PALING AKHIR — pola "render semua dulu, baru
    // toggle visibility" yang sama.
    // S129 (Dashboard Settings): fallback 'ringkasan' hardcode sebelumnya
    // sekarang bisa dikonfigurasi user lewat DashboardSettings.getDefaultTab()
    // (Pengaturan → Tampilan → ⚙️ Pengaturan Dashboard → Tab Default). Tab
    // TERAKHIR dipakai (dashHubSectionTab) TETAP menang kalau sudah pernah
    // ada — ini cuma mengganti nilai fallback-nya, BUKAN mekanisme baru.
    // Guard typeof: DashboardSettings opsional, fallback ke 'ringkasan' persis
    // seperti sebelumnya kalau modul itu belum dimuat.
    this.applySectionTab(activeSection);

    // S129 (Dashboard Settings): terapkan Compact Mode/Card Density ke
    // #page-dashboard-hub tiap kali Dashboard Hub dirender ulang — tambahan
    // murni, tidak mengubah baris manapun di atas. Guard typeof sama pola
    // dgn pemanggilan widget opsional lain di render() ini (mis.
    // EIEDashboard.render()).
    if(typeof DashboardSettings!=='undefined')DashboardSettings.applyDashDisplayPrefs();
  },

  // Ganti sub-tab aktif & simpan pilihannya (localStorage key:
  // dashHubSectionTab).
  setSectionTab(tab) {
    const allowed = ['ringkasan', 'fitur', 'widget', 'insight'];
    const next = allowed.includes(tab) ? tab : 'ringkasan';
    try { localStorage.setItem('dashHubSectionTab', next); } catch (_e) { /* storage blocked: UI still changes */ }
    this.applySectionTab(next);
    this.renderSection(next);
  },

  // Toggle visibility 3 kelompok section yang SUDAH ADA (tidak ada wrapper
  // <div> baru — lihat catatan panjang di index.html/app_production.html
  // persis di atas nav .dhb-subtabs) lewat class u-dnone yang sudah dipakai
  // di seluruh app ini. Hero Card/Tangga Ternak Uang/Quick Actions/Search
  // SENGAJA tidak masuk daftar manapun di bawah — tetap selalu tampil.
  applySectionTab(tab) {
    const SECTION_GROUPS = {
      // Summary/Analytics adalah duplikat Hero/Ticker. Tetap dibiarkan di DOM
      // untuk kompatibilitas lama, tetapi tidak ditampilkan atau dirender.
      ringkasan: ['dashHubOverviewWrap'],
      fitur: ['dashHubFavoritSection', 'dashHubMainGridCard'],
      widget: ['dashboardHubPinnedWrap'],
      // Sesi 133: findashWrap/forecastWrap/budgetRecoWrap/cashflowProjWrap/
      // financialGoalWrap/investPlannerWrap/debtOptimizerWrap/
      // retirementPlannerWrap/financialHealthScoreWrap/
      // financialRiskDashboardWrap/vehdashWrap/vehinsightWrap/vehBriefWrap/
      // vehAlertWrap/vehInsightFeedWrap/vehAnalyticsWrap/vehDecisionWrap/
      // vehAutomationWrap DIKELUARKAN dari grup ini (dipindah ke tab
      // Keuangan/Car Notes masing-masing, container HTML-nya juga sudah
      // pindah — lihat catatan render() di atas). Sisa di grup ini murni
      // konten LINTAS-DOMAIN (Cross/LifeOS/EIE) yang tidak punya "rumah"
      // 1 fitur tunggal.
      // Sesi 158 (bugfix): #recommendationPanelWrap/#actionQueueWrap (Sesi
      // 90) didaftarkan ke grup ini — sebelumnya bocor tampil di semua
      // sub-tab. #propertyManagementWrap/#rentalManagementWrap/
      // #assetPortfolioWrap/#assetMaintenanceWrap (S101-104) yang tadinya
      // di grup ini SUDAH PINDAH ke tab "Manajemen" #page-aset (lihat
      // catatan migrasi di render(), atas), jadi dihapus dari daftar —
      // bukan lagi bagian dari Dashboard Hub sama sekali.
      insight: ['dashHubTrendWrap', 'crossBriefWrap', 'crossInsightWrap', 'financialAuditInsightWrap', 'recommendationPanelWrap', 'actionQueueWrap', 'lifeOSWrap'],
    };
    Object.keys(SECTION_GROUPS).forEach((t) => {
      SECTION_GROUPS[t].forEach((id) => {
        const el = document.getElementById(id);
        if (el) { el.classList.toggle('u-dnone', t !== tab); el.style.display = ''; }
      });
    });

    // Butir 2: kartu "Perlu Perhatian" (#dashHubAttentionWrap) hidup di luar SECTION_GROUPS
    // sehingga bocor ke keempat tab. Isinya (grup per domain) adalah isi tab Ringkasan, jadi
    // hanya class yang di-toggle; style.display TIDAK disentuh karena renderer-nya memakai
    // display:none untuk kondisi "tidak ada item".
    const _attWrap = document.getElementById('dashHubAttentionWrap');
    if (_attWrap) _attWrap.classList.toggle('u-dnone', tab !== 'ringkasan');

    // Slim mode: Analytics lama + presenter Insight yang tidak lagi menjadi
    // canonical home tetap tersembunyi agar stale DOM tidak bocor saat tab
    // berpindah. Engine/halaman aslinya tetap tersedia.
    ['eieWrap','personalOverviewWrap','crossWidgetsWrap','lifePriorityWrap','crossDashWrap'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) { el.classList.add('u-dnone'); el.style.display = ''; }
    });

    // Update tombol aktif.
    let _activeSectionTabBtn = null;
    ['ringkasan', 'fitur', 'widget', 'insight'].forEach((t) => {
      const btn = document.getElementById(`dashHubSectionTabBtn-${t}`);
      if (btn) { btn.classList.toggle('active', t === tab); if (t === tab) _activeSectionTabBtn = btn; }
    });
    if (typeof scrollTabBarIntoView === 'function') scrollTabBarIntoView(_activeSectionTabBtn);
  },

  // Discoverability fix (audit navigasi: "Bottom nav cuma 6 slot, sebagian
  // fitur cuma bisa ditemukan lewat search"). Dipanggil dari chip baru
  // ".dashhub-explore-link" (di bawah search bar, index.html/
  // app_production.html). MURNI mengarahkan ke section "Semua Fitur" yang
  // SUDAH ADA (#dashHubMainGridCard, isi FEATURE_REGISTRY lengkap) — tidak
  // ada FEATURE_REGISTRY/grid baru. Sengaja TIDAK mengubah default sub-tab
  // ('ringkasan') atau default collapse ('tertutup') secara permanen —
  // keduanya keputusan sesi lampau — cuma switch tab (via setSectionTab()
  // publik, yang memang sudah PERSIST pilihan sama seperti klik tombol
  // subtab manapun) + reuse toggleCardCollapse kalau memang sedang tertutup.

  // Kontrak resolusi ADR-001 §4 — SATU-SATUNYA entry point publik navigasi.
  // Urutan (kategori dulu baru leaf) dipilih krn kategori himpunan lebih
  // kecil & lebih murah dicek; invariant uniqueness key global (§2.1,
  // dijaga tests/dashboard-hub-registry.test.js) menjamin urutan ini TIDAK
  // mengubah hasil apa pun kalau dibalik — leaf & cat.key tidak pernah
  // tabrakan. Parameter tetap diterima sbg "key" generik (bisa cat.key
  // ATAUPUN f.key) — nama parameter berubah dari `featureKey` ke `key`
  // murni penjelasan internal, bukan perubahan API publik (nama fungsi &
  // arity `open(x)` sama persis, dipanggil sama persis dari markup lewat
  // data-action="DashboardHub.open").
  // S3403: chip "＋ <fitur>" pada baris "Belum dipakai" -> langsung ke pembuat data pertama.
  addFirst(key) {
    const p = DASHHUB_EMPTY_MODULES[key];
    if (p) dashHubNavigateToFeature(p.add);
  },

  open(key) {
    if (typeof FEATURE_REGISTRY === 'undefined') return;

    // 1. Cari dulu di antara cat.key seluruh kategori.
    const cat = FEATURE_REGISTRY.find((c) => c.key === key);
    if (cat) {
      if (cat.target) {
        // Ketemu, dan kategori itu punya target -> "app-level open".
        dashHubNavigateToFeature(cat.target);
        return;
      }
      // Ketemu, tapi kategori itu TIDAK punya target -> key valid sbg
      // identitas taksonomi (mis. 'personal', 'aset'), tapi bukan sesuatu
      // yang bisa "dibuka". SENGAJA beda pesan dari "key tidak ditemukan"
      // di bawah (§4 poin 1) supaya salah kurasi Favorit (pilih kategori
      // tanpa target) gampang dibedakan dari salah ketik key.
      console.warn('DashboardHub: kategori ini bukan target yang bisa dibuka langsung (belum diberi target):', key);
      return;
    }

    // 2. Tidak ketemu di kategori -> cari di antara f.key seluruh
    // cat.features di seluruh kategori (perilaku ini identik dgn
    // DashboardHub.open() sebelum Langkah 3, tidak berubah).
    for (const c of FEATURE_REGISTRY) {
      const f = c.features.find((x) => x.key === key);
      if (f) { dashHubNavigateToFeature(f.target); return; }
    }

    // 3. Tidak ketemu di kategori maupun leaf -> key benar-benar tidak
    // dikenal di registry manapun (perilaku lama, tidak berubah).
    console.warn('DashboardHub: featureKey tidak ditemukan di FEATURE_REGISTRY:', key);
  },
};
if (typeof window !== 'undefined' && typeof DashboardHub !== 'undefined') window.DashboardHub = DashboardHub;
