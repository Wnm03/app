# PATCH KUMULATIF v4 — Audit UI 3061 + Minimal Polish M1–M22 (build 3067)
Ekstrak ke root app-main (timpa). Isi = HANYA file yang berubah terhadap basis app-main_1 (sudah termasuk seluruh patch v3).
Baru di v4: M20 satu aksen per layar, M21 kontras AA (Graphite), M22 target sentuh desktop, graphite --accent4 #a3a9b1, 4 label diterjemahkan, tes baru ui-minimal-polish-m21-m22-terjemahan.
Sudah dibangun (`node scripts/build.js`) dan hash disegarkan. Rollback: hapus blok M20–M22 di akhir modern-ui-layer.css + kembalikan aturan Graphite (chip/btn-primary) dan styles.css dari v3, lalu build.
