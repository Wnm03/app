# PATCH S2919 — Kualitas data BBM: poin 1–3 (build 3074 → 3075), AKUMULASI di atas S2918

Terapkan di atas baseline `app-main.zip` build 3073 (timpa file dengan nama sama). Patch ini KUMULATIF: sudah memuat seluruh isi PATCH-S2918 (BUG-038 KM turun) + perubahan S2919, jadi S2918 tidak perlu diterapkan terpisah. Berisi hanya file yang berubah/baru dibanding baseline.

## Latar
Audit backup (76 catatan BBM Vario 125): akurasi km/L tidak ditentukan lokasi SPBU, melainkan (a) segmen full-tank yang tidak wajar karena isi sebagian/pengisian tak tercatat, (b) jenis BBM kosong di 60/76 catatan, (c) kolom `spbu` berisi nama jenis BBM ("BBM Pertalite" 47×) dan ejaan ganda. Lokasi/GPS SPBU sengaja BELUM dikerjakan.

## Poin 1 — Peringatan segmen ganjil saat simpan
- `analyzeFuelSegmentAnomaly()` (tx-bbm.js): segmen full-to-full yang berakhir di pengisian yang sedang disimpan dibandingkan dengan median segmen historis kendaraan itu. Ambang ±30% (`FUEL_SEG_DEVIATION`), minimal 5 segmen historis (`FUEL_SEG_MIN_SAMPLES`), hanya untuk isi full tank, log yang sedang diedit dikecualikan. Cara hitung sama dengan `getFuelFullTankSegments` (urut KM; liter parsial di antaranya ikut).
- Bila ganjil, dialog 4 pilihan: Periksa lagi (batal) · Simpan apa adanya · Tandai ini isi sebagian (fullTank=false) · Ada pengisian terlewat sebelum ini (tersimpan `segmentFlag:'missed-fill'`).
- Dipasang di kedua jalur simpan: modal "Catat Isi BBM" (`BBM._saveInner`, car-notes.js) dan sinkron BBM dari form Transaksi (`applyTxBbmFromTx`; batal = `TX_BBM_ODOMETER_CANCELLED`, transaksi tidak tersimpan). Jalur simpan normal tetap sinkron (tanpa dialog = tanpa `await` baru).
- Replay pada backup asli (tiap full-tank dinilai terhadap riwayat sebelumnya): 3 dari 65 ditandai — 14 Feb 2026 (144,5 km/L), 23 Feb (13,1), 16 Apr (76,8); segmen normal 43–67 km/L tidak ada yang ditandai.

## Poin 2 — Jenis BBM wajib + default dari catatan sebelumnya
- `getDefaultFuelJenis()`: jenis catatan terakhir kendaraan itu → pilihan terakhir per kendaraan → global. Dipasang ke dropdown entri baru (modal BBM & panel Transaksi saat ganti kendaraan).
- Edit catatan lama tanpa jenis: dropdown diisi default dari catatan SEBELUM tanggalnya (bisa diganti); bila tidak ada, tetap "❓ Belum Diketahui" dan simpan ditolak.
- `prepareFuelLogFields()`: jenis wajib valid (key `FuelPriceRef.ITEMS`) di kedua jalur; `validateTxBbmBeforeSave()` menolak sebelum transaksi dimutasi.

## Poin 3 — SPBU bersih (favorit, bukan nama jenis BBM)
- `getSpbuFavorites()` menggantikan sumber autocomplete `acSpbuNames()` (transaksi.js): urut paling sering dipakai, ejaan seragam (mis. "bambu runcing"/"Bambu runcing" → "Bambu Runcing"), nama jenis BBM tidak ikut.
- Saat simpan: teks SPBU yang hanya nama jenis BBM ("BBM Pertalite", "Pertamax") dikosongkan + toast, dan jenis diturunkan darinya bila jenis belum dipilih; ejaan disamakan ke bentuk favorit.
- Pembersihan catatan lama: `planBbmFieldCleanup()` / `applyBbmFieldCleanup()`. Ditawarkan lewat konfirmasi ("Rapikan data BBM lama?") SEKALI per sesi setelah simpan BBM berhasil; tidak ada perubahan diam-diam. Hanya `spbu` dan `jenis` yang berubah (KM, liter, biaya tidak disentuh); jenis hanya diisi bila terbaca jelas dari SPBU/catatan catatan itu sendiri. Pada backup asli: 73 SPBU dirapikan, 47 jenis terisi, 13 tetap kosong (harus diisi manual lewat Edit; default dari catatan sebelumnya akan muncul).

## File
Kode: modules/finance/tx-bbm.js, car-notes.js, modules/finance/transaksi.js (+ file S2918: modules/vehicle/vehicle-core.js, km-lowering-correction.js, modules/shared/scan-ocr.js, build.js, scripts/build.js).
Tes: tests/s2919-fuel-data-quality.test.js (BARU, 16 tes); disesuaikan karena jenis kini wajib: tests/s2779-tx-panel-validate-unlink.test.js, tests/tx-bbm-finance-integration.test.js, tests/vehicle-odometer-advance-guard-s2742.test.js (+ tes S2918).
Hasil build 3075: app-bundle-a.min.js, app-bundle-b.min.js, index.html, app_production.html, sw.js, FILE-HASHES-SHA256.txt, chat-action-handlers.js, modules/shared/{modals,modules-render,modules-calc,features-helpers-global-security}.js, docs/* (sinkron).

## Batas
- `segmentFlag:'missed-fill'` baru DISIMPAN sebagai penanda; mesin konsumsi (`getFuelFullTankSegments`, kalibrasi) belum mengecualikan segmen bertanda — angka km/L tidak berubah oleh penanda itu. Kandidat sesi berikut.
- "Tandai isi sebagian" memang mengubah hitungan (log tidak lagi jadi titik full-tank).
- Belum diuji di browser/perangkat nyata (hanya tes otomatis dengan vm, replay pada backup asli).
- Lokasi/GPS SPBU belum ada (sesuai urutan: data dasar dulu).
