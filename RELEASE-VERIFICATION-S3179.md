# Release verification — S3179

Tanggal verifikasi: 2026-12-05  
Baseline: `app-main (6).zip`, package `keluarga-w` 0.85.10  
Build final: `s3131-transfer-engine-single-source-3179`  
Service worker cache: `kw-cache-v3179`

## Hasil

| Pemeriksaan | Hasil |
|---|---:|
| Full test suite | 11.386 total; 11.384 lulus; 0 gagal; 2 skipped |
| Shard | 32/32 lulus |
| Tes terarah akhir | 30/30 lulus |
| ESLint seluruh repo | 0 error; 1.959 warning |
| ESLint 38 file JS berubah | 0 error; 220 warning |
| Build minified | Lulus |
| Sintaks bundle A/B | Lulus |
| Bundle freshness A/B | Lulus |
| Window expose | Lulus, 90 modul |
| No inline event attributes | Lulus |
| Docs sync | Lulus, 17 aset |
| File hashes | Lulus, 203 entri, 0 basi/0 hilang |
| Repository release gate | Lulus (`verify-release-ready.js`) |

## Keputusan desain yang sudah diterapkan

Cicilan pinjaman Dana Titipan merupakan pengembalian pokok. Sistem membuat pasangan transfer SELF → rekening asal pinjaman menggunakan engine kanonis yang sama dengan transfer akun biasa. Tidak ada expense/income semu. Utang berkurang, saldo rekening titipan pulih, dan total kas gabungan tetap.

Rekening tujuan ditentukan dari `sourceAccountId` yang tersimpan di record pinjaman. Jika rekening tidak tersedia atau tidak lagi memenuhi kepemilikan terkait, transaksi ditolak tanpa redirect. Cicilan lama bergaya expense tidak dimigrasikan.

## Anti-duplikasi

- `TitipanExpenseUI` dan workflow expense `titipanPinjamUtang` lama dipertahankan.
- Tidak ada transfer engine kedua; `createFinanceTransferPair()` digunakan bersama.
- Buku utang tetap `D.debts` melalui `BillDebtPiutangCanonicalWriter`.
- Tidak ada backup yang diubah dan tidak ada transaksi historis yang direkonstruksi.

## Release hold

E2E browser tidak dapat dijalankan ulang dalam sandbox karena Chromium memblokir navigasi ke localhost (`ERR_BLOCKED_BY_ADMINISTRATOR`). Ini terjadi sebelum aplikasi dimuat; tidak boleh dihitung sebagai E2E lulus.

Masih wajib sebelum deployment produksi:
1. Jalankan E2E backup → restore di browser yang mengizinkan localhost.
2. Uji HP Android nyata pada modal 390px, keyboard, dan scroll.
3. Uji pembaruan service worker dari cache v3173 ke v3179.
4. Terapkan semua file yang berubah di repo/deployment asli.

**Kesimpulan:** source, build, unit/regression tests, lint, dan repository checks lulus. Status release tetap HOLD sampai E2E browser dan penerimaan perangkat nyata selesai.
