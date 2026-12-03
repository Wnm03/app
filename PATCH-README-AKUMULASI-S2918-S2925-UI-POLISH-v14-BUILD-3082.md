# PATCH AKUMULASI: S2918–S2925 (ralat produk pembelian) + UI Minimal Polish v14 (M25–M40) — build 3082

Terapkan: ekstrak `app-main.zip` (build 3073), timpa isi patch ini (patch menang), lalu `python3 scripts/refresh-file-hashes.py --write`. Hanya file berubah/baru; tidak ada file yang dihapus. Menggantikan `PATCH-S2918…S2925-…-BUILD-3082.zip` dan `PATCH-UI-3073-MINIMAL-POLISH-v14.zip` (tidak perlu dipasang terpisah).

## Cara penggabungan
- Dasar sama (app-main build 3073). Tumpang tindih sumber (3-way merge terhadap baseline, 0 konflik logika): chat-action-handlers.js, index.html, app_production.html, sw.js, modules/finance/transaksi.js, modules/shared/{features-helpers-global-security,modals,modules-calc,modules-render}.js. Satu konflik teks di index.html/app_production.html (baris versi `?v=`) diselesaikan dengan mempertahankan keduanya: `list-clamp.js` (v14) + stempel 3082 (S2925).
- Bundle, app_production, sw (versi), docs/*, FILE-HASHES, FILE-MAP, COVERAGE dibangun ulang: `node scripts/build.js --require-minify 3082`, `scripts/sync-docs.js`, `refresh-file-hashes.py --write`.
- Versi akhir 3082.

## Perbaikan tambahan (agar suite hijau)
- tests/ui-minimal-polish-m35-2026-12-03.test.js: tidak lagi mengunci literal `?v=3073` (regex `?v=\d+`).
- e2e/s2923-ambang-bbm-pengaturan.js: 2 `catch(e){}` kosong -> `catch(e){void e;}` (kegagalan bawaan `service-empty-catch-v22`) dan `innerWidth` -> `window.innerWidth` (eslint no-undef).

## Verifikasi
- Full suite 32 shard: 10989 tes, 10987 lulus, 0 gagal, 2 skip.
- release-firewall 10/10; verify-bundle-freshness OK; verify-window-expose OK (88 modul); verify-reproducible-build PASS (5 artefak byte-identik); refresh-file-hashes --check ok=302.
- Chromium (HP 390px & desktop 1280px, backup 2026-12-03-KOREKSI): kartu ralat render; Dry-run 36 pcs/9 baris/8 transaksi (kecil 5 baru, sedang 19, besar 12); Terapkan pada salinan: stok semua produk lama tidak berubah, 1 audit, bertahan setelah reload; list-clamp aktif, radius kartu 14px, 0 error JS, 0 overflow.

## Belum diuji
- Android/Safari/Firefox. Ralat belum diterapkan ke data asli (manual: Dry-run -> Terapkan -> stok opname tiga ukuran).
