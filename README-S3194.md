# Patch kumulatif S3194 — build 3195 (3194 + pengaman repair + ikon Android)
Basis: app-main (9). Hanya file yang berubah. Tanpa migrasi data.

## Masalah (Diagnostik: 106/108, 2 gagal)
1. **Arsip: archiveCollectByYears() jumlah data tidak sama dengan hitungan manual** — tes basi. Arsip memang sengaja
   menahan transaksi bertanggal masa depan, kaki transfer tidak lengkap, dan transaksi tertaut domain lain
   (`archivePrepareDataByYears`), tapi tes menghitung semua transaksi tahun itu. Perbaikan: modul non-transaksi tetap
   dicocokkan persis; transaksi dicocokkan persis hanya bila tidak ada yang ditahan, kalau ada yang ditahan dicek
   tidak ganda, bagian dari data aktif, dan tidak bertanggal masa depan. Kode arsip tidak diubah.
2. **TitipanReconcile.checkAll()** — `syncInvariants.ok=false` padahal duplicate/stale/balanceMismatch/mixed = 0.
   Penyebab sebenarnya `crossChannelDuplicates` (tidak ikut tercetak di pesan). Data backup 2026-12-06: aset Majoris
   tertaut ke holding Majoris (hasil update Bibit), utang titipan renov & mas sihab tercatat DUA kali
   (kanal Aset 9.095.758 + 1.700.000 dan kanal Investasi 8.535.910 + 1.700.000). Tombol "Perbaiki Gap Dana Titipan"
   tidak menyentuhnya karena porsi aset (83,86/15,67/0,46 SELF) beda tipis dari holding (83,39/16,61), sehingga aset
   tidak dianggap diwakili holding.
   Perbaikan: `_assetRepresentedByTitipanHolding()` — bila setiap owner titipan aset sudah punya utang aktif di kanal
   holding, holding adalah kanal kanonis walau porsi beda. Utang lama kanal Aset jadi "orphan" dan dihapus oleh
   tombol Perbaiki Gap Dana Titipan (sudah dengan konfirmasi). Tetap fail-closed bila ada owner tanpa utang holding.
   Pesan tes kini mencetak `lintasKanal:N`; teks konfirmasi tombol menyebut "digantikan kanal Investasi".
   Tidak ada mutasi otomatis: Tes Otomatis tetap baca-saja.

## Langkah setelah update
Pengaturan > Diagnostik > "Perbaiki Gap Dana Titipan" > Ya, lalu "Jalankan Tes". Utang lama kanal Aset Majoris
(2 baris, tanpa riwayat bayar di backup ini) dihapus; utang kanal Investasi dipertahankan.

## Bukti
- Backup 2026-12-06 di bundle terkirim (VM): sebelum = cross 2 & tes arsip gagal; sesudah repairOrphans = checkAll ok,
  2 baris dihapus; tes arsip PASS.
- Full test 11.495 tes (3 baru): lulus semua kecuali 2 skip. Build --require-minify, sync-docs, refresh-file-hashes OK.
- Belum: browser/HP sungguhan.

## Tambahan kumulatif
- **Pengaman repairOrphans():** utang orphan yang punya riwayat pembayaran (transaksi dgn field *debt*Id menunjuk id-nya)
  tidak dihapus; dilaporkan di `skipped` dan di toast tombol Perbaiki ("review manual"). Tes baru ditambahkan.
- **Ikon wrapper Android:** `ic_launcher_foreground.png` (432) dan `ic_launcher(.round).png` semua densitas dibuat ulang
  dari logo baru (putih di latar #0d0d1a, dalam safe-zone adaptive icon). Sebelumnya masih huruf "W" lama.
  Ikon PWA (icon-192/512 svg+png, apple-touch-icon, manifest, sw.js) sudah logo baru sejak S3192 — dicek, tidak diubah.
  Wrapper Android harus di-build ulang (APK/AAB) agar ikon di HP berubah; PWA yang sudah terpasang perlu
  dihapus & pasang ulang di beberapa launcher (cache ikon).
