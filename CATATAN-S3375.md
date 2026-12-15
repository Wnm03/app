# kw-ui-fix-s3375 — catatan serah terima (kumulatif sejak baseline app-main_7)

Tes penuh: 11920 lulus / 0 gagal. styles.css 179949 B, pwa-ui-layer.css 14977 B, modern-ui-layer.css 127852 B (<128000; sisa ±148 B).
Isi zip = semua file berubah sejak baseline (tanpa backups/). Catatan S3374 ada di CATATAN-S3374.md.

## Baru di S3375 (perapian penempatan teks) — SELESAI, dengan screenshot
Semua CSS di blok "/* S3375 */" modern-ui-layer.css, tanpa perubahan HTML/JS.
1. Tab Uang: "Tagihan & Utang" kini satu baris (flex auto + nowrap, hanya #page-keuangan). Lebar tab: 79/75/114/78 px.
2. Judul halaman seragam: "Shop" turun 11 px karena tombol Atur membuat baris rata tengah; kini rata atas, semua halaman (Uang/Shop/Mobil/Aset/Pajak) di top=72 px.
3. Kartu Pajak > Zakat Penghasilan: judul tidak lagi pecah 3 baris; tombol "Hitung dari Transaksi" turun ke baris sendiri (nowrap).

## Bukti
- Pengukuran Playwright 390x844: judul top=72 di 5 halaman, scrollWidth=390 (tanpa overflow).
- Screenshot Uang dan Pajak setelah perbaikan.

## Belum dikerjakan / keputusan
- Label kapital abu-abu berkontras rendah ("REKOMENDASI HARGA JUAL AI", "KEKAYAAN BERSIH"): belum, karena mengubah .card-title berdampak ke banyak halaman dan sisa ruang CSS hanya ±148 B.
- Kartu odometer Mobil (tombol "Isi KM awal" sempit, "Perbarui KM" 2 baris): belum.
- Fuel Intelligence akun kosong (dua paragraf + tiga tombol): belum diringkas.
- Tablet: teks sama ukuran dengan HP di kolom lebar: belum.
- Paket "futuristik ringan" (gradasi hero, angka tabular, sparkline, transisi tab, glass hanya nav): belum; butuh ruang CSS (modern-ui-layer.css hampir penuh), jadi perlu merapikan aturan lama lebih dulu.
- Emoji tersisa di Uang: 🔴 Insight Keuangan, 👷/💰 Catat di kartu Absensi.

## Catatan teknis
- Ruang modern-ui-layer.css hampir habis. Sebelum menambah CSS lagi: hapus 267 baris kosong (±267 B) dan/atau konsolidasi aturan duplikat, lalu jalankan 35 tes yang membaca file ini.
- Selektor tab Keuangan harus lebih spesifik dari aturan lama (html body[data-theme] #page-keuangan .cn-tabs.prime-tabs > .cn-tab); pakai .cn-tab.cn-tab.

## Bug nyata vs preferensi
- Bug nyata baru: tidak ada. Semua item di atas adalah preferensi tata letak.
