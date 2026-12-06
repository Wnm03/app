# S3198 — Unduh paralel modul Shop + warm cache SW — build 3199, KUMULATIF atas S3197

Basis: app-main_10 (build 3195). Patch KUMULATIF-DELTA: seluruh file yang berbeda dari 3195, sudah termasuk S3196 (API key/Google/SW)
dan S3197 (lazy-load Shop). Cukup timpa ke repo. Tidak ada file yang dihapus (lihat DELETED-FILES.txt).
Versi akhir 3199 (bukan 3198): build dijalankan dua kali (3198 untuk loader, 3199 setelah menambah handler SW), bump otomatis +1.
Bundle, index.html, app_production.html, sw.js (kw-cache-v3199), 5 file konstanta versi, docs/FILE-MAP.md, docs/COVERAGE-PER-MODULE.md,
FILE-HASHES-SHA256.txt dihasilkan oleh `node scripts/build.js --require-minify` + `python3 scripts/refresh-file-hashes.py --write` yang benar-benar dijalankan.

## Perubahan
1. `modules/shared/feature-lazy-loader.js` — `_shopPreloadScripts()`: sebelum eksekusi, 22 URL Shop dipasang sebagai `<link rel=preload as=script>`
   (hanya mengunduh, tidak mengeksekusi; tanpa eval/import()/fetch; tunduk CSP `script-src 'self'`). Eksekusi TETAP berurutan lewat
   `_loadScriptOnce` sesuai `SHOP_FEATURE_SCRIPTS` (urutan tidak diubah). URL preload identik dengan URL skrip (`src` + `?v=`) sehingga
   tidak diunduh dua kali. Tag dibuang saat onload/onerror. Tanpa dukungan preload / DOM bermasalah = jalur berurutan lama.
2. `sw.js` + loader — **warm cache** (temuan uji browser): muat Shop yang terjadi SEBELUM service worker mengontrol halaman (kunjungan
   pertama / sesudah hapus data situs) tidak lewat fetch handler SW, jadi 22 file tidak masuk cache dan Shop gagal saat offline
   (terukur: 0 file ter-cache setelah idle-load kunjungan pertama). Kini setelah Shop termuat halaman mengirim `KW_WARM_SHOP` (22 URL absolut
   ber-`?v=`) ke SW; bila belum dikontrol, menunggu `controllerchange` sekali. SW hanya menerima URL same-origin `/modules/shop/*.js` dengan
   `?v=` PERSIS build aktif (maks 40), melewati yang sudah ada di cache, dan tidak menyimpan respons gagal.
3. Keputusan: file Shop **tidak** dimasukkan ke `PRECACHE_URLS` (387 KB raw terunduh di setiap instal/update untuk semua pengguna, dan entri
   precache tanpa `?v=` tidak kena jalur cache-first). Dikunci oleh tes (PRECACHE_URLS tanpa `modules/shop/`).
4. Tes S3197 yang meng-hardcode `3197` kini membaca versi dari sw.js dan memeriksa index.html = sw.js = sufiks lazy (kontrak sama, tidak dilemahkan).
5. Hint "API key tanpa PIN" (S3196): diperiksa, **tidak ada perubahan kode** (lihat bawah).

## Hasil ukur (Chromium headless, data backup 2026-12-06, tanpa SW, 3 kali per profil, selisih antar-kali < 50 ms)
| Profil jaringan | Sebelum (3197) | Sesudah | Catatan |
|---|---|---|---|
| RTT 400 ms, 50 KB/s | 16,3 dtk | 8,4 dtk | mentok bandwidth: 387 KB / 50 KB/s ≈ 7,7 dtk |
| RTT 400 ms, 400 KB/s | 9,9 dtk | 2,2 dtk | dominan RTT, paling terbantu |
Kedua kondisi: 22 request, 0 unduhan ganda, urutan eksekusi (onload) identik dengan SHOP_FEATURE_SCRIPTS.
Server uji: `python3 -m http.server` (tanpa gzip, HTTP/1.0). Di GitHub Pages (gzip + HTTP/2) angka mutlak akan lebih kecil; arah
perbaikannya sama tetapi belum diukur di sana.
Batas yang diketahui: throttling CDP hanya berlaku untuk request halaman, bukan request yang dikerjakan SW, jadi pengukuran waktu dilakukan tanpa SW.

## Tes
- Baru: `tests/s3198-shop-parallel-preload.test.js` (15 tes). Kontrol negatif: dijalankan terhadap kode 3197 → 8 GAGAL (preload, URL identik, tag dibuang,
  jalur loader, handler SW message, warm lewati/gagal/batas, kirim ke SW, tunggu controllerchange); 7 lulus karena memang penjaga regresi
  (eksekusi tidak tumpang tindih, fallback tanpa preload, DOM melempar, tolak URL buruk, offline tidak melempar, PRECACHE tanpa Shop, CSP).
- `node --test tests/*.test.js` = 11545 tes, 11543 lulus, 0 gagal, 2 skip. eslint: 0 error (1982 warning; jumlah warning tidak dibandingkan dengan basis).
- Gerbang PASS: audit-lazy-boundaries 99/99, audit-startup-load-order, verify-bundle-freshness, verify-window-expose, verify-version-integrity,
  verify-no-inline-handlers, verify-pwa-recovery, pwa-recovery-integrity-gate (kw-cache-v3199). `features-helpers-global-security.js` tetap 1749 baris (tidak disentuh).
- Browser (Playwright + Chromium, emulasi Pixel 5, CPU 4x, CSP asli tanpa bypass, data backup, SW aktif): 28 asersi lulus, 0 error konsol, 0 pelanggaran CSP:
  boot dengan data (Shop tidak termuat, 0 request shop); buka Shop pertama kali (22 file masing-masing diunduh sekali dari server walau SW aktif; masuk cache SW);
  jaringan buruk tanpa SW (toast "Memuat modul Shop…" lalu termuat); `editTx` dua kali beruntun & `delTx` segera setelah buka app saat Shop belum termuat
  (memuat dulu, modal/konfirmasi muncul, hapus berhasil); mode pesawat: (a) Shop pernah dibuka lalu reload offline → jalan, (b) kunjungan pertama dengan
  idle-load → cache terisi lewat warm → offline jalan (SEBELUM patch ini: gagal), (c) Shop belum pernah dimuat lalu offline → gagal rapi dengan toast, online lagi → berhasil.
- Hint API key tanpa PIN: 12 pemeriksaan browser lulus (simpan polos tanpa PIN, tidak masuk kw_v4 maupun `buildBackupPayload()`, dimuat lagi saat boot,
  teks hint Gemini & Claude akurat, PIN aktif → terenkripsi & salinan polos dibuang, nonaktifkan PIN → kembali polos + dialog menyebutnya, kosongkan key → salinan hilang).

## BELUM diuji / batasan (jujur)
- HP fisik (iOS Safari / Android Chrome nyata) belum diuji; yang ada hanya emulasi Chromium. Perilaku preload `as=script` + service worker di Safari belum terverifikasi.
- Angka waktu hanya dari localhost tanpa gzip/HTTP/2; belum diukur di GitHub Pages. Waktu muat via SW tidak terukur (throttling CDP tidak menjangkau SW).
- Warm cache SW diuji di Chromium; alur `controllerchange` pada instal pertama diuji (S4b), tetapi tidak pada browser lain.
- Restore backup/Sheets mempertahankan key AI (S3196, baris backup-restore.js:775) hanya dibaca, tidak dijalankan ulang di sesi ini.
- Pengaruh ke Google Drive/Sheets sync tidak diuji.
- Bila PIN aktif dan terkunci, perilaku key tidak diuji ulang (alur terenkripsi hanya disimulasikan lewat `_sessionRawPin`, bukan lewat layar PIN nyata).
