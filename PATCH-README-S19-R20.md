# PATCH AKUMULASI S18–S19 R20 — Build 3000

## Basis

- Basis asli: `app-main (25).zip`.
- Overlay R19 yang tersedia: `PATCH-AKUMULASI-S18-S19-R19-BUILD2999.zip`.
- Patch R20 ini adalah overlay kumulatif terhadap basis asli, bukan delta R20 saja.
- Struktur ZIP: seluruh path berada di bawah `app-main/`.
- Nama arsip R19 `...BUILD2999-4.zip` yang disebut pada prompt tidak tersedia; patch R19 yang digunakan adalah arsip `...BUILD2999.zip` yang tersedia di Library.

## Perubahan R20

- T10: ekspor penuh membersihkan marker backup legacy/custom sebelum hash integritas; restore memverifikasi hash dari file asli dan menghapus marker sebelum merge; backup kustom `backupScope.partial === true` tetap ditolak.
- T13: fixture servis sintetis menggunakan KM 10.000 yang sama dengan BBM terakhir; guard KM aplikasi tidak diubah.
- T11/T12 sengaja belum diubah; alasan dan batas verifikasi ada di `LAPORAN-AUDIT-KELUARGA-W-R20.md`.

## Build dan tes

- Build `s2854-chat-aksi-bayar-lunasi-titipan-renov-stok-3000`; cache `kw-cache-v3000`.
- Full suite: 10.724 tes, 10.723 lulus, 0 gagal, 1 dilewati; 32/32 shard PASS.
- Bundle A/B: minified dan sintaks valid; freshness dan reproducible build PASS.
- File JS yang berubah lolos ESLint; full-repo `npx eslint . --quiet` tidak selesai dalam batas eksekusi, sehingga `verify-release-ready.js` tetap BLOCKED pada lint penuh.
- E2E browser dan E2E berbasis backup asli tidak dijalankan karena Playwright/backup tidak tersedia.

## Penerapan

Ekstrak ZIP ke atas folder aplikasi dengan mempertahankan `app-main/`. Hapus file sesuai `HAPUS-FILE.txt` dan `DELETE-FILES.txt`. Jangan memasukkan `node_modules/`, `backups/`, `.test-checkpoints/`, atau backup pribadi.
