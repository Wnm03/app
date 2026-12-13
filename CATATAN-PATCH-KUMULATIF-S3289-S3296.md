# PATCH KUMULATIF S3289–S3296 (build 3315, cache kw-cache-v3315, label s3296-heap-per-tahap-3315)

Basis: app-main (sebelum S3289). Timpa file yang sama di repo; tidak ada file yang dihapus. Daftar file: DAFTAR-FILE-S3289-S3296.txt.

## S3296 — instrumentasi heap per tahap (BUKAN perbaikan akar masalah)
- Celah ditemukan: jejak S3295 hanya [tahap, ms]; heap hanya sampel TERAKHIR. Kini tiap jejak [tahap, ms, usedMB] + `peak` {stage, usedMB} sepanjang restore; dialog "Restore Terhenti" menampilkan puncak memori; `peak` ikut ke kw_restore_diagnostic_s2013.
- Penanda tetap < 1 KB (dites). Tanpa performance.memory (non-Chromium) format lama dipakai.
- Pin GROUP_B diperbarui 357→358 di s2252 & s2391 (restore-progress.js dari S3295 terdaftar di build, pin belum diperbarui).
- Akar masalah TIDAK diubah: belum ada bukti dari Brave (aturan tugas no.4).

## Alat ukur tambahan
- scripts/measure-restore-memory.js: `node --expose-gc scripts/measure-restore-memory.js <backup.json> [--json]` mencetak delta heap per salinan (ESTIMASI Node). Hanya mengukur; tidak dimuat aplikasi. Tes: tests/s3296-measure-restore-memory.test.js.
- Kandidat perbaikan (TIDAK diterapkan, tunggu bukti Brave): prevD memakai snapJson (hemat ~5 MB estimasi), lepas imp/snapJson setelah dipakai, tunda render Dashboard Hub pasca-restore, reload ringan setelah commit.

## Verifikasi (terjalankan)
- Suite penuh per file (1 file = 1 proses, timeout 120 dtk): hasil kerja pasca-rebuild 1838 file, 2 gagal (s2252, s2391, pin jumlah) -> diperbaiki, keduanya lulus ulang satu per satu. Tes S3295: 19/19.
- Baseline app-main asli (tanpa S3289–S3295): 1831 file, 0 gagal. Patch S3294 terpisah TIDAK tersedia, jadi pembanding = app-main asli.
- Run sebelum rebuild (26 gagal) = bundel basi terhadap sumber (marker hash), hilang setelah build.
- build --require-minify lolos; sync-docs, refresh-file-hashes --write dijalankan; verify-source-size --strict: hanya peringatan guard-cap lama.
- BELUM diuji: perilaku nyata di Brave (lihat LANGKAH-UJI-BRAVE di bawah). Run penuh akhir TIDAK diulang setelah 2 edit tes pin (dites per file saja).

## ESTIMASI Node (bukan angka Brave), backup 2,4 MB, node 22
- Parse (imp) +2,5 MB; snapJson (1,56 MB teks) +3,0 MB; prevD lewat JSON +5,0 MB; _restorePersistJson +3,0 MB; parse ulang di init-load +2,0 MB. Total kasar ~20 MB heap. 8.868 objek.
- Terbesar: transactions 360 KB, vehicles 350 KB, servisLogs 297 KB, _vehicleCatalogStore 190 KB.
- Kesimpulan terbatas: salinan data saja kecil; belum menjelaskan kematian tab. Tahap penyebab belum terbukti (render Dashboard Hub / init belum diukur).

## LANGKAH-UJI-BRAVE (perlu pengguna)
1. Tutup tab lain, restore backup JSON. Opsional: DevTools > Performance Monitor (JS heap size) sebelum dan sesudah.
2. Bila tab mati: buka ulang, dialog "Restore Terhenti" harus muncul (tahap, puncak memori).
3. Console: copy(localStorage.getItem('kw_restore_diagnostic_s2013')) lalu tempel ke sini (stage, trail [tahap,ms,MB], peak, committed, fileBytes).
Catatan: performance.memory di Chromium bisa dibulatkan kasar tanpa flag precise-memory-info.
