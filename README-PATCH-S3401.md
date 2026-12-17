# Patch S3401 (kumulatif terhadap app-main.zip asli, sudah memuat S3397, S3399, S3400)
Optimasi tampilan ringan, hanya CSS (text-polish.css -> app.css) + 1 tes baru. Tidak ada perubahan JS aplikasi, skema, backup, CSP, menu bawah.
Build naik ke 3498 (sw.js, bundle, docs/ ikut; FILE-HASHES-SHA256.txt diperbarui).

## Isi
1. **Petunjuk geser tab Aset dan Pengaturan** (bug tampilan): strip tab meluap di HP (tab ke-5 dst. tak terlihat) dan kelas `sw-hint-r/l` sudah terpasang oleh JS, tetapi `mask-image:none` dari aturan lama (modern-ui-layer.css, spesifisitas sama) menggagalkannya. Kini tepi strip memudar sebagai isyarat "bisa digeser". Hanya `<=560px`; hanya aktif saat strip benar-benar meluap.
2. **Pengaturan lebih ringkas**: baris menu tertutup 74 px -> 62 px (padding 14 -> 8 px; area sentuh kepala tetap 44 px). Layar 390x844 kini memuat 8 baris (sebelumnya 7). Kartu yang terbuka tidak berubah.
3. Anggaran `text-polish.css` 3.000 -> 3.800 B (alasan tertulis di scripts/performance-budget.js); ukuran aktual 3.751 B. app.css 316.326 B (anggaran 359.000).

## Hasil audit (Chromium nyata, backup terisi)
Target sentuh <36 px: 0 (satu pengecualian: bilah dekoratif gauge BBM 10 px, bukan kontrol). Teks <11 px: 0. Overflow horizontal halaman: 0 di 4 tema (dark, light, modern, ringan) x 8 halaman x 390x844 dan 360x800. Error konsol: 0.
Elemen "keluar layar" pada audit adalah strip tab/chip yang memang bisa digeser (bukan bug); hanya Aset dan Pengaturan yang kehilangan isyarat geser, sudah diperbaiki.

## Teruji
npm test: 11.956 lulus / 0 gagal / 4 dilewati (+5 tes baru di tests/s3401-tab-hint-settings-ringkas.test.js, termasuk kontrol negatif). verify-bundle segar; performance-budget PASS; release gate lolos (override standar lint/minify karena sandbox tanpa jaringan); docs/ sinkron.
Belum diuji: HP asli.

## Pasang / batal
Ekstrak, timpa, unggah semua isinya. Batal: pasang kembali patch S3400.

## Tidak dikerjakan (sengaja)
Modal dibuat-saat-dibuka (Langkah 4 S3400): hasil ukur ~8% < ambang 10% dengan risiko menengah-tinggi, rekomendasi tetap tidak dikerjakan.
