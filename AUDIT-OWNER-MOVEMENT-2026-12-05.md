# Audit & verification — Dana Titipan Managed Fund / Owner Movement

Baseline: `app-main (6).zip` (`keluarga-w` 0.85.10). Previous cumulative financial-linked-investment/titipan patch retained. Release build: `s3130-hapus-aman-3169`.

## Implemented

1. `D.titipanOwnerMovements[]` is append-only. `REALLOCATION` shifts effective principal allocation between owners; `REALLOCATION_REVERSAL` is a compensating event. No cash, expense transaction, debt, receivable, or commitment is created/changed by a realocation.
2. Realocation requires an existing SELF-paid expense transaction (`sourceTxId`), amount not greater than the source expense, a valid source owner, sufficient principal and unallocated owner amount, valid date, and no other active realocation on that source transaction. It is idempotency-guarded by source transaction.
3. Realocation is visible in `DanaTitipanPortfolioAPI.build()` owner principal projections. Deleting the source expense appends a reversal in the same transaction deletion atomic boundary. Editing the source expense is blocked until the realocation is reversed. Manual reversal is available through the Dana Titipan movement UI.
4. Scenario B is implemented as a real paired transfer: `transfer_out` from a titipan-owned account share and `transfer_in` to a SELF account share, both with one `transferPairId`. The amount is capped by the source account balance multiplied by the selected owner's share percentage.
5. Each real transfer creates one linked debt using `BillDebtPiutangCanonicalWriter` and one `D.titipanBorrowings[]` record. The linked debt is read-only in Buku Utang; users must repay through the Dana Titipan workflow.
6. Repayment is a paired transfer through the canonical `createFinanceTransferPair()` engine from SELF back to the exact recorded source account. It decreases the linked debt principal and appends repayment history; it is neither expense nor income. Deleting either repayment leg removes the pair and restores the debt. Deleting the originating transfer is blocked while repayment history exists. Deleting a transfer with no repayments removes the pair, debt, and borrowing record atomically.
7. The portfolio UI exposes realocation, borrowing transfer, repayment, and realocation reversal. All operations use the same API/validation path.
8. New ledgers survive JSON backup/restore. No migration of historical rows is performed.

## Verification

- Targeted financial/titipan/renov/investment/UI suite: **293 passed, 0 failed** (20 test files).
- Full repository suite (forced fresh 32-shard run on build 3169): **11,376 tests; 11,374 pass; 0 fail; 2 skipped**.
- `npm run build -- --require-minify`: PASS; build `s3130-hapus-aman-3169`; both bundles minified and syntax-checked; `index.html` and `app_production.html` synchronized; service-worker cache `kw-cache-v3169`.
- `node scripts/verify-bundle-freshness.js`: PASS for bundle A and B.
- `node scripts/verify-window-expose.js`: PASS; all 90 action-used modules exposed.
- Full ESLint run: **0 errors, 1,959 warnings**. Changed-file ESLint: 0 errors; remaining warnings are existing unused-symbol warnings.
- `S2190` canonical collection sweep: PASS; `S2206` canonical writer sweep: PASS.
- `S2252`/`S2391` Bundle-B residency contracts: PASS; 373 GROUP_B sources, measured raw payload 5,869,599 bytes.
- `FILE-HASHES-SHA256.txt` refreshed after the production build.

## Historical-data boundary

The 2026-12-04 backup contains 1,306 transactions, 9 accounts, 13 debts, 5 receivables, 2 titipan commitments, no `titipanPool` entries, and no `investmentTx` entries. The `Bayar: closet ina` item for Rp154,280 is not proven to be the exact CASH/SELF kloset transaction described by the user. It is not changed, and no debt/transfer/reallocation is reconstructed from it. Scenario A now requires selecting the actual existing SELF-paid expense transaction in the UI; Scenario B requires selecting a verified source account and owner share.

P0-D historical reconstruction remains blocked pending bank/receipt/transaction evidence. This does not block new, user-entered realocation and transfer operations; it does block automatic migration of old records. The patch does not change the user's backup.

## Release status

**Feature implementation is complete for new operations.** Repository release gate: PASS after synchronizing mirrored docs files. Patch ZIP dry-run/apply byte comparison: PASS (50 changed paths applied to clean baseline; 0 missing, 0 different, 0 unexpected files). Do not infer that the historical Rp154,280 item has been corrected.


## Keputusan duplikasi dan perbaikan lanjutan

- Pengeluaran langsung yang dibayar dari Dana Titipan tetap menggunakan `TitipanExpenseUI` dan arah `Utang` yang telah ada. Tidak dibuat ulang di modal pergerakan owner.
- Transfer rekening tetap memakai satu mesin kanonis `createFinanceTransferPair()` yang dipakai juga oleh `saveTransfer()`. Alur Dana Titipan hanya menambahkan validasi ownership dan metadata utang.
- Realokasi adalah koreksi atribusi beban atas transaksi expense SELF yang sudah tercatat; tidak membuat transaksi kas kedua. Validasi nominal tetap dibatasi oleh sisa alokasi owner dan nilai transaksi sumber, bukan `estimatedUnallocated` yang mengecualikan pokok yang sudah terpakai.
- Label UI diperjelas agar transfer tunai dan pengeluaran langsung tidak dicatat dua kali.
- Data historis tidak dimigrasikan otomatis tanpa bukti akun sumber/transaksi yang tepat.

## Verifikasi setelah penyatuan mesin transfer

Build `s3131-transfer-engine-single-source-3173`, bundle A/B diminifikasi dan sintaks valid. Tes terarah transfer + Dana Titipan 41/41 lulus. Full suite 32 shard: 11.377 tes, 11.375 pass, 0 fail, 2 skipped. Pemeriksaan ESLint pada file yang disentuh: 0 error, 19 warning (sebagian besar warning lama pada file besar).


## S3179 final verification addendum

- Build: `s3131-transfer-engine-single-source-3179`, cache `kw-cache-v3179`.
- Full suite after final build: 11,386 tests; 11,384 pass; 0 fail; 2 skipped; 32 shards.
- Full ESLint: 0 errors, 1,959 warnings. Changed JavaScript files: 0 errors, 220 warnings.
- Build/minification, bundle freshness A/B, window exposure (90 action-used modules), no-inline handlers, docs sync (17 assets), file hashes (203 entries), and `verify-release-ready.js` repository gate: PASS.
- The browser E2E harness could not be independently rerun in this sandbox because Chromium navigation to `127.0.0.1` is blocked by the environment (`ERR_BLOCKED_BY_ADMINISTRATOR`). The archive's earlier E2E claim is therefore not re-certified by this run.
- Android physical-device modal/keyboard and service-worker cache transition v3173 → v3179 remain deployment acceptance gates.
- The approved repayment path now transfers SELF → recorded titipan source account. No legacy installment records are rewritten; no backup or historical data migration is performed.
