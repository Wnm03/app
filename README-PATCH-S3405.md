# Patch S3405 (kumulatif terhadap app-main.zip asli; memuat S3397-S3404)
Hub Fitur: ubin fitur yang modulnya masih kosong disembunyikan, diganti chip kecil "＋ nama" untuk membuat data pertama.

## Keputusan
Dipilih: ubin disembunyikan + satu baris chip kecil "Belum dipakai: ＋ ..." di kategori yang SAMA (bukan ubin tetap tampil). Alasan: ubin Hub sudah berbentuk ikon, jadi "meringkas" tidak mengurangi apa pun; chip membuka form pembuat data pertama langsung (bukan layar daftar kosong).

## Isi
1. 3 fitur dipantau: Dana Pendidikan (`D.eduFunds`), Pengingat (`D.reminders`), AI Asisten chat (`D.chatHistory`). Kosong -> ubin tidak dirender; ada -> ubin tampil normal seperti sebelumnya.
2. Chip: Dana Pendidikan -> `EduFund.openModal()`; Pengingat -> `openReminderModal()`; AI chat -> halaman AI + sorot kolom ketik. Lewat `DashboardHub.addFirst(key)` (data-action, tanpa inline handler).
3. Badge jumlah kategori & total grid menghitung ubin yang tampil saja. Registry TETAP 64 entri; pencarian hub tidak berubah.
4. Fitur kosong yang sudah difavoritkan tetap tampil sebagai ubin.
5. Tidak berubah: skema data, backup, CSP, kartu di Pengaturan, rumus keuangan.

## Berkas sumber
modules/dashboard-hub/dashboard-hub.js (+ bundle hasil build, sw.js, docs/*, FILE-HASHES). Tes baru: tests/s3403-hub-ubin-modul-kosong.test.js (5 tes).

## Teruji
npm test 11.971 lulus / 0 gagal / 4 dilewati. build.js, verify-bundle-freshness, verify-window-expose, refresh-file-hashes --check OK. Belum diuji di browser nyata / HP asli.

## Pasang / batal
Ekstrak, timpa, unggah semua isinya. Batal: pasang kembali patch S3402.

## Tambahan S3404
Pengingat contoh bawaan (Bayar BPJS, Bayar Wifi Pekalongan, Konfirmasi order Shop) dihapus dari renderReminder() (modules-render-b.js); hanya pengingat buatan user yang tampil, kosong -> daftar disembunyikan, tombol "+ Tambah Pengingat" tetap ada. Hapus tetap memakai indeks D.reminders. npm test 11.972 lulus / 0 gagal.

## Tambahan S3405
1. Kartu Dana Pendidikan di Pengaturan: bila kosong, teks "Belum ada rencana dana pendidikan" dihilangkan (edukasi-dana.js + index.html); tombol "+ Tambah Dana Pendidikan" tetap.
2. Label build diganti dari s3402-pengembang-gating-3503 menjadi s3405-hub-modul-kosong-3504 (konstanta versi, bundle, sw.js, HTML sinkron).
3. Audit cepat data contoh bawaan lain di modules/: tidak ditemukan array default serupa Pengingat (hanya fixture di self-test). Belum audit menyeluruh.
npm test 11.973 lulus / 0 gagal / 4 dilewati. Belum diuji di HP asli.
