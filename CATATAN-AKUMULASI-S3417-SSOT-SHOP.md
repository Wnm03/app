# AKUMULASI S3417 — audit SSOT + sambungan Shop P0–P2 yang belum terpasang

Patch kumulatif, HANYA berisi file yang berubah dari baseline app-main (zip asli).
Build sudah dijalankan (s3410-shop-retur-omzet-3532) — jangan build ulang.
Menggantikan semua zip sebelumnya (S3411, S3415, S3416).

## A. Audit SSOT (S3411–S3416, ikut terakumulasi)
1. Versi/bundle disinkronkan (MODULE_FEATURES_VERSION di chat-action-handlers.js), build ulang, sw cache kw-cache-v3532.
2. Fork basi dihapus (DELETE-FILES.txt, riwayat lama utuh): modules/asset/format-tema.js, modal-navigasi.js.
3. AccountAssetCanonicalWriter (D.accounts/D.assets) dan WealthTargetCanonicalWriter (D.wealthSnapshots/D.targets);
   semua penulisan tingkat-koleksi dipindah ke sana; terdaftar di GROUP_A build.js dan tests/helpers/loadSource.js.
4. renovasi.js: jalur tulis ganda pembuatan transaksi -> error eksplisit FINANCE_TX_SOT_REQUIRED.
5. Matriks SoT +6 domain (financeAccount, asset, billDebtPiutang, shopStock, wealthSnapshot, financeTarget); audit s2153 12/12.
6. Test baru s3415/s3416 (unit + gate anti-regresi); test berbasis teks s1827, s19-r2-sedang, s2466, s2469, s2479 disesuaikan.

## B. Temuan baru: Shop P0–P2 ada di repo tapi tidak tersambung (akar 7 test gagal lama)
modules/shop/shop-p0.js (ShopHPP/ShopChannel), shop-p1.js (ShopPreset/ShopPayout), shop-p2.js (ShopReturn/ShopTaxTrack/ShopChannelReport/ShopP2)
tidak ada di scripts/build.js, sehingga kode pemanggilnya (kasir.js, cobek-order.js, transaksi.js, business-flow-presenter-inventory.js)
selalu masuk cabang `typeof ... !== 'undefined'` yang mati. Perbaikan:
- scripts/build.js: tiga modul didaftarkan di GROUP_A setelah cobek-tx-cart.js (bundle A kini memuat ShopReturn dll).
- index.html: modal #shopReturnModal (+ #shopReturnBody) ditambahkan; penanda #lapFilterState ditambahkan di panel filter Laporan.
- index.html: hero Shop (#shopDomainHero) dihapus sesuai kontrak S3411 (tidak ada rujukan JS/CSS; tag seimbang).
- index.html: label tab utama "Beli/Kulak" -> "Beli stok" (sesuai SHOP_TAB_LABEL dan test S3212).
PERHATIAN: fitur retur sebagian, pelacak omzet UMKM, HPP/kanal, dan pencairan sekarang AKTIF di bundle. Perlu uji manual di HP.

## Verifikasi
- Test penuh: 12.019 tes, 12.015 lulus, 0 gagal, 4 skip (baseline asli: 49 gagal).
- Gate lulus: sot (411 sumber, v3532), architecture, persistence, drift/orphan, migrasi, peta SoT 12/12, window-expose, bundle freshness, hash file.
- Belum diuji: HP/browser (Safari iOS, offline), e2e Chromium (e2e/s3408-shop-p0.js ada tapi tidak dijalankan).

## Sengaja tidak diubah
- Fallback stok produk (ProductRepository dimuat lazy) dan fallback pemulihan snapshot transaksi (rollback).
