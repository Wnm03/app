# Patch akumulatif S3200-S3207 + S3208 (B1, B2, B3, B4) — build 3213

Baseline: app-main v3199 (app-main_11.zip). Satu ZIP, hanya file yang berbeda dari baseline. Timpa ke root proyek. Sudah ter-build (esbuild --require-minify), docs-sync dan FILE-HASHES-SHA256 sinkron; tidak perlu build ulang.

## B1 — Ringkasan hasil filter (jumlah + total) di daftar Keuangan
- `modules/finance/filter-laporan.js`: fungsi baru `keuFilterSummaryText(list,f,label)` + `_keuFilterActive(f)`; `updatePenanggungSummary()` kini memakai fungsi itu. Tampil bila filter/pencarian APA PUN aktif (tipe, kategori, sub, akun, metode, proyek, sumber dana, penanggung, klasifikasi, servis, cari).
- Format: `N transaksi · Masuk X · Keluar Y · Selisih Z · M transfer (tidak dihitung)`; bagian yang tidak ada tidak ditampilkan; hasil kosong = `0 transaksi cocok dengan filter`.
- Hanya Penanggung aktif -> teks lama S3124 tetap persis (`Dana Titipan: 2 pengeluaran · Total ...`).
- Elemen `#allTxPenanggungSummary` dipakai ulang (tidak ada elemen/ID baru), kartu ringkasan bulan tidak disentuh.
- Angka = baris yang tampil di daftar pada periode terpilih (apa yang dilihat = apa yang dihitung), bukan basis Pribadi/Fisik seperti kartu bulan.

## B2 — Laporan Shop: filter pelanggan / produk / kategori produk
- `index.html`: kartu "Filter Laporan" (3 select + tombol Reset + catatan) di tab Laporan Shop.
- `modules/shop/cobek-order.js` (Laporan): `lapFilter`, `lapView()`, `populateLapFilters()`, `readLapFilters()`, `resetLapFilters()`; `renderTab()` dan grafik `lapGrafikBars` memakai view terfilter. `modules/shop/cobek-io.js`: `resetLaporanShopFilter()`.
- Pelanggan = filter tingkat transaksi (angka persis). Produk/Kategori = tingkat ITEM: Omzet = Σ lineTotal item cocok (tanpa ongkir/diskon); Untung = Σ(lineTotal - cogs); item lama tanpa cogs memakai alokasi proporsional profit transaksi dan dihitung sebagai estimasi (ditampilkan di catatan). Data sumber tidak berubah (view = salinan).
- Tidak ikut difilter: kartu Dana Kelolaan, Business Engine, Pengiriman, Alur Bisnis (dinyatakan di catatan filter). Filter tidak disimpan (reset saat app dimuat ulang). Hanya transaksi ownership SELF (aturan Sesi 194 tetap).
- Bug ditemukan E2E & diperbaiki sebelum rilis: tombol Reset tidak menghapus filter karena renderTab membaca ulang nilai select.

## B3 — Pemilih filter bersama untuk Subkategori
Tidak perlu komponen baru: `modules/shared/select-search.js` (S2799) sudah berlaku untuk SEMUA `<select>`. Diverifikasi di Chromium (backup asli): kfSub berisi 111 opsi, panel cari terbuka, ketik "bensin" -> hanya opsi cocok. Ditambahkan tes pengunci (kfSub/fSub tidak dikecualikan) + E2E. Catatan data: subkategori "bensin" dan "Bensin" muncul sebagai dua opsi (beda huruf besar/kecil); bisa dirapikan lewat Kelola Kategori.

## B4 — Cari Buku Aset (satu-satunya bagian B4 yang dikerjakan)
`index.html` input `#assetSearch`; `modules/asset/aset.js` renderList memfilter nama/jenis/lokasi/catatan (AND dgn filter owner+status, hanya tampilan; opsi filter owner tetap dibangun dari daftar penuh); `onAsetSearchInput()`. aset.js 1568 baris (batas 1600). Kelola kategori sudah selesai di S3207 (K1); Riwayat backup dilewati (keputusan).

## Verifikasi
- Suite penuh (`node scripts/run-full-test.js`): 11.598 tes, 11.596 lulus, 0 gagal, 2 dilewati (baseline patch S3207: 11.576). Tes baru: tests/s3208-b1-ringkasan-filter-keuangan.test.js (7), tests/s3208-b2-laporan-shop-filter.test.js (9), tests/s3208-b3-b4-select-search-aset-cari.test.js (2).
- E2E Chromium backup asli 2026-12-06: `e2e/s3208_b1_b2.py` 19/19 (B1-B4) (jumlah/total dibanding hitungan independen dari JSON), `s3203_filter_ringan.py` 27/27, `s3204_filter_medium.py` 67/67.
- verify-window-expose OK, verify-bundle-freshness OK, release gate LOLOS.

## Rollback
Kembalikan filter-laporan.js, cobek-order.js, cobek-io.js, index.html ke S3207 (atau baseline v3199), `node scripts/build.js --require-minify`, `node scripts/sync-docs.js`, `python3 scripts/refresh-file-hashes.py --write`; hapus 2 tes S3208 + e2e/s3208_b1_b2.py. Tidak ada perubahan data/skema.

## Saran keputusan (B3, B4, dan titik keputusan B1/B2)
Semua disetujui pemilik (7 Des 2026): B2 hitung per item (estimasi utk item lama tanpa cogs), B1 angka = baris tampil, B3 sudah tercakup, B4 hanya cari Aset.
