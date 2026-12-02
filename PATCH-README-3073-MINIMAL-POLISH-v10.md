# PATCH UI 3073 MINIMAL POLISH v10 (kumulatif M25–M31+)

Terapkan di atas baseline app-main (timpa file dengan nama sama). Berisi semua isi v9 + perubahan v10.
Build tetap 3073 (`node scripts/build.js --require-minify 3073`).

## Ringkasan temuan v10
(diisi di akhir)

## Rollback per milestone
- M31: hapus blok `/* M31 ... */` di akhir modern-ui-layer.css + tests/ui-minimal-polish-m31-2026-12-02.test.js, lalu `--write` hash.
