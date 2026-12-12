# PATCH S3279 (build 3286) — Buku Utang & Piutang: pilah wajib/titipan, kelompok per kreditur, riwayat lengkap
Kumulatif di atas S3272–S3278 (menggantikan PATCH-S3272-S3278-KUMULATIF).

## Yang berubah (hanya tampilan + pencatat riwayat; 0 rumus diubah)
- **Seksi Buku Utang**: 💳 Wajib dibayar · 🔒 Titipan — bukan kewajiban · 🧾 Bagi hasil proyek. Tiap seksi punya total sendiri.
  Total Utang/Kekayaan Bersih/DSR tetap dari `Debt.totalValue()` (tidak disentuh).
- **Seksi Piutang**: 🤝 Tagihan ke orang · 🔒 Talangan Dana Titipan.
- **Kelompok per kreditur/pemilik**: ≥2 baris milik 1 nama (mis. "renov" pinjam 3×) jadi 1 kartu ber-total sisa, bisa dibuka
  (▾): baris asli tetap bisa di-tap/edit + **Riwayat lengkap** (dicatat, edit nilai, koreksi otomatis, lunas, dibuka kembali,
  ubah nama/jatuh tempo/catatan, dihapus). Baris tunggal tampil seperti biasa.
- **Riwayat** disimpan di baris itu sendiri (`riwayat[]` append-only maks 200 + `rwSnap`), ikut backup/restore tanpa key data baru.
  Dicatat di gerbang `save()` → semua jalur ubah data tertangkap (manual, sinkron titipan, transaksi sumber diedit).
  Baris yang dihapus meninggalkan jejak "Dihapus" di baris saudara (hook `BillDebtPiutangCanonicalWriter`).
  Data lama: riwayat dimulai dari "Dicatat" saat pertama kali dibuka; koreksi masa lalu tidak bisa direkonstruksi.
- Fallback: `DebtLedger` gagal/tidak dimuat → daftar datar seperti sebelumnya.

## File
Baru: `modules/finance/debt-ledger.js`, `tests/s3279-debt-ledger.test.js`, `tests/helpers/s3279-utang-fixture.json`.
Diubah: `piutang-utang.js` (renderList utang/piutang), `bill-debt-piutang-canonical-writer.js` (jejak hapus),
`features-helpers-global-security.js` (1 baris di save(), tetap ≤1750 baris), `scripts/build.js` (daftar modul), bundle, html, sw.js, hash.

## Tes
Suite penuh (12 potongan): ±11.700 tes, 0 gagal. Build esbuild nyata, `verify-bundle-freshness` ✅, hash 203 ok/0 basi, lint 0 error.
Tes baru S3279: klasifikasi, kelompok 3× renov, riwayat edit/koreksi/lunas/buka/hapus, batas 200, writer, render UI atas fixture backup nyata.

## Catatan data (tidak diubah patch ini — perlu keputusan Anda)
1. Utang "Pinjam Dana Titipan: renov" Rp271.326 (06-12-2026) dihitung dengan nilai Majoris penuh; porsi renov 83,39% → perkiraan Rp2.023.606. Verifikasi "hak Rp11.693.585" dulu, lalu edit nilainya di app (akan tercatat sebagai "Edit nilai" di riwayat).
2. Piutang istri (Septictank): 3 dari 4 yang lunas tidak punya catatan pemasukan.
