# PATCH S3367 — manifest PWA lebih lengkap + kartu "Pasang Aplikasi" (build 3367, kumulatif 3354–3367)

Basis: app-main (6). Patch ini MENGGANTIKAN patch-v3366 (berisi semua file 3354–3366 + perubahan S3367).
Lanjutan AUDIT-PWA-SUPER-S3367.md (butir P1 #2–#4).

## Perubahan
- `manifest.json`: tambah `display_override` (`standalone`, `minimal-ui`) dan `launch_handler.client_mode = navigate-existing`
  (shortcut/ikon membuka jendela yang sudah ada, bukan ganda); ikon 3 shortcut diganti PNG 192 (SVG sering diabaikan launcher Android).
  `id`/`start_url` TIDAK diubah (tes S3226: identitas instal tetap).
- `modules/shared/pwa-ux-performance.js`: blok baru "Pasang Aplikasi" (`window.PwaInstall`): menangkap `beforeinstallprompt`,
  notice "Pasang Keluarga W di layar utama?" (paling banyak sekali per 30 hari; tombol Nanti menunda, tanpa pengingat berulang),
  `appinstalled` membersihkan, deteksi standalone, panduan manual iOS Safari. Hanya menulis `localStorage['kw_pwa_install_dismissed']` (timestamp).
  Blok diletakkan SEBELUM blok S3232 supaya tes S3232 (yang memotong sampai akhir file) tidak ikut menjalankannya.
- `index.html` (+ `app_production.html`, `docs/*` hasil build): kartu `#cardStgPasangApp` di Pengaturan (di atas Kapasitas Penyimpanan HP): teks status + tombol `PwaInstall.pasang`.

## KOREKSI terhadap audit
- **Ikon maskable DIBATALKAN.** Audit menyarankannya, tetapi S3288 (permintaan Anda) membuat ikon beranda transparan dan tes S3226 melarang `purpose: maskable`.
  Chrome Android memilih ikon maskable bila ada, sehingga akan menimpa pilihan ikon transparan. Tidak ada file ikon baru.
- `theme-color` ganda terang/gelap TIDAK ditambahkan: `a11y-enhancer.js` sudah menyinkronkan satu meta `theme-color` dengan latar tema aktif.
- `start_url` dengan `?source=pwa` tidak dipakai (id harus = start_url).
- `screenshots` ditunda: perlu tangkapan layar tanpa data nyata (backup tidak boleh masuk repo).

## Tes & verifikasi
- Baru: `tests/s3367-pwa-manifest-pasang-aplikasi.test.js` (manifest, kartu, perilaku PwaInstall: siap/ditunda/terpasang/iOS/appinstalled).
  E2E opt-in: `e2e/s3367-pasang-aplikasi-browser.js` (Chromium: kartu ada, event `beforeinstallprompt` memunculkan notice, tombol Pasang memanggil prompt, 0 error konsol).
- Full suite: 11.901 test, 11.897 lulus, 0 gagal, 4 dilewati. Build 3367, `refresh-file-hashes.py --check` lulus.
- Belum diuji di HP asli: prompt instal Android dan panduan iOS perlu dicek manual (sandbox hanya mensimulasikan event).
