# PATCH KUMULATIF v3 — Audit UI 3061 + Minimal Polish M1–M19 (build 3065)
Ekstrak ke root app-main (timpa). Isi = HANYA file yang berubah terhadap basis app-main_1 (termasuk seluruh isi patch v2 + M15–M19 + panduan gaya).
Baru di v3: M15 filter Etalase 1 baris geser, M16 judul ganda BI, M17 + 21 kartu Pengaturan lipat default tertutup, goTo Dashboard Hub membuka kartu lipat, M18 grid aksi cepat 4 kolom, M19 area sentuh desktop; tes sumber lintas tema.
Sudah dibangun (`node scripts/build.js`, versi 3065) dan hash disegarkan; tidak perlu build ulang. Rincian + panduan gaya di CHANGELOG.md (entri teratas).
Tes: 12 gagal = baseline (keuangan bergantung tanggal); tidak ada regresi.
Rollback: hapus blok M15–M19 di akhir modern-ui-layer.css, kembalikan index.html/cobek-etalase.js/dashboard-hub.js dari basis, lalu build.
