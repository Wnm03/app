# Rencana audit berat B1–B4 (tanpa implementasi)

Rincian teknis B1–B4 tidak dijabarkan dalam prompt sumber yang tersedia. Karena itu, rencana ini menetapkan proses audit dan gerbang, bukan menebak domain atau mengarang temuan.

Untuk masing-masing B1, B2, B3, dan B4, jalankan urutan terpisah berikut:
1. Identifikasi temuan persis dari audit sumber, lokasi file/fungsi, jalur baca/tulis, dan data yang terdampak.
2. Petakan SSOT, consumer, event/cascade, cache, dan semua jalur create/edit/delete/restore/import/export.
3. Tulis invariant yang harus selalu benar serta daftar perilaku yang tidak boleh berubah.
4. Susun reproduksi minimal dari backup asli dan hitungan independen; bedakan bug kode dari anomali data.
5. Buat rencana patch minimal, daftar file, tes unit/integrasi/E2E, dan rollback sebelum menulis kode.
6. Implementasi hanya setelah rencana audit ditinjau; satu temuan satu patch/test isolasi, lalu akumulasikan.
7. Jalankan tes regresi lintas domain, verifikasi Chromium dengan backup asli, cek ukuran sumber/hash/build, lalu laporkan bukti dan sisa risiko.

Urutan prioritas setelah definisi temuan tersedia: risiko kehilangan/duplikasi data → inkonsistensi saldo/ownership → kegagalan sinkronisasi lintas modul → UX/performa. Tidak ada perubahan B1–B4 pada WIP S3204 ini.
