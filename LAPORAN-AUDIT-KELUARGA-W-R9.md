# Laporan pengerjaan audit Keluarga W — R9 (temuan #44 + #51)

**Basis:** `app-main (25).zip` + patch akumulatif R4 sampai R8.  
**Build akhir:** `s2854-chat-aksi-bayar-lunasi-titipan-renov-stok-2972`.  
**Status batch:** temuan #44 dan #51 ditangani pada source, tes perilaku, dan build. Ini bukan klaim bahwa seluruh daftar audit aplikasi sudah 0-gap.

## 1. Keputusan konsistensi nilai aset

Audit menawarkan dua pilihan untuk laporan: menampilkan nilai penuh dengan label eksplisit, atau menampilkan porsi sendiri. Batch ini menerapkan rekomendasi audit: **porsi sendiri**, agar seluruh angka finansial aset konsisten dengan `Aset.totalValue()` dan Kekayaan Bersih. Keputusan ini tidak mengubah data tersimpan (`D.assets`, `owners`, modal, atau nilai aset penuh); yang berubah adalah proyeksi/perhitungan agregat dan angka yang ditampilkan pada ringkasan.

## 2. Temuan #44 — Performa Investasi dan Dashboard

- Ditambahkan `Aset.ownAssets()` sebagai helper populasi SSOT: hanya aset `SELF` (termasuk legacy/default), dan mengecualikan aset `_migratedToInvestmentId` serta `investmentId`.
- `Aset.selfOwnedNilai(a, nilai)` sekarang dapat menghitung porsi sendiri dari nominal apa pun, bukan hanya `a.nilai`; tetap memakai `MultiOwnerEngine.selfOwnedValue()` dan fallback kompatibel jika engine belum tersedia.
- `Aset.totalValue()` memakai kedua helper tersebut sehingga filter/populasi tidak lagi diduplikasi.
- `Aset.renderDashboard()` menghitung nilai pasar, nilai buku/modal, dan komposisi kategori berdasarkan porsi sendiri.
- `Aset.investmentPerformance()` memakai populasi yang sama dan menskalakan nilai serta modal dengan porsi yang sama. ROI tetap proporsional; gain/loss nominal, bobot yield, serta `best/worst` tidak lagi mengambil nilai pemilik lain atau aset yang sudah dihitung di Holding.
- Dampak ke pemakai `InvestmentPlannerAPI` yang masih membaca `investmentPerformance()` ikut konsisten tanpa mengubah kontrak API.

## 3. Temuan #51 — Laporan, Insight, Penyusutan, dan Proyeksi

- `LaporanAset.nilaiAset()`, `daftarAset`, `ringkasanKekayaan`, dan `penyusutan()` menggunakan `Aset.ownAssets()`.
- Nilai pasar, modal/nilai buku, akumulasi penyusutan, dan nilai buku penyusutan diskalakan memakai `Aset.selfOwnedNilai()`.
- `Penyusutan.renderList()` hanya menampilkan populasi aset yang masuk Total Aset; angka nilai buku dan akumulasi ditampilkan sebagai porsi sendiri.
- `AssetInsight.compute()` dan `AssetInsight.render()` memakai populasi dan nilai yang sama. Performa terbaik/terburuk menghitung nilai serta modal porsi sendiri.
- `predictAssetValue()` mengembalikan nilai saat ini dan proyeksi nilai buku dalam porsi sendiri, bukan nilai penuh aset patungan.
- `PenyusutanAI._assets()` memakai populasi yang sama; rekomendasi AI tidak lagi memuat aset non-SELF atau aset yang sudah dihitung di Holding.
- `LaporanAset.riwayatTransaksi()` dibatasi ke akun dari populasi aset yang sama, menjumlahkan nominal secara numerik (termasuk nominal string numerik), dan mengecualikan transaksi `hitungKas:false`.

## 4. Tes perilaku dan bukti kode lama

- Tes baru: `tests/s19-r9-asset-ownership-population.test.js` — **6/6 PASS**.
- Tes R9 yang sama pada basis bersih + R8 sebelum perubahan R9: **6/6 FAIL**, membuktikan regresi benar-benar mengunci perilaku baru.
- Tes regresi aset/ownership/performa/penyusutan terkait yang dijalankan bersama: **38/38 PASS**.
- Skenario utama: aset patungan 60/40, nilai Rp1.000.000, modal Rp800.000 menghasilkan nilai milik sendiri Rp600.000, modal Rp480.000, gain Rp120.000. Aset termigrasi, tertaut ke Holding, dan INVESTOR dikecualikan dari populasi yang sama.
- Riwayat laporan diuji dengan nominal number/string dan transaksi `hitungKas:false`; hasil masuk Rp3.000, keluar Rp500, dan 3 transaksi yang dihitung.

## 5. Pipeline build dan full test

- Build: **PASS**, `s2854-chat-aksi-bayar-lunasi-titipan-renov-stok-2972`.
- Full suite: **10.641 total, 10.640 lulus, 0 gagal, 1 dilewati, 0 cancelled**.
- Full suite dijalankan melalui 32 shard, batas satu test-file worker per shard. Semua checkpoint digunakan ulang oleh pemanggilan verifikasi kedua; agregat tetap PASS. Manifest memuat 1.677 file tes.
- `verify-window-expose`: **PASS**, 86 modul yang dipakai lewat `data-action` semuanya diekspos.
- `verify-bundle-freshness`: **PASS**, bundle A/B segar.
- `refresh-file-hashes.py --write`: dijalankan; metadata hash disegarkan.
- `node --check` untuk seluruh source JS yang diubah dan bundle hasil build: **PASS**.
- ESLint pada seluruh file JS yang diubah: **PASS**, 0 error.

## 6. Temuan yang tetap terbuka

### Paket berat berikutnya
- #68: impor CSV Shop parsial yang berisiko menghapus stok/modal.
- #71: backup kustom parsial dan restore.
- #81: arsip transaksi dengan saldo akun tetap sama dan transfer berpasangan.
- #88 + #95: parser nominal dan kuantitas terpadu.
- #99 + #101: sinkronisasi status lunas piutang Shop dan perubahan transaksi tertaut.

### Tes regresi yang belum dibuat
- #3, #7, #24, #27, dan #54.

### Keputusan pemilik yang tetap dihormati
- #55 tetap ditunda sesuai keputusan pemilik.
- #23, #2, dan #66b tidak diubah sesuai keputusan pemilik.
- Keputusan sebelumnya terkait NJOPTKP dan S18-SHOP-01 tetap dipertahankan.

## 7. Batas pengujian

- Tidak menjalankan E2E browser/Playwright atau uji UI manual pada perangkat.
- Tidak menjalankan `verify-release-ready.js` pada batch ini.
- ESLint dijalankan hanya pada file yang diubah, bukan seluruh repository.
- Tidak menyatakan seluruh aplikasi sudah 0-gap; daftar paket berat dan tes regresi di atas masih terbuka.

## 8. Ukuran file sumber yang disentuh

- `modules/asset/aset.js`: 1.533 baris.
- `modules/asset/aset-reports.js`: 517 baris.
- `modules/asset/aset-misc.js`: 973 baris.
- `modules/asset/penyusutan-ai-widget.js`: tetap di bawah 1600 baris.

Semua file sumber yang disentuh tetap di bawah ambang 1.600 baris.
