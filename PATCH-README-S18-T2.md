# PATCH-README-S18-T2 — Tahap 2 (validasi dan guard kecil)

Dasar: `app-main (25).zip` + patch T1 (`PATCH-S18-T1-perbaikan-ringan.zip`).

## Temuan selesai (6 grup; 7 ID + 2 observation)
S18-BACKUP-02 (+ Observation #5, #7), S18-BACKUP-03, S18-OCR-04, S18-SHOP-04, S18-SHOP-06, S18-SHOP-08.

## File source diubah (7)
- modules/shared/backup-health-api.js — daysSinceLastBackup(): NaN/negatif -> null ('never')
- modules/shared/backup-restore.js — checkBackup(): tanggal tak valid = never + guard null #backupBadge/#lastBackup; runBackup(): guard "Pilih minimal 1 modul" di awal
- modules/shared/backup-history-presenter.js — _row(): timestamp tak valid tampil "-"
- modules/shared/scan-ocr-b.js — UniversalScan.importSelected(): lewati nominal null/tak finite, jumlah dilewati di pesan
- modules/shop/shop-sot-governance.js — adjustStock(): duplicate tanpa record/audit baru; before/delta/after dari delta aktual; approveOpname tidak menyisipkan null
- modules/shop/business-intelligence-presenter.js — healthScore(): ok:false tanpa bagian berbasis transaksi

## Test baru (5)
tests/s18-backup-02, s18-backup-03, s18-ocr-04, s18-shop-04-06, s18-shop-08 (.test.js).
Sebelum perbaikan: semua 5 file gagal (minimal 1 kasus tiap file; kasus kontrol lulus). Sesudah: semua lulus.

## Hasil build (node scripts/build.js --require-minify dijalankan, exit 0)
Versi 2934 -> 2935. Ikut berubah: app-bundle-a/b.min.js, index.html, app_production.html, sw.js, 5 file stempel versi, docs/FILE-MAP.md, docs/COVERAGE-PER-MODULE.md.
Tambahan T2: FILE-HASHES-SHA256.txt diperbarui dengan `python3 scripts/refresh-file-hashes.py --write` (backup-restore.js ada di manifest; tanpa ini test S256AU gagal).

## Tidak ada di ZIP (sengaja)
- Penghapusan modules/shop/modals.js (DELETE-FILES.txt dijalankan build; ZIP tidak bisa membawa penghapusan). Hapus manual atau jalankan build.
- Folder backups/ buatan build.

## Hasil full suite (dasar + T1 + T2, shop/modals.js masih ada)
10389 test: 10387 lulus, 2 gagal — keduanya sama dengan T1 dan sudah gagal di basis (s1608-modules-modals-orphan-guard, delete-manifest-contract-s1780), penyebab shop/modals.js belum dihapus.
verify-window-expose: OK.

## Tidak dikerjakan / pertanyaan
Tahap 3-5 belum dikerjakan. Tidak ada pertanyaan tersisa untuk Tahap 2.
Catatan keputusan: SHOP-04 mengembalikan record adjustment lama (bila ada) pada retry duplicate; SHOP-06 tidak menolak delta negatif (sesuai default).
