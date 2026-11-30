# Patch Akumulasi S19 R9 — build 2972

Patch ini meneruskan seluruh perbaikan R4 + R4b + R5 + R6 + R7 + R8 dan menutup paket berat **#44 + #51**. Terapkan pada struktur `app-main/` dengan mempertahankan struktur folder.

## Perbaikan R9
- **#44:** helper populasi `Aset.ownAssets()` dan helper nominal `Aset.selfOwnedNilai()` menjadi acuan bersama; Total Aset, Dashboard, Performa Investasi, modal, nilai pasar, gain/loss, serta kategori memakai porsi sendiri dan mengecualikan aset yang sudah dimigrasi/tertaut Holding.
- **#51:** Laporan Aset, Insight, Penyusutan, proyeksi nilai, dan rekomendasi AI memakai populasi dan nominal porsi sendiri yang sama. Riwayat laporan menjumlahkan nominal numerik dan mengecualikan `hitungKas:false`.
- Data sumber aset dan porsi kepemilikan tidak dimutasi; perubahan hanya pada kalkulasi agregat dan nilai tampilan.

## Tes dan build
- Tes perilaku baru R9: **6/6 PASS**.
- Tes R9 pada basis + R8 sebelum perubahan: **6/6 FAIL**.
- Tes regresi terkait aset/ownership/penyusutan: **38/38 PASS**.
- Full suite: **10.641 total, 10.640 PASS, 0 FAIL, 1 SKIP**.
- Build: `s2854-chat-aksi-bayar-lunasi-titipan-renov-stok-2972` — PASS.
- `verify-window-expose`: PASS (86 modul).
- `verify-bundle-freshness`: PASS (bundle A/B segar).
- Full test: 32/32 shard checkpoint, 1.677 file tes.

## Belum selesai
Paket berat #68, #71, #81, #88+#95, #99+#101 dan tes regresi #3/#7/#24/#27/#54 masih terbuka. Patch ini tidak menyatakan seluruh audit sudah 0-gap. E2E browser, uji UI manual, dan `verify-release-ready.js` tidak dijalankan pada batch ini.

Laporan lengkap: `LAPORAN-AUDIT-KELUARGA-W-R9.md`.

## Penghapusan
Manifest `HAPUS-FILE.txt` tetap dipertahankan secara kumulatif; R9 tidak menambah penghapusan file.
