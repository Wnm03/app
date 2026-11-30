# Patch Akumulasi S19 R11 — build 2978

Patch ini meneruskan seluruh perbaikan kumulatif R4 sampai R10 dan menutup temuan **#71 — backup kustom parsial dapat menghapus transaksi saat restore**. Terapkan pada struktur `app-main/` dengan mempertahankan struktur folder.

## Perbaikan R11
- JSON backup kustom diberi `backupScope` dengan `partial:true`, modul, periode, jenis transaksi, rentang, dan waktu pembuatan.
- Restore menolak backup kustom parsial sebelum snapshot/mutasi data. Strategi ini dipilih daripada merge per ID karena tidak semua domain memiliki aturan merge aman.
- Backup kustom legacy dikenali dari `backupCreatedAt`, metadata yang digunakan oleh `runBackup()` lama.
- Backup kustom tidak lagi mengubah `D.lastBackup` atau menyembunyikan pengingat backup penuh.
- Riwayat backup memberi label jelas `Backup custom parsial`. Backup penuh tetap memakai jalur `buildBackupPayload()`.

## Tes dan build
- Tes baru R11: **5/5 PASS**.
- Tes R11 + tes backup/restore regresi + S18-BACKUP-03: **30/30 PASS**.
- Tes baru yang sama pada source R10 sebelum fix: **5/5 FAIL** (expected).
- Full suite: **10.651 total, 10.650 PASS, 0 FAIL, 1 SKIP**.
- Full test: **32/32 shard PASS**, 1.679 file tes.
- Build: `s2854-chat-aksi-bayar-lunasi-titipan-renov-stok-2978` — PASS.
- `verify-window-expose`: PASS (86 modul).
- `verify-bundle-freshness`: PASS (bundle A/B segar).
- `refresh-file-hashes.py --check`: 52 entri valid, 0 basi, 0 hilang.
- `verify-source-size.js --strict`: PASS; `backup-restore.js` 1.599 baris.
- `node --check` dan ESLint `--quiet` pada dua source yang diubah: PASS.

## Batas dan temuan terbuka
- Backup kustom tetap dapat diunduh untuk arsip/ekspor, tetapi tidak dapat dipakai sebagai restore penuh. Pemulihan aplikasi harus memakai Backup Penuh.
- #81, #88+#95, #99+#101 dan tes regresi #3/#7/#24/#27/#54 masih terbuka.
- E2E browser/manual dan `verify-release-ready.js` tidak dijalankan.
- Patch ini tidak menyatakan seluruh audit sudah 0-gap.

Laporan lengkap: `LAPORAN-AUDIT-KELUARGA-W-R11.md`.
