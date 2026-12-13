# S3288 — Logo terpusat & ikon transparan
icon-192/512 (.svg dan .png): latar transparan, logo di tengah, garis tepi gelap agar tetap terbaca di latar terang.
apple-touch-icon: tetap hitam (iOS tidak mendukung ikon transparan).
manifest.json: entri "maskable" dihapus (maskable harus berlatar penuh).
Logo dipakai juga di layar awal dan layar PIN.
Setelah deploy: hapus ikon lama dari beranda lalu instal ulang.
