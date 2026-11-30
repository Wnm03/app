# PATCH AKUMULASI S18 + S19 (A, B, C, D, E-#66) — hanya file yang berubah

Dasar: `app-main (25).zip` (tanpa patch). ZIP ini menggantikan PATCH-AKUMULASI-S18-S19-D dan sudah berisi hasil build 2956; cukup timpa ke pohon app-main (25) lalu hapus `modules/shop/modals.js`.

## Isi
- Semua isi S18 T1–T5j, S19-A/B/C dan S19-D (lihat README-PATCH-AKUMULASI-S18-S19-D di riwayat; tidak ada yang dicabut).
- **S19-E, temuan #66 (keputusan pengguna):**
  - **#66a** `applySamakanPorsiFromAsset` (`modules/asset/investasi-view.js`): tautan Aset→holding ditunda sampai "✅ Simpan Porsi" berhasil. Tombol "Samakan Porsi" kini hanya menyalin porsi ke draft dan mencatat `InvestmentUI._pendingLink`. `a.investmentId` ditulis oleh `_commitPendingLink()` di `saveOwners()` setelah `Investment.setOwners()` berhasil. Simpan gagal, Reset, buka modal lagi, atau "Batalkan tautan" = tidak ada tautan. Aset yang sudah tertaut ke holding lain tidak ditimpa. Aset yang dihapus di tengah jalan tidak membuat error.
  - **#66c** `_syncTitipanDebt` (`modules/asset/investasi.js`): tidak lagi menimpa pembayaran. Pembayaran utang tidak punya field sendiri; ia mengurangi `nilai` (`syncDebtBalanceOnPaymentEdit`) atau menandai `lunas`, sehingga sync lama yang selalu menulis `nilai = biaya × porsi` menghapus cicilan dan membuka kembali utang lunas.
    - Field baru pada utang titipan investasi: `titipanTargetNilai` = nilai yang ditulis sync terakhir.
    - Terbayar = `titipanTargetNilai − nilai`. Nilai baru = `biaya × porsi − terbayar`. Biaya naik → utang naik sebesar selisih saja. Biaya turun di bawah terbayar → nilai 0 dan lunas.
    - Utang yang ditandai lunas tetap lunas selama biaya tidak naik; bila naik, hanya selisihnya yang dibuka.
    - Utang lama tanpa penanda: `_stampTitipanTargets(h)` memasang penanda dari biaya SEBELUM perubahan (dipanggil di awal `updateHolding`, `setOwners`, `setOwnerSettlement`, `recomputeHolding`, dan dua migrasi owner). Tanpa ini kenaikan biaya terbaca sebagai pembayaran.
  - `TitipanReconcile.check()` (`modules/finance/titipan-reconcile.js`): cabang Investasi membandingkan `titipanTargetNilai` (bila ada) dengan biaya × porsi, jadi utang yang sudah dicicil tidak dilaporkan "mismatch", sementara sync yang lupa mengikuti biaya terbaru tetap terdeteksi.
  - **#66b** `deleteHolding` vs `deleteTransaction`: sengaja tidak diubah (keputusan pengguna).
  - **#66d** `RentalManagementAPI` tanpa `hitungKas` (temuan #51, Berat): ditunda ke sesi sendiri.
- Tes baru: `tests/s19-ringan-e-66.test.js` (24 tes, mandiri lewat `vm`). Di kode S19-D 19 tes gagal; 5 sisanya kontrol perilaku lama dan lulus di kedua versi.
- Tes S552 disesuaikan (`tests/s552-banner-samakan-porsi.test.js`): #8 dan #10 mengikuti tautan tertunda, ditambah #8b (dibatalkan = tidak tertaut), dan konteks tes diberi stub `FilterPrefsStore`.

## Build & tes (dijalankan di app-main (25) + patch ini)
- `node scripts/build.js` sukses: versi 2955 → 2956 (`kw-cache-v2956`), bundel A/B dibuild ulang dengan esbuild, `index.html`/`app_production.html`/`sw.js`/`docs/FILE-MAP.md`/`docs/COVERAGE-PER-MODULE.md` ikut diregenerasi.
- Full suite setelah build: 10539 tes, 10538 lulus, 0 gagal, 1 dilewati. Sebelum build ada 25 gagal, semuanya tes paritas bundel/sumber yang wajar karena sumber berubah.
- `verify-window-expose` OK (86 modul), `verify-bundle-freshness` OK.
- Tidak dijalankan: lint dan release gate penuh (`verify-release-ready`), serta uji browser.
- Berkas `*.orig` (3 buah, sisa patch sebelumnya di `modules/finance/`) dibuang dari ZIP ini.

## Diketahui, di luar cakupan #66
- Pola yang sama (menimpa `nilai`/`lunas` tiap sync) masih ada di `Aset._syncOwnerDebts` dan `TitipanSync.reconcileAccounts` (utang titipan Aset dan Akun). Tidak diubah; kandidat temuan baru bila mau diperlakukan sama.
- Utang lama yang sudah dicicil sebelum patch dan belum pernah melewati satu pun jalur yang memasang penanda (mis. `addHolding`) tetap memakai perilaku lama pada sync pertamanya.

## Wajib manual
HAPUS `modules/shop/modals.js` (lihat HAPUS-FILE.txt). Selama ada, 2 tes lama gagal.
