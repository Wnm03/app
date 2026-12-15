# CATATAN S3378 (lanjutan S3377)

Tes penuh: 11920 lulus / 0 gagal / 4 skip (sama dengan acuan S3377).
Ukuran CSS: styles.css 179949 B (tidak berubah) | pwa-ui-layer.css 14977 B (tidak berubah) | modern-ui-layer.css 127534 B (tidak berubah) | text-polish.css 1027 B (anggaran 3000 B).
Semua perubahan S3378 hanya di `text-polish.css` (+ hasil build/hash).

## Langkah 0
Baseline + patch S3377 -> build --require-minify -> refresh-file-hashes --write -> tes penuh = 11920 lulus sebelum mengubah apa pun.

## A. Tablet: SELESAI (disetujui lewat "lanjut")
`@media (min-width:768px) and (max-width:1023px){html body[data-theme] :is(.page,#page-carnotes,#page-ai){max-width:720px;margin-inline:auto}}`
- Rentang 768-1023 px (BUKAN sampai 1279): sidebar desktop mulai 1024 px dan layout lebar Fase 4 (tabel, panel kanan >=1280) dibiarkan. Percobaan awal sampai 1279 membuat halaman tidak konsisten di 1024-1279 (Beranda 1047 px, Uang 720 px) -> dibatalkan.
- `#page-carnotes`/`#page-ai` punya aturan ber-id `max-width:100%` (styles.css) yang mengalahkan selektor kelas; karena itu dimasukkan ke `:is()`.
- `html body .page` saja gagal: kalah dari `body[data-theme] .page` di pwa-ui-layer.css. Jangan diulang.
- Bukti (lebar halaman aktif, overflow=0, tanpa bocor markup di Beranda/Uang/Shop/Aset/Mobil/Pajak): 768 -> 720 | 820 -> 720 | 1279 -> 1047 | 1280 -> 1048 | 390 -> 390 | 320 -> 320. Bar nav pill mengambang tetap 760 px (kiri 30) di 820. Screenshot sebelum/sesudah: Beranda dan Uang di 820 px.

## B. Kontras label kapital: DIBATALKAN (bukan bug)
Rasio terukur (teks vs latar efektif), semuanya >= 4,5:1, jadi tidak diubah:
- dark: card-title/KEKAYAAN BERSIH/REKOMENDASI HARGA JUAL AI 6,75 (terendah 5,81 "Keranjang")
- graphite: 13,66 (label u-fs12t2 6,89; terendah 11,51)
- modern: 5,66 (terendah 5,41)
- light: 5,50 (terendah 5,27)
Tampilan abu-abu = preferensi desain, bukan masalah kontras. Catatan: latar dihitung dari background-color leluhur; gradien tidak diukur.

## C. Sisa kecil
1. Baris yatim: 
   - Shop Kasir "(opsional, kosongkan kalau lunas penuh)": SELESAI. `#kasirCheckoutSection .fl{text-wrap:pretty}`; baris terakhir 40 -> 74 px (390), 107 px (320).
   - Mobil "bahan bakar.": FALSE POSITIVE. Itu `<p>` di `.pwa-workspace-head` yang sengaja visually-hidden (1x1 px, sr-only); tidak terlihat pengguna. Tidak diubah.
   - Sisa baris pendek lain di sapuan = nama produk dari DATA (`.tx-name`, line-clamp) -> dibiarkan.
2. Kartu Fuel Intelligence sempit: SELESAI. Akar masalah NYATA: induk `#cnTab-bbm` = `display:flex; flex-direction:row; align-items:center`, jadi kartu `flex:0 1 auto` menyusut mengikuti isi saat kontennya pendek (akun kosong 357 px vs 366 px; dengan data seed sudah 366). Perbaikan: `#fuelIntelWrap{width:100%}`. Terukur 366 = 366 di 390 px (akun kosong dan seed), 296 di 320 px; overflow 0.
3. "⬇️ Tampilkan lebih banyak": BELUM (perlu ubah logika JS; menunggu keputusan Anda).

## Temuan baru (belum dikerjakan)
- Bug ringan (sama dengan akar C.2): di Mobil > BBM akun kosong, baris tiga tile statistik ("Rata² km/liter / Total liter / Total biaya") lebih sempit dari kartu (berhenti ~250 px dari 366) dan rata kiri, karena `#cnTab-bbm` flex row. Perbaikan kemungkinan satu aturan lebar di text-polish.css; belum diverifikasi karena di luar daftar prompt.

## D dan E: BELUM (hanya bila diminta / perlu persetujuan)

## Eksperimen gagal (jangan diulang)
- `html body .page{max-width:720px}` (kalah spesifisitas).
- Batas 720 sampai 1279 px (tidak konsisten dengan sidebar >=1024 px).

## Bug nyata vs preferensi desain
- Bug nyata: Fuel card menyusut (C.2), label Kasir yatim (C.1), `#page-carnotes` lolos dari batas lebar (A).
- Preferensi desain: batas 720 px tablet, warna label abu-abu (B, tidak diubah).
