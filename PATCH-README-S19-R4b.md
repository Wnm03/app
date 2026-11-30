# Patch S19 R4b — Build 2962

## Temuan
- #73: dialog konfirmasi impor transaksi kini memisahkan total nominal pemasukan dan pengeluaran. Nominal invalid/non-finite tidak menambah ringkasan.
- #60: label kuota menjelaskan basis biaya pada kuota live dan basis nilai pada tombol pengisian otomatis; kedua rumus dipertahankan.

## File utama
- `modules/shared/backup-restore.js`
- `modules/asset/investasi-view.js`
- `tests/s19-r4b-confirm-import-summary.test.js`

## Bukti tes
- Tes baru: 2 lulus.
- Disalin ke pohon bersih (basis + patch R4): 2 gagal, membuktikan regresi sebelum perbaikan.
- Tes `[baca-sumber]`: dua tes kontrak tampilan; dialog browser tidak dijalankan.

## Pipeline
- Build: `s2854-chat-aksi-bayar-lunasi-titipan-renov-stok-2962`.
- Full suite pasca-build: 10.590 total, 10.589 lulus, 0 gagal, 1 dilewati.
- `verify-window-expose`: PASS.
- `verify-bundle-freshness`: PASS.
- File `backup-restore.js`: 1.596 baris, di bawah batas 1.600.
