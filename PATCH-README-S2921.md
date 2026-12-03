# PATCH S2921 — Peringatan liter vs biaya + isi massal jenis BBM kosong (build 3076 → 3077), AKUMULASI S2918 + S2919 + S2920 + S2921

Terapkan di atas baseline `app-main.zip` build 3073 (timpa file dengan nama sama). KUMULATIF: memuat seluruh isi S2918, S2919, S2920; tidak perlu patch terpisah. Hanya file yang berubah/baru.

## 5. Peringatan liter tidak cocok dengan biaya ÷ harga
- `checkFuelLiterCostMismatch()` / `confirmFuelLiterCostMismatch()` (tx-bbm.js): bila |liter − biaya/harga| > 10% (`FUEL_LITER_COST_TOLERANCE`), dialog "Liter tidak cocok dengan biaya" (Simpan tetap / Periksa lagi). Bila selisih setara geser desimal (47 vs 4,7), disarankan nilai yang mungkin dimaksud.
- Dipasang di modal "Catat Isi BBM" (`BBM._saveInner`) dan sinkron BBM dari form Transaksi (`applyTxBbmFromTx`; batal = transaksi tidak tersimpan). Jalur normal tetap sinkron (tanpa dialog = tanpa `await` baru). Dilewati bila biaya/harga/liter tidak lengkap.

## 3. Isi massal jenis BBM yang kosong
- `planFuelJenisBackfill()` / `applyFuelJenisBackfill()`: jenis kosong diisi dari catatan tetangga (kendaraan sama, urut tanggal+KM) HANYA bila jenis sebelum & sesudahnya sama, atau hanya satu sisi yang punya jenis (ujung riwayat). Bila tetangganya beda jenis atau tidak ada acuan → dilewati (isi manual).
- Pemicu: setelah simpan BBM berhasil, sekali per sesi, setelah tawaran rapikan data (S2919) selesai; konfirmasi dengan jumlah catatan & yang dilewati. Hanya field `jenis` yang ditulis.

## File
Kode: modules/finance/tx-bbm.js, car-notes.js (+ file S2918–S2920).
Tes: tests/s2921-fuel-liter-cost-jenis-backfill.test.js (BARU, 4 tes).
Hasil build 3077: bundle a/b, index.html, app_production.html, sw.js, FILE-HASHES-SHA256.txt, chat-action-handlers.js, modules/shared/{modals,modules-render,modules-calc,features-helpers-global-security}.js, docs/*.

## Batas
- Tolerance 10% belum bisa diatur pengguna; harga per liter yang kosong membuat cek dilewati.
- Isi massal tidak menebak untuk catatan yang tetangganya beda jenis.
- Belum diuji di browser/perangkat nyata (tes otomatis dengan vm).
- Saran 4 (peringatan saat edit/hapus catatan) dan lokasi SPBU belum dikerjakan.
