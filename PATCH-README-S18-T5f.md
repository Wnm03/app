# PATCH-README-S18-T5f — Tahap 5 (keputusan pemilik) — bagian 6: S18-SHOP-09

Dasar: `app-main (25).zip` + patch T1 + T2 + T3 + T4 + T4b + T5 + T5b + T5c + T5d + T5e (urut).

## Keputusan
- S18-SHOP-09: dikerjakan sesuai default rekomendasi audit — satu definisi "margin tipis" = `marginPct < ambang` (rugi/≤0 ikut dihitung), ambang dari `getAIDeliveryThinMarginThreshold()` (default 10), sama dengan `TripPresenter.summary()`.
- Cakupan periode (bulanan vs seumur-data) TIDAK diubah; masih keputusan terpisah.

## File source diubah (2)
- modules/shop/business-flow-presenter.js — helper `_isThinMargin(pct)`; dipakai `costPricingKPI()`, `_recommendationCompute` (sinyal margin terendah), `_decisionCard` (warna). Ambang 10 hard-code dihapus dari ketiganya. Baris file tepat 1600 (batas guard ukuran).
- modules/shop/business-intelligence-presenter.js — teks drill "Trip bermargin tipis (<N%)" memakai ambang pengaturan; komentar healthScore diperbarui. healthScore ikut benar otomatis (trip rugi menurunkan bagian pricing).

## Test baru (1)
tests/s18-shop-09.test.js (4 kasus). Sebelum perbaikan: 3 gagal, 1 lulus (kontrol); sesudah: 4 lulus.

## Hasil build
node scripts/build.js, versi 2947 (build dijalankan 3x selama sesi: 2945, 2946, 2947). Ikut berubah: bundle a/b, index.html, app_production.html, sw.js, 5 file stempel versi, docs/FILE-MAP.md, docs/COVERAGE-PER-MODULE.md, FILE-HASHES-SHA256.txt.

## Tidak ada di ZIP (sengaja)
- Penghapusan modules/shop/modals.js (hapus manual atau jalankan build). Folder backups/.

## Hasil full suite (dasar + T1..T5f, shop/modals.js sudah dihapus)
10444 test: 10443 lulus, 0 gagal, 1 dilewati. verify-window-expose: OK.

## Tertunda (belum dijawab pemilik)
S18-DB-02, Observation #4, #3, #2, #6, S18-SHOP-01 (default: tidak diubah).
