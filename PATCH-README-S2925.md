# PATCH S2925 — Alat ralat "pindah produk pada catatan pembelian" (build 3080 → 3082), AKUMULASI S2918–S2924 + S2925

Terapkan: ekstrak `app-main.zip` (build 3073), timpa isi patch ini (patch menang). KUMULATIF: memuat S2918–S2924. Hanya file berubah/baru. Catatan versi: `scripts/build.js` dijalankan dua kali pada sesi ini (setelah perbaikan S2206), jadi versi akhir **3082**, bukan 3081. Setelah menimpa, jalankan `python3 scripts/refresh-file-hashes.py --write`.

## Perubahan
- `modules/shop/purchase-reassign-engine.js` (BARU, `PurchaseReassignEngine`): `normalizeSpec`, `plan` (murni, dry-run), `apply` (atomik: snapshot → ubah lewat gerbang → verifikasi invarian → 1 audit → save; gagal = rollback penuh). Generik: aturan harga beli tepat (+ supplier opsional) → produk target atau nama produk baru.
- `modules/shop/purchase-reassign-ui.js` (BARU, `ShopPurchaseReassign`) + kartu di `index.html` (Pembanding Harga Kulak): Dry-run lalu Terapkan; Terapkan hanya untuk rencana yang sidik jarinya sama.
- `modules/shop/purchase-compare-ui.js`: render() memuat ulang kartu ralat.
- `scripts/build.js`: dua file baru di GROUP_B. Tes pin 365→367: s2252, s2391.
- Hasil build: bundle a/b, index/app_production/sw/docs, FILE-HASHES, FILE-MAP, COVERAGE.

## Perilaku (kenapa)
- Stok TIDAK diubah, penjualan/transfer lama TIDAK disentuh (stok fisik sudah benar; mutasi stok akan ditolak precheck dan memalsukan ledger).
- Yang diubah: `productId` + `name` pada `tx.stockItems`, `stockProductId` header lama bila menunjuk sumber (lewat `FinanceTxSOT.patchMetaById`; amount/tanggal/akun tidak tersentuh), produk baru (`ShopCanonicalWriter.create`, stok 0, hargaJual 0), `hargaByProdusen` (lewat gerbang ProductRepository).
- Harga master: dihitung dari pembelian nyata terakhir per supplier (`realPurchases`). Opsi "jangan timpa harga master yang ada". Harga master sumber dibersihkan hanya bila nilainya sama dengan harga yang dipindah dan tak ada pembelian sisa.
- Audit: 1 entri `PURCHASE_PRODUCT_REASSIGN` di `D.shopAuditTrail` (stockDelta 0), kunci idempoten dari sidik jari pemindahan. Tidak menulis ShopInventoryLedger.
- Idempoten: panggilan ulang = no-op.

## Hasil pada backup nyata (Muntu)
Pemetaan 2.500→muntu kecil (baru), 3.000→muntu sedang, 4.000→muntu besar: 36 pcs / 9 baris / 8 transaksi; kecil 5, sedang 19, besar 12; Muntu tersisa 0; stok semua produk identik. Harga terakhir sesudah: besar selo merah 4.000 & andan 3.500 (pembelian 28 Nov), sedang andan & selo merah 3.000, kecil andan 2.500.
Tidak diubah (dilaporkan): 34 pcs / 11 nota penjualan, transfer 5 pcs, override lokasi Muntu. Edit/hapus 8 transaksi yang dipindah kelak dicek terhadap stok produk tujuan, bisa ditolak: opname dulu.

## Verifikasi
- `tests/s2925-ralat-produk-pembelian.test.js`: 13 tes (termasuk backup nyata via env `S2925_BACKUP`, dilewati bila tidak diisi).
- Full suite 32 shard (`run-full-test.js`, bertahap): 31 shard lulus penuh; 1 gagal bawaan S2923: `service-empty-catch-v22` (`e2e/s2923-ambang-bbm-pengaturan.js:27,97`), belum diperbaiki.
- Sempat gagal akibat S2925 lalu diperbaiki: S2206 (assignment mentah `D.products=`) dan hash S256AU.
- ESLint pada file baru/diubah: 0 error (1 warning lama `_e` di purchase-compare-ui.js, bawaan S2924).

## Belum diuji / batas
- Belum diuji di browser/HP; UI (kartu, baris aturan dinamis, `data-onchange` pada pilihan target) belum pernah dirender.
- Gate rilis penuh (firewall, source-size, reproducible build) belum dijalankan.
- Hanya memindah catatan pembelian stok manual; PO dan transaksi penerimaan PO tidak dipindah (dilaporkan sebagai peringatan).
- Ralat ini belum diterapkan pada data Anda: ini langkah manual lewat UI setelah patch dipasang. Lakukan stok opname tiga ukuran setelahnya.
