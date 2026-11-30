# Patch Akumulasi S19 R8 — build 2970

Patch ini meneruskan akumulasi R4 + R4b + R5 + R6 + R7 dan menutup lima temuan R7 yang masih terbuka: **#47, #56, #96, #97, #104**. Terapkan pada struktur `app-main/` dengan mempertahankan struktur folder.

## Perbaikan R8
- **#47:** pembayaran pajak kendaraan memilih akun SELF, mencatat transaksi ke akun pilihan, dan memajukan Tagihan `taxLink` terkait secara atomik.
- **#56:** validasi harga/fee/tanggal transaksi investasi, replay unit berdasarkan kronologi, rollback transaksi/holding/utang titipan, dan guard penghapusan pembelian yang masih dibutuhkan transaksi jual.
- **#96:** linkage Sewa Kios hanya untuk pemasukan baru; token dibatalkan ketika modal transaksi ditutup atau navigasi terjadi.
- **#97:** linkage Tukang hanya untuk pengeluaran tunai dengan nominal sama dengan total upah terpilih; token dibatalkan saat modal ditutup/navigasi.
- **#104:** penerimaan PO memilih akun SELF, memakai ledger idempoten, membulatkan biaya, dan rollback stok/PO/ledger/transaksi saat gagal.

## Tes dan build
- Tes perilaku R8: **19/19 PASS**.
- Tes R8 pada basis + R4: **17 gagal, 2 lulus** (dua perilaku yang sudah benar pada kode lama).
- Full suite: **10.635 total, 10.634 PASS, 0 FAIL, 1 SKIP**.
- Build: `s2854-chat-aksi-bayar-lunasi-titipan-renov-stok-2970` — PASS.
- `verify-window-expose`: PASS (86 modul).
- `verify-bundle-freshness`: PASS (bundle A/B segar).
- Checkpoint full test: 64/64 valid, mencakup 1.676 file tes.

## Belum selesai
Paket berat #44+#51, #68, #71, #81, #88+#95, #99+#101 dan tes regresi #3/#7/#24/#27/#54 masih terbuka. Patch ini tidak menyatakan seluruh audit sudah 0-gap. E2E browser, uji UI manual, dan `verify-release-ready.js` tidak dijalankan pada batch ini.

Laporan lengkap: `LAPORAN-AUDIT-KELUARGA-W-R8.md`.

## Penghapusan
Manifest `HAPUS-FILE.txt` tetap dipertahankan dari sesi sebelumnya; tidak ada file baru yang dihapus pada R8.
