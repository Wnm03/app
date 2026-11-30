# PATCH-README-S18-T5c — Tahap 5 (keputusan pemilik) — bagian 3: S18-LOG-02

Dasar: `app-main (25).zip` + patch T1 + T2 + T3 + T4 + T4b + T5 + T5b (urut).

## Keputusan pemilik yang dijawab
- S18-LOG-02: "Kerjakan sesuai default" (tentukan satu definisi; jangan menghitung BBM/operasional dua kali).

## Definisi yang dipilih (dicatat agar bisa dikoreksi)
`ongkir` = BIAYA pengiriman (konvensi sama dengan calculateProfit() lama di cobek-pricing.js), dikurangkan SEKALI dari penjualan. smartOngkir().totalOngkir sudah memuat biaya jarak/berat/volume + BBM + sopir + operasional (+ margin tarif), sehingga tidak boleh dikurangi lagi dengan BBM/operasional di profit.

## Temuan selesai (1)
S18-LOG-02.

## File source diubah (1)
- modules/logistics/logistics-engine.js — profitCalculator(): parameter opsional baru `ongkirSudahMemuatBiaya` (default false = perilaku lama untuk pemanggil langsung); bila true, biayaBBM/biayaOperasional tetap dilaporkan tapi tidak dikurangkan; hasil memuat flag itu. deliverySummary() memanggilnya dengan true. Contoh: BBM 100000 di dalam ongkir 200000 -> profit 800000 (dulu 700000).

## Test baru (1)
tests/s18-log-02.test.js (4 kasus). Sebelum perbaikan (basis tanpa patch): 4 gagal (kasus kontrol ke-4 ikut gagal di basis hanya karena field flag baru `ongkirSudahMemuatBiaya` belum ada; nilai profit lamanya sama); sesudah: 4 lulus.

## Hasil build
node scripts/build.js dijalankan, versi 2942. Ikut berubah: bundle a/b, index.html, app_production.html, sw.js, 5 file stempel versi, docs/FILE-MAP.md, docs/COVERAGE-PER-MODULE.md, FILE-HASHES-SHA256.txt (refresh-file-hashes.py --write).

## Tidak ada di ZIP (sengaja)
- Penghapusan modules/shop/modals.js (DELETE-FILES.txt); hapus manual atau jalankan build.
- Folder backups/.

## Hasil full suite (dasar + T1..T5c, shop/modals.js masih ada)
10431 test: 10429 lulus, 2 gagal — sama seperti sebelumnya dan sudah gagal di basis (s1608-modules-modals-orphan-guard, delete-manifest-contract-s1780). verify-window-expose: OK.

## Tertunda (belum dijawab pemilik)
S18-LOG-03, S18-LOG-04, S18-SHOP-09, S18-DB-02, Observation #4, #3, #2, #6, S18-SHOP-01 (default: tidak diubah).
