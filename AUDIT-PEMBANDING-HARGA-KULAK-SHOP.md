# Audit dan Implementasi — Pembanding Harga Kulak (Shop)

**Basis:** `app-main (25).zip` + patch kumulatif R20c / Build 3003  
**Hasil build:** Build 3008  
**Tanggal:** 30 November 2026  
**Prioritas:** integritas data → SSOT → kompatibilitas backup lama → UI → fitur baru

## 1. Ringkasan keputusan audit A–F

### A. Pemetaan entitas

| Entitas | Hasil pemeriksaan kode | Keputusan implementasi |
|---|---|---|
| `suppliers` | `D.produsen`, dibungkus `SupplierStore` (`modules/shop/generic/supplier-store.js`). Field yang sudah ada mencakup identitas/kontak/catatan serta `jarakKm` dan `biayaPerKm`. | **Pakai yang ada.** Tidak membuat `D.suppliers` atau store kedua. Syarat bayar dan lead time disimpan sebagai snapshot pada quote, karena merupakan syarat per penawaran dan harus tetap historis. |
| `supplierItems` | `product.hargaByProdusen[supplierId]`, dibaca oleh `PurchaseEngine.produsenPrice()` dan `produsenProducts()`. Pemeriksaan menemukan **12 file** pemakai lama. | **Pertahankan apa adanya.** Tidak mengganti relasi atau memigrasikan 12 pemakai. Peta ini tetap berisi harga aktual supplier terakhir yang dicatat; quote terpisah. |
| `purchaseQuotes` | Tidak ada koleksi quote sebelumnya. | **Entitas baru:** `D.purchaseQuotes`, append-only. Koreksi menambah entri baru dengan `supersedesQuoteId`; quote lama tidak ditimpa/dihapus. |
| `purchaseHistory` | `D.purchaseOrders` sudah menyimpan PO, supplier, biaya per unit, penerimaan dan referensi transaksi. | **Pakai yang ada.** Tidak membuat tabel riwayat pembelian kedua. Quote mengacu ke PO melalui `quoteId`; PO menyimpan snapshot quote. |

### B. Satuan dan konversi

- `product.satuan` adalah kandidat satuan dasar yang dipakai ulang. Ada 14 referensi satuan di modul Shop.
- `beratPerUnit` ditemukan pada 56 referensi di Shop, tetapi konteksnya adalah berat/logistik/pengiriman, bukan faktor konversi unit dagang. Karena itu tidak dipakai sebagai konversi paket ke satuan stok.
- Tidak ditemukan model konversi dagang terstruktur yang bisa dipakai ulang. Kata `konversi` yang ada di Shop sebelumnya tidak membentuk master konversi; kata `kemasan` yang ditemukan adalah kategori/komponen biaya, bukan isi paket.
- Setiap quote menyimpan `baseUnit`, `purchaseUnit`, `conversionFactor`, dan `bonusBaseQtyPerPackage`. Faktor boleh desimal dan harus lebih dari nol.
- Jika produk sudah memiliki `satuan`, quote wajib memakai satuan yang sama. Jika belum, user dapat membandingkan dengan satuan dasar eksplisit, lalu menetapkan satuan master melalui `ProductRepository.mutateSetField`. Pembuatan PO dikunci sampai satuan master tersedia dan cocok.
- Quote dengan satuan tidak cocok atau faktor invalid dikeluarkan dari peringkat dengan alasan eksplisit; engine tidak menebak konversi.

### C. Alur uang, stok, dan HPP

Alur yang digunakan:

1. Quote dipilih pada Pembanding Harga Kulak.
2. `ShopPurchaseCompare.createPOFromQuote()` memanggil `BusinessFlowPresenter.createPurchaseOrder()` yang sudah ada. PO disimpan di `D.purchaseOrders`, termasuk `quoteId`, `quoteSnapshot`, total biaya quote, jumlah paket, dan satuan.
3. Saat PO diterima, tetap digunakan `BusinessFlowPresenter.receivePurchaseOrder()` yang sudah ada. Stok bergerak melalui `ProductRepository.mutateStockDelta()`/`ShopInventoryLedger`; transaksi biaya dicatat melalui `FinanceTxSOT.create()`.
4. Untuk quote-PO, biaya total pesanan dialokasikan proporsional pada penerimaan parsial; penerimaan terakhir menyerap sisa pembulatan agar jumlah transaksi sama dengan total quote.
5. **Harga aktual baru ditulis saat penerimaan barang**, bukan saat quote dicatat atau PO dibuat. Harga master `hargaBeli` dan harga supplier `hargaByProdusen` diperbarui melalui `ProductRepository` berdasarkan biaya per satuan dasar yang dibulatkan ke Rupiah bulat. Selisih pembulatan disimpan di PO sebagai `costRoundingDelta`.
6. `ProfitEngine.analyzeSale()` menggunakan `unitCost` historis jika tersedia; `hargaBeli` master hanya fallback estimasi untuk transaksi baru. Karena itu penjualan historis tidak dihitung ulang, sementara penjualan berikutnya dapat mengambil harga aktual terakhir.

Tidak dibuat jalur stok, ledger, atau transaksi baru. Bila `FinanceTxSOT` menolak transaksi pada penerimaan quote-PO, jalur quote melakukan kompensasi stok dan mengembalikan status PO/harga; kegagalan kompensasi ditandai untuk rekonsiliasi.

**Batasan existing yang dipertahankan:** jalur PO lama memilih akun pertama dari `D.accounts`. Fitur ini memakai jalur tersebut dan tidak menambah pemilihan akun baru. Perubahan kebijakan akun memerlukan keputusan terpisah.

### D. Kompatibilitas, backup, dan build

- Default/migrasi memastikan `D.purchaseQuotes` dan `D.purchaseOrders` berbentuk array.
- Backup Shop menyertakan kedua koleksi. Validasi restore mengenali keduanya; backup lama tanpa `purchaseQuotes` tetap dapat dimuat dan koleksi baru default ke `[]`.
- Shop JSON export menyertakan PO dan quote. Import mode gabung menambah ID baru tanpa menimpa quote/PO lama dan melewati referensi produk/supplier yatim. Import mode timpa menolak quote/PO yang referensinya tidak ada.
- Modul engine dan UI didaftarkan pada `scripts/build.js` GROUP_B. Build 3008 menghasilkan bundle minified dan `index.html`/`app_production.html` sinkron.
- `node --check` pada source/bundle, ESLint file berubah, dan source-size strict menjadi gate verifikasi.

### E. Kepemilikan

- Quote menyimpan `ownershipSnapshot` dari `OwnershipEngine` ketika dicatat. Quote tidak menulis transaksi, stok, `hargaBeli`, atau laporan pribadi.
- Quote non-SELF boleh dicatat dan dibandingkan, tetapi pembuatan PO dari fitur ini dikunci. Alasan: jalur PO existing mencatat pengeluaran melalui akun keluarga dan belum memiliki pemisahan ownership belanja non-SELF yang terverifikasi. Ini lebih aman daripada mengarahkan belanja titipan ke laporan pribadi.
- Pemeriksaan ownership dilakukan kembali saat PO dibuat, sehingga perubahan klasifikasi produk setelah quote tidak melewati pengaman.

### F. Ambang dan aturan yang ditetapkan

| Aturan | Ambang/definisi | Alasan |
|---|---|---|
| Skor supplier | Tampil setelah minimal **5 PO selesai** dengan evaluasi kualitas, ketepatan kirim, dan retur lengkap. | Di bawah ambang tampil “data belum cukup”, bukan angka yang tampak presisi. |
| Kenaikan harga | Peringatan mulai **10%**, hanya jika produk, supplier, satuan dasar, satuan beli, faktor konversi, dan bonus sebanding. | Menghindari membandingkan kemasan berbeda. |
| Harga tidak wajar | Deviasi absolut minimal **30%** dari median minimal **3 quote historis sebanding**. | Ambang awal konservatif; alert hanya informasi, tidak mengubah data. |
| Ongkir besar | Ongkir minimal **20%** dari subtotal barang. | Peringatan biaya, bukan pengubah peringkat. |
| Lead time lama | Minimal **7 hari**. | Peringatan operasional. |
| Quote hampir kedaluwarsa | Berlaku sampai dalam **7 hari**. Quote kedaluwarsa tetap disimpan, tetapi tidak masuk peringkat. | Menjaga histori dan menghindari memilih quote kedaluwarsa. |
| Rupiah | `PurchaseCompareEngine.roundRupiah()` memakai `Math.round`; harga/biaya input Rupiah harus bulat. | Satu aturan pembulatan untuk mesin perbandingan dan PO. |
| Biaya tambahan | `PER_UNIT` per satuan dasar diterima (termasuk bonus); `PER_ORDER` sekali per pesanan; `PERCENT` atas subtotal barang sebelum diskon. | Basis biaya eksplisit, tidak mengasumsikan biaya per liter/per unit. |

Simulasi menghormati MOQ dan kelipatan, menguji ambang harga bertingkat, dan dapat membeli paket ekstra bila total pesanan menjadi lebih murah. Pemenang ditentukan dari total biaya seluruh paket yang harus dibeli, bukan harga paket termurah.

## 2. File implementasi utama

- `modules/shop/purchase-compare-engine.js` — mesin murni: validasi, normalisasi, simulasi, peringkat, tren, kenaikan/anomali harga, dan kecukupan skor.
- `modules/shop/purchase-compare-ui.js` — input quote, koreksi append-only, dashboard, perbandingan, detail supplier, evaluasi PO, dan riwayat harga.
- `modules/shop/business-flow-presenter-inventory.js` — metadata quote pada PO dan penerimaan melalui jalur PO existing.
- `modules/business/shop-data-io-api.js`, `modules/shared/backup-restore.js`, `modules/shared/features-helpers-global-security.js` — persistensi, backup, restore, dan migrasi aman.
- `modules/shop/cobek-io.js`, `index.html`, `app_production.html`, `scripts/build.js` — navigasi, UI, dan registrasi bundle.

## 3. Verifikasi

Hasil akhir verifikasi sesi Build 3008:

- **STATIC** — inspeksi source, pemetaan pemakai, validasi manifest, dan pemeriksaan struktur.
- **UNIT** — tes mesin konversi, biaya, MOQ/kelipatan, tier, pembulatan, kedaluwarsa, anomali, dan skor.
- **INTEGRATION** — quote → PO → penerimaan parsial → stok → transaksi → harga aktual/HPP; backup/restore dan Shop JSON lama/baru.
- **BROWSER** — harness browser 390×844 dengan data sintetis. Ini bukan pengujian terhadap backup pribadi atau akun produksi.

### Hasil tes final

| Label | Cakupan | Hasil |
|---|---|---:|
| UNIT | `purchase-compare-engine.test.js` — konversi, biaya, MOQ/kelipatan, tier, pembulatan, kedaluwarsa, peringkat, skor, tren, anomali | **13/13 PASS** |
| INTEGRATION | `purchase-compare-ui-and-po.test.js` — quote append-only, invarian tanpa efek ke harga/stok/transaksi/laba, PO parsial, penerimaan, rollback finance, non-SELF, satuan master, HPP | **7/7 PASS** |
| INTEGRATION | `purchase-compare-data-compatibility.test.js` — backup/restore, Shop JSON lama/baru, merge, orphan references, ekspor, markup/dispatcher | **6/6 PASS** |
| BROWSER | Harness UI sintetis pada viewport **390×844** | **PASS** — quote tersimpan, peringkat total biaya benar (Rp206.000), PO dibuat; sebelum penerimaan harga master/stok tidak berubah; `scrollWidth=390`, 0 page error |
| FULL SUITE | `scripts/run-full-test.js`, 32 shard | **10.390 tests: 10.389 PASS, 0 FAIL, 1 SKIPPED; 32/32 shard PASS** |

### Gate rilis

| Gate | Hasil |
|---|---|
| Build/minify 3008, `node --check` bundle, bundle freshness | **PASS** |
| Version integrity, SOT integrity, HTML mirror, SW cache | **PASS** — `?v=3008` / `kw-cache-v3008` |
| Delete manifest, patch contamination/integrity, lockfile | **PASS** |
| Window expose, no inline handler/event attributes | **PASS** |
| Docs sync, PWA recovery, runtime/listener lifecycle | **PASS** |
| Release hardening, release firewall | **PASS** — firewall 10/10 |
| Reproducible build | **PASS** — 5 artifact identik pada versi 3008 |
| Test-runner determinism | **PASS** — 3 run shard identik |
| Source-size strict | **PASS** — 3 file lama melewati 1.600 baris tetapi masih dalam cap allowlist |
| ESLint file berubah dan seluruh file fitur baru | **PASS** |
| ESLint seluruh repo / wrapper `verify-release-ready.js` | **BELUM TERVERIFIKASI** — `eslint . --quiet` melewati batas waktu 600 detik; wrapper release-ready juga timeout pada 300 detik sebelum mencetak hasil gate. Tidak ada error lint yang dilaporkan; ini bukan klaim full-repo lint PASS. |

## 4. Batas verifikasi dan risiko tersisa

- Tidak ada backup terbaru/pribadi yang dipakai untuk pengujian; tidak ada data pribadi yang disalin ke patch.
- Browser 390×844 memeriksa tampilan dan aksi pada harness sintetis yang memuat source UI aktual; dispatcher dan layanan bisnis diberi stub. E2E penuh terhadap backup aktual/akun produksi tidak diklaim.
- Non-SELF PO sengaja belum dibuka sampai kebijakan pencatatan pengeluaran dan kepemilikan tersedia.
- Produk legacy tanpa `satuan` harus menetapkan satuan dasar master sebelum quote dapat diteruskan menjadi PO.
- Akun penerimaan PO tetap mengikuti perilaku existing (akun pertama); tidak diubah dalam sesi ini.
- Full-repo ESLint dan wrapper `verify-release-ready.js` belum selesai karena timeout; lint file berubah lulus dan seluruh structural/runtime release firewall lulus.

