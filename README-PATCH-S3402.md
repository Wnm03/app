# Patch S3402 (kumulatif terhadap app-main.zip asli; sudah memuat S3397, S3399, S3400, S3401)
Pembersihan UI: alat pengembang di Pengaturan > Diagnostik disembunyikan kecuali mode pengembang.

## Isi
1. 4 kartu (Debug Console, Tes Otomatis, Tes Navigasi, Tes Buka/Tutup Modal) bertanda `data-dev-tool="1"`; `renderSettings()` menyembunyikannya bila `isDevMode()` salah.
2. Ketuk "Versi build" (Tentang Aplikasi) 7x (jeda <=2 dtk) untuk menyalakan/mematikan mode pengembang (`kw_dev`). Dev karena ?dev=1/file://localhost tidak bisa dimatikan dari sini.
3. Registry hub: `stg-debug`, `stg-selftest` -> `devOnly:true`; pencarian hub menyaringnya di mode biasa. Jumlah entri tetap 64.
4. Tidak berubah: Log Error, Cek Kesehatan Data, Ukuran File, Dashboard Hub, Tentang Aplikasi, skema data, backup, CSP, menu bawah.

## Teruji
10 tes baru; npm test 11.966 lulus / 0 gagal / 4 dilewati. verify-bundle-freshness & verify-window-expose OK; refresh-file-hashes --check OK; docs disinkronkan. Chromium nyata (390x844, host non-localhost): perilaku sesuai di atas, 0 error konsol. Belum diuji: HP asli. Lint dan release gate penuh tidak dijalankan (sandbox tanpa jaringan).

## Pasang / batal
Ekstrak, timpa, unggah semua isinya. Batal: pasang kembali patch S3401.
