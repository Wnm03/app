# PATCH S3283 (build 3291) — Dana Kelolaan: Majoris tidak terhitung dobel
Kumulatif S3272–S3283 (menggantikan PATCH-S3272-S3282-KUMULATIF).

## Perbaikan
`DanaKelolaan._isTitipanAssetRepresentedByHolding()` (modules/finance/dana-kelolaan.js) kini punya fallback yang sama dgn
`TitipanReconcile._assetRepresentedByTitipanHolding()`: bila porsi aset & holding beda tetapi SETIAP owner titipan aset sudah
punya baris utang aktif di kanal holding, holding = kanal kanonis dan porsi aset tidak dihitung ulang di `titipanAset`.
Fail-closed: satu owner tanpa utang holding / utang lunas -> porsi aset dipertahankan.

## Dampak pada backup-keluarga-W-2026-12-12-KOREKSI-RENOV.json
Dana Kelolaan total Rp32.065.348 -> Rp21.269.590 (titipanAset 10.795.758 -> 0). Data tidak diubah; hanya agregat tampilan.
Total Utang (2.343.510) dan Total Piutang (262.000) tidak berubah.

## File
Diubah: `modules/finance/dana-kelolaan.js`, bundle A/B, index.html, app_production.html, docs/ (4 salinan), sw.js, FILE-HASHES-SHA256.txt, FILE-MAP, COVERAGE.
Baru: `tests/s3283-dana-kelolaan-majoris-porsi-beda.test.js` (3 tes).
Tes penuh 11713: 11711 pass, 0 gagal, 2 skip. verify-release-ready LOLOS (tanpa override sandbox).
