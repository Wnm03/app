# PATCH KUMULATIF — Audit UI 3061 + Minimal Polish 2026-12-02 (1 berkas)
Ekstrak ke root app-main (timpa). Isi = SELURUH patch 3061 (3047 + ringan/sedang + V6 + V9) + sesi minimal polish (M1–M14, judul BI, hash segar, 1 tes baru).
Sesi sebelumnya (blok M1–M9, tes ui-minimal-polish) sudah termasuk. Rincian di CHANGELOG.md (entri teratas).
Catatan: bundle A/B dari 3061 tidak diubah (perubahan hanya CSS + 2 HTML). Untuk memaksa klien memuat CSS baru naikkan versi lewat scripts/build.js (?v= dan cache sw.js); lalu `python3 scripts/refresh-file-hashes.py --write`.
Rollback: hapus blok "MINIMAL POLISH 2026-12-02" dan tambahan M10–M14 di akhir modern-ui-layer.css.
