# PATCH S3285 (build 3295) — Google Sheets: data tidak lagi hilang (round-trip lengkap)
Kumulatif S3272–S3285 (menggantikan PATCH-S3272-S3284-KUMULATIF). S3284 (tampilan rapi + tab Ringkasan) dibawa utuh.

## Temuan audit (backup-keluarga-W-2026-12-12-KOREKSI-RENOV.json, 2.012 baris di 15 modul)
Sheets adalah cermin PARSIAL: skema hanya memuat sebagian field. Sebelum patch ini, field berikut tidak ikut ke Sheets dan HILANG
bila memakai "Tarik dari Sheets" (menimpa total data lokal): transactions (categoryId 1.317 baris, subcategoryId 1.157, link
renov/titipan/investasi, deductionOwnerId, transferPairId, dst), servisLogs (checklist, editHistory, costBreakdown, nextDueKm,
idempotencyKey, ...), partsStock (vehicleId, catalogId, riwayat harga), products (dimensi, ownership), cobek (totalCogs, dpAmount),
bills (isKpr, sharedAutoPiutang), workDays (potongan, tambahan), bbmLogs (jenis, txSkip).
Selain itu id tautan numerik (txLinkId, billLinkId, ...) kembali sebagai TEKS (308 field) sehingga pencocokan ===/Map bisa gagal.

## Perbaikan
1. Kolom JSON `extra` di UJUNG tiap tab bertipe-skema: memuat semua field di luar skema (kolom lama tidak bergeser; Sheets lama tetap
   terbaca; baris lama tanpa `extra` tetap valid). Sel > 49.000 karakter ditandai `__tooBig` dan baris itu DITOLAK saat tarik
   (masuk hitungan "baris tidak terbaca") — bukan diam-diam rusak. Terbesar saat ini: servisLogs 33.539 karakter.
2. Kolom berakhiran `Id` yang isinya bilangan bulat murni dikembalikan ke ANGKA saat tarik (id teks seperti `acc_cash`, kode bernol-depan
   dan catatan angka tidak berubah).
3. `SHEETS_FMT_VERSION` 1→2 agar filter/banding/lebar mencakup kolom `extra` pada sync berikutnya.
Sync pertama setelah patch menulis ulang semua baris sekali (isi sel berubah karena kolom extra).

## Bukti
Uji pulang-pergi memakai seluruh backup (2.012 baris, 26.192 field): sebelum 308 beda, sesudah 0 beda.
Tes baru `tests/s3285-sheets-roundtrip-tanpa-kehilangan.test.js` (7 tes). Tes penuh dijalankan pada salinan bersih baseline+patch.

## File
Diubah: `sheets-schema.js`, `tests/s3284-sheets-tampilan-rapi.test.js` (kolom T, fmtVersion 2), bundle A/B, index.html, app_production.html,
docs/ (salinan), sw.js, 5 source konstanta versi, FILE-HASHES-SHA256.txt, FILE-MAP, COVERAGE. Baru: PATCH-S3285 md + tes S3285.
