# Laporan Audit Keluarga W — R18 (Build 2998)

**Basis:** `app-main (25).zip` + patch kumulatif R17 Build 2997  
**Mode:** implementasi kumulatif, regression testing, build, dan integrity gates.  
**Status:** perubahan R18 selesai untuk temuan yang dapat dipastikan dari audit dan jalur yang diuji; bukan sertifikasi 0-gap seluruh aplikasi.

## Ringkasan hasil

R18 menutup tiga celah perilaku yang masih dapat direproduksi pada basis R17:

1. **S18-SHOP-01 — return parsial bertahap:** sebelumnya satu return `POSTED` menutup return berikutnya untuk sale yang sama. `returnSale()` kini menghitung kuantitas yang sudah diretur per produk, mendukung beberapa request parsial dengan `returnId`, menolak kuantitas yang melebihi sisa, dan menjaga retry idempoten.
2. **S18-SHOP-02 — approval opname multi-line:** validasi awal sudah ada, tetapi kegagalan saat mutasi berjalan masih dapat meninggalkan baris sebelumnya berubah. `approveOpname()` kini menyimpan snapshot dan melakukan rollback seluruh stok, ledger, adjustment, dan audit bila salah satu baris gagal atau melempar exception.
3. **S18-LOG-01 — laba Order pada AI Daily Briefing:** `deliverySummary.profit` sebelumnya masih dihitung dari total order tanpa HPP. Untuk order Shop yang memiliki snapshot `profit`, briefing kini memakai laba tersimpan tersebut; basis margin memakai penjualan bersih tanpa ongkir. Estimasi biaya pengiriman tetap tersedia terpisah.

Housekeeping: `docs/AUDIT_MATRIX.md` dan tes kontraknya disinkronkan ke inventaris saat ini.

## Detail implementasi

### S18-SHOP-01 — return parsial kumulatif dan idempoten

File: `modules/shop/shop-sot-governance.js`.

- `returnSale(saleId, { returnId, qtyByProduct })` mendukung beberapa retur untuk satu sale.
- Kuantitas yang telah diretur dijumlahkan per `productId`; request di atas sisa ditolak sebelum mutasi.
- `returnId` menjadi kunci idempotensi eksplisit. Jika tidak diberikan, payload menjadi request key deterministik sehingga retry payload yang sama tidak menggandakan stok.
- Mutasi stok dan ledger bersifat all-or-nothing untuk satu request; kegagalan pada salah satu produk mengembalikan seluruh state yang disentuh.
- `sale.returnStatus` mempertahankan nilai kompatibel lama `PARTIAL_OR_FULL`; `sale.returnCompletionStatus` baru memberi status `PARTIAL` atau `FULL`.
- COGS reversal dihitung dari snapshot `unitCost`/`cogs` item penjualan, termasuk bila sale memiliki beberapa baris untuk produk yang sama.

### S18-SHOP-02 — approval opname atomik

File: `modules/shop/shop-sot-governance.js`.

- Preflight seluruh baris tetap dipertahankan.
- Snapshot produk, ledger, adjustment, dan audit dibuat sebelum loop.
- Jika `adjustStock()` gagal atau melempar di baris tengah, semua mutasi dari request approval itu dipulihkan dan opname tetap `COUNTING`.
- Idempotency key opname tidak berubah.

### S18-LOG-01 — sumber laba yang benar

File: `modules/ai/ai-service.js`.

- Daily Briefing menggunakan `order.profit` sebagai laba snapshot yang sudah memperhitungkan HPP.
- Basis penjualan untuk margin memakai `subtotal - diskonEfektif`, tanpa ongkir.
- Rincian estimasi pengiriman tetap berada pada bagian `deliverySummary` dan tidak dicampur ulang ke laba order.
- Bila snapshot laba tidak tersedia, fallback `LogisticsEngine.deliverySummary()` tetap digunakan.

## Temuan yang sudah tertangani di rantai R1–R17

Pemeriksaan ulang source dan tes R18 tidak menemukan kebutuhan untuk menulis ulang perbaikan yang sudah ada. Di antaranya:

- #100 dan #102 ditutup R17.
- #103–#107 sudah memiliki mitigasi/perbaikan pada rantai sebelumnya: margin Shop tanpa ongkir, penerimaan PO dengan akun SELF dan rollback, ledger penerimaan barang, validasi stok komponen bundel, dan transport rekomendasi harga tidak mengambil harga BBM per liter.
- Kandidat S18 untuk AI load/default state, AutoKat retry, backup restore/health, Dashboard Hub visibility/storage, Vehicle DB seed, OCR import, PO batch result, arah transfer, stock adjustment evidence, logistics double-count, route costing, dan kapasitas kendaraan telah memiliki implementasi dan tes regresi di source kumulatif.

Catatan penting: angka **133** dari hitungan sebelumnya bukan jumlah bug terbuka yang tervalidasi. Angka itu menjumlahkan temuan historis dan kandidat Putaran 18 tanpa mengurangi perbaikan R1–R16 serta tanpa memisahkan kandidat gugur/observasi. R18 tidak mengklaim seluruh 133 item sebagai bug aktif.

## Tes baru dan baseline

- `tests/s19-r18-shop-partial-return.test.js`: **5/5 PASS**.
- Tes S18 Shop 02 + LOG 01: **8/8 PASS** setelah perubahan.
- Baseline R17 untuk tes Shop 02 + LOG 01: **3 gagal dari 8** (dua rollback opname dan laba snapshot).
- Baseline R17 untuk tes return parsial: **4 gagal dari 5**.
- Focused S18 + S19 R1–R18: **305/305 PASS**.
- Full suite: **10.696 tes, 10.695 PASS, 0 FAIL, 1 SKIPPED**, 32/32 shard PASS dengan satu fingerprint manifest yang sama.

## Build dan integrity gates

- Build **2998 PASS**, minifikasi esbuild aktif.
- Bundle A: 1.199,6 KB; Bundle B: 2.703,9 KB.
- `verify-window-expose.js`: PASS (86 modul).
- `verify-bundle-freshness.js`: PASS.
- `verify-version-integrity.js`: PASS (`?v=2998`, `kw-cache-v2998`).
- `verify-reproducible-build.js`: PASS (5 artefak byte-identical).
- `verify-docs-sync.js`: PASS (17 file).
- `verify-delete-manifest.js`: PASS (12 path).
- `verify-patch-contamination.js`: PASS.
- `refresh-file-hashes.py`: 52 valid, 0 stale, 0 missing.
- ESLint fokus dan `node --check` pada source/tes berubah: PASS.

## Batas verifikasi

- E2E browser/perangkat nyata belum dijalankan pada R18. Tes return dan opname memakai harness runtime terisolasi; tidak ada klaim uji perangkat pengguna.
- `verify-release-ready.js` dicoba, tetapi proses melewati batas waktu eksekusi sebelum mengeluarkan hasil akhir; status gate tersebut belum diketahui.
- Tiga file lama masih melewati ambang 1.600 baris: `modules/vehicle/servis.js`, `modules/shared/features-helpers-global-security.js`, dan `build.js`. Build memberi warning non-blocking.
- Temuan historis yang belum punya bukti status satu-per-satu tidak dinyatakan tertutup hanya karena full suite lulus. Status akhir per temuan tetap perlu dipetakan pada matriks kumulatif.
