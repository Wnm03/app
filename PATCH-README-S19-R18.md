# PATCH AKUMULASI S18–S19 R18 — Build 2998

Patch kumulatif di atas `app-main (25).zip`, melanjutkan R17 Build 2997 dan mempertahankan perbaikan R1–R17.

## Fokus R18
- Return Shop mendukung beberapa retur parsial bertahap dengan idempotensi per request, batas sisa qty, COGS reversal snapshot, dan rollback saat kegagalan multi-produk.
- Approval stock opname multi-line benar-benar atomik terhadap kegagalan mutasi/exception di tengah proses.
- AI Daily Briefing menggunakan laba snapshot Order Shop (termasuk HPP) dan margin berdasarkan penjualan tanpa ongkir.
- Coverage baseline dokumentasi dan tes kontraknya diperbarui.

## Verifikasi
- Tes baru return parsial: 5/5 PASS; baseline R17: 4/5 gagal.
- Tes opname + laba AI: 8/8 PASS; baseline R17: 3/8 gagal.
- Focused S18 + S19 R1–R18: 305/305 PASS.
- Full suite: 10.696 tes, 10.695 PASS, 0 FAIL, 1 SKIPPED; 32/32 shard PASS dengan fingerprint identik.
- Build 2998 PASS; bundle freshness, window exposure, version integrity, reproducible build, docs sync, delete manifest, patch contamination, dan file hashes PASS.

## Instalasi
Terapkan seluruh file di dalam folder `app-main/` ke pohon aplikasi berdasarkan `app-main (25).zip`, lalu hapus file yang tercantum pada `HAPUS-FILE.txt`. Deploy semua file berubah termasuk kedua bundle, HTML, dan Service Worker. Cache: `kw-cache-v2998`.

## Batas
E2E browser/perangkat nyata belum dijalankan. `verify-release-ready.js` dicoba, tetapi proses melewati batas waktu sebelum mengeluarkan hasil akhir; status gate tersebut belum diketahui. Lihat `LAPORAN-AUDIT-KELUARGA-W-R18.md` untuk rincian temuan, baseline, dan batas verifikasi. Tidak ada klaim 0-gap seluruh aplikasi.
