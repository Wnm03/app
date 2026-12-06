# Patch kumulatif S3188 (S3185 + S3186 + S3187 + S3188)

Baseline: app-main (6).zip. Build `s3131-transfer-engine-single-source-3188`, `?v=3188`, `kw-cache-v3188`. Kumulatif, tanpa folder `backups/`. Tanpa migrasi data.

## S3188 — arah "Utang" lama hanya untuk akun titipan/owner (opsi B)
Masalah: jalur lama mencatat pengeluaran dari akun yang dipilih lalu membuat utang di samping itu. Pada akun SELF murni (mis. `acc_cash`) Kekayaan Bersih turun dua kali.

1. `titipan-expense-flow.js`: `isPureSelfAccount()` dan `checkPinjamUtangAccount()` baru; `validate()` menolak `pinjamUtang:true` bila akun SELF murni (`PINJAM_UTANG_REQUIRES_TITIPAN_ACCOUNT`) atau tidak dikenal (`PINJAM_UTANG_ACCOUNT_UNKNOWN`). Pesan mengarahkan ke "Pinjaman Dana Titipan". Akun titipan dan akun campuran (SELF + owner) tetap boleh. Arah Biasa dan Piutang tidak berubah. Pemilik akun dibaca lewat `MultiOwnerEngine.getOwners()`, tanpa definisi SELF baru.
2. `titipan-expense-ui.js`: `save()` menolak lebih awal (sebelum dialog "Tetap Simpan"); peringatan inline `#titipanExpenseDirWarn` muncul saat arah Utang + akun SELF dan hilang bila arah/akun diganti.
3. `modals.js`: tombol "Utang (lama)", teks hint menyebut jalur lama akan dipensiunkan dan menunjuk ke Pinjaman Dana Titipan di Perpindahan Dana.
4. Tes: `tests/s3188-titipan-utang-akun-titipan-saja.test.js` (14 tes; 8 gagal bila dijalankan di kode lama). `tests/s521-titipan-expense-ui.test.js` tes 10b disesuaikan: akun ujinya sekarang rekening milik Budi, karena akun SELF memang ditolak.

5. Tambahan (rekomendasi lanjutan):
   - `TitipanReconcile.checkPinjamUtangOnSelfAccount()` baca-saja: mendaftar transaksi "Utang" lama di akun SELF murni (tx, nominal, tanggal, utang tertaut, status lunas). Masuk `checkAll()` sebagai `pinjamUtangOnSelfAccount`, informasional, TIDAK menggagalkan `ok`. Pada backup 2026-12-04 menemukan tepat 2 data (Rp377.247 dan Rp50.000, `acc_cash`). Tidak ada repair otomatis.
   - `transaksi-b.js` (Edit Transaksi): transaksi bertanda pinjam tidak boleh dipindah ke akun SELF murni lewat edit (aturan flow yang sama), sebelum ada mutasi.
   - Tes: `tests/s3188-pinjam-utang-akun-self-audit.test.js` (5 tes). Penjaga edit diverifikasi lewat pemeriksaan sumber (urutan sebelum mutasi + pemakaian aturan flow), belum dijalankan end to end lewat form.

Tidak dilakukan: penghapusan jalur lama (patch terpisah), migrasi dua data lama (Rp377.247 dan Rp50.000, Sep 2026; perlu cek manual apakah uang owner pernah ada di `acc_cash`).

## Bukti
Full test 11.480 tes, 0 gagal, 2 skip. Build `--require-minify`, sync-docs, refresh-file-hashes `--write`, verify-window-expose, `verify-release-ready.js`: lolos. ESLint file berubah: 0 error (warning yang ada sudah lama, tidak di baris S3188).
Belum: uji di HP Android / E2E browser (RELEASE_HOLD tetap). Perilaku form berubah, jadi uji di HP: pilih Arah Dana "Utang (lama)" lalu (a) akun Cash harus menampilkan peringatan merah dan Simpan ditolak, (b) rekening milik pemilik harus tersimpan dan membuat utang.
