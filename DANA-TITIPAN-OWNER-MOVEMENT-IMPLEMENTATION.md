# Dana Titipan — Owner Movement implementation (2026-12-05)

## Included

- Append-only `D.titipanOwnerMovements` ledger for explicit owner-allocation reclassification (`REALLOCATION`).
- Existing-owner validation, positive integer amount, source-owner available-allocation guard, date validation, rollback when persistence fails, and `titipan.updated` event.
- `getOwnerBalances()` projects commitment principal plus/minus movement ledger without rewriting historical commitments.
- Build registration and focused behavioral tests.

## Accounting invariant for the renovation SELF-paid correction

For a confirmed prior cash expense already recorded once, `recordReallocation({fromOwnerId, toOwnerId, amount, date, note})` moves only allocation responsibility. It does not touch accounts, transactions, debts, receivables, or cash. This matches scenario A and prevents a second cash deduction or automatic debt.

## Not implemented / release blocker

> Catatan tahap: bagian ini mencatat status sebelum S3136. Status tersebut kemudian diselesaikan untuk operasi baru pada bagian S3136 dan S3179 di bawah; larangan rekonstruksi historis tetap berlaku.

Scenario B (actual transfer from a verified Majoris cash source account to SELF account, with two-sided transaction linkage and a linked liability whose repayments reduce principal) is deliberately not enabled by this patch. The supplied backup has no `titipanPool` records, so a Majoris source balance cannot be verified. Existing `titipanPinjamUtang` linkage creates a debt from an expense transaction; it is not proof of a paired fund-to-account transfer. No automatic historical conversion is performed.

The new ledger is an API foundation and is not yet wired into the existing renovation item UI or all Dana Titipan aggregate/render consumers. Therefore this is a cumulative implementation patch, **not release-ready**. The exact historical closet transaction must not be altered without identifying its matching transaction ID/account and confirming whether it is scenario A or B.


## S3136 — Managed Fund owner movements and SELF borrowing

- `D.titipanOwnerMovements[]` is an append-only ledger. `REALLOCATION` shifts the effective owner principal basis; `REALLOCATION_REVERSAL` is a compensating entry, never a destructive edit.
- A reallocation must reference one existing SELF-paid expense transaction, cannot exceed its amount, and cannot reuse an active source transaction. Deleting the source expense appends an automatic reversal inside the transaction-delete atomic boundary. Editing is blocked until the user reverses the reallocation.
- `D.titipanBorrowings[]` records real transfers from a titipan owner share in a source account to a SELF-owned destination account. Both `transfer_out` and `transfer_in` carry one `transferPairId`; source cash availability is capped by the selected owner's percentage of the account balance. The transfer creates one linked `D.debts[]` row through `BillDebtPiutangCanonicalWriter`.
- Repayments use the same canonical `createFinanceTransferPair()` engine as ordinary account transfers: SELF → the exact recorded `sourceAccountId`. Both transfer legs carry the repayment link; the linked debt is reduced by the repayment principal and marked paid at zero. No expense or income is created. Deleting either transfer leg atomically removes the pair and restores the debt; deleting the originating transfer is blocked while repayment history exists. Legacy s3173 expense-style installments are not rewritten.
- No historical migration is applied. The 2026-12-04 backup has no verifiable `titipanPool`/Majoris source cash record; historical closet records are not auto-converted.


## S3179 — final cumulative release candidate

- The approved repayment behavior is now transfer-back to the original titipan source account by stored account ID. A missing/changed source account fails closed; it is never silently redirected.
- Editing either transfer leg is blocked by the existing generic transfer editor guard. The user must delete and recreate the paired transfer; the borrowing debt cannot drift through amount/account/category edits.
- The existing `TitipanExpenseUI` and expense-based `titipanPinjamUtang` workflow remain intact. This new paired-transfer path is for a different accounting event: actual cash moved from a titipan-owned account share into SELF. It reuses `createFinanceTransferPair()` and `BillDebtPiutangCanonicalWriter`; it does not create a second transfer engine or duplicate the ordinary expense form.
- No historical migration or backup mutation is performed. P0-D remains blocked until exact transaction/account evidence is supplied.
