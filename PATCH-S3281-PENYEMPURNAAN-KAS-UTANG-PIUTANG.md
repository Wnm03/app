# PATCH S3281 — Penyempurnaan S3279–S3280 (kas utang/piutang)
Kumulatif S3272–S3281 (menggantikan PATCH-S3272-S3280-KUMULATIF).

## Ditambahkan
1. **Bayar / Terima sebagian** (tombol 💵 di baris utang/piutang manual yang belum lunas): isi nominal (validasi 1..sisa) →
   transaksi di Cash dgn catatan `Bayar sebagian utang: <nama> — <catatan> (<tgl>) · sisa Rp…`, nilai berkurang.
   Nominal = sisa → otomatis lunas (nilai tidak dinolkan, bisa dibuka kembali: hanya transaksi pelunasan terakhir yang dibatalkan).
   Riwayat mencatat event **BAYAR** (tanpa event NILAI ganda). Tidak ditawarkan untuk baris bersumber transaksi/tagihan/titipan.
2. **Peringatan transaksi mirip** di pratinjau "Catat susulan" (nominal sama, tipe sama, tanggal ±5 hari / sejak ±7 hari sebelum catatan) → cegah dobel.
3. **Transaksi tertaut yang dihapus manual** dianggap tidak ada: tombol susulan muncul lagi, bukan diam-diam menganggap sudah tercatat.
4. **Hapus catatan yang punya transaksi kas** buatan modul: pilih "Hapus & batalkan transaksi kas" / "Hapus catatan saja" / batal.
   Pembatalan dilakukan setelah penghapusan baris tersimpan (aman dari rollback).
5. Perbaikan kecil: membuka kembali utang yang lunas via jalur lama kini ikut membersihkan penanda `payoffAuto`.

## File
Diubah: `debt-cash-sync.js`, `debt-ledger.js` (record() + event BAYAR), `piutang-utang.js` (hapus & buka kembali), tes `s3280-debt-cash-sync.test.js` (+6 tes), bundle, html, sw.js, hash.
Kunci snapshot rollback `S2467` tidak diubah.
