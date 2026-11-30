# PATCH-README-S18-T4 — Tahap 4 (perbaikan logika sedang)

Dasar: `app-main (25).zip` + patch T1 + T2 + T3 (urut).

## Temuan selesai (4 dari 5)
S18-DASH-01, S18-SHOP-02, S18-SHOP-05, S18-AI-01.

## DITUNDA: S18-CROSS-01 (butuh keputusan pemilik)
Default prompt ("pakai PriorityEngine.getItems().count di UnifiedAIBriefing.generate()") menimbulkan SIKLUS:
generate() -> PriorityEngine.getItems() -> LifeDashboardSummaryAPI.summary() -> UnifiedAIBriefing.generate() -> ...
Dibuktikan dengan eksperimen (simulasi perubahan itu: rekursi tak berhenti, kedalaman > 200). Header unified-ai-briefing.js (S116)
juga melarang file itu membaca LifeDashboardSummaryAPI/PriorityEngine/ActionQueue. File TIDAK diubah.

## File source diubah (4)
- modules/dashboard-hub/dashboard-insight-dedup.js — DASH-01: restoreFilled() membuka lagi wrapper ber-reason 'empty' yang kini terisi (dipanggil di run() sebelum hideEmpty()); wrapper role/duplikat tidak disentuh
- modules/shop/shop-sot-governance.js — SHOP-02: approveOpname() memvalidasi semua baris (produk ada, selisih finite) sebelum mengubah apa pun; gagal = tanpa perubahan, status tetap COUNTING; idempotency key tidak berubah
- modules/shop/business-flow-presenter-inventory.js — SHOP-05: locationSummary() menghitung posisi per arah from/to (net per produk, lantai 0; record lama tanpa from/to memakai default Magelang->Pekalongan); createInventoryTransfer() menolak from === to; _availableAtSource() tidak diubah
- modules/ai/ai-core.js — AI-01: _aiLoadPromise men-dedup aiEnsureLoaded() konkuren; direset di aiInvalidateCache() (pola dbVehicleEnsureLoaded)

## Test baru (4)
tests/s18-dash-01, s18-shop-02, s18-shop-05, s18-ai-01 (.test.js). Sebelum perbaikan (di basis tanpa patch): semua gagal (2/3, 1/2, 3/4, 2/3 kasus); sesudah: semua lulus. Test dashboard-insight-dedup.test.js lama tetap lulus tanpa diubah.

## Hasil build
node scripts/build.js dijalankan, versi 2938. Ikut berubah: app-bundle-a/b.min.js, index.html, app_production.html, sw.js, 5 file stempel versi, docs/FILE-MAP.md, docs/COVERAGE-PER-MODULE.md, FILE-HASHES-SHA256.txt (refresh-file-hashes.py --write). Di luar itu tidak ada perubahan file di luar yang tercantum.

## Tidak ada di ZIP (sengaja)
- Penghapusan modules/shop/modals.js (DELETE-FILES.txt); hapus manual atau jalankan build.
- Folder backups/.

## Hasil full suite (dasar + T1..T4, shop/modals.js masih ada)
10415 test: 10413 lulus, 2 gagal — sama seperti T1-T3 dan sudah gagal di basis (s1608-modules-modals-orphan-guard, delete-manifest-contract-s1780). verify-window-expose: OK.

## Pertanyaan tersisa (1)
Untuk S18-CROSS-01 tanpa siklus, pilih: (A) briefing tetap hanya anggaran+kendaraan, tapi teksnya diperjelas ("tidak ada anggaran/kendaraan yang mendesak") dan label "dari Finance & Vehicle" dipertahankan; (B) hitungan gabungan dipasang di lapisan atas (LifeDashboardSummaryAPI/PersonalOverviewPresenter) yang boleh membaca PriorityEngine, dan briefing bawah tidak dipakai untuk pesan "mendesak". Tahap 5 belum dikerjakan.
