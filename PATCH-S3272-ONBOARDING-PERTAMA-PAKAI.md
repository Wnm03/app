# PATCH S3272 (build 3271 → 3277) — momen pertama pakai
1. Dialog kustom z-index 960 (!important) + dipindah ke <body> bila induk tersembunyi → pesan "PIN harus 4 digit" terlihat.
2. scrollTabBarIntoView tidak menggulung halaman bila tab di luar layar vertikal; finishOnboard reset scrollTop & nav-hidden.
3. Auto-backup dilewati untuk profil tanpa data (_hasBackupWorthyData).
4. refreshAfterMutation: id Beranda page-dashboard-hub + hanya .page.active dianggap terlihat.
Tes: tests/s3272-onboarding-pertama-pakai.test.js; S2610 disesuaikan. Suite penuh 11667 tes, 0 gagal.

## Lanjutan S3273 (build 3278)
5. Label bulan tab Uang terisi di kunjungan pertama (renderPageContent: tab default 'ringkasan' kini ikut merender).
6. Checklist "Tambah akun" tidak tercoret hanya karena akun bawaan (Cash/BRI/Gopay/Seabank saldo 0).
7. Onboarding: gaji & kiriman jadi placeholder (bukan isian asli); kosong → pratinjau berupa petunjuk, fallback 65000/500000 tetap.
Tes: tests/s3273-ux-pengguna-baru-lanjutan.test.js; perf-navigation-v1825 disesuaikan.
