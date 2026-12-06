# Patch kumulatif S3187 (S3185 + S3186 + S3187)

Baseline: app-main (6).zip. Build `s3131-transfer-engine-single-source-3187`, `?v=3187`, `kw-cache-v3187`. Kumulatif, tanpa folder `backups/`. Tanpa migrasi data.

## S3186 (audit T3–T5)
- `titipan-reconcile.js`: `checkLedgerIntegrity()` masuk `checkAll()` (`ledgerIntegrity`).
- `data-archive.js`: `sourceTxId` dan `txIds[]` dikenali sebagai tautan arsip.
- `link-registry.js` + `backup-restore.js`: ledger dikosongkan saat restore bila backup membawa transaksi tapi tidak membawa ledger itu.

## S3187 (audit T6–T7)
- T6 `dana-titipan-aggregation-api.js` `getOwnerLedger()`: pinjaman SELF (keluar) dan cicilannya (masuk) tampil di "Riwayat transaksi" owner. Keputusan: pinjaman adalah transfer, jadi `available` TIDAK berubah; sisa utang tetap di baris "Dipinjam (Utang)".
- T7 `_holdingSplits()`: pokok per owner per holding dibulatkan `Math.round` (sama dengan `DanaKelolaan.sumTitipanInvestasi()` dan `Investment._syncTitipanDebt()`), jadi kartu owner dan ringkasan tidak berselisih Rp1.

## Bukti
Full test 11.461 tes, 0 gagal, 2 skip. Build `--require-minify`, sync-docs, refresh-file-hashes, `verify-release-ready.js`: lolos. Tes: `tests/s3186-ledger-safety.test.js` (21 tes).
Belum: E2E browser/HP Android (RELEASE_HOLD tetap). Menunggu keputusan: T1 (tombol Perbaiki Gap), T2, T8.
