# PATCH AKUMULASI S18–S19 R14 — Build 2990

## Isi

Menutup temuan #99 dan #101:
- Piutang Shop yang sudah lunas tidak dibuka kembali saat pengguna hanya mengedit catatan Order.
- DP, total/sisa piutang, akun, tanggal, jenis dan metode transaksi dikunci setelah pelunasan.
- `dpAmount` menyimpan nominal DP asli dan dipakai saat Edit Order.
- Edit transaksi Keuangan tertaut memakai `syncShopSalePayment()` yang sama dengan jalur Order.
- Data payoff/DP yang hilang ditahan untuk rekonsiliasi, bukan ditebak.
- Perilaku opsi simpan harga produk S2754 tetap dipertahankan.

## Pengujian

- Tes R14: 6/6 PASS; pada baseline R13: 6/6 FAIL (expected).
- Tes keluarga Shop: 434/434 PASS.
- Full test: 10.675 total; 10.674 PASS; 0 FAIL; 1 skipped; 32/32 shard PASS.
- Build 2990 PASS; ESLint source berubah PASS; window expose, bundle freshness, version integrity, docs sync, reproducible build, delete manifest, dan contamination check PASS.
- `verify-release-ready.js` timeout, sehingga tidak diklaim PASS.

## Pemasangan

1. Cadangkan data aplikasi sebelum mengganti file.
2. Ekstrak ZIP ke folder proyek dengan mempertahankan struktur `app-main/`.
3. Terapkan file dalam ZIP sebagai patch kumulatif, termasuk manifest penghapusan bila ada.
4. Deploy seluruh file yang berubah, bukan hanya HTML atau service worker.
5. Pastikan versi aplikasi/cache menjadi 2990.

Patch ini bukan pengganti backup data pengguna. Uji browser/perangkat nyata masih diperlukan sebelum rilis produksi.

## Integritas paket

- 130 file berubah, 101 file baru, 1 file dihapus.
- 231 payload + 1 manifest SHA-256 = 232 entri ZIP.
- Semua hash payload valid; root ZIP `app-main/`.
- Rekonstruksi terhadap basis asli: 0 perbedaan.
