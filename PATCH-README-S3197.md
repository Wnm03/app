# S3197 — Lazy-load modul Shop (22 file) — build 3197, KUMULATIF atas S3196

Basis: app-main_10 (build 3195). Patch KUMULATIF-DELTA: seluruh file yang berbeda dari 3195, sudah termasuk isi patch S3196
(API key/Google/SW). Cukup timpa ke repo; tidak ada file yang dihapus (lihat DELETED-FILES.txt).
Bundle, index.html, app_production.html, sw.js (kw-cache-v3197), 5 file konstanta versi, docs/FILE-MAP.md, docs/COVERAGE-PER-MODULE.md,
FILE-HASHES-SHA256.txt dihasilkan oleh `node scripts/build.js --require-minify` + `python3 scripts/refresh-file-hashes.py --write` yang benar-benar dijalankan.

## Perubahan
- `scripts/build.js`: 22 file `modules/shop/*` (engine, store, ledger, repository, presenter, UI) keluar dari `GROUP_B`.
- `modules/shared/feature-lazy-loader.js`: `SHOP_FEATURE_SCRIPTS` (urutan identik dgn urutan lama), `ensureShopFeatureScripts()` (cache promise,
  reset saat gagal, `?v=` mengikuti build, toast "Memuat modul Shop…" bila >300 ms), `isShopFeatureLoaded`, `whenShopReady`, `hasShopData`,
  `ensureShopIfData`, `scheduleShopDemandLoad`.
- Pintu masuk yang memuat Shop lebih dulu:
  - `renderPageContent('shop')` (menutup refreshCurrentPage, restore, Sync) — modules-render.js
  - boot (`showMain`) dan `applyRestoredData`: muat saat idle HANYA bila ada data Shop, lalu render ulang sekali
  - klik `data-action` milik Shop (`lazyOwnerLoaders`: BusinessFlowPresenter, TripPresenter, ShopBusinessEnginePresenter, DeliveryPlanUI,
    ShopPurchaseCompare, ShopPurchaseReassign, ProductRepository, InventoryEngine, TripEngine, PurchaseEngine)
  - chat AI `add_stok_cobek` (mengembalikan Promise bila modul belum siap)
  - `editTx` dan `delTx` (dimuat dulu bila ada data Shop; gagal muat = batal, tidak ada jalur fallback tanpa ledger)
  - form transaksi: centang Stok/Penjualan Shop memicu muat; simpan ditolak ("Modul Shop sedang dimuat") sampai modul siap
- Konsumen eager lain (beranda, insight, dashboard hub, life dashboard, kasir, shop-data-io-api, global-search) sudah dijaga `typeof`.

## Tes
- Baru: `tests/s3197-shop-lazy-load.test.js` (14 tes; semua GAGAL di kode 3196 untuk 12 tes awal = kontrol negatif).
- Disesuaikan (kontrak sengaja berubah, tidak ada yang dilemahkan): s2252 & s2391 (GROUP_B 376→354), purchase-compare-data-compatibility,
  s2925 & s2227 (daftar Shop dibaca dari `SHOP_FEATURE_SCRIPTS`), s2552 (Shop dianggap termuat di VM).
- Hasil: `node --test tests/*.test.js` = 11530 tes, 11528 lulus, 0 gagal, 2 skip. eslint: 0 error. audit-lazy-boundaries 99/99,
  audit-startup-load-order PASS, verify-window-expose OK, verify-bundle-freshness OK, source-size strict OK, PWA gate PASS (kw-cache-v3197).
- Browser (Playwright/Chromium, data backup keluarga-W 2026-12-06: 33 produk, 1309 transaksi): boot tanpa data Shop tidak memuat modul; buka Shop
  memuat 22 file berurutan (?v=3197) dan 8 sub-tab render; boot dgn data memuat saat idle; editTx, delTx, chat add_stok_cobek, dan klik
  data-action Shop saat modul BELUM termuat semuanya memuat dulu lalu berhasil; 0 error konsol.

- Browser lanjutan (7 skenario): jaringan lambat (~50 KB/s, RTT 400 ms: Shop termuat dalam ~16 dtk dgn toast "Memuat modul Shop…"), gagal muat satu file
  (toast error, lalu pindah halaman & kembali = mencoba lagi), alur Shop nyata (repository, pricing, presenter, modal produk/order), form transaksi
  memuat Shop saat centang stok, klik Shop berulang saat boot (dimuat sekali), service worker + offline (Shop yg pernah dibuka tetap jalan; yg belum
  pernah dibuka gagal rapi dgn toast).
- Bug ditemukan & diperbaiki di uji ini: bila muat gagal, cache render navigasi menganggap Shop sudah dirender sehingga kembali ke Shop tidak mencoba lagi
  (modules-render.js kini menghapus penanda saat gagal).

## Ukuran
| | 3196 | 3197 |
|---|---|---|
| Bundle B raw | 3006,1 KB | 2858,9 KB (-147,2 KB) |
| Bundle B gzip | 768,8 KB | 729,4 KB (-39,4 KB) |
| Bundle A raw | 1241,6 KB | 1243,1 KB (+1,5 KB) |
Load halaman (CPU 4x throttle, tanpa data, 7 kali, median): 530 ms -> 499 ms (indikatif, noise besar; belum diuji di HP nyata).

## Catatan
- File Shop tidak masuk `PRECACHE_URLS` (pola lazy yang ada): offline baru tersedia setelah pernah dimuat (cache-first ber-?v=3197).
- 22 file dimuat berurutan (pola sama dengan lazy lain): bisa lambat di jaringan buruk; uji di HP disarankan (lihat daftar uji di bawah).
- Pengguna dengan data Shop tetap memuat Shop saat idle sesudah boot; untungnya terutama pada parse bundle saat boot.
- File `cobek-*`, `shop-canonical-writer` di GROUP_A tetap eager (di luar cakupan; semua dijaga `typeof`).
- Hint "API key tanpa PIN" (S3196) tidak diubah.

## Uji HP yang disarankan
1. Buka app (data ada Shop) -> beranda normal, tidak ada error. 2. Buka Shop pertama kali di jaringan lambat. 3. Edit & hapus transaksi stok
segera setelah buka app. 4. Mode pesawat setelah Shop pernah dibuka -> Shop tetap jalan.
