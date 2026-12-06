# Audit Read-only — Backup Dana Titipan / Investasi

Sumber: `backup-keluarga-W-2026-12-04.json` (tidak diubah).

## Inventaris relevan

| Koleksi | Jumlah |
|---|---:|
| Transaksi | 1.306 |
| Akun | 9 |
| Aset | 6 |
| Utang | 13 |
| Holding investasi | 13 |
| Komitmen titipan | 2 |
| Riwayat transaksi investasi | 0 |
| Pool titipan | 0 / tidak ada entri |
| Pengembalian titipan | 0 |

Total komitmen: Rp12.700.000. Angka komitmen tidak diperlakukan sebagai setoran aktual.

## Representasi Majoris

Aset Majoris tertaut ke holding Majoris. Aset dan holding merupakan dua representasi atas instrumen yang sama. Dengan source patch, aset tidak dihitung ulang jika holding tertaut valid dan komposisi owner titipannya sama.

## Konflik utang aktif lintas kanal

| Pemilik | Debt dari aset | Debt dari holding | Status |
|---|---:|---:|---|
| renov | Rp9.095.758 | Rp8.953.981 | Perlu rekonsiliasi pembayaran |
| mas sihab | Rp1.700.000 | Rp1.673.502 | Perlu rekonsiliasi pembayaran |

Rekonsiliasi source patch menandai dua baris utang kanal aset sebagai `orphan` (kanal aset bukan lagi kanal kanonis setelah holding tertaut terverifikasi). Diagnostik lintas kanal menampilkan pasangan aset–holding untuk dua pemilik tersebut. Tidak ada baris yang dihapus atau diubah oleh audit maupun patch.

## Pembatasan bukti

- Tidak ada `investmentTx`, sehingga riwayat beli/jual/dividen/laba terealisasi tidak dapat direkonstruksi dari ledger transaksi investasi.
- Tidak ada `titipanPool` atau `titipanReturns`, sehingga setoran dan pengembalian aktual tidak dapat dibuktikan dari dua koleksi tersebut.
- Nilai holding saat ini dan komitmen pemilik tidak boleh dipakai untuk membuat transaksi historis fiktif.

## Status & tahap lanjutan

- P0-A sampai P0-C: diperbaiki pada patch kumulatif; tes terkait lulus.
- P0-D: audit bukti selesai, tetapi rekonstruksi historis **blocked** karena `investmentTx`, `titipanPool`, dan `titipanReturns` kosong. Komitmen Rp12.700.000 bukan bukti setoran. Gunakan `P0-D-REVIEW-TEMPLATE.csv` untuk memasukkan bukti yang kelak tersedia; jangan mengisi transaksi tanpa bukti.
- P1: UI dan ledger alokasi manual untuk transaksi investasi baru sudah ditambahkan. Profit hanya dari dividen/capital gain jual terealisasi; loss perlu catatan perjanjian instrumen dan nominal per owner dimasukkan manual. Ledger tidak membuat pembayaran kas.
- D-01 s.d. D-04 tetap dihormati: pokok nominal, distribusi manual per instrumen, kerugian sesuai perjanjian, rekonstruksi hanya bila ada bukti.

Audit backup tetap read-only. Tidak ada migrasi, normalisasi, perubahan ID, perubahan saldo, atau penghapusan data pada backup.

