# PATCH-README-S18-T3 — Tahap 3 (hasil save() diabaikan lalu melapor sukses)

Dasar: `app-main (25).zip` + patch T1 + patch T2 (urut).

## Temuan selesai (4)
S18-OCR-03, S18-BACKUP-01, S18-OCR-09, S18-SHOP-03.

## File source diubah (3)
- modules/shared/scan-ocr.js — BillMultiScan.importSelected() (OCR-03: preflight stale, snapshot D.bills, periksa hasil writer & save()===false, rollback lewat CanonicalWriter.replace, modal tetap terbuka, toast gagal; loop dibungkus try/catch); applyQuickScan() (OCR-09: simpan nilai lama, save()===false -> kembalikan a.nilai, modal tidak ditutup, toast gagal)
- modules/shared/backup-restore.js — importCarData() (BACKUP-01: preflight stale; save()===false melempar error sehingga catch memulihkan _v26ImportSnapshot termasuk state turunan BBM/odometer dan menampilkan pesan gagal, bukan hasil sukses)
- modules/shop/business-flow-presenter-inventory.js — receivePurchaseOrderBatch() mengumpulkan hasil per PO (ok:false + failed[] + successCount/failCount, tanpa rollback lintas PO); receivePurchaseOrderBatchFromUI() menampilkan "N berhasil, M gagal"

## Test baru (4)
tests/s18-ocr-03, s18-backup-01, s18-ocr-09, s18-shop-03 (.test.js).
Sebelum perbaikan (diuji di basis tanpa patch): semua 4 file gagal (3/4, 3/5, 1/2, 3/3 kasus gagal). Sesudah: semua lulus (4, 5, 2, 3 kasus).

## Hasil build
`node scripts/build.js` dijalankan; versi di pohon kerja 2937 (sw.js kw-cache-v2937). Ikut berubah: app-bundle-a/b.min.js, index.html, app_production.html, sw.js, 5 file stempel versi, docs/FILE-MAP.md, docs/COVERAGE-PER-MODULE.md, FILE-HASHES-SHA256.txt (refresh-file-hashes.py --write). Gerbang kesegaran bundle lulus di full suite.

## Tidak ada di ZIP (sengaja)
- Penghapusan modules/shop/modals.js (DELETE-FILES.txt; ZIP tidak bisa membawa penghapusan). Hapus manual atau jalankan build.
- Folder backups/.

## Hasil full suite (dasar + T1 + T2 + T3, shop/modals.js masih ada)
10403 test: 10401 lulus, 2 gagal — sama seperti T1/T2 dan sudah gagal di basis (s1608-modules-modals-orphan-guard, delete-manifest-contract-s1780). verify-window-expose: OK.

## Catatan
Perubahan T3 di pohon kerja ditemukan sudah ada saat sesi ini dimulai (dibuat pada langkah sebelumnya yang tidak tercatat di percakapan). Semuanya ditinjau ulang, dan dibuktikan ulang dengan test sebelum/sesudah serta full suite sebelum dikemas.
Default yang dipakai: SHOP-03 tanpa rollback lintas PO.

## Tidak dikerjakan / pertanyaan
Tahap 4-5 belum dikerjakan. Tidak ada pertanyaan tersisa untuk Tahap 3.
