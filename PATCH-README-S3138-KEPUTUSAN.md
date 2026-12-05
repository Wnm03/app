# PATCH AKUMULASI S3125–S3138
Kumulatif: S3136 (ringan) + S3137 (sedang) + S3138 (keputusan & sisa). Versi build tetap 3159. Timpa di atas app-main_5.zip, unggah SEMUA file.

## S3138 — keputusan yang diterapkan (rekomendasi)
- #3 Bobot "% porto" tetap atas porsi MILIK SENDIRI (risiko konsentrasi = uang sendiri); label "(porsi Anda)" bila porsi <100%, "di luar porto Anda" bila 0%. Catatan: angka Emas 99% vs 57% di dokumen S3128 memakai dasar lain — dokumen perlu dikoreksi.
- #4 XIRR/CAGR "+0,00%" saat harga kini = modal diganti "belum bermakna".
- #6 CSV: BOM UTF-8 ditambahkan. Pemisah koma & desimal titik DIPERTAHANKAN (belum diuji di Excel/Sheets nyata; titik-koma/desimal koma ditunda).
- #9 "Hapus Semua Filter" tampil saat filter/urutan aktif; juga mereset urutan.
- #14 `sheetsPullNow`/`_sheetsPullInner` BUKAN kode mati (jalur pemulihan manual, diuji s2600) → dipertahankan + diberi catatan.
- #16 Restore tanpa kunci `investments`: holding yang ada dipertahankan (aman) + info di toast.
- #17 Selisih Zakat/FI vs Beranda disengaja (scope "Hanya Zakatable"); kartu kini menjelaskan berapa holding/nilai yang tidak ditandai zakatable.
- #18 Holding berriwayat <3 titik tidak lagi menentukan jendela grafik gabungan (dihitung datar); label menyebut jumlahnya.
## S3138 — sisa temuan
- #8 label "Kupon/dividen berikut" + baris tanggal rata bawah. #22 penjaga lonjakan >10× juga pada harga pertama untuk auto-refresh (refresh manual/force tetap boleh). #25 chip "📝 Catatan saja" di tabel desktop Uang.
- #2, #5, #11, #13 sudah di S3137.
Tes: 11.316 total, 11.314 lulus, 0 gagal, 2 dilewati (+7 tes baru s3138; 3 tes lama disesuaikan: s3116 TTL, s3134 portfolioHistory, plus tes #22 baru). Hash 203 ok, verify-window-expose hijau, browser (HP 390 & desktop 1280) tanpa galat konsol.
- Porsi per Pemilik (lembar riwayat): persen diformat maks 1 desimal.
- #12 dokumentasi dikoreksi di AUDIT-S3128-...md (delAcc tidak memakai LinkRegistry; LinkRegistry hanya produk & kendaraan) + catatan dasar bobot #3.
## Saran lanjutan (belum dikerjakan, butuh data/keputusan Anda)
1. CSV: buka `portofolio-investasi-*.csv` di Excel Indonesia; bila jadi 1 kolom, pindah ke titik-koma + desimal koma.
2. Uji ulang butir 1–3 dengan backup 12-04 (13 holding nyata) di perangkat Anda.
3. Backoff harga otomatis persisten (sengaja ditunda).
