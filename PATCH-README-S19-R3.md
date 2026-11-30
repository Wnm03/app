# PATCH AKUMULASI S18 + S19 sampai R3 (build 2960) — hanya file yang berubah

Dasar: `app-main (25).zip` (tanpa patch). Timpa ke pohon app-main (25), lalu HAPUS `modules/shop/modals.js` (HAPUS-FILE.txt). Menggantikan PATCH-AKUMULASI-S18-S19-R2-BUILD2959; semua isi R1 dan R2 tetap ada (lihat PATCH-README-S19-R2.md).

## R3 (temuan 58, 60, 61)
- #58 investasi-list-view.js: edit holding wajib unit > 0 dan avgPrice > 0 (maks 999 miliar) sebelum updateHolding; sesudah menulis unit/avgPrice memanggil Investment._syncTitipanDebt(h).
- #60 investasi-view.js: nominal pemilik via parseAmtStrict ('500.000' = 500000); kosong = 0; tak terbaca/negatif ditolak dengan toast, draft tidak berubah. SEBAGIAN: penyatuan basis kuota (nilai vs biaya) TIDAK dikerjakan.
- #61 aset-emas-impor.js: kadar teks tidak lagi cocok di dalam angka berformat (999.000); xlsx kadar karat 1-24 dikonversi (18 -> 750), angka sel format Indonesia terbaca; commit memvalidasi tiap baris (nilai 0..999 miliar, berat 0..100000, kadar daftar dikenal, tanggal valid), menandai duplikat, memeriksa guard stale dan hasil save() (rollback), melaporkan baris yang dilewati beserta alasan.

## Build & tes
- Build 2960. Full suite 10572 tes: 10571 lulus, 0 gagal, 1 dilewati.
- Tes baru: tests/s19-r3-sedang.test.js (7 tes; semua gagal di kode R2).
- verify-window-expose dan verify-bundle-freshness OK. Tidak dijalankan: lint, verify-release-ready, uji browser.
