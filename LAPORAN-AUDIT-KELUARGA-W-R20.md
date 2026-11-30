# Laporan Audit Keluarga W — R20 (Build 3000)

Tanggal: 30 November 2026  
Basis: `app-main (25).zip` + overlay kumulatif R19 Build 2999 + perubahan R20.

## Ringkasan

R20 menutup perbaikan yang dapat dibuktikan tanpa backup pribadi: T10 diperbaiki pada klasifikasi/ekspor/restore backup, dan fixture T13 diselaraskan dengan guard odometer yang memang benar. T11 dan T12 tidak diubah karena memerlukan keputusan pemilik atau bukti backup/harness yang tidak tersedia.

## Perubahan R20

| Item | Perubahan | Verifikasi | Status |
|---|---|---|---|
| T10 — backup penuh bertanda legacy | `buildBackupPayload()` menghapus `backupCreatedAt`, `backupScope`, `_backupScope` dari salinan sebelum checksum; `isPartialBackupPayload()` hanya menandai custom eksplisit atau payload bertanda waktu yang tidak punya seluruh koleksi inti; restore memverifikasi checksum berkas asli, lalu membersihkan penanda sebelum merge ke `D` | Tes perilaku: payload penuh legacy + SHA-256 valid diterima; custom `partial:true` tetap ditolak; ekspor dari `D` terkontaminasi bersih; round-trip restore dan re-export bersih | **DITUTUP — sintetis** |
| T11 — lunas manual utang bagi hasil | Tidak diubah. Aplikasi menerima `lunas:true`, tetapi kebijakan apakah pelunasan manual sebelum pencairan diizinkan belum ditetapkan | Jalur `Debt._saveInner()` dan sinkronisasi bagi hasil sudah ditelusuri; E2E I8 saja belum cukup menjadi keputusan bisnis | **PERLU KEPUTUSAN PEMILIK** |
| T12 — E2E backup gagal | Tidak diubah. Tidak tersedia `BACKUP` asli dan log lengkap tiap kegagalan; tidak ada data pribadi yang direkonstruksi atau ditanam ke fixture | Klasifikasi awal R19 tetap hipotesis; tidak diklaim sebagai triase final | **TIDAK BISA DIVERIFIKASI** |
| T13 — fixture tanggal/KM | Fixture servis diubah dari 9.000 menjadi 10.000 km agar sama dengan catatan BBM terakhir pada tanggal yang sama; guard KM aplikasi tetap | `vehicle-odometer-advance-guard-s2742.test.js`: 8/8 lulus. Browser E2E tidak dapat dijalankan karena paket Playwright tidak tersedia | **FIXTURE DIPERBAIKI; E2E BROWSER BELUM DIVERIFIKASI** |

## Bukti kode utama

- `modules/shared/backup-restore.js`: `buildBackupPayload()` menghapus marker dari snapshot ekspor; `_applyRestoredDataCore()` membersihkan marker setelah checksum dan klasifikasi parsial selesai, sebelum merge.
- `modules/shared/pwa-production-hardening.js`: `isPartialBackupPayload()` mempertahankan penolakan `backupScope.partial === true`; `backupCreatedAt` saja tidak lagi cukup untuk menolak payload dengan koleksi inti lengkap (`transactions`, `accounts`, `products`, `vehicles`).
- `e2e/run-e2e-domain-uang-shop-carnotes.js`: KM servis sintetis disamakan menjadi 10.000 km dengan BBM terakhir.
- `tests/s19-r11-backup-partial-restore.test.js` dan `tests/backup-restore-regression-s266.test.js`: tes T10 termasuk checksum SHA-256 valid, penanda kontaminasi, custom parsial, restore dan ekspor ulang.

## Hasil pengujian dan build

| Gate | Hasil |
|---|---|
| `TEST_SHARDS=32 TEST_CONCURRENCY=1 node scripts/run-full-test.js` | **10.724 tes; 10.723 lulus, 0 gagal, 1 dilewati; 32/32 shard PASS** |
| Tes terfokus T10 + T13 guard + inventory baseline | 40/40 lulus |
| `node scripts/build.js --require-minify` | PASS; build 3000, minify esbuild, sintaks bundle A/B valid, `?v=3000`, `kw-cache-v3000` |
| `verify-bundle-freshness.js` | PASS |
| `verify-window-expose.js` | PASS |
| `verify-version-integrity.js` | PASS |
| `verify-delete-manifest.js` | PASS — 12 path absent |
| `verify-patch-contamination.js` | PASS |
| `verify-docs-sync.js` | PASS |
| `verify-reproducible-build.js` | PASS — 5 artefak byte-identik pada build 3000 |
| `verify-source-size.js --strict` | PASS; 3 file oversized yang sudah di-allowlist tetap dalam batas cap |
| ESLint file JS yang berubah | PASS — 0 error |
| `npx eslint . --quiet` | **TIDAK DAPAT DIVERIFIKASI** — proses melewati batas eksekusi 300 detik. ESLint untuk enam file JS yang berubah lulus. |
| `node scripts/verify-release-ready.js` | **TIDAK DAPAT DIVERIFIKASI** — setelah wrapper lokal diperbaiki, proses juga melewati batas eksekusi 300 detik pada lint. Run sebelumnya sebelum wrapper diperbaiki melaporkan lint `Permission denied`; semua gate lain yang tercetak pada run itu PASS. Tidak mengklaim release-ready penuh. |

## E2E

- `e2e/run-e2e-domain-uang-shop-carnotes.js`: tidak dapat dijalankan; `require('playwright')` gagal karena modul tidak tersedia. Perubahan fixture ada, tetapi hasil browser E2E belum terbukti.
- E2E lain berbasis backup asli: tidak dijalankan karena tidak ada variabel `BACKUP` atau berkas backup asli. Tidak ada data pribadi yang disalin ke repo, tes, patch, atau laporan.
- E2E sintetis browser lainnya: tidak dijalankan ulang dalam lingkungan ini.

## Tidak diubah / belum ditutup

- T11: menunggu keputusan pemilik mengenai arti pelunasan manual sebelum laba dicairkan.
- T12: menunggu backup asli melalui `BACKUP=` dan output log/harness yang lengkap; fixture dinamis belum boleh ditebak tanpa melihat bentuk data yang diperlukan.
- Tidak mengubah item yang secara eksplisit dikecualikan pemilik (#23, #55, sisa #60, #2, #66b, NJOPTKP, `InventoryService.valueAt`, `ShopCartAdvice.parsePrice`, dan pembulatan borongan Sewa Kios/Tukang).

## Batas klaim

T10 terbukti lulus pada fixture sintetis dengan checksum valid; restore terhadap backup pribadi asli belum diuji. T13 hanya fixture dan guard unit yang teruji; browser E2E belum dijalankan. R20 **bukan klaim 0-gap** dan belum mendapat status release-ready penuh karena full-repo ESLint tidak berhasil diselesaikan.
