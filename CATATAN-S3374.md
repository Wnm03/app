# kw-ui-fix-s3374 — catatan serah terima (kumulatif sejak baseline app-main_7)

Tes penuh: 11920 lulus / 0 gagal. styles.css 179949 B, pwa-ui-layer.css 14977 B, modern-ui-layer.css 127570 B (<128000).

## Dikerjakan ulang (sebelumnya belum masuk zip) — SELESAI
1. Tile "Arus Kas Bulan Ini": baris "Pengeluaran vs tgl sama bln lalu" (basis _dashHubTrend30), fallback ke total bulan lalu bila pembanding 0. Screenshot Beranda OK.
2. Emoji -> ikon: Modal Stok Tertanam, Impor/Ekspor, info Stok (index.html); tile Dana Darurat; toast tema tanpa 🌗/✨. Screenshot Shop>Produk OK.

## Keputusan desain (A)
1. Selesai: ikon cari header -> aria-label/title "Cari data"; kotak "Cari fitur" dipertahankan. 2 tes diperbarui (fase2a-s2761, fase4a-s2767).
2. Dipertahankan, tidak diubah.
3. Sebagian: emoji dekoratif ⬆️/⬇️ badge Kasir & Kulak -> ▲/▼. Emoji 🔍📊 di Servis BELUM disentuh.
4. Dipertahankan ("Untung" di Shop).
5. Selesai: toggle Produk|Produsen jadi tautan kecil "Produsen & Supplier" (CSS saja, atribut/handler tidak berubah). Screenshot OK.

## Empty state (B)
- Uang: SELESAI. Tanpa transaksi -> satu kartu CTA "Catat transaksi pertama", deretan Rp 0 disembunyikan; akun berisi data tidak berubah. Screenshot akun kosong & seed OK.
- Pajak kosong, paragraf Fuel Intelligence akun kosong: BELUM (hanya sapuan bocor markup di Uang/Pajak/Mobil kosong: bersih).

## Emoji JS (C)
- Selesai: 🚨 peringatan anggaran (modules-render.js), badge ⬆️/⬇️ (kasir.js, cobek-order.js).
- Sengaja dibiarkan: 🚨 di finance-dashboard.js (dipakai sebagai data icon kartu & dicocokkan tes lain), emoji di teks pesan WhatsApp tukang-absensi (teks keluar, bukan UI), 💰 Catat di Pensiun/SewaKios/Dana Titipan, 🔴 Insight Keuangan, ⬇️ Export di Fuel (dicocokkan tes).

## Pemeriksaan D (sesi lanjutan) — SELESAI, tanpa perubahan kode
- Tablet 820x1180 (Uang/Aset/Shop/Mobil): tidak ada overflow horizontal, tidak ada bocor markup. Konten terlihat di kiri-kanan bar nav adalah desain pill mengambang (nav 760px di tengah), bukan bug; tidak diperbaiki.
- Desktop 1280x800: sidebar 232px + konten 1048px, tanpa overflow/bocor.
- Tema graphite & modern (Mobil, Shop) di 390px: tanpa overflow/bocor, screenshot Shop graphite OK.
- Pengaturan>Tentang: ikon status "Sinkron" berupa ikon, tanpa bocor. OK.
- Empty state: Pajak kosong sudah informatif (nisab, status), tidak diubah. Mobil kosong cukup ringkas; emoji besar di kartu Fuel Intelligence belum diganti (komponen tidak mudah dilacak, dekoratif).
- docs/css-annotated/modern-ui-layer.annotated.css: TIDAK disinkronkan; file itu sudah tertinggal sebelum S3373 (tanpa blok S3373/S3374) dan dibaca beberapa tes, jadi tidak disentuh.
- Emoji Servis (🔍 Diperiksa, 😴 Ditunda, dst) adalah label data, dibiarkan.

## Bug nyata vs preferensi
- Bug nyata baru: tidak ada yang ditemukan sesi ini. Bug S3373 tetap terperbaiki.
- Preferensi desain: item A, B, C di atas.
