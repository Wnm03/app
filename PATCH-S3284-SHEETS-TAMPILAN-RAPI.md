# PATCH S3284 (build 3294) — Google Sheets: tampilan rapi, profesional, detail
Kumulatif S3272–S3284 (menggantikan PATCH-S3272-S3283-KUMULATIF).

## Masalah
Sinkron ke Sheets hanya menulis nilai mentah (`valueInputOption: RAW`): header sama dengan data, kolom sempit, angka tanpa pemisah
ribuan, kolom JSON menumpuk, tidak ada filter/freeze/warna. Tampilan polos dan sulit dibaca.

## Perubahan (hanya tampilan; isi sel, urutan kolom, header & logika tarik/sinkron TIDAK berubah)
Per tab modul (15 tab): baris header & kolom `id` dibekukan; header berwarna per kelompok (keuangan biru, kendaraan hijau, bisnis
cokelat) dengan teks putih tebal; baris berselang-seling; filter di semua kolom; lebar kolom sesuai jenis (id/waktu, nominal, JSON,
catatan, tanggal); format angka `#,##0` (nominal), `#,##0.0#` (liter/jam), `0.##` (persen); id & updatedAt abu-abu kecil;
teks dipotong (JSON panjang tak meluber); warna tab; catatan di setiap sel header berisi arti kolom (bahasa Indonesia).

Tab baru **Ringkasan** (paling depan, ditulis ulang tiap sinkron, rumus hidup dari tab data): jumlah baris per modul dengan
tautan ke tab, total nominal yang relevan (pengeluaran, penjualan, biaya BBM/servis, nilai stok, tagihan, tabungan, upah, gaji),
serta blok pemasukan/pengeluaran/selisih. Tab ini bukan modul data: tidak ikut tarik/hapus-yatim.

Idempoten: format dipasang sekali per `SHEETS_FMT_VERSION` (disimpan di `D.googleSheets.fmtVersion`) atau saat tab baru dibuat;
banding lama dihapus dulu. Kegagalan format/ringkasan TIDAK menggagalkan sinkron data (toast peringatan, dicoba lagi sinkron berikutnya).
Request dipecah per 100 per `batchUpdate`.

## File
Diubah: `sheets-schema.js`, `sheets-sync.js`, `tests/s3196-buka-pertama-apikey-google-sw.test.js` (stub fungsi baru), bundle A/B,
index.html, app_production.html, docs/ (salinan), sw.js, 5 source konstanta versi, FILE-HASHES-SHA256.txt, FILE-MAP, COVERAGE.
Baru: `tests/s3284-sheets-tampilan-rapi.test.js` (7 tes: struktur request, format angka, ringkasan & rumus, sync pertama,
sync berikutnya tidak memformat ulang, kegagalan format tidak merusak sync, kompatibilitas header).

## Catatan penting
- Belum diuji ke Google Sheets sungguhan (tanpa akses akun); diuji dengan `fetch` tiruan. Setelah dipasang, tekan Sync sekali:
  tab lama diformat dan tab Ringkasan dibuat. Bila ada galat, toast menampilkan penyebabnya dan data tetap tersinkron.
- Rumus Ringkasan memakai kolom hasil turunan skema; bila skema berubah, rumus ikut menyesuaikan.
- Temuan terpisah (tidak diubah): skema `transactions` tidak memuat `categoryId`/`subcategoryId`, jadi data itu tidak ikut ke Sheets.
