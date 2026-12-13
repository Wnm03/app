# PATCH KUMULATIF S3289–S3320 (build 3320, cache kw-cache-v3320)

Basis: app-main (sebelum S3289). Timpa file yang sama; tidak ada file yang dihapus. Daftar: DAFTAR-FILE-S3289-S3320.txt.
S3289–S3296 tidak berubah (lihat CATATAN-PATCH-KUMULATIF-S3289-S3296.md). Tambahan:

## Tiga perapian ringan (diuji di Chromium dengan backup keluarga W 13 Des)
- Butir 2: kartu "Perlu Perhatian" (#dashHubAttentionWrap) hanya di tab Ringkasan Beranda (toggle class u-dnone di DashboardHub.applySectionTab; style.display tidak disentuh).
- Butir 4: hero Shop (#shopDomainHero) hanya di tab Kasir (setShopTab, cobek-io.js; class + style inline karena tema memberi display:grid dan styles.css sudah di batas 180000 B).
- Butir 6b: "Pengaturan Referensi" (harga emas, nisab, zakat fitrah) tadinya di luar semua tab Pajak sehingga muncul di Zakat dan kedua sub-tab Pajak. Kini hanya di tab Zakat (isinya memang pengaturan zakat). Teks disclaimer Pajak: "...di ⚙️ Pengaturan Referensi (di tab Zakat)". Semua id tetap unik.
- Butir 6a (Import BBM/Servis di Mobil) tidak dihapus: bukan duplikat Backup.
- Tes baru: tests/s3318-beranda-shop-pajak-ringan.test.js (3 tes).
- Butir 1, 3, 5 belum dikerjakan (daftar dari sesi sebelumnya tidak terbawa).

## Audit tambahan (saran)
- Audit kartu level-halaman yang muncul di SEMUA sub-tab (Chromium, backup nyata): Keuangan 7 tab, Shop 4 tab, tidak ada; Pajak hanya #pajakDisclaimer (memang disengaja, disclaimer umum). Tidak ada kebocoran lain.

## Verifikasi
- Suite penuh per file (1 file = 1 proses): 1840 file, 0 gagal. build lolos; refresh-file-hashes --write dan sync-docs dijalankan.
