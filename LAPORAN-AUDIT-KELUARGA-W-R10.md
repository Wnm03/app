# Laporan pengerjaan audit Keluarga W — R10 (temuan #68)

**Basis:** `app-main (25).zip` + patch akumulatif R4 sampai R9.  
**Build akhir:** `s2854-chat-aksi-bayar-lunasi-titipan-renov-stok-2973`.  
**Status batch:** temuan #68 diperbaiki pada jalur impor CSV, Excel Etalase, PDF, dan Scan/OCR. Ini bukan klaim bahwa seluruh daftar audit aplikasi sudah 0-gap.

## 1. Temuan #68 — Impor parsial tidak boleh menghapus stok/modal secara diam-diam

Temuan awal membuktikan bahwa `parseShopCSV()` mengisi nol untuk kolom `harga_beli`, `harga_jual`, dan `stok` yang tidak ada pada header. `commitShopRows()` lalu menulis angka nol tersebut ke produk yang sudah ada. Pola serupa ada pada Excel Etalase; PDF/Scan juga memetakan harga hasil ekstraksi yang kosong menjadi nol.

### Perbaikan
- `modules/business/shop-data-io-api.js`: parser CSV kini menghasilkan `undefined` untuk kolom harga/stok yang tidak ada pada header. Kontrak `commitShopRows()` yang sudah mendukung partial update dipertahankan: `undefined`/`null` tidak menimpa data lama.
- `modules/shop/cobek-io.js`: parser Excel Etalase membedakan kolom yang tidak ada (`undefined`) dari kolom yang ada dan sengaja berisi `0` (tetap `0`). Adapter commit tetap menggunakan `commitShopRows()`.
- `modules/business/shop-pdf-import-ui.js` dan `modules/business/shop-scan-ui.js`: harga kosong/tidak terdeteksi tidak lagi dikirim sebagai `0`. Pengguna tetap dapat memasukkan `0` secara eksplisit lewat pratinjau.
- Pratinjau CSV dan Excel menyebutkan nilai yang dipertahankan ketika kolom sumber tidak tersedia, serta kolom yang akan diimpor.
- Produk baru tetap mendapat default nol untuk stok/harga yang memang tidak tersedia; perubahan ini hanya mencegah update parsial merusak nilai produk yang sudah ada.

## 2. Tes perilaku dan bukti kode lama

- Tes baru/ditambah: `tests/shop-data-io-csv-import.test.js`, `tests/import-shop-excel-header-alias.test.js`, `tests/shop-import-partial-preserve.test.js`.
- Tes terarah ketiga file: **32/32 PASS**.
- Skenario CSV: produk lama stok 40, harga beli Rp8.000, harga jual Rp12.000; file hanya memuat `nama,harga_jual` dengan Rp13.000. Hasil: stok 40 dan harga beli Rp8.000 tetap, harga jual menjadi Rp13.000.
- Skenario Excel identik: hasilnya mempertahankan stok, harga beli, dan diskon lama; hanya harga jual berubah.
- PDF dan Scan/OCR: bila harga hasil ekstraksi kosong, adapter tidak mengirim field harga; commit tidak menghapus harga produk lama.
- Nilai nol eksplisit tetap bisa diterapkan jika kolom memang ada dan berisi `0`.
- Tes regresi yang sama dijalankan pada kode R8 sebelum perubahan: **4 tes baru FAIL**, sementara 28 tes yang menguji perilaku lama tetap PASS. Ini membuktikan empat jalur yang diperbaiki sebelumnya dapat mereproduksi masalah.

## 3. Pipeline build dan full test

- Build: **PASS**, `s2854-chat-aksi-bayar-lunasi-titipan-renov-stok-2973`.
- Full suite: **10.646 total, 10.645 lulus, 0 gagal, 1 dilewati, 0 cancelled**.
- Full suite memakai 32 shard dan satu worker file per shard. Checkpoint diverifikasi: **32/32 shard PASS**, 1.678 file tes.
- `verify-window-expose`: **PASS**, 86 modul yang dipakai lewat `data-action` semuanya diekspos.
- `verify-bundle-freshness`: **PASS**, bundle A/B segar.
- `refresh-file-hashes.py --write` dan verifikasi ulang: **52 entri valid, 0 basi, 0 hilang**.
- `node --check` pada seluruh source JS yang disentuh: **PASS**.
- ESLint pada file JS yang disentuh dengan mode `--quiet`: **PASS**, tanpa error.

## 4. File yang berubah pada R10

- `modules/business/shop-data-io-api.js`
- `modules/shop/cobek-io.js`
- `modules/business/shop-pdf-import-ui.js`
- `modules/business/shop-scan-ui.js`
- `tests/shop-data-io-csv-import.test.js`
- `tests/import-shop-excel-header-alias.test.js`
- `tests/shop-import-partial-preserve.test.js` (baru)
- File hasil build, sinkronisasi versi, dan hash yang dihasilkan pipeline build.

## 5. Temuan yang tetap terbuka

### Paket berat berikutnya
- #71 — backup kustom parsial dan restore.
- #81 — arsip transaksi dengan saldo akun tetap sama dan transfer berpasangan.
- #88 + #95 — parser nominal dan kuantitas terpadu.
- #99 + #101 — sinkronisasi status lunas piutang Shop dan perubahan transaksi tertaut.

### Tes regresi yang belum dibuat
- #3, #7, #24, #27, dan #54.

### Keputusan pemilik yang tetap dihormati
- #55 tetap ditunda sesuai keputusan pemilik.
- #23, #2, dan #66b tidak diubah sesuai keputusan pemilik.
- Keputusan sebelumnya terkait NJOPTKP dan S18-SHOP-01 tetap dipertahankan.

## 6. Batas pengujian

- Tidak menjalankan E2E browser/Playwright atau uji UI manual pada perangkat.
- Tidak menjalankan `verify-release-ready.js` pada batch ini.
- ESLint dijalankan hanya pada file JS yang disentuh, bukan seluruh repository.
- Tidak menyatakan seluruh aplikasi sudah 0-gap; temuan dan tes regresi yang tersisa di atas masih terbuka.

## 7. Integritas patch akumulasi

- Patch: `PATCH-AKUMULASI-S18-S19-R10-BUILD2973.zip`.
- Isi: **126 file berubah, 91 file baru, 1 file dihapus** (217 entri ZIP termasuk manifest SHA-256).
- Root ZIP tetap `app-main/`; manifest SHA-256 memuat 216 file payload dan seluruh hash diverifikasi.
- Patch direkonstruksi di atas basis asli `app-main (25).zip` dan dibandingkan dengan working tree: **0 perbedaan** (mengabaikan file manifest patch yang memang dibuat khusus untuk ZIP).
- `HAPUS-FILE.txt` tetap satu-satunya sumber penghapusan: `modules/shop/modals.js`; R10 tidak menambah penghapusan.
