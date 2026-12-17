# Patch S3400 (kumulatif terhadap app-main.zip asli, sudah memuat S3399)
Langkah 2 lanjutan: teks besar (skala font 200%) tidak lagi terpotong di tepi layar.
Hanya CSS (text-polish.css -> app.css) + 1 tes baru; tidak ada perubahan JS aplikasi, skema, backup, CSP, menu bawah.
Isi: Beranda Ubin/Ringan (angka tagihan boleh turun baris, grid 2 kolom minmax(0,1fr)), Aset (yield/tahun), Pajak dan kartu dengan tombol+chevron, ticker Beranda tema Minimal/Grafit.
Build naik ke 3497 (tiap npm run build menaikkan versi; sw.js ikut).
Pasang: ekstrak, timpa, unggah semua isinya. Batal: pasang kembali patch S3399.
Teruji: npm test 11951 lulus/0 gagal/4 dilewati (+3 tes baru dengan kontrol negatif); verify-bundle segar; error konsol 0.
Browser (Chromium, HTTPS kw.test, CPU 1): teks 200% 390x844 = 0 elemen keluar layar di 8 tema x 7 halaman; 360x800 tersisa chevron kartu Histori Kekayaan (Aset, ±18 px) dan 1 tombol 3-12 px.
Belum diuji: HP asli.
