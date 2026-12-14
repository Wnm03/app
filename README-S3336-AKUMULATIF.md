# Patch akumulatif S3332-S3336 (build 3336), basis build 3331
Timpa semua file, unggah SEMUA (bundle ikut berubah), muat ulang app. Menggantikan semua zip patch sebelumnya.
- S3332 (T2-09): hapus transaksi pelunasan penuh membuka kembali catatan (digabung dengan S3292).
- S3333 (T2-10): transfer bagi hasil proyek Renovasi diblokir dari hapus di layar Transaksi. S3336: blokir kini sebelum dialog "Hapus transaksi ini?" (langsung ditolak, tanpa konfirmasi).
- S3334: cicilan tenor>=2 bertanggal masa depan dijadwalkan (tanpa transaksi langsung); pratinjau di form.
- S3335: delAcc memindahkan accountId di salinan lastService (+ checklist) pada proyeksi servis SOT kendaraan; ikut di-rollback.
Bukti: uji browser (Chromium headless 390x844) dengan backup 14 Des 2026 untuk keempatnya, termasuk muat ulang. Tes: 11.819 total, 0 gagal, 4 skip. Release gate lolos.
Belum: diminify, uji di HP asli.
