# PATCH KUMULATIF v4 — Audit UI 3061 + Minimal Polish M1–M22 (build 3066)
Ekstrak ke root app-main (timpa). Isi = HANYA file yang berubah terhadap basis app-main_1 (termasuk seluruh isi v3).
Baru di v4: M20 satu aksen per layar, M21 kontras (Graphite, teks aksen, accent4 graphite), M22 target sentuh desktop, terjemahan label Inggris, tes M20–M22.
Sudah dibangun (`node scripts/build.js`, 3066) dan hash disegarkan. Tes: 10820 lulus / 0 gagal.
Rollback: hapus blok M20–M22 + kembalikan aturan Graphite chip/btn-primary (color) dan --accent4 graphite; kembalikan index.html/vehicle-insight-presenter.js; build ulang.
