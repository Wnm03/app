# PATCH S3282 — Tanggal pelunasan/pembayaran + riwayat catatan lebih jelas
Kumulatif S3272–S3282 (menggantikan PATCH-S3272-S3281-KUMULATIF).

## Ditambahkan
1. **Isian tanggal** saat: tandai Lunas (catat ke Cash), Bayar/Terima sebagian, dan Catat susulan pelunasan.
   Default hari ini; tidak boleh di masa depan atau sebelum tanggal catatan; Batal = hari ini. Tanggal masuk ke transaksi dan catatannya.
2. **Riwayat CATATAN**: bila catatan hanya ditambah, riwayat menampilkan bagian tambahannya (`+ …`), bukan awal catatan lama.

## Keputusan audit (tanpa kode)
- Pelunasan "Pinjam Dana Titipan" BUKAN transaksi kas (uang sudah keluar dari Cash saat dipinjam; pelunasan = pengembalian ke kantong titipan).
  Memulihkan angka "tersedia" milik pemilik butuh desain pool titipan tersendiri -> ditunda.
- Baris renov 06-12-2026 (Rp271.326) kurang hitung. Skenario B (model aplikasi): pokok Rp11.000.000 - modal terinvestasi Rp9.006.490
  - pinjaman tercatat Rp427.247 = **Rp1.566.263**. Skenario A (hak Rp11.693.585 dari catatan lama): Rp2.023.606 (sumber angka hak tidak ditemukan di data).
- File terpisah `backup-keluarga-W-2026-12-12-KOREKSI-RENOV.json`: backup asli + HANYA baris itu dikoreksi ke skenario B (nilai, catatan, riwayat),
  checksum disegel ulang. Backup asli tidak diubah. Memulihkannya MENGGANTI seluruh data aplikasi dengan isi backup (12-12-2026 04:31):
  bila sudah ada data baru sesudahnya, JANGAN restore; edit nilai baris itu manual di aplikasi.
