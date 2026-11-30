# PATCH-README-S18-T5b — Tahap 5 (keputusan pemilik) — bagian 2: S18-LOG-01

Dasar: `app-main (25).zip` + patch T1 + T2 + T3 + T4 + T4b + T5 (urut).

## Keputusan pemilik yang dijawab
- S18-LOG-01: "Kerjakan sesuai default" (teruskan order.profit apa adanya; jangan kurangkan diskon dari total yang sudah net).

## Temuan selesai (1)
S18-LOG-01.

## File source diubah (1)
- modules/ai/ai-service.js — dailyBriefing() dan simulate(): order.total (sudah net diskon) diteruskan ke LogisticsEngine.deliverySummary() TANPA diskon (dulu penjualanBersih = 95000 - 10000 = 85000); order.profit diteruskan apa adanya sebagai `orderProfit` (helper _aiOrderProfit). Diskon yang diberikan pemanggil lewat ctx.delivery tetap dihormati. logistics-engine.js TIDAK diubah.

## Test baru (1)
tests/s18-log-01.test.js (4 kasus). Sebelum perbaikan (basis tanpa patch): 2 gagal, 2 lulus (kontrol); sesudah: 4 lulus.

## Hasil build
node scripts/build.js dijalankan, versi 2941. Ikut berubah: bundle a/b, index.html, app_production.html, sw.js, 5 file stempel versi, docs/FILE-MAP.md, docs/COVERAGE-PER-MODULE.md, FILE-HASHES-SHA256.txt (refresh-file-hashes.py --write).

## Tidak ada di ZIP (sengaja)
- Penghapusan modules/shop/modals.js (DELETE-FILES.txt); hapus manual atau jalankan build.
- Folder backups/.

## Hasil full suite (dasar + T1..T5b, shop/modals.js masih ada)
10427 test: 10425 lulus, 2 gagal — sama seperti sebelumnya dan sudah gagal di basis (s1608-modules-modals-orphan-guard, delete-manifest-contract-s1780). verify-window-expose: OK.

## Tertunda (belum dijawab pemilik)
S18-LOG-02, S18-LOG-03, S18-LOG-04, S18-SHOP-09, S18-DB-02, Observation #4, #3, #2, #6, S18-SHOP-01 (default: tidak diubah).
