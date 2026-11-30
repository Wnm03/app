# PATCH-README-S18-T1 — Tahap 1 (perbaikan satu-dua baris)

Dasar: `app-main (25).zip` (tanpa patch sebelumnya).

## Temuan selesai (9)
S18-SHOP-07, S18-OCR-05, S18-OCR-06, S18-OCR-07, Observation #1, S18-CROSS-02, S18-AI-02, S18-AI-03, S18-DASH-02.

## File source diubah (8)
- modules/shop/delivery-plan-ui.js (SHOP-07)
- modules/shared/scan-ocr-b.js (OCR-05)
- modules/shared/scan-ocr.js (OCR-06, OCR-07, Obs #1; helper `_receiptNoteLine`)
- modules/cross/life-priority-panel.js, modules/cross/action-queue.js (CROSS-02; `_itemIcon`)
- modules/ai/ai-core.js (AI-02)
- modules/ai/kategorisasi-ai.js (AI-03)
- modules/dashboard-hub/dashboard-hub-settings.js (DASH-02)
Catatan OCR-07: fallback angka di fungsi yang sama diberi aturan ribuan yang sama.

## Test baru (9), pola loadSource
tests/s18-{shop-07,ocr-05,ocr-06,ocr-07,ocr-obs1,cross-02,ai-02,ai-03,dash-02}.test.js
Hasil: SEBELUM perbaikan semua 9 file gagal (minimal 1 kasus tiap file); SESUDAH semua lulus.

## Hasil build (node scripts/build.js --require-minify BENAR-BENAR dijalankan, exit 0)
Efek otomatis build, ikut dalam ZIP:
- app-bundle-a/b.min.js dibangun ulang; versi naik 2933 -> 2934
- index.html, app_production.html, sw.js (CACHE_NAME kw-cache-v2934)
- stempel versi: chat-action-handlers.js, modules/shared/{modals,modules-calc,modules-render,features-helpers-global-security}.js
- docs/FILE-MAP.md, docs/COVERAGE-PER-MODULE.md (ditulis ulang build)
Tanpa file build ini, 26 test gerbang bundle gagal (hash bundle B basi).

## Tidak ada di ZIP (sengaja)
- Penghapusan `modules/shop/modals.js`: dilakukan build lewat DELETE-FILES.txt bawaan repo, tapi ZIP tidak bisa membawa penghapusan. Hapus manual atau jalankan build. Selama file ini ada, 2 test gagal (pra-ada di basis).
- Folder backups/ (salinan bundle lama buatan build).

## Hasil full suite (basis + patch, shop/modals.js masih ada)
10375 test: 10372 lulus, 2 gagal. Kedua gagal sudah gagal di basis tanpa patch:
- s1608-modules-modals-orphan-guard (modules/shop/modals.js salinan basi)
- delete-manifest-contract-s1780 (alasan sama)
Setelah modules/shop/modals.js dihapus keduanya diharapkan lulus (belum dijalankan ulang dalam kondisi itu).
verify-window-expose: OK.

## Tidak dikerjakan / pertanyaan
Tahap 2-5 belum dikerjakan. Tidak ada pertanyaan tersisa untuk Tahap 1.
