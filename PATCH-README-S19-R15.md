# PATCH AKUMULASI S18–S19 R15 — Build 2991

Kumulatif di atas basis `app-main (25).zip`; mencakup seluruh isi R14 (build 2990).

## Perbaikan
- **Regresi R14**: `applyTxShopSaleFromTx()` (`modules/shop/cobek-tx-cart.js`) memakai `fmt(dp)` di toast akhir, padahal `const dp` sudah dihapus saat R14 memindahkan logika ke `syncShopSalePayment()`. Dengan DP < total (sisa piutang > 0) terjadi `ReferenceError: dp is not defined` setelah data Shop berubah. Kini memakai `payment.dp` dari hasil sinkronisasi.
- Tes baru `tests/s19-r15-tx-shop-dp-toast.test.js` (3 tes, tanpa auto-stub identifier). Pada kode R14: 2 dari 3 gagal; pada kode R15: 3/3 lulus.

## Verifikasi
- Full suite per-file: 1.682 file, 10.677 lulus, 0 gagal.
- Build 2991, bundle freshness, window expose, version integrity, docs sync (setelah `sync-docs.js`), contamination: PASS.
- Tidak dijalankan: `verify-release-ready`, E2E browser/perangkat.

## Belum ditangani (dilaporkan di audit)
- `recordShopSale()` berjalan sebelum `syncShopSalePayment()`; bila sinkronisasi gagal, penjualan sudah berubah.
- Rollback `_saveTxInner` tampaknya tidak memulihkan `D.cobek`/`D.piutang`/stok produk.
- `verify-patch-integrity` masih memeriksa manifest lama B1-B10.

## Pemasangan
Timpa ke pohon app-main (25), hapus `modules/shop/modals.js` (lihat HAPUS-FILE.txt), deploy semua file berubah, pastikan cache `kw-cache-v2991`.
