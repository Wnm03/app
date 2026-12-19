# Patch S3411 — sweep modal + aria-label (build 3540)
1. `self-test.js`: daftarkan `shopReturnModal` (ShopReturn.open dgn 1 transaksi dummy sementara di D.cobek, dibuang di `after`) dan `biDrillDownModal` (BusinessIntelligencePresenter.openDrillDown('health')) ke MODULE_METHOD_MODAL_SPECS; preload `ensureBusinessIntelligence()` di awal sweep (modul lazy-load).
2. `index.html` (+ cermin `app_production.html`): `#dashHubDanaDaruratLine` diberi `aria-label`.
Verifikasi: sweep modal di browser 0 gagal, 0 modal belum terdaftar; tes navigasi 8/8; full suite 12026 tes, 12025 lulus setelah hash direfresh (1 gagal S256AU = hash basi akibat build, diperbaiki lewat refresh-file-hashes.py).

## Tambahan (build 3541) — audit bug serupa
- aria-label pada tombol ikon-saja di template JS: 14x tombol ✕ ("Tutup"; "Hapus baris" utk keranjang transfer) di financial-audit-presenter, renov-modal-ui, renovasi, business-flow-presenter-inventory, honda-pdf-import-ui, service-history-bulk-identity-editor, service-session-sot, servis-checklist, servis; bintang favorit di dashboard-hub-search (aria-label + aria-pressed).
- Test penjaga baru tests/s3411-a11y-icon-buttons-guard.test.js (4 test).
- Full suite 12030 tes, 0 gagal.

## S3413 (build 3542) — Gemini limit + perbaikan Zakat
- ai-chat.js: callAIProviderRaw Gemini kini coba model berurutan (gemini-2.5-flash -> gemini-2.5-flash-lite; bisa dioverride D.profile.geminiModel), retry 1x utk 429 dgn retryDelay <=20 dtk, lanjut model berikutnya utk 429/404/503; aiErrorHint punya pesan utk 429/404/503.
- RefAI.check: refCheckedAt hanya diset saat cek SUKSES (dulu di finally sehingga error limit dianggap "sudah dicek").
- Pengingat cek referensi: 14 hari (dulu 180) atau tanggal sumber harga emas >45 hari.
- Zakat Maal: pilihan "Utang yang dikurangkan" (semua / hanya jatuh tempo <=12 bulan), default tetap semua (SSOT FI.totalDebt()).
- Tes baru tests/s3413-gemini-retry-zakat-ref.test.js (9). Full suite 12039 tes, 0 gagal.
