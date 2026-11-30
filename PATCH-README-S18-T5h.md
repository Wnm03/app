# PATCH-README-S18-T5h — Tahap 5 (keputusan pemilik) — bagian 8: Observation #4 + koreksi periode S18-SHOP-09

Dasar: `app-main (25).zip` + patch T1 + T2 + T3 + T4 + T4b + T5 + T5b..T5g (urut).

## Keputusan
- Observation #4: default prompt — Drive berhasil ikut mereset `lastBackup`; sumber dicatat di riwayat.
- KOREKSI S18-SHOP-09 (T5f): default di tabel Tahap 5 menyebut "KPI bulanan", tetapi T5f mengerjakan definisi tipis saja dan menyatakan periode belum diputuskan. Itu salah baca; bagian periode dikerjakan di sini.

## File source diubah (3)
- modules/shared/backup-restore.js — runFullBackup(): bila file lokal tidak berhasil tetapi Google Drive berhasil, `D.lastBackup` diisi, label/banner diperbarui; `_backupSource` ('lokal'|'drive'|'') diteruskan ke riwayat. Sheets saja tidak mereset (sesuai default: hanya Drive).
- modules/shared/backup-history-api.js — recordEntry() menyimpan `source` bila ada.
- modules/shop/business-flow-presenter.js — `_isThisMonth()`; `costPricingKPI()` dan sinyal margin terendah di `_recommendationCompute` hanya menghitung trip bulan ini (sesuai label "bulan ini"). Tanpa trip bulan ini: `costPricingKPI().ok === false`. Baris file 1599 (+1 = batas guard 1600).

## Test
- Baru: tests/s18-obs4.test.js (3 kasus; sebelum: 2 gagal, 1 lulus), tests/s18-shop-09b.test.js (3 kasus).
- Diubah: tests/backup-history-persistence-order-1764.test.js — regex recordEntry full backup kini menerima `,source:_backupSource` (kontrak sengaja berubah).

## Belum dicakup
`aiDecisionSummary()` (kartu "Decision": margin terendah, cost/untung terbesar) masih memakai seluruh data trip. Mengikuti default "KPI bulanan" berarti ikut difilter; tidak dikerjakan karena menyentuh kartu lain. Tanyakan bila ingin diseragamkan.

## Tertunda
Observation #3, #2, #6, S18-SHOP-01 (default: tidak diubah).
