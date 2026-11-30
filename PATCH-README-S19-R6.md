# Patch S19 R6 — sesi berjalan

## Temuan selesai pada sesi ini
- #57: unit manual Holding dipertahankan sebagai transaksi `beli` saldo awal otomatis sebelum transaksi beli/jual pertama. Tanggal menggunakan `purchaseDate`; saldo awal tidak membuat arus kas Keuangan kedua.
- #72: CSV backup mengutip koma, tanda kutip, CR, dan LF; tipe `transfer_in`/`transfer_out` diberi label Transfer Masuk/Keluar.
- #82: sudah tertutup sebelumnya; tes kunci-regresi memastikan helper ringkasan dashboard tetap mengecualikan `hitungKas:false`.
- #83: grafik laporan enam bulan mengecualikan transaksi Catatan saja.
- #84: insight zakat penghasilan tidak menghitung pemasukan Catatan saja.

## File utama
- `modules/asset/investasi.js`
- `modules/shared/backup-restore.js`
- `modules/shared/modules-render-b.js`
- `modules/ai/feature-insights.js`
- `tests/s483-investment-tx-akun-sumber-dana.test.js`
- `tests/s19-r6-backup-csv-contract.test.js`
- `tests/s19-r6-catatan-kas-regression.test.js`

## Bukti tes
- Tes terarah: 35 lulus.
- Tes baru R6 yang relevan dijalankan di pohon bersih (basis + R4): 4 gagal (saldo awal, CSV, grafik, dan insight); #82 lulus sebagai kunci-regresi. (Tes R6 #83/#84 masing-masing dibuktikan gagal pada kode lama.)
- Tes CSV diberi label `[baca-sumber]` karena helper berada lokal di fungsi backup; tidak ada simulasi unduhan browser.

## Pipeline akhir build 2964
- Build: `s2854-chat-aksi-bayar-lunasi-titipan-renov-stok-2964`.
- Full suite pasca-build: 10.601 total, 10.600 lulus, 0 gagal, 1 dilewati.
- `verify-window-expose`: PASS.
- `verify-bundle-freshness`: PASS.
- File `backup-restore.js`: 1.597 baris; `business-flow-presenter.js`: 1.599 baris.
