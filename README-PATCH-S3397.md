# Patch S3397 — kumulatif terhadap app-main.zip asli (build 3483)
Pasang: ekstrak di atas folder app-main (timpa), upload semuanya termasuk app.css, sw.js, modules/. Batal: kembalikan folder lama lalu npm run build.

Isi: S3395 (app.css, tema tile) + S3396 (muteEmoji ringan, precache ber-?v) + S3397 (Fase 4 langkah 1: Audit Keuangan 30 Menit dimuat saat dibutuhkan).

Teruji S3397: npm test 11945 lulus/0 gagal/4 dilewati; lint 0 galat; lazy-boundaries, architecture, performance-budget, release:ui-gate lulus.
Browser (backup 14 Des _1): boot tidak memuat file audit; kartu Insight dan modal audit sama dengan sebelumnya; tile, offline dan restore tanpa galat.
Ukuran bundel B (sumber): 3003610 -> 2965905 B (-37,7 KB).
Belum: ukur waktu buka sebelum/sesudah; uji pasang patch di salinan bersih (hanya verify-bundle).
