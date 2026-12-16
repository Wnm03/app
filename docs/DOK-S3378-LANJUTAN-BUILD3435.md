# Dokumen lanjutan S3378 (build 3433 -> 3435)

Dasar: USULAN-BELUM-DIKERJAKAN-S3378.md, CATATAN-S3378.md, audit Car Notes (teks audit 390 px yang Anda tempel).

## 1. Yang dikerjakan
| Butir | Hasil |
|---|---|
| #10 tablet 1024-1279 px | Dievaluasi dengan data backup 14 Des (1324 tx): lebar halaman 792/948/1047 px, overflow 0, layout kartu. Tanpa perubahan. |
| #3 paket futuristik ringan | Dipasang lalu DIPANGKAS atas permintaan Anda: transisi 180 ms dan glow ikon nav DIHAPUS. Tersisa 2 aturan statis (lihat 2). |
| Temuan: `text-polish.css` tidak ditautkan | Ditautkan di `index.html` dan `app_production.html` setelah `tokens.css`. Sebelumnya semua aturan S3377/S3378 tidak aktif di halaman. |

## 2. Isi akhir paket tampilan (text-polish.css 1403 B, anggaran 3000 B)
- Gradasi halus kartu hero Beranda: `linear-gradient(145deg, aksen 9%, transparan 58%)`. Kontras label di atas gradasi: dark 5,06 / graphite 4,89 / modern 4,97 / light 4,80 (>= 4,5).
- `font-variant-numeric:tabular-nums` pada angka hero dan analytics.
- Dihapus: transisi tab/nav dan glow ikon nav (tidak ada lagi aturan `transition`, `drop-shadow`, `prefers-reduced-motion` di file ini). Tidak ada `backdrop-filter` baru. Bila ingin kembali: tambahkan di akhir file, jangan di `modern-ui-layer.css` (sisa ±440 B).

## 3. Verifikasi butir audit Car Notes terhadap build ini (390 px, data backup nyata)
Teks audit yang ditempel ternyata mengukur build lebih lama. Hasil ukur di build 3434/3435:
| Temuan audit | Kondisi sekarang | Tindakan |
|---|---|---|
| Tab Servis ±7.500 px | ±2.934 px (kartu Pengingat 1.055 px) | Sudah teratasi |
| Kartu Pengingat di atas tombol Catat | Tombol Catat Servis dan Torsi ada di atas kartu | Sudah teratasi |
| Tab BBM: paragraf Fuel Intelligence menutupi layar pertama | Tombol Catat Isi BBM dan 3 angka ada di atas Fuel Intelligence | Sudah teratasi |
| Form BBM satu kolom ±1.000 px | 2 kolom (Tanggal+KM, Liter+Jenis, Harga+Total); tinggi modal 760 px | Sudah teratasi |
| Checkbox "Isi Penuh" 18 px | Kotak 22 px, baris sentuh 44 px | Sudah teratasi |
| Tab "Pajak & SIM" pecah dua baris | Label "Pajak", semua tab 1 baris (44 px) | Sudah teratasi |
| Tile statistik BBM lebih sempit dari kartu | `#cnTab-bbm .bbm-stat-grid{width:100%}` (S3378 #1), kini aktif karena tautan CSS diperbaiki | Selesai |
| Dialog segmen ganjil ("1 dari 3") | Tidak ditemukan di `modules/vehicle` (hanya `vehicle-catalog-import.js` menyebut kata terkait) | Tidak dikerjakan; butuh jalur/layar yang tepat |
| Stok sparepart 2.650 px | 10 baris; belum ada batas awal | Opsional |
| Select filter pengingat terlihat besar | 16 px, tinggi 44 px | Sengaja (mencegah zoom otomatis iOS); jangan diubah |

## 4. Sisa dan rekomendasi
1. #12 uji HP asli (Chrome Android + Safari iOS; GPS Ride, offline, tablet). Hasilnya jadi dasar #4/#5 (kecepatan).
2. Dialog segmen ganjil: kirim screenshot atau nama layarnya agar bisa dilacak; penanda "1 dari N" aman ditambahkan setelah lokasinya jelas.
3. Stok sparepart: batas awal ±10 baris + "Tampilkan semua" (ringan, tapi ubah JS; perlu persetujuan menurut prompt C.3).
4. Sebelum rilis: `node scripts/sync-docs.js` (docs/ sengaja tidak disinkronkan di sesi ini).

## 5. Verifikasi teknis
Build `--require-minify` -> `refresh-file-hashes --write` -> tes penuh 11920 lulus / 0 gagal / 4 skip; performance-budget lulus (text-polish.css 1403/3000 B); audit-lazy-boundaries bersih.
