# PATCH AKUMULASI S3125–S3139 — sesi A (K2, K1, K5 + 🎯) dan sesi B (K3, K4, K6)
Kumulatif di atas S3125–S3138. Versi build **3161** (naik dari 3159 agar cache service worker HP ikut diperbarui). Timpa di atas app-main_5.zip, unggah SEMUA file, lalu buka ulang app.

## Yang berubah (KEPUTUSAN-RDPU-RENCANA-PERBAIKAN-S3139.md)
- **K2** `investasi-list-view.js` `save()`: mode Edit menolak harga saat ini kosong / 0 / tak terbaca / > 999 miliar ("⚠️ Harga saat ini harus lebih dari 0"); nilai holding tidak berubah. Mode Tambah tidak berubah.
- **K1** Tombol subjenis satu ketuk (Pasar Uang / Pendapatan Tetap / Campuran / Saham) per Reksa Dana tanpa subjenis, di kartu ringkasan Investasi (di bawah 🩺). Memanggil `Investment.updateHolding(id,{subType})`. Tebakan nama TIDAK diperluas. Teks 🩺 kini "belum dihitung di selisih target".
- **🎯** Reksa Dana tanpa subjenis tidak lagi dihitung sebagai Saham. Kelas sendiri "Belum diklasifikasi (Reksa Dana)" (target 0, `belumDiklasifikasi: true`), tidak ikut daftar selisih ≥10%. `targetDrift()` kini mengembalikan `unclassified {count,value,pct}`; kartu menampilkan "ℹ️ N reksa dana (Rp …, X% porto) belum dipilih subjenis — belum dihitung di selisih target".
- **K5** `_recordPrice`: titik awal riwayat = harga rata-rata di tanggal perolehan. Tanpa tanggal valid (kosong / tak valid / masa depan) atau harga rata-rata ≤ 0: tidak ada titik awal, langsung titik hari ini. `purchaseDate` di `updateHolding` kini diterapkan sebelum harga. Berlaku juga untuk jalur harga otomatis (`investasi-price-feed.js` memakai `_recordPrice` yang sama).

## Sesi B
- **K4** `updateHolding`: holding MANUAL — harga yang disimpan lewat UI selalu menulis `priceUpdatedAt` (tanggal hari ini) dan 1 titik riwayat/hari, walau harga sama. Holding dengan harga otomatis tidak disentuh. Catatan: menyimpan form edit (mis. hanya mengubah catatan) juga dihitung "harga dicek hari ini", karena form selalu mengirim harga.
- **K3** `dataHealth()`: Reksa Dana manual tanpa jejak → "Harga manual belum pernah diperbarui"; umur > 7 hari → "Harga manual sudah N hari tidak diperbarui" (tepat 7 hari aman). Di kartu 🩺 digabung 1 baris "N× Harga manual belum diperbarui". RD yang baru ditambah langsung distempel hari ini (supaya tidak "belum pernah" palsu). `configure()` harga otomatis menghapus stempel manual agar `isStale()` tidak tertipu.
- **K6** `save()` mode Edit, hanya Reksa Dana manual: Pasar Uang turun > 1% atau jenis lain (subjenis lain / belum dipilih) berubah > ±25% → konfirmasi "Harga turun 11,0% (Rp… → Rp…). Tetap simpan?"; Batal = tidak tersimpan. Naik di Pasar Uang tidak ditanya. Jenis investasi non-Reksa Dana tidak dikenai pagar ini.
- Tes baru `tests/s3139-rdpu-sesi-b.test.js` (8 tes). Data nyata 12-04: 🩺 menampilkan "4× Harga manual belum diperbarui". Suite penuh: 11.335 tes, 11.333 lulus, 0 gagal, 2 dilewati; tidak ada tes lama yang diubah.

## Bukti sesi A
- Tes baru `tests/s3139-rdpu-sesi-a.test.js` (11 tes): K5 (6 kasus), 🎯 (2), dataHealth, UI tombol + klik, K2 (kosong/0/teks).
- Data nyata backup 12-04: sebelum — 🎯 menghitung 42,8% (4 RD) sebagai Saham; sesudah — Saham 0%, 42,8% tampil sebagai "Belum diklasifikasi" + 4 grup tombol subjenis. Setelah memilih Pasar Uang untuk 4 RD: RDPU/Deposito 42,8%, `unclassified` 0, **utang titipan dan nilai holding identik**.
`verify-window-expose` hijau, hash 203 ok, bundel segar.
- Release gate: lint error `AbortController`/`File` (no-undef, `investasi-price-feed.js` dan file lain) dan `docs-sync` (docs/index.html, app_production.html, sw.js) gagal **sama persis di base sebelum patch ini**; bukan akibat sesi A. Folder `docs/` belum disinkronkan (bila docs/ dipakai untuk deploy, salin dari root).

## Belum dikerjakan / butuh Anda
- Pilih jenis keempat dana (Schorder, Bni am, Sucorinvest, Majoris) dari prospektus. ROI Schorder −11,7% tidak lazim untuk pasar uang.
- Sesi C (K9 sheet "Perbarui Harga" + K7 konversi unit) menyusul. Tidak diuji di browser nyata (HP 390 / desktop 1280) di sesi ini; hanya tes otomatis dan skrip data nyata.
- Batasan: `unit`/harga rata-rata yang diedit di form yang sama dengan harga baru ditulis setelah `updateHolding`, jadi titik awal K5 memakai harga rata-rata tersimpan sebelum edit itu.
