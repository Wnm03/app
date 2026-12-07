# Patch akumulatif S3200 + S3201 + S3203 + S3204 + audit S3206-S3207 (build 3207)

Baseline: app-main v3199 (app-main_11.zip). Satu ZIP, hanya file yang berbeda dari baseline. Timpa ke root proyek.

## Isi
- S3203 R1-R8 (filter ringan) dan S3204 S1-S10 (filter menengah), lihat PLAN-B1-B4-S3204.md untuk rencana B1-B4 (belum dikodekan).
- Perbaikan baru sesi ini: kolom cari Pelanggan dan Produsen (S10) tidak berfungsi di browser karena atribut
  `data-oninput="onShopDirectorySearchInput('customer')"` bukan format dispatcher. Diganti
  `data-oninput="onShopDirectorySearchInput" data-oninput-args='["customer"]'` (dan produsen). Tes regresi ditambahkan.
- Build 3205 dijalankan dengan `--require-minify` (esbuild); bundle, HTML, sw.js, FILE-MAP, COVERAGE, FILE-HASHES-SHA256 sinkron dengan source.
- Anomali data (tidak diubah): log servis 1782820344619 kategori body-kontrol tetapi komponen saklar-sistem-penerangan (kelistrikan).

## Audit mandiri S3206 (backup asli)
- Diperbaiki: (A1) Riwayat BBM dan (A2) Riwayat Servis menampilkan "Belum ada catatan" saat pencarian/filter tanpa hasil padahal data ada; kini "Tidak ada catatan ... yang cocok". (A3) filter pemilik Akun tanpa hasil menampilkan grid kosong tanpa pesan; kini ada pesan.
- (K1, S3207) Kelola Kategori mendapat kolom cari kategori/subkategori (46 kategori, 134 subkategori di backup); subkategori yang cocok tampil terbuka.
- Koreksi: Etalase Shop dan Investasi sudah punya kolom cari (dirender dinamis), tidak ditambah.
- Dilaporkan, tidak diubah: 60 dari 76 log BBM tidak punya field jenis (masuk "unknown"), jenis dapat diturunkan dari teks SPBU/catatan seperti "BBM Pertalite" bila ingin; opsi pemilik di Piutang selalu 0 hasil karena Piutang tidak punya tautan pemilik; Anggaran dan Renovasi belum punya pencarian (data kecil: 8 dan 2 baris).

## Verifikasi
- Suite penuh (`node scripts/run-full-test.js`): 11.576 tes, 11.574 lulus, 0 gagal, 2 dilewati.
- E2E Chromium dengan backup asli 2026-12-06: `e2e/s3203_filter_ringan.py` 28/28, `e2e/s3204_filter_medium.py` 56/56
  (jalankan: `BACKUP=/path/backup.json python3 e2e/s3204_filter_medium.py`).
- verify-window-expose OK, verify-bundle-freshness OK, service-sot-integrity-gate PASS.
- Release gate: LOLOS penuh (docs-sync dijalankan lewat scripts/sync-docs.js, 17 aset docs disalin).

## Rollback
Kembalikan file yang berubah ke baseline v3199 (atau ke patch S3203 jika ingin sebelum S3204), lalu cek versi/cache (`kw-cache-v3205` -> versi sebelumnya).
