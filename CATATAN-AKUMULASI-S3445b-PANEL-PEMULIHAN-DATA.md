# S3445b — Panel Pemulihan Data (jalan keluar dari mode pemulihan)

Dibangun di atas baseline build 3557 (sudah memuat S3435 dst.). Build hasil: 3564.

## Masalah
Saat boot masuk mode pemulihan (penjaga kontinuitas deploy S2287: koleksi penting yang tadinya berisi terbaca kosong setelah ganti build; atau storage tak terbaca), `showMain()` sengaja tidak menampilkan dashboard dan `save()`/`saveFlush()` diblokir. Yang muncul hanya modal "Pemulihan Data Diperlukan" lalu layar kosong — TIDAK ADA jalan untuk memulihkan data dari dalam app. Pengguna terkunci.

## Perubahan
- `modules/shared/recovery-panel.js` (baru, GROUP_B, sebelum `features-helpers-global-security.js`) — `KWRecoveryPanel`:
  - `scan()` mengumpulkan salinan yang masih terbaca: storage utama, cermin IndexedDB, checkpoint sebelum migrasi (LS+IDB), pengaman sebelum restore (`kw_v4_prerestore`), 3 salinan lokal otomatis (`kw_v4_autosnap_*`).
  - Tiap salinan: jumlah transaksi/akun/kendaraan, ukuran, tanggal; tombol **Pulihkan** (hanya bila punya catatan nyata — akun/kendaraan bawaan saja dianggap kosong) dan **Unduh** (salinan mentah .json).
  - **Pilih file .json** untuk restore dari backup; file salah/kosong/schema lebih baru ditolak dengan pesan, storage tidak berubah.
  - Selalu ada konfirmasi dulu. Pemulihan = amankan isi lama ke IndexedDB (`kw_recovery_prev_<waktu>`), tulis `kw_v4` + `kw_v4_mirror`, hapus `kw_v4_persist_meta`, setel ulang high-water kontinuitas ke isi salinan & build runtime ke build sekarang, lalu muat ulang — boot normal (migrasi + validasi) yang memuat datanya.
  - UI tanpa inline handler (CSP), z-index di atas modal peringatan.
- `features-helpers-global-security.js` — `_setPersistenceRecoveryRequired()` memanggil `KWRecoveryPanel.show(message)` setelah modal.
- `scripts/build.js` +1 file GROUP_B; pin 358→359 di `s2252` & `s2391`.

## Tes
- `tests/s3445b-recovery-panel.test.js` (7 tes), `e2e/s3445b-recovery-browser.js` (Chromium, backup 14 Des, 15/15): salinan lokal → pulih; file backup → pulih; file salah ditolak; unduh; reload berikutnya normal; `save()` tidak lagi diblokir.

## Yang TIDAK diubah / belum diketahui
- Penyebab storage di perangkat pengguna terbaca kosong BELUM diketahui; panel hanya memberi jalan pulih. Penjaga kontinuitas tidak dilonggarkan.
- Pemulihan via panel menulis storage langsung (tanpa `applyRestoredData`, yang butuh app berjalan); checksum backup tersegel tidak diverifikasi di jalur ini.
- Peringatan dev "N ID DOM hilang" (smoke-test) ada juga di baseline bersih (elemen yang dibuat saat render) — tidak diubah.

## Tambahan: audit 66 ID DOM hilang
Lihat `docs/AUDIT-66-ID-DOM-HILANG-S3445b.md`: 58 ID basi (semua pembaca aman-null) + 8 lazy sah; `smoke-test.js` memisahkannya dari regresi baru (banner [DEV] tak lagi menyala karena ID lama). Tes: `tests/s3445b-smoke-known-stale-ids.test.js`.
