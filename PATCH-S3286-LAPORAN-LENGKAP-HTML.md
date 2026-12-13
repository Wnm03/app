# S3286 — Laporan lengkap (satu file HTML bergrafik)
Tombol: Uang → Lainnya → Laporan → Ringkasan → "Unduh Laporan Lengkap (HTML)".
Isi: ringkasan, arus kas, kategori, saldo akun, kekayaan bersih, utang/piutang/tagihan, aset & investasi, kendaraan, penjualan usaha, renovasi.
Sumber: data aplikasi saat tombol ditekan (sama dengan isi backup); angka total memakai rumus aplikasi. Hanya baca. Tanpa jaringan.
File baru: laporan-lengkap.js, tests/s3286-laporan-lengkap.test.js.
File diubah: index.html, app_production.html, sw.js (precache), feature-lazy-loader.js, features-helpers-global-security.js, bundle & hash.
Pasang: timpa folder app-main dengan isi ZIP, lalu `node scripts/verify-release-ready.js`.
