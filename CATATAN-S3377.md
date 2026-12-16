# kw-ui-fix-s3377 — catatan serah terima (kumulatif sejak baseline app-main_7)

Tes penuh: 11920 lulus / 0 gagal / 4 skip. styles.css 179949 B, pwa-ui-layer.css 14977 B, modern-ui-layer.css 127533 B (<128000; sisa 467 B).
Zip = semua file berubah vs ekstrak baseline segar (43 file, tanpa backups/). Riwayat: CATATAN-S3374/3375/3376.md.

## Selesai (dengan bukti)
1. A1 Ruang CSS: blok duplikat persis (.fi-search x3, .theme-card-preview .ico) setelah "/* S3373 */" dihapus: -233 B. Tes penuh 0 gagal.
2. B2 Fuel Intelligence akun kosong: dua paragraf + tiga tombol -> satu kalimat + satu aksi "Atur Tangki" (fuel-card.js, hanya bila efisiensi kosong DAN profil tangki kosong; kasus berdata tidak berubah). Ikon besar ⛽ di header kartu -> #i-fuel (index.html). Screenshot akun kosong + sapuan bocor markup bersih. Tes fuel-card/s2550/s2311/s2534 lulus.
3. B4 Emoji -> ikon #i-user / #i-cash: kartu Absensi Gaji (index.html), "Catat Gaji Bulan Ini", "Catat Kontribusi" (Pensiun), "Catat Sewa Diterima" (SewaKios), "Catat/Perbarui Pokok" (Dana Titipan). Screenshot kartu Absensi di Uang (390 px dan 820 px).
4. B5 "⬇️ Export All" (fuel-compare) dan "⬇️ Ekspor CSV" (investasi) -> #i-download. Tes fuel-export diperbarui bersamaan (regex /#i-download[\s\S]*Export All/).

## Bug nyata (ditemukan dan diperbaiki di sesi ini)
- Regresi dari perubahan B4: tombol "Catat" kartu Absensi pecah jadi "Cat/at" di 390 px setelah ikon ditambah. Diperbaiki: `#keuAbsensiGajiCard .btn{white-space:nowrap;flex-shrink:0}` (blok "/* S3377 */"). Screenshot sebelum/sesudah.
- Bug nyata lain: tidak ada.

## Tidak dikerjakan / dibatalkan (preferensi desain; alasan)
- B1 Kontras label kapital: DIBATALKAN, tidak perlu. Sapuan semua teks terlihat di Uang dan Shop pada tema dark, graphite, modern, light: tidak ada teks <4,5:1 ("Rekomendasi Harga Jual" 5,8:1; "Kekayaan Bersih" 6,75:1). Satu temuan 1,18:1 adalah artefak parser warna color(srgb) pada tombol aksen, bukan bug.
- B3 Tablet max-width: DITUNDA, butuh keputusan. Tablet 820 px tanpa overflow; layout lebar diatur sengaja di tokens.css (FASE 4A, >=1280 px, dites S2767). max-width 720 px akan membuat header dan bar nav lebih lebar dari konten. Bisa dikerjakan (±120 B CSS) bila Anda mau.
- B5 sisa: "⬇️ Tampilkan lebih banyak" (6 tempat) dibiarkan, label diisi lewat textContent sehingga ikon SVG tidak bisa dipasang tanpa mengubah logika. 🚨 pada finance-dashboard.js:132 dan presenter risiko dibiarkan: penanda status (data icon: dicocokkan tes, sesuai keputusan A3).
- C Paket "futuristik ringan": TIDAK dikerjakan. Butuh <2 KB CSS, sisa hanya 467 B. Perlu izin berkas CSS baru (lihat pertanyaan di bawah). Sparkline JS (C5) juga belum.
- D Kecepatan muat (bundle JS 1,3 MB + 3,0 MB): belum dikerjakan, sesuai prompt "tanya dulu".
- A2 Aturan CSS mati: tidak dikerjakan (tanpa pelacak pemakaian per selektor, risiko 35 tes pembaca file).

## Eksperimen gagal (jangan diulang)
- Dari S3376: memadatkan "; " -> ";" di modern-ui-layer.css menggagalkan 10+ tes.

## Pertanyaan
1. Izinkan berkas CSS baru (mis. futuristic-layer.css, dimuat setelah modern-ui-layer.css) agar paket C bisa jalan tanpa menyentuh batas 128000 B?
2. B3: pasang max-width 720 px di tablet?

---
# Tambahan (sesi lanjutan): perbaikan dari temuan uji input BBM/Servis
Tes penuh 11920 lulus / 0 gagal. modern-ui-layer.css 127562 B (<128000). Zip: kw-ui-fix-s3378.zip (kumulatif).

## Bug nyata, sudah diperbaiki
1. Placeholder biaya komponen Servis mentah ("labor/parts/consumables/other") -> Jasa / Part / Bahan / Lain + aria-label "Biaya Jasa" dst (servis.js). Terbukti di browser (4 placeholder) dan total otomatis: Jasa 30.000 + Part 55.000 = Rp 85.000.
2. Teks terpotong dipersingkat: "Semua Jenis BBM" -> "Semua BBM", "Cari tanggal, SPBU, catatan..." -> "Cari SPBU / catatan", "Pilih kategori dulu" -> "Pilih kategori" (servis.js, servis-b.js, sparepart-servis-ui.js, vehicle-catalog-ui.js, index.html). Sisa: vehicle-analytics-presenter.js masih "Pilih kategori dulu" (tidak dilaporkan terpotong).
3. Tombol Simpan form BBM menumpuk di atas Isi Penuh/Catatan: footer sticky kini punya latar solid ke tepi bawah (satu lapis box-shadow di aturan yang sudah ada). Screenshot sebelum/sesudah.

## Butir 1 saran: form Servis dipadatkan (servis.js)
- Butir belum dipilih: satu deret = nama + interval + tautan "Tidak berlaku" di kiri, ikon tindakan (🔍 🔧 🧹 📝, lengkap dengan aria-label/title) di kanan. Tombol "○ Cek" dan label "Tindakan · pilih untuk menambahkan" dihapus (memilih tindakan sudah menambahkan butir).
- Butir dipilih: tombol "✓" untuk melepas, tindakan terpilih diberi bingkai aksen (aria-pressed), baris status "Manual/Otomatis · Tindakan: ...", detail (hasil, biaya, stok, katalog, foto, pengingat, Identitas SOT) tetap tampil.
- Terukur (kategori Servis Mesin, 390 px): modal 4401 -> 2492 px saat belum dipilih (-43%); satu butir dipilih +466 px (sebelumnya +503).
- Semua data-action/argumen tidak berubah; tes servis 373 lulus.

## Belum dikerjakan / keputusan
- Detail butir terpilih belum bisa dilipat per butir: layar dirender ulang (innerHTML) tiap aksi sehingga <details> menutup sendiri saat mengetik. Perlu state "terbuka" per butir; belum dikerjakan agar tidak berisiko.
- Saran 2-7 (tab Servis/Stok, form BBM berpasangan, bagian atas Mobil, tab BBM, pengingat, dialog segmen ganjil) belum dikerjakan.
- Ikon tindakan memakai emoji (🔍🔧🧹📝) karena sprite belum punya ikon wrench/broom; tes mencocokkan label `_lbl` sehingga label penuh tetap di aria-label.
- Pratinjau futuristik (6 screenshot) tidak masuk repo: CSS disuntikkan di browser; butuh izin berkas CSS baru.
