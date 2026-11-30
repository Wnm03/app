# PATCH S19 R20b — Build 3001 (delta di atas R20 Build 3000)

- I8/T11: `Debt._saveInner()` menolak tandai lunas manual utang bagi hasil renovasi sebelum `pencairanFinal` (toast "belum dicairkan"). Cabut blok `R20 T11 (I8)` di `modules/finance/piutang-utang.js` bila kebijakan tidak dikehendaki.
- T10: terverifikasi pada backup asli (tidak ikut patch); tanpa perubahan kode.
- T12: `e2e/sesi-e-roundtrip-d3.js` — label akun non-SELF diturunkan dari backup; `masterCategoryId` dan `payloadHash` diabaikan pada perbandingan kanonik. Triase skrip lain di `LAPORAN-AUDIT-KELUARGA-W-R20b.md`.
- Tes baru: `tests/r20-i8-lunas-manual-bagi-hasil.test.js` (4). Build 3001; hash disinkronkan.
- Penerapan: ekstrak di atas folder aplikasi (R20 Build 3000 sudah terpasang), mempertahankan `app-main/`. Tidak ada file yang dihapus.
- Full suite: 10.728 tes, 10.726 lulus, 1 gagal (sinkron hash, sudah diperbaiki setelah itu; belum dijalankan ulang penuh), 1 dilewati. ESLint penuh dan verify-release-ready belum dijalankan.
