# PATCH S2918 — BUG-038: KM turun tidak mengubah KM kendaraan (build 3073 → 3074)

Terapkan di atas baseline `app-main.zip` build 3073 (timpa file dengan nama sama). Berisi hanya file yang berubah/baru.
Patch ini dibuat di atas app-main.zip saja; PATCH-UI-3073-MINIMAL-POLISH-v13 TIDAK ikut. Keduanya menyentuh index.html, app_production.html, sw.js, kedua bundle, FILE-HASHES, dan docs/. Bila v13 juga dipakai, terapkan v13 dulu lalu build ulang (`node scripts/build.js --require-minify`, `python3 scripts/refresh-file-hashes.py --write`).

## BUG-038 (P1, S2918-B1)
`getVehicleKm()` = Math.max(bbmLogs, servisLogs, kmLogs). `saveKm`/`commitCurKmEdit` hanya menambah baris kmLogs lebih rendah lalu toast "✅ KM diperbarui", padahal KM kendaraan tetap (penahan: kmLog 12-01 23086 + servis "Slide Piece CVT" 23086). Dampak: prefill form BBM/Servis, nextDueKm servis, status jatuh tempo, fuel bar, prediksi.

Perbaikan:
- KM selalu FLOOR (`normalizeOdometerReadingInput`): 20724.7 / 20724,7 / 20724.9 → 20724.
- Penurunan KM pada pembacaan terkini → `resolveKmLowering()`: konfirmasi ("Ya, Koreksi") lalu koreksi penahan di kmLogs dan servisLogs (nextDueKm bergeser, serviceEvidence.odometer, nextDueSnapshot, editHistory reason `koreksi-km-turun`, `ServiceEventLifecycle.update`, cadangan ke `ServiceEventOutbox`).
- Ditolak: >15 penahan, penahan catatan BBM (BBM tidak dikoreksi otomatis), penahan lebih tua dari 60 hari. Backdate tetap alur lama.
- Toast jujur bila KM kendaraan tidak berubah. Konfirmasi lonjakan >500 km juga di modal KM.
- OCR odometer: Math.floor dan `fixOdometerDecimalLoss()` (angka 10x lipat akibat titik desimal LCD).

## File
Kode: modules/vehicle/vehicle-core.js (1574 baris), modules/vehicle/km-lowering-correction.js (BARU, di GROUP_B setelah vehicle-core.js), modules/shared/scan-ocr.js, build.js, scripts/build.js.
Tes: tests/s2918-km-turun-koreksi-floor-ocr.test.js (BARU, 26 tes); disesuaikan: tests/s2252-bundle-b-residency-contract.test.js, tests/s2391-regression-contract-realignment.test.js (GROUP_B 364 → 365), tests/vehicle-core-crud-aibus-vehicle-updated-sesi-c.test.js.
Docs: docs/BUG_REGISTRY.md (BUG-038), docs/FILE-MAP.md, docs/COVERAGE-PER-MODULE.md.
Hasil build 3074: app-bundle-a.min.js, app-bundle-b.min.js, index.html, app_production.html, sw.js, FILE-HASHES-SHA256.txt, chat-action-handlers.js, modules/shared/modules-render.js, modals.js, modules-calc.js, features-helpers-global-security.js.
Sinkron docs/ (`node scripts/sync-docs.js`, dibutuhkan gate docs-sync; 7 file sudah tertinggal di baseline): docs/index.html, app_production.html, sw.js, styles.css, modern-ui-layer.css, pwa-ui-layer.css, tokens.css.

## Status gate
- eslint file berubah: 0 error.
- Full test pra-build: 27 gagal, seluruhnya pola bundle/hash basi (tes "bundle contains", freshness, hash); hilang setelah build resmi.
- Full test pasca-build + refresh hash + sinkron docs: 10891 tes, 10890 lulus, 0 gagal, 1 skip.
- `node scripts/verify-release-ready.js`: LOLOS tanpa override (lint, minify, docs-sync, bundle-freshness semua hijau).

## Batas
- Catatan BBM yang KM-nya lebih tinggi tidak dikoreksi otomatis; harus diedit manual.
- Belum diuji di perangkat/browser nyata (hanya tes otomatis dengan vm).
- Penahan lebih tua dari 60 hari harus diedit manual.
