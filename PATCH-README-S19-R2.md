# PATCH AKUMULASI S18 + S19 sampai R2 (build 2959) — hanya file yang berubah

Dasar: `app-main (25).zip` (tanpa patch). Timpa ZIP ini ke pohon app-main (25), lalu HAPUS `modules/shop/modals.js` (lihat HAPUS-FILE.txt). Menggantikan PATCH-AKUMULASI-S18-S19-R1-BUILD2957; semua isi R1 tetap ada.

## R2 (temuan 5, 6, 10, 11, 45, 46, 50, 55)
- #5 akun.js: D.pensiun.accId ikut dipindah saat hapus akun, masuk snapshot rollback.
- #6 backup-restore.js: amount string/NaN/Infinity disanitasi di applyRestoredDataMigrations.
- #10/#11 tagihan-kalender.js, tx-target.js, transaksi-b.js, tx-servis.js: guard stale-state di 9 mutator; saveBillHistoryEdit pakai parseAmtStrict, Math.round, batas 999 miliar, cek tanggal tak wajar.
- #45 aset.js: aset yang diedit dicek sebelum akun __new__ dibuat; rollback bila save() gagal.
- #46 aset.js: impor Excel memakai validator seperti form; tanggal serial Excel dikonversi; baris ditolak dihitung dengan alasan.
- #50 aset-owners.js: nominal pemilik via parseAmtStrict; NaN ditolak; nilai tersirat maks 999 miliar.
- #55 aset-owners.js: dry-run validasi sebelum findOrCreate; snapshot+rollback bila save() gagal. SEBAGIAN: satu reconcile/save() di akhir tidak dikerjakan.

## Build & tes
- Build 2959. Full suite 10565 tes: 10564 lulus, 0 gagal, 1 dilewati.
- Tes baru: tests/s19-r2-sedang.test.js (11 tes; semua gagal di kode R1).
- verify-window-expose dan verify-bundle-freshness OK. Tidak dijalankan: lint, verify-release-ready, uji browser.
- File lain yang berubah hanya stempel versi build (modals.js shared, modules-calc.js, dsb.) dan artefak build.
