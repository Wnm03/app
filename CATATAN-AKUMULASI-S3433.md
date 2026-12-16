# AKUMULASI v3433 — baseline app-main (8) (v3426) + kw-ui-fix-s3378_1 + kw-ui-fix-s3379

Satu zip kumulatif: timpa dengan isi ZIP di atas app-main (8). Build sudah dijalankan (v3433, di atas 3430/3432 milik kedua patch), jangan build ulang.

## Cara menggabung
1. Baseline 8 sudah memuat versi awal S3378; `kw-ui-fix-s3378_1` adalah revisi lebih baru (lazy-load Ride keluar dari GROUP_B, tile statistik BBM, docs audit/triase). `kw-ui-fix-s3379` dibangun di atas baseline 8 (tanpa revisi itu).
2. Berkas sumber digabung merge 3-arah (base=baseline 8, penanda versi dinormalkan): 10 berkas dua-arah (index.html, modern-ui-layer.css, modals.js, modules-calc.js, modules-render.js, features-helpers-global-security.js, chat-action-handlers.js, fuel-card.js, tests/fuel-export.test.js, CATATAN-S3377.md), 55 berkas dari satu patch. KONFLIK: 0. Perubahan nyata kedua patch tidak beririsan; yang beririsan hanya penanda versi dan berkas turunan build.
3. Berkas turunan (bundle A/B, app_production.html, sw.js, FILE-HASHES, docs/COVERAGE-PER-MODULE.md, docs/FILE-MAP.md) tidak digabung, melainkan diregenerasi lewat `node scripts/build.js --require-minify 3433`. Versi diberi eksplisit 3433 agar tidak mundur dari 3430/3432 (cache SW).
4. `node scripts/sync-docs.js` dijalankan (18 aset docs), lalu `refresh-file-hashes.py --write`.

## Verifikasi
- Tes penuh: 11924 tes / 11920 lulus / 0 gagal / 4 skip.
- Gate: verify-bundle-freshness, sot (runtimeSources=408), architecture, persistence, window-expose, docs-sync (18 berkas), hash (20 ok) semuanya lolos; audit-lazy-boundaries 124/124; performance-budget lulus (bundle A 82,5%, B 59,9%).
- Browser Chromium 390px dengan backup W 14 Des: 6 e2e tukang/laporan hijau (s3354-*, s3355-*, s3358-*, total 82 cek); smoke 5 tab Mobil (Insight AI, BBM, Servis, Pajak, Jalan): tanpa overflow, tanpa markup bocor, tanpa error JS; loader Ride termuat saat tab Jalan dibuka.
- Tinggi tab dengan backup asli (S3379 mengukur data sintetis): BBM 2033 px, Servis 3420 px.

## Belum diuji
- HP asli / Safari iOS (offline S3368, lazy-load Ride, tampilan Servis/BBM baru). Usulan 12 di USULAN-BELUM-DIKERJAKAN-S3378.md tetap berlaku.
- Riwayat catatan: CATATAN-S3374..S3379.md.
