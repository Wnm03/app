// feature-lazy-loader.js — S2253 safe residency loader.
// Feature-only vehicle scanner/catalog-import modules are loaded on demand.
// Uses the existing CSP-aware _loadScriptOnce() loader; no eval/import() and
// no new storage/SOT contract. Loading order is explicit because these legacy
// modules communicate through window/global function namespaces.
const VEHICLE_CATALOG_FEATURE_SCRIPTS = [
  'modules/vehicle/vehicle-scanner.js',
  'modules/vehicle/sparepart-scanner.js',
  'modules/vehicle/sparepart-scanner-ui.js',
  'modules/vehicle/sparepart-ocr.js',
  'modules/vehicle/sparepart-ocr-parser.js',
  'modules/vehicle/sparepart-ocr-catalog-link.js',
  'modules/vehicle/sparepart-ocr-catalog-detail.js',
  'modules/vehicle/sparepart-ocr-catalog-add.js',
  'modules/vehicle/sparepart-ocr-orchestrator.js',
  'modules/vehicle/vehicle-catalog-import.js',
  'modules/vehicle/vehicle-catalog-import-ui.js',
  'modules/vehicle/vehicle-catalog-import-stock-push.js',
  'modules/vehicle/vehicle-catalog-web-import.js',
  'modules/vehicle/vehicle-catalog-web-import-ui.js',
];
let _vehicleCatalogFeatureLoadPromise = null;
function ensureVehicleCatalogFeatureScripts() {
  if (_vehicleCatalogFeatureLoadPromise) return _vehicleCatalogFeatureLoadPromise;
  _vehicleCatalogFeatureLoadPromise = (async () => {
    for (const src of VEHICLE_CATALOG_FEATURE_SCRIPTS) {
      await _loadScriptOnce(src);
    }
    return true;
  })().catch((err) => {
    _vehicleCatalogFeatureLoadPromise = null;
    throw err;
  });
  return _vehicleCatalogFeatureLoadPromise;
}
if (typeof window !== 'undefined') window.ensureVehicleCatalogFeatureScripts = ensureVehicleCatalogFeatureScripts;


// S3378: modul Ride (tab Mobil > Jalan) dimuat on-demand; urutan = urutan lama di GROUP_B. Satu-satunya pemanggil di luar
// cluster (modules-render-b.js, cabang 'jalan') sudah memakai guard typeof RideUI dan kini memanggil loader ini.
const RIDE_FEATURE_SCRIPTS = [
  'modules/vehicle/ride-activity-metrics.js',
  'modules/vehicle/ride-gps-recorder.js',
  'modules/vehicle/ride-storage.js',
  'modules/vehicle/ride-ui.js',
  'modules/vehicle/ride-map.js',
  'modules/vehicle/ride-history.js',
  'modules/vehicle/ride-vehicle-integration.js',
];
let _rideFeatureLoadPromise = null;
function ensureRideFeatureScripts() {
  if (typeof RideUI !== 'undefined') return Promise.resolve(true);
  if (_rideFeatureLoadPromise) return _rideFeatureLoadPromise;
  _rideFeatureLoadPromise = (async () => {
    for (const src of RIDE_FEATURE_SCRIPTS) await _loadScriptOnce(src);
    return true;
  })().catch((err) => {
    _rideFeatureLoadPromise = null;
    throw err;
  });
  return _rideFeatureLoadPromise;
}
if (typeof window !== 'undefined') window.ensureRideFeatureScripts = ensureRideFeatureScripts;

// S2258: Honda PDF catalog/import pipeline is feature-only. Keep the complete
// dependency order behind the existing CSP-aware loader so no PDF module is
// resident in GROUP_B until the catalog/import feature is actually opened.
const HONDA_PDF_FEATURE_SCRIPTS = [
  'modules/vehicle/honda-pdf-catalog-auto-import.js',
  'modules/vehicle/honda-pdf-import.js',
  'modules/vehicle/honda-pdf-import-extract.js',
  'modules/vehicle/honda-pdf-import-parse.js',
  'modules/vehicle/honda-pdf-import-commit.js',
  'modules/vehicle/honda-pdf-import-ui.js',
];
let _hondaPdfFeatureLoadPromise = null;
function ensureHondaPdfImportScripts() {
  if (_hondaPdfFeatureLoadPromise) return _hondaPdfFeatureLoadPromise;
  _hondaPdfFeatureLoadPromise = (async () => {
    if (typeof ensureVehicleCatalogFeatureScripts === 'function') {
      await ensureVehicleCatalogFeatureScripts();
    }
    for (const src of HONDA_PDF_FEATURE_SCRIPTS) await _loadScriptOnce(src);
    return true;
  })().catch((err) => {
    _hondaPdfFeatureLoadPromise = null;
    throw err;
  });
  return _hondaPdfFeatureLoadPromise;
}
if (typeof window !== 'undefined') window.ensureHondaPdfImportScripts = ensureHondaPdfImportScripts;


// S2262: Data Health is a diagnostic-only surface. It is opened explicitly
// from the Settings/maintenance UI and is not required by normal runtime.
// Keep its large cross-domain scan out of eager GROUP_B while preserving the
// existing global runDataHealthCheck/DataHealth API after demand load.
const DATA_HEALTH_FEATURE_SCRIPTS = [
  'data-health-check.js',
];
let _dataHealthFeatureLoadPromise = null;
function ensureDataHealthScripts() {
  if (_dataHealthFeatureLoadPromise) return _dataHealthFeatureLoadPromise;
  _dataHealthFeatureLoadPromise = (async () => {
    for (const src of DATA_HEALTH_FEATURE_SCRIPTS) await _loadScriptOnce(src);
    return true;
  })().catch((err) => {
    _dataHealthFeatureLoadPromise = null;
    throw err;
  });
  return _dataHealthFeatureLoadPromise;
}
if (typeof window !== 'undefined') window.ensureDataHealthScripts = ensureDataHealthScripts;

// S2264: report PDF/image export is an explicit user action. Keep the
// report builder out of eager GROUP_B; its data dependencies remain eager.
const LAPORAN_EXPORT_FEATURE_SCRIPTS = [
  'laporan-export.js',
];
let _laporanExportFeatureLoadPromise = null;
function ensureLaporanExportScripts() {
  if (_laporanExportFeatureLoadPromise) return _laporanExportFeatureLoadPromise;
  _laporanExportFeatureLoadPromise = (async () => {
    for (const src of LAPORAN_EXPORT_FEATURE_SCRIPTS) await _loadScriptOnce(src);
    return true;
  })().catch((err) => {
    _laporanExportFeatureLoadPromise = null;
    throw err;
  });
  return _laporanExportFeatureLoadPromise;
}
if (typeof window !== 'undefined') window.ensureLaporanExportScripts = ensureLaporanExportScripts;


// S3397 (Fase 4): Audit Keuangan 30 Menit dimuat saat dibutuhkan (tombol audit, atau kartu insight terlihat di layar).
// URL ber-?v= build aktif dan sama dengan entri PRECACHE_URLS di sw.js, jadi tersedia offline sejak SW terpasang.
const FINANCIAL_AUDIT_FEATURE_SCRIPTS = [
  'modules/finance/financial-audit-engine.js',
  'modules/finance/financial-audit-annotations.js',
  'modules/finance/financial-audit-presenter.js',
];
let _financialAuditLoadPromise = null;
function ensureFinancialAuditScripts() {
  if (_financialAuditLoadPromise) return _financialAuditLoadPromise;
  _financialAuditLoadPromise = (async () => {
    const suffix = _shopFeatureBuildSuffix();
    for (const src of FINANCIAL_AUDIT_FEATURE_SCRIPTS) await _loadScriptOnce(src + suffix);
    return true;
  })().catch((err) => {
    _financialAuditLoadPromise = null;
    throw err;
  });
  return _financialAuditLoadPromise;
}
// Pengganti sementara; presenter yang termuat menimpa nama global ini dengan fungsi aslinya.
function openFinancialAudit30Menit() {
  const stub = openFinancialAudit30Menit;
  return ensureFinancialAuditScripts().then(() => {
    const real = window.openFinancialAudit30Menit;
    if (real && real !== stub) real();
  }).catch((err) => {
    console.error('[Audit] gagal dimuat:', err);
    if (typeof window.__moduleLoadFail === 'function') window.__moduleLoadFail('modules/finance/financial-audit-presenter.js');
  });
}
let _financialAuditInsightObserver = null;
// Dipanggil Dashboard Hub. Belum termuat: tunggu sampai kartunya benar-benar terlihat, baru unduh lalu render.
function renderFinancialAuditInsightWhenVisible() {
  const render = () => {
    if (typeof FinancialAuditPresenter !== 'undefined' && typeof FinancialAuditPresenter.renderDashboardInsight === 'function') FinancialAuditPresenter.renderDashboardInsight();
  };
  if (typeof FinancialAuditPresenter !== 'undefined') { render(); return; }
  const body = document.getElementById('financialAuditInsightBody');
  if (!body || _financialAuditInsightObserver) return;
  const load = () => ensureFinancialAuditScripts().then(render).catch((err) => console.error('[Audit] gagal dimuat:', err));
  if (typeof IntersectionObserver !== 'function') { load(); return; }
  // Amati kartu pembungkus: isi kartu masih kosong (tinggi 0) sebelum dirender.
  _financialAuditInsightObserver = new IntersectionObserver((entries) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    _financialAuditInsightObserver.disconnect();
    _financialAuditInsightObserver = null;
    load();
  });
  _financialAuditInsightObserver.observe(document.getElementById('financialAuditInsightWrap') || body);
}
if (typeof window !== 'undefined') window.ensureFinancialAuditScripts = ensureFinancialAuditScripts;

// S3286: laporan lengkap (satu file HTML bergrafik) hanya dimuat saat tombolnya ditekan; di-precache SW agar jalan offline.
const LAPORAN_LENGKAP_FEATURE_SCRIPTS = [
  'laporan-lengkap.js',
  'sheets-laporan.js', // S3287: tab Laporan bergrafik di Google Sheets
];
let _laporanLengkapFeatureLoadPromise = null;
function ensureLaporanLengkapScripts() {
  if (_laporanLengkapFeatureLoadPromise) return _laporanLengkapFeatureLoadPromise;
  _laporanLengkapFeatureLoadPromise = (async () => {
    for (const src of LAPORAN_LENGKAP_FEATURE_SCRIPTS) await _loadScriptOnce(src);
    return true;
  })().catch((err) => {
    _laporanLengkapFeatureLoadPromise = null;
    throw err;
  });
  return _laporanLengkapFeatureLoadPromise;
}
if (typeof window !== 'undefined') window.ensureLaporanLengkapScripts = ensureLaporanLengkapScripts;

// S2266: Shop PDF import UI is only needed when the user explicitly opens
// the supplier-PDF importer. VehicleCatalogImport remains behind its existing
// feature loader, so load that dependency first and then the Shop UI layer.
const SHOP_PDF_IMPORT_FEATURE_SCRIPTS = [
  'modules/business/shop-pdf-import-ui.js',
];
let _shopPdfImportFeatureLoadPromise = null;
function ensureShopPdfImportScripts() {
  if (_shopPdfImportFeatureLoadPromise) return _shopPdfImportFeatureLoadPromise;
  _shopPdfImportFeatureLoadPromise = (async () => {
    if (typeof ensureVehicleCatalogFeatureScripts === 'function') {
      await ensureVehicleCatalogFeatureScripts();
    }
    for (const src of SHOP_PDF_IMPORT_FEATURE_SCRIPTS) await _loadScriptOnce(src);
    return true;
  })().catch((err) => {
    _shopPdfImportFeatureLoadPromise = null;
    throw err;
  });
  return _shopPdfImportFeatureLoadPromise;
}
if (typeof window !== 'undefined') window.ensureShopPdfImportScripts = ensureShopPdfImportScripts;



// S3197: modul Shop (22 file engine/store/presenter) dikeluarkan dari GROUP_B eager.
// Urutan muat PERSIS sama dengan urutan lama di scripts/build.js; modul-modul ini saling
// bicara lewat global, jadi urutan tidak boleh diubah. Dimuat saat halaman Shop dibuka,
// atau saat idle bila pengguna punya data Shop (beranda/insight membutuhkan ringkasan Shop).
const SHOP_FEATURE_SCRIPTS = [
  'modules/shop/purchase-engine.js',
  'modules/shop/purchase-compare-engine.js',
  'modules/shop/purchase-reassign-engine.js',
  'modules/shop/trip-engine.js',
  'modules/shop/inventory-engine.js',
  'modules/shop/shop-restock-reminder.js',
  'modules/shop/profit-engine.js',
  'modules/shop/generic/category-store.js',
  'modules/shop/generic/supplier-store.js',
  'modules/shop/generic/attribute-store.js',
  'modules/shop/generic/product-store.js',
  'modules/shop/generic/pricing-service.js',
  'modules/shop/generic/inventory-service.js',
  'modules/shop/shop-inventory-ledger.js',
  'modules/shop/generic/product-repository.js',
  'modules/shop/delivery-plan-ui.js',
  'modules/shop/shop-business-engine-presenter.js',
  'modules/shop/trip-presenter.js',
  'modules/shop/business-flow-presenter-inventory.js',
  'modules/shop/business-flow-presenter.js',
  'modules/shop/purchase-compare-ui.js',
  'modules/shop/purchase-reassign-ui.js',
];
let _shopFeatureLoadPromise = null;
let _shopFeatureLoaded = false;
function _shopFeatureBuildSuffix() {
  try {
    const el = document.querySelector('script[src*="app-bundle-b.min.js"]');
    const m = el && /[?&]v=([\w.-]+)/.exec(el.getAttribute('src') || '');
    return m ? ('?v=' + m[1]) : '';
  } catch (_e) { return ''; }
}
function isShopFeatureLoaded() {
  return _shopFeatureLoaded === true;
}
// S3198: unduh PARALEL, eksekusi tetap BERURUTAN. <link rel=preload as=script> hanya mengunduh ke cache
// (tidak mengeksekusi, tanpa eval/import(), tunduk pada CSP script-src 'self'); eksekusi tetap lewat
// _loadScriptOnce() satu per satu sesuai SHOP_FEATURE_SCRIPTS, jadi urutan global tidak berubah. URL
// preload identik dengan URL skrip (src + ?v=) agar dipakai ulang, bukan diunduh dua kali. Gagal/tak
// didukung = diam-diam diabaikan; jalur berurutan di bawah tetap memuat (dan mencoba ulang) sendiri.
function _shopPreloadScripts(urls) {
  try {
    if (typeof document === 'undefined' || !document.head || typeof document.createElement !== 'function') return 0;
    let n = 0;
    for (const href of urls) {
      const l = document.createElement('link');
      if (!l || !l.relList || typeof l.relList.supports !== 'function' || !l.relList.supports('preload')) return n;
      l.rel = 'preload'; l.as = 'script'; l.href = href;
      const rm = () => { try { if (l.parentNode) l.parentNode.removeChild(l); } catch (_e) { /* abaikan */ } };
      l.onload = rm; l.onerror = rm;
      document.head.appendChild(l); n++;
    }
    return n;
  } catch (_e) { return 0; }
}
// S3198: minta service worker menyimpan 22 file Shop ke cache-nya (lihat warmShopCache di sw.js). Perlu karena muat
// pertama sebelum SW mengontrol halaman tidak lewat SW. Belum dikontrol -> tunggu controllerchange sekali.
let _shopWarmWaiting = false;
function _shopWarmSwCache() {
  try {
    const sw = (typeof navigator !== 'undefined') && navigator.serviceWorker;
    if (!sw) return false;
    if (sw.controller && typeof sw.controller.postMessage === 'function') {
      const base = (typeof location !== 'undefined' && location.href) || '';
      const suffix = _shopFeatureBuildSuffix();
      const urls = SHOP_FEATURE_SCRIPTS.map((src) => { try { return new URL(src + suffix, base).href; } catch (_e) { return src + suffix; } });
      sw.controller.postMessage({ type: 'KW_WARM_SHOP', urls });
      return true;
    }
    if (!_shopWarmWaiting && typeof sw.addEventListener === 'function') {
      _shopWarmWaiting = true;
      sw.addEventListener('controllerchange', () => { _shopWarmWaiting = false; _shopWarmSwCache(); }, { once: true });
    }
  } catch (_e) { /* SW opsional */ }
  return false;
}
function ensureShopFeatureScripts() {
  if (_shopFeatureLoaded) return Promise.resolve(true);
  if (_shopFeatureLoadPromise) return _shopFeatureLoadPromise;
  const suffix = _shopFeatureBuildSuffix();
  let slowTimer = null;
  let slowToast = false;
  if (typeof setTimeout === 'function' && typeof toast === 'function') {
    slowTimer = setTimeout(() => { slowToast = true; try { toast('Memuat modul Shop…'); } catch (_e) { /* toast opsional */ } }, 300);
  }
  _shopFeatureLoadPromise = (async () => {
    _shopPreloadScripts(SHOP_FEATURE_SCRIPTS.map((src) => src + suffix));
    for (const src of SHOP_FEATURE_SCRIPTS) {
      await _loadScriptOnce(src + suffix);
    }
    _shopFeatureLoaded = true;
    _shopWarmSwCache();
    return true;
  })().catch((err) => {
    _shopFeatureLoadPromise = null;
    throw err;
  }).finally(() => {
    if (slowTimer) clearTimeout(slowTimer);
    void slowToast;
  });
  return _shopFeatureLoadPromise;
}
// Jalankan cb setelah modul Shop siap (langsung bila sudah). Error dimuat -> console + toast, tidak melempar.
function whenShopReady(cb) {
  if (_shopFeatureLoaded) { try { if (typeof cb === 'function') cb(); } catch (e) { console.error('[Shop] callback gagal:', e); } return Promise.resolve(true); }
  return ensureShopFeatureScripts().then(() => {
    try { if (typeof cb === 'function') cb(); } catch (e) { console.error('[Shop] callback gagal:', e); }
    return true;
  }).catch((e) => {
    console.error('[Shop] Gagal memuat modul Shop:', e);
    if (typeof toast === 'function') { try { toast('Gagal memuat modul Shop. Cek koneksi lalu coba lagi.'); } catch (_e) { /* toast opsional */ } }
    return false;
  });
}
function _hasShopData() {
  try {
    if (typeof D === 'undefined' || !D) return false;
    return ['products', 'produsen', 'cobek', 'purchaseOrders', 'purchaseQuotes', 'inventoryTransfers', 'productStockCorrections']
      .some((k) => Array.isArray(D[k]) && D[k].length > 0);
  } catch (_e) { return false; }
}
// Muat modul Shop bila pengguna punya data Shop (dipakai alur hapus/edit transaksi yang menyentuh stok).
// Resolve true bila siap/tak perlu; false bila gagal dimuat (pemanggil harus membatalkan aksi).
async function ensureShopIfData() {
  if (_shopFeatureLoaded || !_hasShopData()) return true;
  try { await ensureShopFeatureScripts(); return true; } catch (e) {
    console.error('[Shop] Gagal memuat modul Shop:', e);
    return false;
  }
}
let _shopDemandScheduled = false;
// Dipanggil saat boot: hanya bila ada data Shop, muat saat idle lalu render ulang halaman aktif sekali.
function scheduleShopDemandLoad() {
  if (_shopFeatureLoaded || _shopDemandScheduled || !_hasShopData()) return false;
  _shopDemandScheduled = true;
  const run = () => {
    whenShopReady(() => {
      try {
        if (typeof window.refreshCurrentPage === 'function') window.refreshCurrentPage();
        else if (typeof refreshCurrentPage === 'function') refreshCurrentPage();
      } catch (e) { console.error('[Shop] render ulang gagal:', e); }
    });
  };
  if (typeof requestIdleCallback === 'function') requestIdleCallback(run, { timeout: 4000 });
  else setTimeout(run, 1500);
  return true;
}
// S3368: offline lengkap. Fitur lazy baru tersedia offline setelah pernah dibuka online (muat pertama sebelum SW mengontrol
// halaman tidak lewat SW). Saat idle setelah boot, halaman mengirim SEMUA URL grup lazy + pustaka CDN kecil ke service worker
// (pesan KW_WARM, lihat warmFeatureCache/warmRuntimeCache di sw.js); SW hanya mengunduh yang belum ada di cache. URL harus
// IDENTIK dengan yang diminta saat fitur dibuka (Shop ber-?v= build aktif, grup lain tanpa query, tiga modul lama ber-?v=1568).
// Pustaka besar (XLSX, ZXing, pdf.js, Tesseract) tidak di-warm: disimpan SW otomatis saat pertama dipakai online.
const OFFLINE_WARM_CDN_URLS = [
  'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js',
];
const OFFLINE_WARM_LEGACY_LAZY = [
  'modules/home/renovasi.js?v=1568',
  'modules/business/sewakios.js?v=1568',
  'modules/shop/business-intelligence-presenter.js?v=1568',
];
const OFFLINE_WARM_DELAY_MS = 6000;
function offlineWarmUrls() {
  const base = (typeof location !== 'undefined' && location.href) || '';
  const suffix = _shopFeatureBuildSuffix();
  const abs = (rel) => { try { return new URL(rel, base).href; } catch (_e) { return rel; } };
  const urls = [];
  const seen = new Set();
  const add = (rel) => { const u = abs(rel); if (!seen.has(u)) { seen.add(u); urls.push(u); } };
  SHOP_FEATURE_SCRIPTS.forEach((src) => add(src + suffix));
  [
    VEHICLE_CATALOG_FEATURE_SCRIPTS, HONDA_PDF_FEATURE_SCRIPTS, DATA_HEALTH_FEATURE_SCRIPTS,
    LAPORAN_EXPORT_FEATURE_SCRIPTS, LAPORAN_LENGKAP_FEATURE_SCRIPTS, SHOP_PDF_IMPORT_FEATURE_SCRIPTS,
    RIDE_FEATURE_SCRIPTS,
  ].forEach((group) => group.forEach((src) => add(src)));
  OFFLINE_WARM_LEGACY_LAZY.forEach((src) => add(src));
  return urls;
}
function _offlineWarmAllowed() {
  try {
    if (typeof navigator === 'undefined') return false;
    if (navigator.onLine === false) return false;
    const c = navigator.connection;
    if (c && (c.saveData === true || /^(slow-)?2g$/.test(String(c.effectiveType || '')))) return false;
  } catch (_e) { /* info koneksi opsional */ }
  return true;
}
async function offlineWarmNow() {
  const sw = (typeof navigator !== 'undefined') && navigator.serviceWorker;
  if (!sw || !_offlineWarmAllowed()) return false;
  let target = sw.controller;
  if (!target) { try { const reg = await sw.ready; target = reg && reg.active; } catch (_e) { target = null; } }
  if (!target || typeof target.postMessage !== 'function') return false;
  target.postMessage({ type: 'KW_WARM', urls: offlineWarmUrls(), cdn: OFFLINE_WARM_CDN_URLS.slice() });
  return true;
}
let _offlineWarmScheduled = false;
// Dipanggil saat boot. Tidak melakukan apa pun tanpa service worker (tes/VM/file://). Hemat data: dilewati saat Hemat Data/2G/offline,
// lalu dicoba lagi sekali ketika koneksi kembali.
function scheduleOfflineWarm() {
  if (_offlineWarmScheduled) return false;
  if (typeof navigator === 'undefined' || !navigator.serviceWorker) return false;
  _offlineWarmScheduled = true;
  const run = () => { offlineWarmNow().catch(() => { /* opsional */ }); };
  const idle = () => {
    if (typeof requestIdleCallback === 'function') requestIdleCallback(run, { timeout: 20000 });
    else run();
  };
  setTimeout(idle, OFFLINE_WARM_DELAY_MS);
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('online', () => setTimeout(run, 3000), { once: true });
  }
  return true;
}
if (typeof window !== 'undefined') {
  window.ensureShopFeatureScripts = ensureShopFeatureScripts;
  window.isShopFeatureLoaded = isShopFeatureLoaded;
  window.whenShopReady = whenShopReady;
  window.scheduleShopDemandLoad = scheduleShopDemandLoad;
  window.hasShopData = _hasShopData;
  window.ensureShopIfData = ensureShopIfData;
  window.scheduleOfflineWarm = scheduleOfflineWarm;
  window.offlineWarmUrls = offlineWarmUrls;
  window.offlineWarmNow = offlineWarmNow;
}
