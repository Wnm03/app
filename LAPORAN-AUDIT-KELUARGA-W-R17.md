# Laporan Audit Keluarga W — R17 (Temuan #100 dan #102)

**Basis:** `app-main (25).zip` + patch kumulatif R16 Build 2993  
**Hasil:** perbaikan R17 diterapkan dan diuji; Build 2997  
**Cakupan:** Shop — snapshot HPP Order dan validasi harga/diskon produk  
**Batas:** bukan sertifikasi seluruh aplikasi; E2E browser/perangkat dan `verify-release-ready.js` belum dijalankan.

## Ringkasan temuan

### #100 — HPP historis saat edit Order

**Gap terkonfirmasi pada R16:** `Order.computeTotals()` sudah membaca `it.unitCost`, tetapi `Order.openEditModal()` membentuk ulang `Order.items` hanya dengan `productId`, `qty`, dan `hargaOverride`. Akibatnya `unitCost` historis hilang saat modal edit dibuka. Ketika harga beli katalog berubah, estimasi laba Order menggunakan HPP terbaru, sedangkan `recordShopSale()` masih dapat mempertahankan HPP lama dari baris penjualan sebelumnya. Nilai `profit` dan `totalCogs` menjadi tidak konsisten.

**Perbaikan R17:**
- `openEditModal()` memulihkan `unitCost` dari snapshot setiap item.
- Untuk data yang memiliki `cogs` tetapi belum memiliki `unitCost`, nilai per unit dipulihkan dari `cogs / qty` bila qty valid.
- Saat menyimpan Order, setiap baris menyertakan `unitCost` dari `modalUnit`; `recordShopSale()` menghitung `cogs` dari snapshot tersebut.
- Baris baru tetap memakai HPP produk saat transaksi dibuat; baris lama tetap memakai snapshot historis.

**Batas data lama:** transaksi lama yang tidak menyimpan `unitCost` maupun `cogs` tidak memiliki bukti HPP historis per item. Untuk data seperti itu, fallback ke harga beli katalog saat ini tetap diperlukan dan tidak dapat dianggap sebagai rekonstruksi HPP historis yang terverifikasi.

### #102 — Validasi diskon dan harga produk

**Kondisi R16:** form Etalase dan repository telah memiliki sebagian validasi harga/diskon. Namun repository menerima nilai kosong/non-numerik tertentu melalui konversi `Number()`, jalur Etalase masih memiliki fallback `Object.assign()` mentah ketika repository menolak, dan `Order.computeTotals()` belum membatasi harga dasar serta diskon produk dari data katalog lama/impor yang korup.

**Perbaikan R17:**
- Repository menolak harga/diskon yang kosong, bukan angka, non-finite, negatif, atau melewati batas yang berlaku. `hargaReseller: null` tetap diperbolehkan sebagai nilai “belum diisi”.
- Etalase berhenti dan menampilkan alasan jika `ProductRepository.createProduct()` atau `updateProduct()` menolak; tidak ada fallback mutasi mentah.
- `Order.computeTotals()` menormalkan harga dasar menjadi finite dan minimal 0, serta diskon produk ke rentang 0–100 sebelum menghitung harga jual baris. Data katalog rusak tidak lagi menghasilkan `lineTotal` atau subtotal negatif.

## File kode yang diubah

- `modules/shop/cobek-order.js`
- `modules/shop/cobek-etalase.js`
- `modules/shop/generic/product-repository.js`

Tes baru:
- `tests/s19-r17-shop-hpp-price-validation.test.js` — 6 tes, termasuk satu tes `[baca-sumber]` untuk fail-closed Etalase.

## Bukti pengujian

- Tes baru R17: **6/6 PASS**.
- Baseline R16 Build 2993: **5/6 gagal** pada revisi terakhir tes; tes yang tersisa lolos karena menguji perilaku historis yang memang sudah ada di R16. Kegagalan baseline mencakup hilangnya `unitCost` saat edit, tidak membawa snapshot saat menyimpan, harga/discount korup, validasi repository, dan bypass Etalase.
- Keluarga Shop + regresi R terkait: **622/622 PASS** pada run terfokus sebelumnya. Tes baru kemudian diperkuat dari source check menjadi tes runtime `openEditModal`; full suite dijalankan ulang setelah perubahan tes tersebut.
- Full suite akhir: **10.689 tes, 10.688 PASS, 0 FAIL, 1 SKIPPED**, 32/32 shard PASS, 0 cancelled, 0 todo. Semua shard memakai fingerprint manifest yang sama.
- `node --check` pada ketiga source dan tes: PASS.
- ESLint fokus pada tiga source dan tes R17: PASS.
- Build: **2997 PASS**, bundle A 1.199,6 KB dan bundle B 2.703,3 KB, esbuild minification aktif.
- `verify-window-expose.js`: PASS (86 modul).
- `verify-bundle-freshness.js`: PASS.
- `verify-version-integrity.js`: PASS (`?v=2997`, `kw-cache-v2997`).
- `verify-reproducible-build.js`: PASS (5 artefak byte-identical).
- `sync-docs.js` + `verify-docs-sync.js`: PASS (17 aset).
- `verify-delete-manifest.js`: PASS (12 path).
- `verify-patch-contamination.js`: PASS.
- `refresh-file-hashes.py`: 52 valid, 0 stale, 0 missing.

## Peringatan dan batas verifikasi

- `docs/AUDIT_MATRIX.md` memiliki coverage baseline yang usang (jumlah file/JS/MD/JSON/CSS); build memberi warning tetapi tetap selesai.
- Ada 3 source besar yang sudah melewati 1.600 baris: `modules/vehicle/servis.js`, `modules/shared/features-helpers-global-security.js`, dan `build.js`; warning lama, tidak diubah pada R17.
- `verify-release-ready.js` belum dijalankan pada R17.
- E2E browser dan perangkat nyata belum dijalankan. Tes `openEditModal` menggunakan harness DOM terisolasi, bukan browser penuh.

## Status

Temuan #100 dan #102 ditutup untuk jalur yang diuji. R17 mempertahankan patch kumulatif R1–R16 di atas basis `app-main (25).zip`. Tidak ada klaim bahwa seluruh aplikasi sudah bebas gap.
