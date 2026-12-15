# PATCH S3368 — offline lengkap (build 3368, kumulatif 3354–3368)

Basis: app-main (6). Patch ini MENGGANTIKAN patch-v3367 (semua file 3354–3367 + perubahan S3368).
Lanjutan AUDIT-PWA-SUPER-S3367.md (butir P1 #7–#11).

## Perubahan
- `offline.html` (baru): halaman cadangan Indonesia, tanpa JS/sumber luar, tombol "Coba lagi"; masuk precache. Dipakai hanya bila navigasi gagal total dan shell tidak ada di cache.
- `sw.js`:
  - Navigation Preload dinyalakan di `activate`; `event.preloadResponse` dipakai di jalur navigasi (tanpa fetch ganda).
  - Cache runtime `kw-runtime-v1` (cache-first, lintas build, prefiks beda dari `kw-cache-`): jsPDF 2.5.1, html2canvas 1.4.1, XLSX 0.18.5, ZXing 0.21.3, pdf.js 3.11.174, Tesseract 5.1.1 (+core 5.x) dan data bahasa `tessdata.projectnaptha.com/4.0.0`. Hanya URL pin persis (tanpa `..`, tanpa query). Maks 24 entri (FIFO), 24 MB per entri, hanya respons ok bertipe cors/basic.
  - Pesan `KW_WARM` {urls, cdn}: warm semua grup lazy (JS same-origin di root/modules, query kosong atau `?v=angka`) dan CDN. `KW_WARM_SHOP` lama tetap.
- `modules/shared/feature-lazy-loader.js` (BARU di patch ini): `offlineWarmUrls()`, `offlineWarmNow()`, `scheduleOfflineWarm()` (6 dtk setelah boot, saat idle; dilewati bila offline/Hemat Data/2G; dicoba sekali lagi saat `online`; tanpa SW tidak melakukan apa pun).
- `modules/shared/features-helpers-global-security.js`: satu panggilan `scheduleOfflineWarm()` di baris yang sudah ada (batas guard 1750 baris).
- Hasil build 3368: bundle A/B, index.html, app_production.html, 5 file konstanta versi, docs/FILE-MAP.md, docs/COVERAGE-PER-MODULE.md, FILE-HASHES-SHA256.txt.

## Tidak dikerjakan / catatan jujur
- jsPDF TIDAK di-self-host (sandbox tanpa jaringan; berkas asli harus cocok dengan SRI di boot-early.js). Gantinya: URL CDN pin di-warm ke cache runtime.
- XLSX, ZXing, pdf.js, Tesseract hanya tersimpan setelah dipakai online sekali. GSI tetap butuh online.
- Daftar izin Tesseract disusun dari perilaku bawaan tesseract.js; belum diuji dengan URL asli.
- `docs/sw.js` dan `docs/index.html` adalah salinan lama (v3358), tidak disentuh.
- Jangan menjalankan `build.js` dua kali: tiap run menaikkan versi dan downgrade ditolak.

## Tes
- Baru: `tests/s3368-offline-lengkap.test.js` (23 tes; sw.js dijalankan di VM). E2E opt-in: `e2e/s3368-offline-lengkap.js` (Chromium, SW sungguhan, CDN palsu via HTTPS lokal).
- Full suite: 11.924 tes, 11.920 lulus, 0 gagal, 4 dilewati. `audit:pwa`, `verify-bundle`, `audit-version-reuse --baseline` (3367→3368), hash check lulus. E2E S3368, S3089, S2896, S3367 lulus.
- Belum diuji di HP asli / Safari iOS.

## Uji manual di HP
1. Buka online, tunggu ±30 dtk (warm). 2. Cek Cache Storage: `kw-cache-v3368` dan `kw-runtime-v1`. 3. OCR struk sekali online. 4. Mode pesawat: buka app, ekspor PDF, buka Katalog Kendaraan, Data Health, Laporan, Shop, lalu OCR lagi.
