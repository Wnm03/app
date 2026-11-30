# PATCH AKUMULASI S18 + S19 sampai R4 (build 2961) — hanya file yang berubah

Dasar: `app-main (25).zip` (tanpa patch). Timpa ke pohon app-main (25), lalu HAPUS `modules/shop/modals.js` (HAPUS-FILE.txt). Menggantikan R3-BUILD2960; isi R1–R3 tetap ada.

## R4 (temuan 67, 69, 70, 73 sebagian, 75): parser nominal Indonesia bersama
- `parseIdNumber(raw,{money,min,max})` di modules/shared/kalkulator-input.js (sejalan dgn parseAmtStrict: koma = desimal, titik = ribuan hanya pola kelompok-3; Rp/IDR, minus/kurung, rb/k/jt; gagal = NaN). Mode money: satu koma + 3 digit = ribuan.
- #67 shop-data-io-api.js (CSV: dibulatkan; tak valid/minus -> undefined + row.peringatan; sel kosong tetap 0), shop-pdf-import-ui.js dan shop-scan-ui.js (edit harga: tak valid -> nilai lama + toast).
- #69/#70 modules/shop/cobek-io.js: `_parsePrice` (12.5rb, 1.5k, jt), sel teks Excel lewat `_cellNum`, pratinjau menandai harga jual 0.
- #73/#75 backup-restore.js (1595 baris): `_impNum` untuk biaya/km/jumlah CSV, Cashew; `_impDateYmd` (2026/11/15 dan 15/11/26 kini benar).
- BELUM: #73 total nominal di dialog konfirmasi.
- Batch ringan: semua sudah tertutup di S19-C/S19-D (STATUS-AUDIT basi). tests/s19-r4-verifikasi-ringan.test.js = kunci regresi #9, #42, #53 (lulus juga di kode lama).

## Build & tes
- Build 2961. Full suite 10588 tes: 10587 lulus, 0 gagal, 1 dilewati. verify-window-expose dan verify-bundle-freshness OK.
- Tes baru: s19-r4-parser-nominal.test.js (13, semua gagal di R3), s19-r4-verifikasi-ringan.test.js (3).
- Tes #75 importCarData hanya baca-sumber + uji _impNum. Tidak dijalankan: lint, verify-release-ready, uji browser.
