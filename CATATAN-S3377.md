# kw-ui-fix-s3377 — catatan serah terima (kumulatif sejak baseline app-main_7)

Tes penuh: 11920 lulus / 0 gagal / 4 skip. styles.css 179949 B, pwa-ui-layer.css 14977 B, modern-ui-layer.css 127534 B (<128000; sisa 466 B), text-polish.css 712 B (berkas baru, anggaran 3000 B).
Isi zip = semua file berubah sejak baseline asli (tanpa backups/). Riwayat: CATATAN-S3374/3375/3376.md.

## Selesai di S3377 (bukti: tes penuh + screenshot Playwright 390x844, akun kosong dan akun seed)
1. Ruang CSS: 4 aturan duplikat persis di blok "/* S3373 */" (.fi-search x3, .theme-card-preview .ico) dihapus; salinan awal identik tetap ada. 127695 -> 127462 B.
2. Fuel Intelligence akun kosong (Mobil>BBM, profil tangki belum diatur): satu kalimat + satu tombol "Atur Tangki" (modules/vehicle/fuel-card.js `_body`). Ikon ⛽ besar di header kartu -> ikon SVG #i-fuel (index.html). Akun dengan profil/data tidak berubah. Terbukti di layar, tanpa overflow (390/390).
3. Emoji -> ikon: kartu Absensi Gaji (👷 -> #i-user, 💰 Catat -> #i-cash), "Catat Gaji Bulan Ini", "Catat Kontribusi" (Pensiun), "Catat Sewa Diterima", "Catat/Perbarui Pokok Dana Titipan", "Export All" (Fuel Compare), "Ekspor CSV" (Investasi) -> #i-download. Tes tests/fuel-export.test.js diperbarui bersamaan.
4. Blok "/* S3377 */": `#page-keuangan #keuAbsensiGajiCard .btn{white-space:nowrap}` (tombol "Catat" tidak pecah setelah ikon ditambah; diukur 70x44, satu baris).
Sapuan bocor markup (<svg, <use, &lt;, undefined, NaN) di Uang akun seed: bersih. scrollWidth = clientWidth.

## Permintaan lanjutan: rapikan ukuran dan jarak teks (izin berkas CSS baru diberikan pengguna)
Berkas baru `text-polish.css`, dimuat terakhir (setelah tokens.css). Didaftarkan di: index.html (+ app_production.html via build), sw.js (precache), scripts/sync-docs.js, verify-docs-sync.js, build-preview.js, performance-budget.js (3000 B).
Isi: `body{line-height:1.4}` (sebelumnya `normal` ≈1.2, teks multi-baris rapat); `.dashhub-cat-desc{margin-top:4px}`; `.stat-label{margin-bottom:6px}`; label "Saldo Semua Akun" 11px -> 12px; `.empty` dan `p` line-height 1.5. Elemen yang sudah punya line-height sendiri (tab, chip, tombol, kartu stat) tidak berubah.
Bukti: tes penuh 11920 lulus / 0 gagal; screenshot sebelum/sesudah Beranda, Pajak, Shop; scrollWidth = clientWidth di 6 halaman pada 390 px dan 320 px; sapuan markup bocor bersih. Satu-satunya teks <12px tersisa: "Perbarui KM" 11px (sengaja, S3376).
Catatan: folder docs/ di baseline sudah tidak sinkron dengan root sebelum sesi ini (verify-docs-sync gagal di baseline, tidak diperiksa tes). docs/ sengaja tidak disinkronkan agar diff kecil; jalankan `node scripts/sync-docs.js` saat rilis bila perlu.
Dicoba lalu diubah: line-height 1.45 terasa terlalu tinggi di baris daftar (Perlu Perhatian), diturunkan ke 1.4.

### Tepi kanan lurus (kartu dua kolom label-nilai)
Penyebab: nilai yang bisa diklik (`.stat-val.u-pointer`, mis. Piutang, Inventori, Arus kas bersih) punya `padding:0 4px` (area ketuk, modern-ui-layer.css:1250) sehingga teksnya mundur 4 px dari nilai lain (359 vs 363 px); `tokens.css` juga punya aturan ber-id di #pzKekayaanCard-cbody yang menimpa margin.
Perbaikan di text-polish.css: `margin-right:-4px` pada nilai yang bisa diklik (area ketuk tetap, teks sejajar), override ber-id untuk kartu Kekayaan Bersih, dan `.stat-val{font-variant-numeric:tabular-nums}`.
Bukti: sapuan selisih tepi kanan (teks vs tepi konten) di 6 halaman: sebelum ada 4 px di #mNet, #kbPiutang, #kbInventori; sesudah 0. Sisa hanya tombol (Catat, Atur, ＋) yang memang berpadding. Tes penuh 11920 lulus / 0 gagal. Keputusan pengguna: angka tetap RATA KANAN (digit sejajar), label dan kolom statistik rata kiri.
Tepi kiri label: sapuan per kartu di 6 halaman menemukan satu kartu tidak sejajar (Kekayaan Bersih di Uang: baris total tanpa ikon). Diperbaiki dengan ikon #i-wallet di baris itu (index.html); sapuan ulang: 0 kartu tidak sejajar. Desain grid 18px|1fr|auto lewat CSS umum tidak diperlukan; tidak ada kartu lain yang bergeser.

### Saran tambahan (diterapkan): baris yatim dan digit
`text-polish.css`: `text-wrap:pretty` pada paragraf/deskripsi/teks kecil (`p,.u-fs12,.u-fs12t2,.u-t2,.dashhub-cat-desc,.empty,.tx-sub,.tx-meta`) agar baris terakhir tidak tinggal satu kata; `text-wrap:balance` pada judul (`h1-h3,.card-title,.page-title`); `tabular-nums` pada `.tx-amount,.tx-amt-hint`.
Bukti (sapuan baris terakhir <45 px di 6 halaman, akun seed 390 px): 7 -> 2 kasus; tanpa overflow di 390 dan 320 px; tes penuh 11920 lulus / 0 gagal. Dua sisa ("lunas penuh)" di Shop, "bahan bakar." di Mobil) tidak diubah.
Belum diputuskan: max-width tablet ±720 px (dapat ditaruh di text-polish.css).

## Tidak dikerjakan (preferensi desain, alasan)
- B1 kontras label kapital: belum diukur ulang di sesi ini; catatan S3376 tetap berlaku (tidak diubah; .card-title dipakai banyak halaman, ruang CSS sempit).
- B3 max-width tablet: belum, menunggu keputusan (layout lebar diatur di tokens.css); kini bisa ditaruh di text-polish.css.
- "⬇️ Tampilkan lebih banyak": tetap emoji (label diisi lewat textContent).
- 🚨/🔴🟡🟢 di finance-dashboard & presenter risiko: dibiarkan (dicocokkan tes, keputusan A3).
- C (paket futuristik ringan, ±2 KB CSS) dan D (lazy-load bundle): belum; ruang CSS tersisa 466 B. C butuh izin berkas CSS baru.
- Aturan CSS mati: tidak dicari.

## Bug nyata vs preferensi
- Bug nyata baru: tidak ada. Semua item di atas adalah preferensi tata letak/ikon.
- Catatan (pra-ada, tidak diubah): kartu "Fuel Intelligence" (.dashhub-wrap) lebih sempit (±329 px) dibanding kartu lain (±365 px) di 390 px.

## Eksperimen yang JANGAN diulang
- Memadatkan "; " -> ";" di modern-ui-layer.css: 10+ tes gagal (lihat CATATAN-S3376.md).

## Keputusan yang dibutuhkan
1. Paket futuristik (C): lanjut di berkas CSS baru lain?
2. Pasang max-width ±720 px di tablet (kini ada ruang di text-polish.css)?
