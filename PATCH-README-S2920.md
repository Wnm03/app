# PATCH S2920 — Segmen bertanda dikecualikan + tinjauan segmen ganjil (build 3075 → 3076), AKUMULASI S2918 + S2919 + S2920

Terapkan di atas baseline `app-main.zip` build 3073 (timpa file dengan nama sama). KUMULATIF: memuat seluruh isi PATCH-S2918 (BUG-038) dan PATCH-S2919 (kualitas data BBM poin 1–3); tidak perlu patch terpisah. Hanya file yang berubah/baru.

## 1. Mesin km/L mengecualikan segmen `missed-fill`
`_getFuelFullTankSegmentsRaw()` (vehicle-core.js) melewati segmen yang log akhirnya bertanda `segmentFlag:'missed-fill'` (ada pengisian tak tercatat → liter kurang → km/L palsu). Semua konsumen SSOT (ringkasan konsumsi, Rp/km, kalibrasi) otomatis ikut. `confirmed-ok` tetap dihitung normal.
Dialog simpan: "Simpan apa adanya" kini menyimpan `segmentFlag:'confirmed-ok'` (sebelumnya kosong) supaya tidak ditanya ulang saat tinjauan.

## 2. Tinjau segmen ganjil (data lama)
- `listFuelSuspectSegments(vehicleId)` (tx-bbm.js): segmen full-to-full vs median (±30%, min 5 segmen; segmen `missed-fill` tidak ikut median; segmen berpenanda tidak ditampilkan lagi).
- `reviewFuelSuspectSegments(vehicleId)`: dialog per segmen — Lewati dulu · Data sudah benar (confirmed-ok) · Ada pengisian terlewat, kecualikan (missed-fill) · Edit catatan ini (membuka modal edit).
- Pemicu: setelah simpan BBM berhasil, sekali per sesi, konfirmasi "Tinjau segmen ganjil?" (setelah tawaran rapikan data S2919). Tidak ada perubahan tanpa pilihan pengguna; hanya field `segmentFlag` yang ditulis.
- Pada backup asli: 3 segmen akan muncul (14 Feb, 23 Feb, 16 Apr 2026).

## File
Kode: modules/vehicle/vehicle-core.js, modules/finance/tx-bbm.js, car-notes.js (+ file S2918/S2919).
Tes: tests/s2920-fuel-segment-review.test.js (BARU, 3 tes); tests/s2919-fuel-data-quality.test.js disesuaikan (confirmed-ok).
Hasil build 3076: bundle a/b, index.html, app_production.html, sw.js, FILE-HASHES-SHA256.txt, chat-action-handlers.js, modules/shared/{modals,modules-render,modules-calc,features-helpers-global-security}.js, docs/*.

## Batas
- Tinjauan hanya dipicu setelah simpan BBM (belum ada tombol khusus; butuh perubahan markup modal).
- Belum diuji di browser/perangkat nyata (tes otomatis dengan vm).
- Jenis BBM kosong (13 catatan) dan peringatan saat edit/hapus catatan belum dikerjakan (saran 3 & 4).
