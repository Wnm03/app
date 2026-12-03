# PATCH S2922 — Peringatan segmen saat edit/hapus BBM + tombol Perawatan Data BBM (build 3077 → 3078), AKUMULASI S2918 + S2919 + S2920 + S2921 + S2922

Terapkan di atas baseline `app-main.zip` build 3073 (timpa file dengan nama sama). KUMULATIF: memuat seluruh isi S2918–S2921; tidak perlu patch terpisah. Hanya file yang berubah/baru dibanding baseline 3073.

## 1. Peringatan segmen saat EDIT dan HAPUS catatan BBM
- `analyzeFuelLogChangeImpact()` (tx-bbm.js): hitung segmen ganjil (±30% median, min. 5 segmen; `FUEL_SEG_DEVIATION`, `FUEL_SEG_MIN_SAMPLES`) sebelum dan sesudah perubahan; hanya segmen yang BARU jadi ganjil yang dilaporkan. Murni baca. `describeFuelImpact()` menyusun kalimat (maks. 3 segmen). `confirmFuelChangeImpact()`: objek biasa (sinkron) bila aman, Promise hanya saat dialog.
- Dipasang di: `BBM.del` (peringatan masuk dialog hapus, tombol "Tetap hapus"); edit di modal `BBM._saveInner` dan edit dari form Transaksi `applyTxBbmFromTx` (segmen log yang diedit sendiri tetap ditangani dialog S2919, tidak dobel); `delTx` (cascade log BBM tertaut, dialog kedua hanya bila ada segmen ganjil); lepas tautan BBM lewat edit transaksi (`transaksi-b.js`, masuk daftar konfirmasi).
- Hapus tetap diizinkan setelah konfirmasi; `reconcileFuelStateFromLogs` tetap dipanggil. Jalur simpan/hapus normal tanpa segmen ganjil tidak berubah (dialog lama persis, tanpa `await` baru).
- Refactor kecil: `listFuelSuspectSegments` memakai helper bersama `_fuelNormLogs` / `_fuelSuspectsFromNorm` (perilaku S2920 sama).

## 2. Tab BBM: kartu "Perawatan Data BBM"
Tiga tombol `data-action` (tanpa inline handler, patuh CSP) di index.html (app_production.html cermin otomatis): `bbmToolReviewSegments` (Tinjau segmen ganjil), `bbmToolCleanup` (Rapikan data BBM), `bbmToolBackfillJenis` (Isi jenis kosong). Memakai fungsi S2919–S2921 yang sudah ada, selalu lewat konfirmasi. Badge jumlah diisi `renderBbmDataTools()` dari `BBM.renderList`. "Isi jenis kosong" menyuruh jalankan Rapikan dulu bila ada jenis yang terbaca langsung dari catatan. Tidak ada modal baru; modals.js hanya ikut bump versi.

## File
Kode: modules/finance/tx-bbm.js, car-notes.js, modules/finance/tx-list-cashflow.js, modules/finance/transaksi-b.js, index.html (+ file S2918–S2921).
Tes: tests/s2922-fuel-edit-delete-impact.test.js (BARU, 23 tes).
Hasil build 3078: bundle a/b, index.html, app_production.html, sw.js, FILE-HASHES-SHA256.txt, chat-action-handlers.js, modules/shared/{modals,modules-render,modules-calc,features-helpers-global-security}.js, docs/*.

## Catatan tes lama
Tes ikon `fase2b-s2762` melarang emoji 🔎 di text node HTML; markup baru memakai 📊 (aturan tidak dilonggarkan). Tidak ada mock tes lama yang perlu diubah.

## Batas
- Alur lepas tautan lewat edit transaksi hanya diuji lewat kontrak kode (`_saveTxInner` terlalu berat untuk harness).
- Hapus massal, hapus kendaraan, dan jalur Renovasi (`runTxDeleteCascades` dari renovasi.js) tidak memberi peringatan segmen.
- Segmen berpenanda `confirmed-ok`/`missed-fill` tidak diperingatkan ulang walau komposisinya berubah.
- Belum diuji di browser/HP nyata (tes vm otomatis).
- Belum dikerjakan: lokasi SPBU (menunggu keputusan GPS) dan ambang yang bisa diatur di Pengaturan (usul S2923).
