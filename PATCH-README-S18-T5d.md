# PATCH-README-S18-T5d — Tahap 5 (keputusan pemilik) — bagian 4: S18-LOG-03

Dasar: `app-main (25).zip` + patch T1 + T2 + T3 + T4 + T4b + T5 + T5b + T5c (urut).

## Keputusan pemilik yang dijawab
- S18-LOG-03: "Kerjakan sesuai default" (jumlahkan biaya jalan penuh per leg, bukan per-pcs).

## KOREKSI atas pertanyaan di chat
Di pertanyaan keputusan saya sempat menulis "seharusnya 30.000". Itu salah. Contoh stop A 10 km/10 pcs + B 20 km/1 pcs dengan Rp1.000/km: biaya jalan penuh = 20 km x 1000 = 20.000 (sesuai harness h18-C); kode lama menghasilkan 11.000 (1.000 + 10.000, per-pcs dijumlahkan mentah). Perbaikan menghasilkan 20.000.

## Temuan selesai (1)
S18-LOG-03.

## File source diubah (1)
- modules/logistics/logistics-engine.js — optimizeRoute(): tiap leg = OngkirCalc.leg() (per-pcs) x pcs = biaya jalan penuh (pola sama smartOngkir) sebelum dijumlahkan; fallback tanpa OngkirCalc tidak lagi mengalikan pcs; item order memuat `legOngkirPerPcs` sebagai rincian tambahan. Perilaku pcs 0 -> 1 (temuan terpisah, harness h18-F) tidak diubah.

## Test baru (1)
tests/s18-log-03.test.js (4 kasus). Sebelum perbaikan (basis tanpa patch): 3 gagal, 1 lulus (kontrol); sesudah: 4 lulus.

## Hasil build
node scripts/build.js dijalankan, versi 2943. Ikut berubah: bundle a/b, index.html, app_production.html, sw.js, 5 file stempel versi, docs/FILE-MAP.md, docs/COVERAGE-PER-MODULE.md, FILE-HASHES-SHA256.txt (refresh-file-hashes.py --write).

## Tidak ada di ZIP (sengaja)
- Penghapusan modules/shop/modals.js (DELETE-FILES.txt); hapus manual atau jalankan build.
- Folder backups/.

## Hasil full suite (dasar + T1..T5d, shop/modals.js masih ada)
10435 test: 10433 lulus, 2 gagal — sama seperti sebelumnya dan sudah gagal di basis (s1608-modules-modals-orphan-guard, delete-manifest-contract-s1780). verify-window-expose: OK.

## Tertunda (belum dijawab pemilik)
S18-LOG-04, S18-SHOP-09, S18-DB-02, Observation #4, #3, #2, #6, S18-SHOP-01 (default: tidak diubah).
