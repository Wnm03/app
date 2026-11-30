# PATCH AKUMULASI S18–S19 R16 — Build 2993

Kumulatif di atas basis `app-main (25).zip`; mencakup R14 (2990) dan R15 (2991).

## Perbaikan (temuan luar cakupan audit R14/R15)
1. **Penjualan Shop setengah berubah saat sinkron pembayaran gagal.**
   - `modules/shop/cobek-tx-cart.js`: helper baru `captureShopSaleSnapshot()` / `restoreShopSaleSnapshot()` (cobek, piutang, produk/stok, transaksi). `applyTxShopSaleFromTx()` memotret sebelum `recordShopSale()`; bila `syncShopSalePayment()` gagal atau melempar, state dipulihkan lalu `Error('SHOP_PAYMENT_SYNC_FAILED:…')` dilempar sehingga `_saveTxInner()` membatalkan seluruh simpan (dulu hanya toast dan penjualan tetap berubah).
   - `modules/shop/cobek-order.js`: Order **edit** memulihkan snapshot pada dua jalur gagal (sinkron melempar / respons tidak ok). Jalur Order baru tetap memakai rollback manual yang sudah ada.
2. **Rollback edit `_saveTxInner()` tidak memulihkan data Shop.**
   - `modules/finance/transaksi-b.js`: snapshot edit kini juga memuat `D.cobek`, `D.piutang`, `D.products` (hanya bila transaksi tertaut penjualan/stok Shop, atau panel Penjualan Shop dicentang), dipulihkan lewat `ShopCanonicalWriter.replaceSnapshot` / `BillDebtPiutangCanonicalWriter.replace`. Jalur CREATE sudah memulihkan seluruh `D` dan tidak berubah.
3. **`verify-patch-integrity` memeriksa manifest lama.**
   - `scripts/verify-patch-integrity.js`: bila ada `PATCH-MANIFEST-S19-R<N>.md`, dipakai yang N tertinggi. Manifest baru: `PATCH-MANIFEST-S19-R16.md` (daftar apply + delete `modules/shop/modals.js`).

## Tes
- Baru: `tests/s19-r16-shop-atomic-rollback.test.js` (5 tes; 5/5 gagal pada kode R15, 5/5 lulus pada R16). Catatan: dua tes terakhir (Order edit dan rollback `_saveTxInner`) bersifat struktur-sumber, bukan eksekusi penuh modal; perilaku end-to-end perlu uji browser.
- Disesuaikan karena perilaku berubah (kegagalan sinkron kini melempar, bukan hanya toast): `tests/s19-r15-tx-shop-dp-toast.test.js`, `tests/shop-cart-edit-price-s2754.test.js` (stub `syncShopSalePayment`; sebelumnya kegagalan sinkron tertelan diam-diam), `tests/shop-paid-receivable-edit.test.js` (stub helper snapshot).
- Pemulihan piutang hanya lewat `BillDebtPiutangCanonicalWriter.replace` (tanpa fallback `D.piutang=`), sesuai gate `s2190-consumer-read-side-consistency`; bila writer tidak ada, pemulihan melempar `BILL_DEBT_PIUTANG_WRITER_REQUIRED`.

## Tidak dikerjakan / batasan
- Uji browser/perangkat nyata dan `verify-release-ready` belum dijalankan.
- Pola "timpa nilai/lunas tiap sync" di `Aset._syncOwnerDebts` dan `TitipanSync.reconcileAccounts` (catatan S19-E) tetap di luar cakupan.

## Pemasangan
Timpa ke pohon app-main (25), HAPUS `modules/shop/modals.js`, deploy semua file berubah, pastikan cache `kw-cache-v2993`.
