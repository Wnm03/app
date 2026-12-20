# S3445c — Stabilisasi Rilis 1 (build 3568)
Akumulatif: S3435 … S3440 + S3443–S3444 + S3446 + S3445b + S3441 + S3445c, di atas `app-main` (3557). ZIP hanya berisi file yang berbeda dari `app-main` (3557).

## Temuan & perbaikan
1. **Gerbang rilis GAGAL pada patch 3565** (`docs-sync`): ZIP S3441/S3445b tidak membawa 4 salinan `docs/` (index.html, app_production.html, sw.js, modules/shared/smoke-test.js). Disinkronkan → `verify-release-ready` LOLOS.
2. **BUG alat BBM** (hanya terlihat dengan data asli): `fuelEfficiency().dataQuality` berbentuk objek `{status, flags, …}`; alat memperlakukannya sebagai string → `kualitasData: "[object Object]"` di `get_vehicles_overview` dan `get_fuel_log`. Kini `kualitasData` = status (`warning`) + `penandaKualitas` (mis. `segment-outlier`). Tes S3441 lama lolos karena mock-nya string; mock diganti ke bentuk asli, +1 tes (gagal di kode 3565, lulus sekarang).
3. **E2E S3445b flaky** (skenario C gagal ±1 dari 3 run): seed menulis storage kosong sebelum blokir simpan dipasang, tulisan mirror IndexedDB halaman hidup menimpa seed, app sah boot dari mirror penuh. Bukan bug app (tidak ada data hilang). Blokir kini dipasang dulu + jeda. 6/6 run = 15/15.
4. `FILE-HASHES-SHA256.txt` diregenerasi lewat `scripts/refresh-file-hashes.py --write` (tes S256AU gagal 1 setelah build 3566 sebelum ini).

## Dijalankan (build 3566)
- Suite penuh: 12.280 tes, 0 gagal, 4 skip lama (chunk 03 diulang setelah FILE-HASHES).
- `verify-release-ready`: LOLOS; `verify-docs-sync`: PASS; `verify-bundle-freshness`: segar; eslint file berubah: 0 error (1 warning lama).
- E2E Chromium, backup 19 Des (1.328 transaksi): `s3445b-recovery-browser` 15/15 (6 run); BARU `s3441-alat-baca-gelombang2-browser` 17/17 (2 run) — read-only, tanpa "[object Object]", ukuran ≤ 6000, angka alat = SOT = layar Catatan Kendaraan (km/L 56,3; KM 24.011; 95 servis; total biaya servis Rp3.954.716).

## Item terbuka yang sudah ditutup
- Kendaraan FAMILY: keputusan pemilik = tetap tidak dibaca AI (hanya SELF). Tidak ada perubahan kode.
- `get_service_history`: `biaya: 0` pada 46 dari 95 log Vario 125 = suku cadang dari stok/tanpa nota. Ditambah `jumlahTanpaBiaya` + `catatanBiaya` ("bukan berarti gratis"). Tes unit baru; e2e mencocokkan jumlah dengan SOT.
- `get_renovation_projects`: dicocokkan ke layar Renovasi (daftar dirender `Renov.render()`): nama, total item, terbayar sama (Renov Rp506.415; wallpanel Rp4.636.900). Dana tertahan (0) tidak tampil di daftar itu, hanya dicocokkan ke SOT.

## Rekomendasi tambahan (dikerjakan)
- `get_service_history` + argumen `bulan` (YYYY-MM): jumlah/total/tanpa-biaya mengikuti bulan; format salah = error. Data asli bulan ini: 2 servis, total Rp0 (cocok SOT).
- `get_fuel_log`: `bulanBerjalan` (bulan parsial, ikut `totalBiayaPeriode`); `catatanKualitas` bila km/L `warning` (juga di overview).
- Peringatan eslint lama di `e2e/s3445b-recovery-browser.js` dibereskan.

## Masih belum terverifikasi
- HP/Safari nyata dan API penyedia AI asli (jaringan dimock); pilihan alat oleh model tiap provider.

## Rollback
Matikan `aiExtraTools` (alat kembali 10) atau terapkan ulang patch build 3565.
