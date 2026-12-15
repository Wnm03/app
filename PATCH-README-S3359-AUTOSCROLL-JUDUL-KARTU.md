# PATCH S3359–S3361 (kumulatif di atas patch-v3358) — build 3361

Berisi seluruh isi patch-v3358 + empat perubahan:

1. S3359 — Auto-scroll ~25px saat app dibuka: `scrollTabBarIntoView` (modules/shared/modal-navigasi.js) menggulung
   halaman hanya bila tab di atas layar (top<0); selain itu hanya bar tab digeser ke samping.
2. S3359 — Judul kartu Widget tidak lagi terdorong ke tengah (modern-ui-layer.css, murni CSS).
3. S3360 — Form Dana Titipan: petunjuk satu baris saat akun pindah otomatis mengikuti pemilik (aturan S2893);
   elemen #titipanExpenseAccAutoHint di template modal (modules/shared/modals.js), logika di
   modules/finance/titipan-expense-ui.js. Tidak tampil bila akun dipilih manual.

4. S3361 — Tab Widget: kartu Absensi Harian (memuat Insight Target Mingguan) dinaikkan di atas Kebebasan Finansial
   (index.html & app_production.html; DASH_RENDER_ORDER tidak diubah, hanya posisi tampil).

Tes baru: s3361-absensi-dinaikkan-di-widget (3), s3359-autoscroll-awal-dan-judul-kartu (3), s3360-titipan-petunjuk-akun-otomatis (4).
Suite penuh: 11.880 tes, 11.876 lulus, 0 gagal, 4 dilewati. Belum diuji di browser/HP.
Dana Darurat belum dipindah (kartu terpisahnya belum teridentifikasi).

Terapkan: salin semua file ke root proyek (timpa), tidak perlu build ulang.
