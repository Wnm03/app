# Patch kumulatif S3322-S3330 (build 3330) — utang selisih titipan
Basis: app-main 0.85.10 (build 3321). Timpa file; tidak ada yang dihapus.
1. `DanaTitipanPortfolioAPI.selisihDebtStatus(ownerId)` (baca-saja; OK/DRIFT/MISSING/AMBIGUOUS/PRINCIPAL_NOT_SET/NO_OWNER) dan `syncSelisihDebt(ownerId)` (tulis hanya saat DRIFT, lewat BillDebtPiutangCanonicalWriter + DebtLedger.record). Acuan = `estimatedUnallocated` (0 rumus baru).
2. `TitipanSync.reconcileSelisih()` dipanggil di gerbang `save()` setelah reconcileAccounts. No-op murah bila tidak ada utang bertanda `selisihTitipan`.
3. Buku Utang: baris utang selisih menampilkan "🔒 Selisih Dana Titipan — nilai otomatis dari hak pokok" (+ "menunggu sinkron saat simpan" bila DRIFT).
Bukti: bundle produksi + backup majoris-1sot. Renov estimatedUnallocated = Rp559.848 = nilai utang; nilai dipaksa 1.566.263 -> `save()` mengembalikan 559.848; kekayaan bersih Rp332.822.620 tetap; sync ke-2 tidak mengubah apa pun.
Tes: `tests/s3200-titipan-selisih-debt-sync.test.js` (8 kasus). Suite penuh 11.796 tes, 0 gagal. Hash direfresh (`refresh-file-hashes.py --write`).
Batas: MISSING/AMBIGUOUS hanya dilaporkan. Ghost aset Majoris tidak ada di backup ini. features-helpers-global-security.js pas di cap 1750 baris.

## Tambahan S3326 (build 3326) — Sesi E: predikat kas tunggal `isCashEffective`, batch 1
1. `modules/shared/cash-effective.js` (baru, 1 fungsi): `isCashEffective(t) = !!t && t.hitungKas !== false`. Masuk bundle sebelum `modules-calc.js` (`scripts/build.js`). `tests/helpers/loadSource.js` memuatnya otomatis bila source merujuk `isCashEffective`.
2. Batch 1 migrasi guard: `akun.js` 5 titik (saldo aktual, saldo proyeksi, `_opaDeltas`, `titipanPemilikBulanSafe`, daftar) dan `modules-calc.js` 6 titik. Semantik identik; guard aliran klien (`isAliranKlienSafe`) tetap terpisah. Guard `hitungKas` di ~23 file lain belum dimigrasi (batch berikutnya).
3. Tes karakterisasi `tests/s3326-karakterisasi-saldo-kas.test.js` (8 kasus): A1–A6 sintetis; B1–B2 pin backup nyata bila ada (env `KW_BACKUP_JSON` atau `tests/fixtures/backup-karakterisasi.json`, selain itu skip). Backup tidak ikut dikemas.
   Bukti (backup majoris-1sot-bersih), sama sebelum DAN sesudah migrasi: Cash -4.914.770; BRI 664; Saldo tagihan 10.845.758; Rekening home in 787; total saldo -4.914.106; utang 1.873.955; kekayaan bersih 332.822.620.
4. Tes yang disesuaikan pemuat/regex-nya: s2606, s2705, s2707, laporan-basis-pribadi, laporan-laba-memo-tidak-ganda, cash-projection-card-s-q3.
Verifikasi: suite penuh 11.804 tes, 0 gagal, 4 skip. verify-release-ready LOLOS (2 override sandbox: lint/eslint, minify/esbuild; bundle belum diminify). verify-bundle-freshness, verify-window-expose (91 modul), docs-sync (`scripts/sync-docs.js`) lulus. Hash direfresh.

## Tambahan S3327 (build 3327) — Sesi E batch 2
Migrasi guard ke `isCashEffective`: `tx-list-cashflow.js` 2 titik (badge "Catatan saja", agregat satu-pass), `cash-projection.js` 5 titik (tagihan terbayar, kalibrasi, kiriman mingguan, tagihan masa depan, pemasukan). Total sudah dimigrasi: 18 titik di 4 file. Pin backup nyata (B1–B2) tetap lulus tanpa perubahan angka.
Tes: 4 tes cash-projection (calibration, forecast, card-s-p2, card-s-q3) kini memuat `cash-effective.js` ke vm. Suite penuh 11.804 tes, 0 gagal, 4 skip; release gate, freshness, window-expose, docs-sync lulus (2 override sandbox: lint, minify).

## Tambahan S3328 (build 3328) — Sesi E batch 3
Migrasi ke `isCashEffective`: `modules-render-b.js` 5 titik (dashboard inc/exp, ringkasan bulan, filter bulan), `filter-laporan.js` 3 titik, `feature-insights.js` 3 titik. `transaksi-b.js` tidak diubah: itu penulis flag (`hitungKas=false` saat simpan), bukan guard baca. Total dimigrasi: 29 titik di 7 file. Pin backup nyata tetap sama.
Tes: `extractFunction` di `tests/helpers/loadSource.js` memuat `cash-effective.js` bila fungsi yang diekstrak merujuknya; s1843 regex menerima `isCashEffective`. Suite penuh 11.804 tes, 0 gagal, 4 skip; release gate lulus (2 override sandbox).

## Tambahan S3329 (build 3329) — Sesi E batch 4
Migrasi ke `isCashEffective`: `dashboard-hub-overview.js` 2 titik, `budget.js` 3 titik, `backup-restore.js` 1 titik (kolom "Hitung Kas" ekspor CSV), `transaksi.js` 1 titik (centang modal edit), `modules-render.js` 1 titik. Penulis flag (`backup-restore.js` impor CSV, `transaksi-b.js`) tidak diubah. Total dimigrasi: 37 titik di 12 file. Pin backup nyata tetap sama.
Tes: 4 tes budget (b3, s2336, s2347, s2358) memuat `cash-effective.js` ke vm; regex s2361 menerima `isCashEffective`. Suite penuh 11.804 tes, 0 gagal, 4 skip; release gate lulus (2 override sandbox).

## Tambahan S3330 (build 3330) — Sesi E batch 5 (penutup migrasi guard baca)
Migrasi ke `isCashEffective`: `data-archive.js` 2, `self-test-cases-a.js` 3, `aset-reports.js` 1, `worthit.js` 1, `renovasi.js` 2, `vehicle-core.js` 1, `pajak-aset-ui-wrappers.js` 1, `laporan-lengkap.js` 1 (lazy, tetap di jendela yang sama dengan bundle), `tx-list-cashflow.js` badge tabel 1 (+2 komentar). Seluruh guard baca `t.hitungKas ===/!== false` di source produksi kini lewat `isCashEffective` (sisa teks `hitungKas!==false` hanya di komentar). Yang tetap menyebut `hitungKas`: penulis flag (`transaksi-b.js`, impor CSV), badge/label, dan definisi di `cash-effective.js`.
Tes: s3138 (regex badge) dan s3214 (vm) disesuaikan. Suite penuh 11.804 tes, 0 gagal, 4 skip; pin backup nyata tetap sama (kekayaan bersih 332.822.620); release gate lulus (2 override sandbox: lint, minify).
