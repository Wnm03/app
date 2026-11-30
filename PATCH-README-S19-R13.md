# PATCH AKUMULASI S18-S19 R13 — Build 2988

## Fokus
Menutup temuan #88 (parser nominal/kuantitas berbeda semantik) dan #95 (parser harga Renovasi salah membaca angka).

## Perubahan
- `parseIdNumber` menjadi kontrak parser nominal rupiah untuk wrapper nominal.
- `parseQuantityID` menjadi kontrak parser kuantitas/tarif; separator tunggal adalah desimal dan prefix Rp/IDR ditolak.
- `parsePzNum`, `parseMoneyID`, `parseDecimalID`, `parseDecStr`, dan `normalizeOcrNumber` memakai kontrak parser bersama dengan fallback kompatibilitas untuk harness/halaman lama.
- `normalizeAmtToken` memakai aturan parser nominal yang sama; `0.125` tidak lagi dibaca 125 pada ekspresi kalkulator.
- `parseAmtStrict` tetap ketat untuk transaksi: notasi ilmiah, teks bebas, dan suffix impor `rb/jt` ditolak; ekspresi aritmetika tetap didukung.
- `Renov._renovParsePrice` menggunakan parser nominal bersama; `0.125`, `1e3`, dan `1.5jt` dibaca/ditolak sesuai kontrak.
- Preview impor CSV/Excel Renovasi memperlihatkan contoh input mentah → hasil nominal; nilai mentah hanya untuk preview dan tidak dipersistenkan ke item.

## Pengujian
- Tes baru R13: 7/7 PASS.
- Tes baru pada source R12: 7/7 FAIL (expected regression proof).
- Tes gabungan parser, OCR, Renovasi, S2821, dan parser legacy: 86/86 PASS.
- Full suite: 10.668 total, 10.667 pass, 0 fail, 1 skipped; 32/32 shard PASS.
- Build 2988, bundle syntax, window expose, bundle freshness, hash, ESLint, dan source-size strict: PASS.

## Integritas paket
- 129 file berubah, 98 file baru, 1 file dihapus.
- 227 payload + 1 manifest SHA-256; seluruh hash valid.
- Struktur root `app-main/` dipertahankan.
- Rekonstruksi terhadap basis asli menghasilkan 0 perbedaan.

## Catatan penggunaan
- Parser transaksi `parseAmtStrict` tidak menerima `rb/jt`; gunakan parser impor untuk data impor yang memang memiliki suffix tersebut.
- Impor Renovasi tetap membulatkan harga ke rupiah utuh; preview menampilkan nilai mentah dan hasil yang akan disimpan.
- Lihat `LAPORAN-AUDIT-KELUARGA-W-R13.md` untuk tabel kontrak parser, bukti regresi, batas pengujian, dan temuan terbuka.
