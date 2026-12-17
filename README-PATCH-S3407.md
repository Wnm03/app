# Patch S3406 (kumulatif terhadap app-main.zip asli; memuat S3397-S3405)
Build terakhir: s3407-shop-stok-order-3506

## Isi
1. Ringkasan Eksekutif tab BI kosong: id di business-intelligence-presenter.js disamakan dengan HTML (biExecutiveSummaryGrid).
2. Modal detail BI (biDrillDownModal) ditambahkan di index.html; kartu BI kini bisa diklik.
3. Wadah #siapPulangCard ditambahkan; kartu "Siap Pulang" tampil bila ada order belum diserahkan.
4. Tes baru: tests/s3406-shop-bi-kontrak-id.test.js, e2e/s3406-shop-bi-klik.js, e2e/s3405-hub-chip-tombol.js (ditulis ulang).

## S3407 (build s3407-shop-stok-order-3506)
- Toko beli setelah order (min. 5 produk, kurang dari 25% punya stok): produk stok 0 tidak lagi dianggap menipis atau perlu restock.
- Tag <b> mentah di Insight Shop tab BI diperbaiki.
- npm test setelah S3407: 0 gagal.

## Teruji
npm test 11.975 lulus / 0 gagal / 4 dilewati. Tiga skrip verifikasi build OK. Browser (Chromium 390px): kedua e2e OK, data kosong dan backup 14 Des. Belum diuji di HP asli.

## Belum diubah
Istilah "trip", kartu Preorder kosong, tombol edit pekerja Tukang (tkAddWorkerBtn/tkCancelEditWorkerBtn), kotak whPokokProrataLamaBox.

## Pasang / batal
Ekstrak, timpa, unggah semua isinya. Batal: pasang kembali patch S3405.
