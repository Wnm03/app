# PATCH AKUMULASI S18–S19 R17 — Build 2997

Patch kumulatif di atas basis `app-main (25).zip`, melanjutkan R16 Build 2993 dan mempertahankan perbaikan R1–R16.

## Fokus R17
- **#100 — HPP historis Order:** `openEditModal()` kini memulihkan `unitCost`/snapshot `cogs` per baris; saat Order disimpan, `unitCost` ikut dipertahankan. Perubahan harga beli katalog tidak lagi mengubah laba penjualan lama yang sudah memiliki snapshot HPP.
- **#102 — validasi harga/diskon:** repository menolak nilai kosong/non-numerik dan rentang tidak valid; Etalase fail-closed ketika repository menolak; perhitungan Order membatasi harga dasar ke minimal nol dan diskon produk ke 0–100 agar baris penjualan tidak negatif akibat data katalog korup.

## Verifikasi
- Tes baru R17: 6/6 PASS; baseline R16: 5/6 gagal (satu tes lolos karena perilaku yang memang sudah tersedia di R16).
- Full suite: 10.689 tes, 10.688 lulus, 0 gagal, 1 dilewati; 32/32 shard PASS.
- Build 2997 PASS, bundle freshness, window exposure, version integrity, reproducible build, docs sync, delete manifest, patch contamination, dan file hashes PASS.
- `verify-release-ready.js` dan E2E browser/perangkat nyata belum dijalankan.

## Instalasi
Terapkan seluruh file di dalam folder `app-main/` ke pohon aplikasi berdasarkan `app-main (25).zip`, lalu hapus `modules/shop/modals.js` sesuai `HAPUS-FILE.txt`. Deploy semua file berubah, termasuk bundle, HTML, dan SW. Cache service worker: `kw-cache-v2997`.

## Batas HPP historis
Transaksi lama yang tidak memiliki `unitCost` maupun `cogs` per baris tidak menyimpan bukti HPP historis yang cukup. Pada data tersebut fallback harga beli katalog saat ini tetap digunakan dan bukan rekonstruksi historis yang terverifikasi.
