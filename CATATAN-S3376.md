# kw-ui-fix-s3376 — catatan serah terima (kumulatif sejak baseline app-main_7)

Tes penuh: 11920 lulus / 0 gagal. styles.css 179949 B, pwa-ui-layer.css 14977 B, modern-ui-layer.css 127695 B (<128000; sisa ±305 B).
Isi zip = semua file berubah sejak baseline (tanpa backups/). Catatan sebelumnya: CATATAN-S3374.md, CATATAN-S3375.md.

## Baru di S3376
1. Ruang CSS: hapus baris kosong beruntun di modern-ui-layer.css (127852 -> 127585 B). Tes penuh 0 gagal. SELESAI.
2. Mobil, kartu odometer: "Perbarui KM" kini satu baris (padding-inline 6px, nowrap, 11px); margin teks 6 px per sisi, tanpa overflow. Akun kosong dan akun seed. SELESAI (blok "/* S3376 */").

## Dicoba lalu DIBATALKAN (penting)
- Memadatkan "; " -> ";" di modern-ui-layer.css menghemat ±1,9 KB tetapi membuat 10+ tes gagal (S2641, S2643, S3107, S3212, S3222, S3228, S3231, dst.) karena tes mencocokkan format teks CSS. Dikembalikan; JANGAN diulang. Penghematan ruang hanya lewat baris kosong atau konsolidasi aturan duplikat persis (hanya ±8 aturan, <400 B).

## Dibiarkan sengaja
- 🔴 di Insight Keuangan adalah titik status berwarna menurut level (semantik warna, sesuai keputusan A3) dan dicocokkan 8 tes.
- Label kapital abu-abu berkontras rendah: tidak diubah; .card-title dipakai banyak halaman, risiko regresi besar, ruang CSS terbatas.

## Belum dikerjakan
- Fuel Intelligence akun kosong (dua paragraf + tiga tombol) dan emoji ⛽ besar: sumber teks tidak ditemukan lewat pencarian sederhana; butuh pelacakan di modul fuel.
- Teks di tablet, paket "futuristik ringan", emoji 👷/💰 Catat kartu Absensi: menunggu keputusan dan ruang CSS.

## Bug nyata vs preferensi
- Bug nyata baru: tidak ada. Semua item adalah preferensi tata letak.
