# Patch — Financial Linked Investment / Dana Titipan Hardening

- Baseline: `keluarga-w` `0.85.10`, archive `app-main (6).zip`
- Data audit: `backup-keluarga-W-2026-12-04.json`
- Type: cumulative source + UI + tests + audit documentation
- Data migration: **NONE**
- Build/bundle: **RUN** — production build `s3130-hapus-aman-3169`; both bundles minified, syntax checked, HTML/service-worker versions synchronized

## Perubahan yang masuk patch

1. `DanaKelolaan.sumTitipanAset()` menghitung owner non-SELF yang settlement-nya `titipan`; owner berstatus `milik` tidak dihitung sebagai kewajiban titipan.
2. Aset hanya dikecualikan dari angka/detail titipan apabila link `investmentId` atau `_migratedToInvestmentId` menunjuk holding yang benar-benar ada, `fundSource === 'titipan'`, ber-ownership SELF, dan seluruh owner titipan beserta porsinya cocok. Link orphan atau holding dengan data owner belum cocok tidak membuat nominal titipan hilang.
3. `DanaKelolaan.sumTitipanInvestasi()` dan `listTitipan()` menghitung pokok per owner non-SELF yang settlement-nya `titipan`, memakai basis biaya holding dan pembulatan yang sama dengan `_syncTitipanDebt()`. Porsi SELF dan owner berstatus `milik` dikecualikan.
4. `Aset._syncOwnerDebts()` tidak lagi membuat/mengubah/menghapus debt dari aset yang sudah ditautkan/dikonversi ke holding. Baris lama sengaja dipertahankan sampai rekonsiliasi pembayaran ditangani secara eksplisit.
5. `TitipanReconcile._expectedFromAssets()` tidak lagi mengharapkan debt kanal aset bila holding tertaut valid dan komposisi owner/porsinya sama. `checkSyncInvariants()` mendeteksi pasangan debt aktif lintas kanal aset–holding untuk owner yang sama, termasuk tautan migrasi. Hasil disertakan dalam `checkAll()` melalui `syncInvariants`; diagnostik tidak memutasi data.
6. Tes regresi baru untuk owner titipan vs milik, link valid/migrasi, guard sinkronisasi aset, dan konflik debt lintas kanal.
7. P1 — alokasi hasil investasi manual per instrumen: tombol `⚖️ Alokasi` tersedia pada transaksi dividen dan jual yang memiliki hasil terealisasi. Profit hanya bersumber dari dividen atau capital gain jual positif yang sudah terealisasi; unrealized gain dan pokok tidak dapat dialokasikan. Nominal dimasukkan manual per owner dan disimpan dalam `D.investmentOwnerAllocations` beserta snapshot nama/porsi owner.
8. P1 — alokasi kerugian jual: transaksi jual dengan realized loss dapat dialokasikan manual per owner, dengan catatan perjanjian instrumen wajib. Catatan perjanjian disimpan pada holding dan disalin ke setiap catatan alokasi sebagai snapshot. Tidak ada rasio kerugian yang diasumsikan otomatis.
9. Proteksi ledger alokasi: alokasi kumulatif tidak boleh melebihi hasil terealisasi sumber. Penghapusan sumber/holding yang sudah punya alokasi ditolak. Perubahan transaksi yang akan membuat alokasi historis melebihi laba/rugi terealisasi ditolak dan di-rollback.
10. Alokasi ini adalah catatan pembagian hasil, **bukan transfer/pembayaran kas**. Pembayaran aktual ke owner tetap dicatat terpisah di Keuangan agar tidak terjadi transaksi kas ganda.
11. Modal alokasi baru menambah satu elemen `MODAL_HTML`; rentang writer di `index.html` dan `app_production.html` diperluas menjadi `0-103` dan gate modal index kembali lulus.

## Hasil pengujian

- Tes terpilih sebelum patch P0: 133/133 PASS.
- Tes finansial terkait setelah patch P0: 1.321/1.321 PASS (142 file test).
- Tes regresi terarah setelah patch P0: 170/170 PASS (12 file test).
- Tes investasi + titipan + owner setelah akumulasi P1: 1.504/1.504 PASS (163 file test).
- Tes UI/modal terkait: 48/48 PASS (5 file test; sebagian tes investasi sudah termasuk suite 1.504).
- `modal-html-index-drift.test.js`: PASS setelah rentang modal diperluas.
- Tes baru P1 alokasi laba/rugi: 13/13 PASS (11 backend + 2 UI).
- ESLint pada file yang disentuh: 0 error, 22 warning. Warning tersisa berasal dari pola/berkas lama dan tidak ada error.
- Full test repo kumulatif dicoba, tetapi tidak selesai dalam batas waktu eksekusi (berhenti saat sekitar 3.415 tes tercatat, tanpa ringkasan akhir). Karena itu full suite **belum terverifikasi** dan tidak diklaim lulus.
- Baseline sebelum perubahan: `verify-bundle-freshness.js` PASS. Setelah source patch, `app-bundle-a.min.js` dan `app-bundle-b.min.js` stale sampai build rilis dilakukan. Build sengaja tidak dijalankan.

## Hasil audit backup (read-only)

Backup memuat 1.306 transaksi, 9 akun, 6 aset, 13 utang, 13 holding, 2 komitmen titipan; `investmentTx`, `titipanPool`, dan `titipanReturns` kosong/tidak memiliki entri.

Dengan source patch dan backup yang sama:

- `DanaKelolaan.titipanAset`: Rp0 untuk aset Majoris yang sudah terwakili holding tertaut.
- `DanaKelolaan.titipanInvestasi`: Rp11.098.063, hasil pembagian pokok ke owner non-SELF titipan; bukan nilai pasar.
- Rekonsiliasi mengembalikan `ok: false`, dengan 2 debt aset lama menjadi `orphan` karena holding sudah menjadi kanal kanonis. Diagnostik lintas kanal juga mendeteksi dua pasangan utang aktif pada Majoris:
  - renov: aset Rp9.095.758 dan holding Rp8.953.981.
  - mas sihab: aset Rp1.700.000 dan holding Rp1.673.502.

Angka tersebut adalah konflik yang perlu rekonsiliasi, **bukan instruksi untuk menghapus salah satu baris utang**. Nominal, pembayaran, dan status historis harus dicocokkan sebelum ada perubahan data. Patch tidak menghapusnya; fungsi sinkronisasi aset juga berhenti menulis ke kanal aset untuk tautan holding tersebut.

## Tahap yang sengaja belum dimigrasikan / belum diklaim selesai

### P0-D — Status akhir: blocked oleh bukti sumber

Audit bukti telah selesai, tetapi rekonstruksi historis tidak boleh dilakukan dari backup ini. `investmentTx`, `titipanPool`, dan `titipanReturns` kosong; dua komitmen bukan bukti setoran/pengembalian. Template bukti tersedia pada `P0-D-REVIEW-TEMPLATE.csv`. Tahap rekonstruksi historis baru dapat dilanjutkan setelah bukti rekening/transaksi/kwitansi dipasangkan dengan owner, nominal, tanggal, dan instrumen. Tidak ada data lama yang dimutasi.

### P1 — Alokasi laba manual dan pembebanan kerugian: implemented for new records

D-02 didukung oleh ledger manual per transaksi sumber: dividen dan capital gain jual positif. D-03 didukung oleh input alokasi manual per owner dengan catatan perjanjian wajib pada setiap batch alokasi kerugian. Tidak ada rasio atau isi perjanjian yang diasumsikan. Ledger menyimpan snapshot owner/porsi agar histori tidak berubah ketika daftar owner holding berubah.

Pencatatan P1 tidak membuat transfer kas. Pembayaran aktual harus dicatat terpisah di Keuangan. Backup 2026-12-04 tidak memiliki riwayat transaksi investasi, sehingga tidak ada profit/loss historis yang dapat diisi atau dialokasikan sekarang. Fitur ini siap dipakai untuk transaksi baru setelah pengguna memiliki bukti sumber.

Aturan Renovasi yang sudah ada tetap dipertahankan: pencairan pribadi hanya dari laba yang sudah diakui, bukan dari sisa DP atau saldo dana proyek.

## Penerapan

Dari root repo baseline yang sama:

```bash
patch -p1 < financial-linked-investment-titipan-hardening-cumulative.patch
```

Sesudah menerapkan patch, jalankan ulang build dan tes pada salinan deployment. Build 3173 dan 41 tes terarah lulus; full suite 32 shard tercatat 11.377 tes (11.375 pass, 0 fail, 2 skipped). Full-repository ESLint/release gate tetap perlu diselesaikan sebelum dinyatakan siap rilis. Jangan menerapkan migrasi data Majoris hanya berdasarkan diagnostik ini.


## S3131 — Owner movement and actual SELF borrowing transfer

UI Dana Titipan sekarang menyediakan realokasi tanpa mutasi kas, transfer nyata berpasangan, cicilan, dan pembatalan realokasi. Realokasi wajib tertaut ke transaksi pengeluaran SELF yang sudah ada, memiliki reversal append-only, dan diproyeksikan ke pokok per owner. Transfer nyata hanya boleh berasal dari porsi pemilik yang tersedia pada rekening sumber, mencatat dua kaki transfer dan utang SELF tertaut. Cicilan dicatat sebagai pengeluaran kategori Utang dan menurunkan saldo utang, bukan pemasukan. Utang transfer tidak bisa diedit/dihapus manual di Buku Utang.

Data lama tidak dimigrasikan. Baris kloset Rp154.280 pada backup tidak dianggap cocok tanpa bukti transaksi CASH/SELF yang tepat. Source account Majoris juga harus dipilih dari rekening dan porsi pemilik yang sudah diverifikasi.

## S3131 — Dana Titipan Managed Fund: owner movements and SELF borrowing

**Build terbaru:** `s3131-transfer-engine-single-source-3173` (`kw-cache-v3173`).

- Scenario A realocation is available from the Dana Titipan portfolio UI. It must link to an existing SELF-paid expense transaction, preserves that cash transaction exactly once, shifts effective owner principal allocation, and uses an append-only reversal ledger. Deleting the source expense appends an automatic reversal; editing is blocked until the user reverses it.
- Scenario B actual transfer is available for verified source/destination accounts. It records paired `transfer_out`/`transfer_in` transactions, checks the source owner's account share and available cash, and creates a linked SELF debt. Repayments are expense transactions in category `Utang` and reduce the linked debt; they are never income.
- Linked transfer debts are protected from manual edit/delete in Buku Utang. Repayment deletion restores the linked debt. Deleting the source transfer is blocked while repayment history exists.
- No historical migration. The Rp154,280 `Bayar: closet ina` item in the supplied backup was not proven to be the user's exact CASH/SELF case and was left unchanged. Majoris source cash was not inferred from missing `titipanPool` data.

## Final verification

- Full 32-shard repository suite: **11,377 tests; 11,375 passed; 0 failed; 2 skipped**. Shard terkait transfer/owner movement dijalankan ulang setelah perubahan terakhir.
- Targeted finance/titipan/transfer suite: **41/41 passed**.
- ESLint pada 9 file JS/test yang disentuh: **0 errors, 19 warnings**. Full-repository ESLint gate tidak selesai dalam batas waktu eksekusi, sehingga belum diklaim lulus.
- `npm run build -- --require-minify`: PASS; bundles minified and syntax checked.
- Bundle freshness, window exposure, S2190/S2206 canonical writer sweeps, S2252/S2391 residency contracts: PASS.
- `scripts/verify-release-ready.js`: belum dapat dinyatakan PASS karena full-repository ESLint melewati batas waktu. Gate terpisah: minify, bundle syntax/freshness, version/cache sync, SOT, no-personal-data, docs-sync, dan no-inline-handlers: **PASS**. Patch dry-run: **54 paths, 0 missing, 0 different**.
- No data migration or backup modification.

## Apply the ZIP patch

Extract the patch ZIP at the same level as the existing `app-main` folder and allow overwrite of the listed files. The archive preserves the `app-main/` root structure. It contains only changed/new project files (not transient test checkpoints or intermediate build backups). After extraction, run the tests/build commands above if you want to independently re-verify the deployment copy.


## Pembaruan: anti-duplikasi dan reuse transfer engine

Patch kumulatif ini mempertahankan `TitipanExpenseUI` sebagai satu-satunya jalur pengeluaran langsung Dana Titipan. Transfer tunai memakai helper `createFinanceTransferPair()` yang sama dengan Transfer Antar Akun umum. Menu khusus hanya menambahkan validasi sumber milik owner dan tautan kewajiban SELF. Realokasi SELF memakai ledger append-only tanpa mutasi kas, dan tidak lagi diblokir oleh `estimatedUnallocated` ketika mengoreksi beban yang sudah dibayar. Label UI dan petunjuk membedakan kedua kejadian agar tidak terjadi pencatatan ganda.
