# PATCH AKUMULASI S19 R20c — Build 3003

Basis: `app-main (25).zip` + patch R20b Build 3001 yang diunggah pengguna. Patch ZIP hanya berisi file yang berubah/baru; struktur tetap `app-main/`.

## Isi perubahan

- Fixture s2845/s2850/s2851 memakai pemilik aktif dan kepemilikan rekening yang disiapkan di salinan browser, tidak mengunci ID pemilik `home in`.
- s2896/s2902/s2903 menolak memakai proyek yang sudah `pencairanFinal` untuk skenario pra-final; backup tanpa kandidat cocok akan SKIP secara eksplisit.
- s2854 memakai tanggal runtime, data piutang/produk dinamis, dan menunggu UI berdasarkan kondisi.
- s2917 memilih owner hanya jika rekening sumbernya valid; guard `undefined.id` ditutup dan diberi tes unit.
- Koreksi regresi S2338 pada `modules/shared/modules-calc.js` agar perilaku FI/Pensiun sesuai kontrak tes.
- Build 3003, bundle A/B, HTML, SW, FILE-MAP, COVERAGE, hash file dan dokumen audit disinkronkan.

## Penerapan

1. Cadangkan aplikasi/data terlebih dahulu.
2. Ekstrak ZIP dengan mempertahankan folder `app-main/` ke atas source `app-main` yang sesuai.
3. Jalankan `node scripts/build.js --require-minify`, lalu `npm run verify-bundle`.
4. Jangan deploy hanya dengan mengunggah HTML/SW; bundle A/B dan semua file dalam manifest harus ikut.

## Status pengujian

Full suite 10.363 tes: 10.362 pass, 0 fail, 1 skipped; 32/32 shard PASS. Build dan verify-bundle PASS. `release-check` timeout dan E2E browser belum dijalankan karena Playwright serta backup asli tidak tersedia. Lihat `LAPORAN-AUDIT-KELUARGA-W-R20c.md` untuk batas klaim.
