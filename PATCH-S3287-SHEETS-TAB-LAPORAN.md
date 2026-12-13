# S3287 — Tab "Laporan" bergrafik di Google Sheets
Setiap sinkron Sheets menulis ulang tab "Laporan" (posisi kedua): ringkasan, 7 grafik, lalu tabel rinci.
Angka = Laporan HTML (S3286). Tab Ringkasan lama tidak berubah. Tab Laporan tidak ikut "Tarik dari Sheets".
Catatan privasi: tab ini memuat saldo akun, utang/piutang, aset, dan investasi — yang sebelumnya tidak ada di Sheets.
File baru: sheets-laporan.js, tests/s3287-sheets-tab-laporan.test.js.
File diubah: sheets-sync.js, sw.js, feature-lazy-loader.js, bundle & hash.
Belum diuji ke API Google asli (diuji dengan API tiruan).
