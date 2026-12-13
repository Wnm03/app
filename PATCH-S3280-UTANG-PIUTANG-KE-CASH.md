# PATCH S3280 — Utang wajib & piutang tagihan masuk akun default Cash + catatan
Kumulatif di atas S3272–S3279 (menggantikan PATCH-S3272-S3279-KUMULATIF).

## Perilaku baru (hanya utang WAJIB & piutang TAGIHAN manual)
- **Akun default = Cash** (`acc_cash`; cadangan: akun milik sendiri pertama yang dihitung di saldo). Terpilih otomatis di form.
- **Entri baru**: toggle "Catat juga sebagai transaksi arus kas" default ON ke Cash (bisa dimatikan; edit tetap OFF agar tidak ada transaksi ganda).
  Catatan transaksi: `Utang: <nama> — <catatan> (<tanggal>)` / `Piutang: ...`.
- **Tandai Lunas** (utang/piutang manual tanpa transaksi sumber): ditanya sekali — "Catat ke 💵 Cash" atau "Hanya tandai lunas".
  Utang → pengeluaran, piutang → pemasukan; catatan `Utang lunas: <nama> — <catatan> (<tgl>)`. **Dibuka kembali → transaksi dibatalkan.**
- **Piutang tagihan bersama** (Septictank): dialog pilih akun kini menaruh Cash paling atas dan catatan transaksi ikut membawa catatan asli.
- **Catat susulan** (tombol 💵 di baris yang belum punya jejak kas): selalu lewat konfirmasi + pratinjau, TIDAK pernah otomatis.
  Pilihan: catat pinjaman masuk/dipinjamkan keluar (tanggal asli) · catat pelunasan · tidak perlu (sembunyikan). Ada penanda `[dicatat susulan <tgl>]`.
- **Riwayat** (DebtLedger) kini mencatat event "tercatat ke arus kas (transaksi #id)" dan pembatalannya.
- **Tidak disentuh**: titipan, bagi hasil, talangan Dana Titipan, piutang Shop, "Pinjam Dana Titipan". Total Utang/Kekayaan Bersih/DSR tidak berubah.

## Di backup Anda (yang akan ditawari tombol susulan)
Utang istri Rp350.000 (pemasukan 29-08-2026) dan 3 piutang istri lunas Rp100.000 (07-30, 09-01, 10-03).
Ada pemasukan Rp100.000 "Penghasilan" 27-07 tanpa catatan; sejak S3281 pratinjau susulan otomatis memperingatkan transaksi mirip, jadi Anda bisa menilai apakah itu pelunasan.

## File
Baru: `modules/finance/debt-cash-sync.js`, `tests/s3280-debt-cash-sync.test.js`. Diubah: `piutang-utang.js`, `debt-ledger.js`, `scripts/build.js`, bundle, html, sw.js, hash.
