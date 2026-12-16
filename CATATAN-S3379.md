# kw-ui-fix-s3379 — catatan serah terima (kumulatif sejak baseline app-main_8)

Tes penuh: 11920 lulus / 0 gagal / 4 skip. Build v3430 lolos, bundle segar. modern-ui-layer.css tidak disentuh (127562 B).
Zip = semua file berubah vs ekstrak baseline app-main_8 (sudah termasuk isi kw-ui-fix-s3378). Riwayat: CATATAN-S3374..S3378.

## Terukur (390 px, data uji sintetis: 1 motor 79 log BBM + servis; backup asli tidak ikut terlampir)
| | sebelum | sesudah |
|---|---|---|
| Tab Servis | 3861 px | 2669 px (-31%) |
| Kartu Pengingat | 1744 px | 1055 px (-40%) |
| Kartu Stok Sparepart | 581 px | 78 px (tertutup bawaan) |
| Tab BBM | 1753 px | 1573 px (-10%) |
Data asli (37 butir; 16 Aman, 10 Belum diketahui) akan turun lebih banyak karena sebagian besar butir ikut terlipat.

## Dikerjakan (urut dampak)
1. Pengingat servis (servis-b.js): tampilan awal hanya Terlewat/Segera/Mendekati (maks. 6 butir, +tombol "Tampilkan semua"); sisanya satu tombol "Tampilkan sisanya (Aman N · Belum diketahui M)". Filter chip tetap berfungsi dan menampilkan semua status. Chip status satu baris yang bisa digeser. Blok "Perawatan berbasis kondisi" dilipat (<details>). Baris dobel dibuang: "Terakhir di X km" disembunyikan bila "Terakhir diganti" tampil; teks tindakan satu baris. Tombol per butir: Riwayat + satu tombol utama (Periksa/Ganti/Bersihkan, kini btn-primary). "Tandai Ganti" hanya tampil untuk butir Terlewat/Jatuh tempo yang rekomendasinya Periksa.
2. Tab BBM (fuel-card.js, index.html, tx-bbm.js): kartu Fuel Intelligence = baris kendaraan + status + gauge + tiga tombol; petunjuk/saran sekunder masuk satu <details> "Catatan & saran (N)". Tiga tombol "Periksa Data BBM" dilipat satu baris dengan penanda jumlah (id bbmToolTotal). Catatan: tombol Catat Isi BBM dan tiga angka ternyata SUDAH di atas kartu Fuel Intelligence di markup, jadi urutannya tidak diubah.
3. Form BBM: sudah dua kolom (Volume+Jenis, Harga+Total) dari sesi sebelumnya; checkbox Isi Penuh sudah di baris 44 px. Yang dikerjakan hanya memperbarui tes S3222 (7 -> 9 pasangan) yang tertinggal.
4. Bagian atas Mobil: label tab "Pajak & SIM" -> "Pajak" (aria-label "Pajak dan SIM") sehingga tab satu baris; tes S1921 diperbarui. Penggabungan kartu odometer TIDAK dikerjakan: layout diatur banyak lapis aturan CSS (styles.css + modern-ui-layer.css) dan sisa CSS hanya 438 B.
5. Dialog segmen ganjil (tx-bbm.js, modal-navigasi.js): judul "(1 dari N)", "Data sudah benar" jadi tombol utama (opsi choice.primary di showChoiceModal; urutan/indeks pilihan tidak berubah).
6. Stok sparepart: kartu tertutup bawaan (goToStock() tetap membukanya). Batas 10 baris + "Tampilkan lagi" sudah ada. Tautan arsip 13 px tidak ditemukan di kode; tidak diubah.

## Tes yang disesuaikan (kontrak sumber, bukan perilaku)
s1921 (label Pajak), s2550-fuel-visibility (regex gauge), s256at (btn-primary), s3222 (9 pasangan), servis-reminder-severity (shownRows.map). Hash file disegarkan (scripts/refresh-file-hashes.py --write).

## Perlu diketahui
- Sisa pekerjaan S3379 dari zip sebelumnya (batas 5 butir; detail butir checklist ingat state terbuka di servis.js) ikut terbawa dan sudah lulus tes.
- Belum diuji dengan backup asli Anda; angka di atas dari data uji. Uji di HP dengan backup 14 Des sebelum deploy.
