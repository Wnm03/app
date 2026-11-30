# PATCH-README-S18-T5i — Tahap 5 (keputusan pemilik) — bagian 9: Observation #2, #3, #6

Dasar: `app-main (25).zip` + patch T1 + T2 + T3 + T4 + T4b + T5 + T5b..T5h (urut).

## Keputusan pemilik yang dijawab
Semua "kerjakan sesuai default" (tabel Tahap 5 di PROMPT-PERBAIKAN-PUTARAN-18.md).

## File source diubah (2)
- modules/shared/scan-ocr.js
  - Obs #2: `_pickLabeledTransferAmount()` — `scanBuktiTransfer()` mengutamakan angka berlabel Rp/IDR/Jumlah/Nominal/Total/Amount (label boleh diikuti satu kata, mis. "Jumlah Transfer"); angka terbesar hanya fallback bila tidak ada yang berlabel. Nomor referensi 8-9 digit tak lagi terpilih sebagai nominal.
  - Obs #3: `detectPaylaterDueNextMonth()` dipindai per baris; baris daftar opsi (kata "tersedia/pilihan/opsi/available/metode lain", atau >=2 nama metode dipisah koma/garis miring) dilewati. Metode terpilih (mis. "Bayar dengan Kredivo") tetap terdeteksi.
- modules/shared/backup-restore.js
  - Obs #6: `_autoBackupIfOverdue()` tidak lagi menampilkan toast "Backup otomatis dijalankan" sebelum hasil; hasil sebenarnya ditampilkan `runFullBackup()` sendiri. Penolakan promise ditangkap (toast gagal).

## Test baru (1)
tests/s18-obs236.test.js (6 kasus). Sebelum perbaikan: 3 gagal, 3 lulus (kontrol); sesudah: 6 lulus.

## Catatan batasan
Heuristik Obs #3 memakai daftar nama metode tetap; metode baru di luar daftar tidak dikenali sebagai bagian daftar opsi. Obs #2 tetap heuristik OCR; pengguna tetap diminta mengecek hasil.

## Tertunda
S18-SHOP-01 (default: tidak diubah). aiDecisionSummary() masih seluruh data trip (lihat README T5h).
