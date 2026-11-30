# Patch Akumulasi S19 R10 — build 2973

Patch ini meneruskan seluruh perbaikan R4 + R4b + R5 + R6 + R7 + R8 + R9 dan menutup temuan **#68 — impor Shop parsial menimpa stok/harga beli dengan nol ketika kolom tidak ada**. Terapkan pada struktur `app-main/` dengan mempertahankan struktur folder.

## Perbaikan R10
- **CSV:** kolom `stok`, `harga_beli`, atau `harga_jual` yang tidak ada pada header menjadi `undefined`, sehingga partial update tidak menghapus nilai produk existing.
- **Excel Etalase:** membedakan kolom yang tidak ada dari kolom yang ada dengan nilai `0` eksplisit.
- **PDF dan Scan/OCR:** harga hasil ekstraksi yang kosong tidak lagi dikirim sebagai nol.
- **Pratinjau:** menunjukkan kolom yang akan diimpor dan memberi tahu ketika nilai lama dipertahankan karena kolom sumber tidak tersedia.
- Produk baru tetap menggunakan default nol untuk field yang tidak tersedia; angka nol eksplisit pada sumber tetap diproses sebagai pembaruan.

## Tes dan build
- Tes terarah CSV/Excel/PDF/Scan: **32/32 PASS**.
- Tes empat regresi baru pada kode R8 sebelum R10: **4 FAIL** (expected), membuktikan perbaikan mengunci perilaku baru.
- Full suite: **10.646 total, 10.645 PASS, 0 FAIL, 1 SKIP**.
- Full test: **32/32 shard PASS**, 1.678 file tes.
- Build: `s2854-chat-aksi-bayar-lunasi-titipan-renov-stok-2973` — PASS.
- `verify-window-expose`: PASS (86 modul).
- `verify-bundle-freshness`: PASS (bundle A/B segar).
- Hash file: 52 entri valid, 0 basi, 0 hilang.

## Belum selesai
Paket berat #71, #81, #88+#95, #99+#101 dan tes regresi #3/#7/#24/#27/#54 masih terbuka. Patch ini tidak menyatakan seluruh audit sudah 0-gap. E2E browser, uji UI manual, dan `verify-release-ready.js` tidak dijalankan pada batch ini.

Laporan lengkap: `LAPORAN-AUDIT-KELUARGA-W-R10.md`.

## Penghapusan
Manifest `HAPUS-FILE.txt` tetap dipertahankan secara kumulatif; R10 tidak menambah penghapusan file.

## Integritas paket kumulatif
- 126 file berubah, 91 file baru, 1 file dihapus.
- 217 entri ZIP termasuk `SHA256-PATCH.txt` (216 payload file).
- Struktur root tetap `app-main/`; seluruh hash manifest diverifikasi.
- Rekonstruksi di atas basis asli `app-main (25).zip`: 0 perbedaan dari working tree.
- Penghapusan tetap mengikuti `HAPUS-FILE.txt`: `modules/shop/modals.js`.
