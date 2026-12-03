# PATCH S2924 — Pembanding Harga Kulak memakai harga REAL dari pembelian stok per supplier (build 3079 → 3080), AKUMULASI S2918–S2923 + S2924

Terapkan di atas baseline `app-main.zip` build 3073 (timpa file dengan nama sama). KUMULATIF: memuat seluruh isi S2918–S2923; tidak perlu patch terpisah. Hanya file yang berubah/baru dibanding baseline 3073.

## 1. Hasil audit (bukti dari `backup-keluarga-W-2026-12-03-KOREKSI-23061.json`)
| # | Temuan | Bukti |
|---|---|---|
| 1 | Pembanding hanya membaca `D.purchaseQuotes` (penawaran manual). Pembelian yang benar-benar terjadi tidak ikut. | Backup: `purchaseQuotes` = 0, `purchaseOrders` = 0 → seluruh 33 barang tampil "tanpa pembanding", walau ada 18 transaksi pembelian stok. |
| 2 | Harga real per supplier tersimpan di `tx.stockItems[{productId,qty,hargaBeli,produsenId}]` dan `po.receipts[]`, tidak pernah dibaca fitur banding. | 13 transaksi punya rincian per barang+supplier. |
| 3 | `product.hargaByProdusen` hanya harga TERAKHIR, tanpa tanggal/riwayat; kenaikan harga nyata tak terdeteksi. | Mis. cobek 23-24cm andan 20.000 → 22.000 (+10%, 31 Okt) tidak muncul di "Harga kulak naik". |
| 4 | Transaksi format lama tidak punya rincian harga/supplier per barang. | 5 dari 18 transaksi stok (3 untuk barang yang masih ada). Tidak ditebak dari total; dikeluarkan dengan alasan. |
| 5 | Total transaksi ≠ jumlah rincian. | 20 Okt 2026: total Rp100.000, rincian Rp111.000 (selisih −Rp11.000; selo merah). Diberi peringatan. |
| 6 | Harga master supplier bisa menyimpang dari pembelian terakhir. | Cobek 19-20cm selo merah: master Rp15.000, pembelian terakhir Rp13.000 (1 Jul). Diberi peringatan. |
| 7 | Bug: `priceAnomalies` membagi riwayat dengan faktor saja tapi nilai terkini dengan faktor+bonus → deviasi palsu untuk penawaran berbonus. | Diperbaiki + tes regresi. |
| 8 | Ketidakkonsistenan dashboard: "Barang tanpa pembanding" memakai `quotes` mentah (termasuk supplier terhapus), "Peluang hemat" memakai `validQuotes`. | Disamakan memakai penawaran valid + supplier terdaftar. |

## 2. Perubahan (hanya baca; tidak ada tulis ke stok/kas/harga master/laba)
`modules/shop/purchase-compare-engine.js` (fungsi murni baru): `realPurchases()`, `compareReal()`, `realPriceIncreases()`; perbaikan `priceAnomalies`.
- Sumber: transaksi `expense` ber-`stockItems` + `po.receipts`. Transaksi penerimaan PO (`shopPurchaseId`) dilewati agar tidak dobel. Baris ganda produk+supplier dalam 1 transaksi digabung tertimbang.
- PO: harga = `receipt.amount / qty` (sudah termasuk ongkir/biaya quote). Transaksi stok: harga barang per satuan stok, belum termasuk ongkir.
- Peringkat: harga pembelian TERAKHIR per supplier (tie-break rata-rata tertimbang, lalu yang terbaru). Ditampilkan juga jumlah pembelian, rata-rata tertimbang, terendah/tertinggi, perubahan % vs pembelian sebelumnya.
- Peringatan: pembelian terakhir ≥ 90 hari (`staleDays`), selisih total transaksi vs rincian, harga master berbeda dari pembelian terakhir.
- Dikeluarkan dengan alasan eksplisit: format lama, tanpa supplier, harga/jumlah/tanggal tidak valid, supplier tidak ada di master.

`modules/shop/purchase-compare-ui.js`: blok "Harga beli nyata dari pembelian stok" tampil di atas hasil penawaran (tetap muncul walau satuan dasar belum ditetapkan atau belum ada penawaran); dashboard (kenaikan nyata, peluang hemat nyata, barang tanpa pembanding); detail supplier ("Harga beli nyata terakhir"); riwayat harga ("Riwayat pembelian nyata").

## 3. Hasil pada backup nyata (hitung ulang engine, bukan klaim browser)
10 barang punya ≥2 supplier berharga nyata (mis. cobek 21-22cm selo merah Rp15.000 vs andan Rp18.000; lumpang 17-18cm selo merah Rp21.000 vs andan Rp30.000), 11 barang 1 supplier, 12 belum ada pembelian bersupplier.

## 4. Verifikasi
- Tes baru `tests/s2924-banding-kulak-harga-real.test.js` (11 tes) + tes pembanding lama: 48/48 lulus.
- Build 3080 (`node scripts/build.js`): bundle a/b diminify, sintaks bundle valid, index/app_production/sw sinkron; `scripts/refresh-file-hashes.py --write` dijalankan.
- Seluruh tes per shard (32 shard): 31 shard lulus penuh; 1 gagal: `service-empty-catch-v22` — "empty catch" di `e2e/s2923-ambang-bbm-pengaturan.js:27 dan :97` (file dari patch S2923, bukan perubahan S2924; belum diperbaiki).

## 5. Batas
- Belum diuji di browser/HP nyata; ESLint dan gate rilis penuh (firewall, source-size, reproducible build) belum dijalankan.
- Urutan memakai harga pembelian terakhir; belum ada deteksi anomali harga (outlier) dari pembelian nyata — mis. muntu andan Rp4.000 pada 22 Sep (biasanya Rp2.500–3.000) tidak ditandai.
- Transaksi format lama tidak dipakai (tidak ada rincian). Backfill harga dari catatan/total butuh keputusan.
- `staleDays` = 90 hari adalah ambang awal, belum dapat diatur di Pengaturan.
