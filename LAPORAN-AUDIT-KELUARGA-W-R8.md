# Laporan pengerjaan audit Keluarga W — R8 (penutupan temuan tersisa R7)

**Basis:** `app-main (25).zip` + patch akumulatif R4 sampai R7.  
**Build akhir:** `s2854-chat-aksi-bayar-lunasi-titipan-renov-stok-2970`.  
**Status batch:** lima temuan R7 yang tersisa (#47, #56, #96, #97, #104) sudah diperbaiki dan diuji. Ini bukan klaim bahwa seluruh daftar audit aplikasi sudah 0-gap.

## 1. Temuan R7 yang diselesaikan

### #47 — Pembayaran pajak kendaraan dan Tagihan tertaut
- Pembayaran pajak kendaraan sekarang meminta pemilihan akun yang benar-benar dipakai. Pilihan dibatasi ke akun SELF; akun terakhir kategori Tagihan ditampilkan lebih dahulu.
- Transaksi pengeluaran memakai akun pilihan, bukan akun pertama secara implisit.
- Jika ada Tagihan aktif dengan `taxLink` yang sama, `nextDue`, nominal, dan `accountId` diperbarui melalui `BillDebtPiutangCanonicalWriter`, sehingga pengingat lama tidak tetap menunggak setelah pembayaran dari layar kendaraan.
- Perubahan tanggal kendaraan, transaksi, Tagihan, dan akun terakhir dibungkus snapshot. Jika writer, transaksi Keuangan, atau `save()` gagal, state dikembalikan.
- Bila tidak ada akun SELF, pembayaran berhenti sebelum mutasi.

### #56 — Validasi dan kronologi transaksi Holding Investasi
- Transaksi beli/jual menolak qty tidak valid, harga nol/negatif, fee negatif, serta tanggal di luar format kalender yang valid atau lebih dari satu tahun ke depan. Dividen menolak nominal nol/negatif.
- Penjualan bertanggal mundur divalidasi dengan replay unit berdasarkan urutan tanggal dan `createdAt`, bukan hanya membandingkan qty terhadap unit saat ini.
- Seed saldo awal otomatis dari R6 tetap dipertahankan. Tanggal seed memakai `purchaseDate` bila valid, tanpa membuat transaksi kas kedua.
- Perhitungan holding dilakukan tanpa save di tengah proses. Transaksi investasi, transaksi Keuangan tertaut, holding, kategori, dan utang titipan disnapshot; `save()` dipanggil setelah rangkaian berhasil. Jika pembuatan transaksi Keuangan atau save gagal, snapshot dipulihkan.
- Penghapusan pembelian ditolak jika transaksi jual sesudahnya menjadi kekurangan unit. UI menampilkan pesan penolakan, bukan membiarkan exception lepas ke pengguna.

### #96 — Token pembayaran Sewa Kios
- Tautan pembayaran hanya menerima transaksi bertipe `income` dan hanya pada jalur transaksi baru.
- Metode pembayaran harus tunai agar token tidak tertinggal pada jalur transaksi cicilan yang tidak memanggil pengait yang sama.
- Token sekali pakai dibatalkan saat modal transaksi ditutup atau pengguna berpindah halaman; transaksi berikutnya tidak dapat tertaut otomatis ke unit lama.

### #97 — Token pembayaran Tukang
- Tautan absensi hanya menerima transaksi `expense` dengan nominal tepat sama dengan total upah entri yang dipilih.
- Semua entri harus masih ada, belum dibayar, dan belum ditautkan ke item Renovasi.
- Validasi dijalankan sebelum `FinanceTxSOT.create`; pembayaran non-tunai ditolak pada jalur ini.
- Token daftar absensi dibatalkan ketika modal transaksi ditutup atau navigasi halaman terjadi.

### #104 — Penerimaan Purchase Order Shop
- Form penerimaan PO menyediakan pemilih akun SELF; akun terakhir kategori Bisnis menjadi pilihan awal. Batch PO meminta satu akun untuk seluruh biaya penerimaan batch.
- Biaya penerimaan dibulatkan dengan `Math.round`, divalidasi terhadap batas transaksi, dan dicatat sebagai pengeluaran pada akun pilihan.
- Mutasi stok wajib melewati `ProductRepository` dan harus menghasilkan bukti `ShopInventoryLedger` yang berhasil. Metadata mencakup sumber, tipe referensi, ID PO, dan kunci idempotensi.
- Penerimaan menolak akun non-SELF, akun kosong untuk PO berbiaya, ledger gagal/duplikat, atau Finance SOT yang tidak tersedia sebelum commit.
- Stok, ledger, PO/receipts, transaksi, audit trail, dan akun terakhir disnapshot. Kegagalan Finance SOT atau `save()` memulihkan seluruh state di memori.
- PO dengan biaya nol tetap dapat diterima tanpa membuat transaksi pengeluaran.

## 2. Tes perilaku dan bukti kode lama
- Tes baru `tests/s19-r8-r7-findings.test.js`: **19/19 PASS** pada kode R8.
- Tes yang sama pada pohon bersih basis + R4: **17 gagal, 2 lulus**. Dua yang lulus adalah skenario yang memang tidak memerlukan perilaku baru (FinanceTxSOT melempar sebelum mutasi pada kode lama, dan linkage pembayaran Tukang dengan data yang sudah cocok). Setiap temuan R7 memiliki tes yang gagal pada kode lama dan lulus pada kode R8.
- Tes regresi terkait S2187/S2190, S2766, S2420, S1780, S1783, dan investasi berjalan kembali lulus.
- Tes `[baca-sumber]` di file R8 diberi label eksplisit; tes tersebut memeriksa kontrak modal dan urutan preflight sebelum transaksi dibuat.

## 3. Pipeline build dan full test
- Build: **PASS**, `s2854-chat-aksi-bayar-lunasi-titipan-renov-stok-2970`.
- Full suite: **10.635 total, 10.634 lulus, 0 gagal, 1 dilewati**.
- Full suite dijalankan melalui 64 shard dengan batas satu test-file worker per shard untuk menghindari proses paralel berlebihan pada container. Semua 64 checkpoint diverifikasi terhadap manifest, daftar file, dan SHA256 file per shard.
- `verify-window-expose`: **PASS**, 86 modul yang dipakai lewat `data-action` semuanya diekspos.
- `verify-bundle-freshness`: **PASS**, bundle A/B segar.
- `refresh-file-hashes.py --write`: dijalankan; 52 entri valid, 0 basi, 0 hilang.
- Sintaks semua file JavaScript yang diubah: **PASS**.
- ESLint pada file-file yang diubah: **0 error**; masih ada warning lama terkait deklarasi global lintas modul/`eqeqeq` yang tidak termasuk cakupan batch ini.

## 4. Perubahan infrastruktur test
- `scripts/run-full-test.js` menerima `TEST_FILE_CONCURRENCY` untuk membatasi worker file di dalam setiap shard; default tidak berubah. Opsi ini membuat full suite dapat dijalankan lebih stabil pada container dengan sumber daya terbatas.
- Kontrak CWD test runner (`S2420`) dan tes hardening runner (`S1780`, `S1783`) disesuaikan agar menguji pemanggilan `nodeArgs` baru tanpa melemahkan syarat `cwd: ROOT`, reporter TAP, urutan shard deterministik, atau integritas checkpoint.

## 5. Temuan yang tetap terbuka di luar batch R7

### Paket berat
- #44 + #51: porsi sendiri/populasi aset bersama di performa, dashboard, laporan, insight, dan penyusutan.
- #68: impor CSV Shop parsial yang berisiko menghapus stok/modal.
- #71: backup kustom parsial dan restore.
- #81: arsip transaksi dengan saldo akun tetap sama dan transfer berpasangan.
- #88 + #95: parser nominal dan kuantitas terpadu.
- #99 + #101: sinkronisasi status lunas piutang Shop dan perubahan transaksi tertaut.

### Tes regresi R8–R9 yang belum dibuat
- #3, #7, #24, #27, dan #54.

### Keputusan pemilik yang tetap dihormati
- #55 tetap ditunda sesuai keputusan pemilik.
- #23, #2, dan #66b tidak diubah sesuai keputusan pemilik.
- Keputusan sebelumnya terkait NJOPTKP dan S18-SHOP-01 tetap dipertahankan.

## 6. Batas pengujian
- Tidak menjalankan E2E browser/Playwright atau uji UI manual pada perangkat.
- Tidak menjalankan `verify-release-ready.js` pada batch ini.
- ESLint dijalankan hanya pada file yang diubah, bukan seluruh repository.
- Tidak menyatakan seluruh aplikasi sudah 0-gap; daftar paket berat dan tes regresi di atas masih terbuka.

## 7. Ukuran file sumber yang disentuh
- `modules/vehicle/vehicle-core.js`: 1.563 baris.
- `modules/asset/investasi.js`: 1.092 baris.
- `modules/shop/business-flow-presenter-inventory.js`: 1.327 baris.
- Ketiganya tetap di bawah ambang 1.600 baris.
