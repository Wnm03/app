# PATCH-README-S18-T5 — Tahap 5 (keputusan pemilik) — bagian 1: S18-OCR-08

Dasar: `app-main (25).zip` + patch T1 + T2 + T3 + T4 + T4b (urut).

## Keputusan pemilik yang dijawab
- S18-OCR-08: "Kerjakan sesuai default" (simpan tanda di item, default tidak dicentang untuk "+", tanda tampil di pratinjau, impor hanya bila dicentang manual).

## Temuan selesai (1)
S18-OCR-08.

## File source diubah (1)
- modules/shared/scan-ocr.js — parseBillMultiItems(): item mendapat field tambahan `sign` ('+'/'-'); kredit "+" default checked:false (aturan default-unchecked lama untuk PAYMENT/PEMBAYARAN/E-STATEMENT tetap); BillMultiScan.render(): tampilkan tanda (+/−) dan keterangan "kredit — tidak dicentang otomatis". importSelected() tidak diubah (sudah hanya memproses item tercentang).

## Test baru (1)
tests/s18-ocr-08.test.js (4 kasus). Sebelum perbaikan (basis tanpa patch): 3 gagal, 1 lulus (kontrol); sesudah: 4 lulus.

## Hasil build
node scripts/build.js dijalankan, versi 2940. Ikut berubah: bundle a/b, index.html, app_production.html, sw.js, 5 file stempel versi, docs/FILE-MAP.md, docs/COVERAGE-PER-MODULE.md, FILE-HASHES-SHA256.txt (refresh-file-hashes.py --write).

## Tidak ada di ZIP (sengaja)
- Penghapusan modules/shop/modals.js (DELETE-FILES.txt); hapus manual atau jalankan build.
- Folder backups/.

## Hasil full suite (dasar + T1..T4b + T5 bagian 1, shop/modals.js masih ada)
10423 test: 10421 lulus, 2 gagal — sama seperti sebelumnya dan sudah gagal di basis (s1608-modules-modals-orphan-guard, delete-manifest-contract-s1780). verify-window-expose: OK.

## Tertunda (belum dijawab pemilik)
S18-LOG-01, S18-LOG-02, S18-LOG-03, S18-LOG-04, S18-SHOP-09, S18-DB-02, Observation #4, #3, #2, #6, S18-SHOP-01 (default: tidak diubah).
