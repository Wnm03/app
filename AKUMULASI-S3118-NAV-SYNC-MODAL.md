# AKUMULASI S3108–S3118 — + Perbaikan: modal tidak lagi melempar ke Beranda

Baseline: `app-main_3.zip` (build 3107) + patch kumulatif → build akhir **3118**. Dokumen S3110, S3116, S3117 tetap berlaku tanpa perubahan.

## Masalah (temuan lama #4)
Simpan/tutup modal Holding (dan modal apa pun) setelah halaman dibuka lewat `showPage('x')` TANPA elemen nav membuat halaman pindah ke Beranda.

## Penyebab (terbukti, direproduksi)
`showPage()` hanya memanggil `_mainAppNavPush()` bila ada `el` (ketuk nav). Panggilan terprogram (`goToDashboardHub`, `qs*Setelan*` → settings, `backToSettingsPage`, `dashHubQaOpenAI`, dll.; 11 pemanggil `showPage('x')` tanpa el) tidak memperbarui `history.state.__mainAppNav`, sehingga tertinggal di halaman lama. Modal yang dibuka menyalin state itu (`_modalHistoryPush`). Saat modal ditutup, `history.back()` memicu `popstate` yang membaca `__mainAppNav` lama lalu memanggil `showPage('dashboard-hub', null, {fromHistory:true})`. Tombol Back sistem saat modal terbuka juga ikut pindah halaman.

## Perbaikan (aditif, 1 file sumber)
`modules/shared/modal-navigasi.js`: fungsi baru `_mainAppNavSync(name)` (hanya `replaceState`, tanpa push, hanya 7 halaman utama, no-op bila sudah sama) dipanggil dari `showPage()` lewat `else if` untuk panggilan terprogram (tanpa el, bukan fromHistory). Blok push lama tidak berubah; perilaku Back (keluar/riwayat) tetap.

## Verifikasi
- `tests/s3118-modal-nav-sync.test.js`: 4 tes baru (sumber + Bundle-B).
- Suite penuh: 11191 tes, 11189 lulus, 0 gagal, 2 skip.
- Build `node scripts/build.js s3118-modal-nav-sync-3118` sukses; `docs/*` disalin; `refresh-file-hashes` ok=203; bundle segar; window-expose OK; docs-sync PASS.
- Chromium 390x844: sebelum — showPage('keuangan')/('aset')/('settings') lalu buka+tutup modal (atau Back sistem) → Beranda. Sesudah — tetap di halaman yang sama; navigasi lewat ketuk nav tidak berubah.

## Batasan
- Belum diuji di HP nyata, Safari/Firefox, atau tombol Back hardware Android.
- Lint penuh dan release gate penuh tidak dijalankan.
- Tidak mengubah: harga otomatis (S3116/S3117), temuan S3102 lama (hash `./`, radius 12px vs 14px).
