# Laporan Audit Keluarga W — R14

## Ringkasan

R14 menutup temuan **#99 dan #101** pada sinkronisasi penjualan Shop, DP, piutang, dan transaksi pelunasan. Patch bersifat kumulatif di atas basis `app-main (25).zip` dan mempertahankan seluruh perbaikan R4–R13.

Build terakhir: `s2854-chat-aksi-bayar-lunasi-titipan-renov-stok-2990`.

## Temuan yang ditutup

### #99 — Edit Order setelah piutang Shop lunas

Sebelumnya `syncShopSalePayment()` selalu membuka kembali piutang dan membalik pemasukan pelunasan saat Order diedit. Akibatnya, edit catatan saja dapat menghapus pemasukan pelunasan dan mengubah status lunas.

Perbaikan:
- Jika piutang sudah lunas dan nilai sisa/DP/akun/tanggal tetap sama, sinkronisasi mempertahankan status lunas dan transaksi DP + payoff tanpa mengubah nominal kas.
- Perubahan total, DP, akun, atau tanggal setelah lunas ditolak sebelum `recordShopSale()` mengubah penjualan.
- Jika bukti transaksi payoff atau DP yang ditautkan hilang, edit ditahan untuk rekonsiliasi; tidak dibuat asumsi pengganti.
- Nilai DP asli disimpan di `D.cobek[].dpAmount`. Form Edit Order memakai nilai ini; data lama tanpa field tersebut memakai fallback `total - piutang.nilai`.
- Edit catatan tetap diizinkan selama dimensi pembayaran tidak berubah.

### #101 — Edit transaksi Keuangan yang tertaut penjualan Shop

Sebelumnya `applyTxShopSaleFromTx()` menulis piutang langsung (`lunas:false`) tanpa melalui helper sinkronisasi pembayaran dan tanpa membalik payoff secara konsisten.

Perbaikan:
- `applyTxShopSaleFromTx()` kini menggunakan `syncShopSalePayment()` bersama jalur Order.
- `validateTxShopSalePaidEdit()` dijalankan sebelum transaksi Finance dimutasi.
- Ketika piutang lunas, jenis transaksi, metode bayar, nominal DP, total/sisa piutang, akun, dan tanggal harus tetap konsisten.
- Perubahan catatan saja tidak mengubah DP, piutang, atau transaksi payoff.
- Harga jual produk hanya diperbarui bila opsi `saveAsDefault` dicentang; perilaku S2754 dipertahankan.

## File sumber dan tes

Perubahan utama:
- `modules/shop/cobek-order.js`
- `modules/shop/cobek-tx-cart.js`
- `modules/finance/transaksi-b.js`
- `tests/s2726-shop-behavior.test.js`
- `tests/shop-paid-receivable-edit.test.js` (baru)

Tes baru menguji:
1. Sinkronisasi Order dengan DP yang sama mempertahankan piutang lunas dan transaksi payoff.
2. Perubahan DP setelah lunas ditolak tanpa membalik kas.
3. Edit transaksi tertaut dengan dimensi pembayaran sama tetap diizinkan.
4. Perubahan nominal, akun, tanggal, jenis transaksi, atau total yang mengubah sisa piutang ditolak.
5. `applyTxShopSaleFromTx()` menggunakan helper sinkronisasi yang sama.
6. Guard dijalankan sebelum `Object.assign()` terhadap transaksi Finance.

## Hasil pengujian

| Pemeriksaan | Hasil |
|---|---:|
| Tes baru R14 | 6/6 PASS |
| Tes baru pada baseline R13 | 6/6 FAIL (expected) |
| Keluarga tes Shop | 434/434 PASS |
| Full test | 10.675 total; 10.674 PASS; 0 FAIL; 1 skipped |
| Shard full test | 32/32 PASS; 0 timeout |
| File tes pada manifest | 1.681 |
| Build | 2990 PASS |
| `node --check` source berubah | PASS |
| ESLint source berubah | PASS |
| `verify-window-expose.js` | 86/86 PASS |
| `verify-bundle-freshness.js` | PASS |
| `verify-version-integrity.js` | PASS |
| `verify-docs-sync.js` | PASS |
| `verify-reproducible-build.js` | PASS; 5 artefak identik byte-per-byte |
| `verify-delete-manifest.js` | PASS; 12 path terverifikasi terhapus |
| `verify-patch-contamination.js` | PASS |
| Refresh hash proyek | 52 valid; 0 basi; 0 hilang |

### Gate yang belum selesai

- `node scripts/verify-release-ready.js` timeout pada pemeriksaan awal; hasil tidak dapat dinyatakan PASS.
- Build masih menampilkan peringatan baseline: `docs/AUDIT_MATRIX.md` menghitung jumlah file lama dan tiga source besar (`servis.js`, `features-helpers-global-security.js`, `build.js`). Build tetap lulus.
- Belum dilakukan E2E browser/Playwright atau uji perangkat nyata.

## Integritas patch

Patch R14 dibuat dari selisih kumulatif terhadap basis asli, bukan hanya diff R13. ZIP mempertahankan root `app-main/`, manifest SHA-256 diverifikasi, dan rekonstruksi overlay terhadap basis asli dibandingkan kembali dengan working tree. Hasil rekonstruksi harus 0 perbedaan sebelum paket dinyatakan selesai.

## Temuan berikutnya

Fokus berikutnya setelah #99/#101: #100 (snapshot HPP saat edit), #102 (validasi harga/diskon), #104–#107 (penerimaan PO, ledger, bundel, rekomendasi harga). Penutupan R14 tidak berarti audit keseluruhan sudah 0-gap.

### Angka paket R14 terverifikasi

- 130 file berubah, 101 file baru, 1 file dihapus.
- 231 file payload + 1 manifest SHA-256 = 232 entri ZIP.
- Ukuran ZIP: 3.007.835 byte.
- Seluruh 231 entri payload cocok dengan manifest SHA-256.
- Semua entri ZIP berada di bawah `app-main/`.
- Rekonstruksi overlay terhadap basis asli menghasilkan **0 perbedaan** dengan working tree (mengabaikan artefak runtime/transien yang dikecualikan).
