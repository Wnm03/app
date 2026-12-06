# Patch kumulatif S3131–S3179 — cicilan pinjaman Dana Titipan = transfer balik

Build: `s3131-transfer-engine-single-source-3179` · cache `kw-cache-v3179` · baseline `app-main (6).zip` (`keluarga-w` 0.85.10).

ZIP kumulatif ini memuat patch S3131–S3177 beserta koreksi build final S3179. Terapkan ke baseline yang disebutkan di atas; jangan mencampur dengan snapshot repo lain.

## Keputusan desain

Cicilan pinjaman Dana Titipan mengembalikan pokok ke rekening titipan asal lewat transfer berpasangan, bukan pengeluaran biasa.

## Perilaku transfer balik

- `recordBorrowingRepayment()` memakai `createFinanceTransferPair()` yang sama dengan transfer akun biasa.
- Arah transfer: akun SELF yang membayar → `sourceAccountId` yang tersimpan pada record pinjaman.
- Utang berkurang sesuai pokok cicilan; pelunasan penuh menutup utang.
- Saldo SELF turun, saldo rekening titipan asal naik, total kas gabungan tetap; tidak ada baris pengeluaran/pemasukan semu.
- Jika rekening asal hilang atau bukan lagi rekening yang memegang porsi pemilik terkait, pembayaran ditolak tanpa pengalihan.
- Cicilan lama bergaya pengeluaran dari s3173 tidak dimigrasikan atau diubah.
- Kedua sisi transfer tidak dapat diedit melalui editor transaksi yang sudah ada. Hapus pasangan dan catat ulang jika salah.
- Hapus salah satu sisi cicilan membatalkan kedua sisi dan memulihkan saldo utang melalui jalur penghapusan kanonis.

## Anti-duplikasi

- Pengeluaran langsung tetap memakai `TitipanExpenseUI` dan workflow `titipanPinjamUtang` yang sudah ada.
- Transfer biasa dan transfer cicilan memakai satu engine kanonis `createFinanceTransferPair()`.
- Utang tetap menggunakan `D.debts` dan `BillDebtPiutangCanonicalWriter`; tidak dibuat buku utang kedua.
- Ledger `D.titipanBorrowings[]` menyimpan tautan spesifik antara pinjaman, pasangan transfer, dan riwayat cicilan; `D.titipanOwnerMovements[]` menyimpan koreksi alokasi owner secara append-only. Keduanya tidak menggantikan transaksi kas atau ledger utang kanonis.
- Tidak ada migrasi otomatis atas data historis. Backup 2026-12-04 tidak diubah.

## Verifikasi final di sandbox

- Full repository: **11.386 tes; 11.384 lulus; 0 gagal; 2 skipped**, 32 shard, fresh run setelah build S3179.
- Tes terarah setelah koreksi final: **30 lulus, 0 gagal**. Suite lebih luas sebelumnya juga lulus 132/132; seluruhnya tercakup dalam full suite final.
- ESLint penuh: **0 error, 1.959 warning**. ESLint pada 38 file JavaScript yang berubah: **0 error, 220 warning** (termasuk warning lama pada file besar).
- Build `--require-minify`: PASS; bundle A/B minified dan `node --check` valid.
- Bundle freshness: PASS untuk A/B.
- `verify-window-expose`: PASS, 90 modul action-used terekspos.
- CSP/no-inline-event-attributes: PASS.
- `FILE-HASHES-SHA256.txt`: 203 entri, 0 basi, 0 hilang.
- `sync-docs.js`: 17 aset docs tersinkron.
- `verify-release-ready.js`: **PASS** setelah build final, sinkronisasi docs, lint dan hash refresh.
- Build final: `s3131-transfer-engine-single-source-3179`, HTML `?v=3179`, cache `kw-cache-v3179`.

## Gerbang yang belum dapat dinyatakan lulus

Browser E2E tidak dapat dijalankan ulang di sandbox ini: Chromium menolak navigasi ke localhost dengan `ERR_BLOCKED_BY_ADMINISTRATOR` sebelum halaman aplikasi termuat. File E2E opt-in tetap disertakan (`BACKUP=... node e2e/s3174-cicilan-titipan-backup.js`).

Sebelum deploy produksi, masih wajib:
1. Jalankan E2E backup/restore pada browser yang mengizinkan localhost.
2. Uji HP Android nyata: modal 390px, keyboard, scroll dan pemilihan akun.
3. Uji pembaruan service worker dari cache v3173 ke v3179 pada perangkat.
4. Terapkan build dan file yang berubah ke repo/deployment asli; jangan hanya mengganti HTML atau `sw.js`.

**Status: repository build dan unit/regression gate lulus; release hold untuk verifikasi browser/perangkat nyata.**
