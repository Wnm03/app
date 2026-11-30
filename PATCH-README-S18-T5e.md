# PATCH-README-S18-T5e — Tahap 5 (keputusan pemilik) — bagian 5: S18-LOG-04

Dasar: `app-main (25).zip` + patch T1 + T2 + T3 + T4 + T4b + T5 + T5b + T5c + T5d (urut).

## Keputusan pemilik yang dijawab
- S18-LOG-04: "Kerjakan sesuai default" (penanda `kapasitasDiketahui:false` tanpa menambah nilai status; kontrak tiga nilai tetap).

## Temuan selesai (1)
S18-LOG-04.

## File source diubah (1)
- modules/logistics/logistics-engine.js — vehicleCapacityCheck(): field baru `kapasitasDiketahui` (false bila tak ada batas kapasitas berat/volume yang valid; status tetap 'AMAN' sesuai kontrak); deliverySummary() meneruskan `kapasitasDiketahui` di tingkat atas ringkasan (objek `capacity` juga memuatnya). Nilai status tetap hanya AMAN / HAMPIR_OVERLOAD / OVERLOAD.

## Test baru (1)
tests/s18-log-04.test.js (4 kasus). Sebelum perbaikan (basis tanpa patch): 3 gagal, 1 lulus (kontrol); sesudah: 4 lulus.

## Hasil build
node scripts/build.js dijalankan, versi 2944. Ikut berubah: bundle a/b, index.html, app_production.html, sw.js, 5 file stempel versi, docs/FILE-MAP.md, docs/COVERAGE-PER-MODULE.md, FILE-HASHES-SHA256.txt (refresh-file-hashes.py --write).

## Tidak ada di ZIP (sengaja)
- Penghapusan modules/shop/modals.js (DELETE-FILES.txt); hapus manual atau jalankan build.
- Folder backups/.

## Hasil full suite (dasar + T1..T5e, shop/modals.js masih ada)
10439 test: 10437 lulus, 2 gagal — sama seperti sebelumnya dan sudah gagal di basis (s1608-modules-modals-orphan-guard, delete-manifest-contract-s1780). verify-window-expose: OK.

## Catatan
Belum ada UI yang membaca penanda ini; menampilkan peringatan "kapasitas belum diisi" di layar adalah keputusan terpisah.

## Tertunda (belum dijawab pemilik)
S18-SHOP-09, S18-DB-02, Observation #4, #3, #2, #6, S18-SHOP-01 (default: tidak diubah).
