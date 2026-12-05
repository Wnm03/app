# S3120 — Filter "Penanggung Pengeluaran" di daftar transaksi (kumulatif di atas S3119)

## Pertanyaan
Apakah daftar transaksi sudah punya filter Milik Sendiri / Titipan? Sebelumnya BELUM. Yang ada hanya "Sumber Dana Proyek" (Rekening proyek / Talangan pribadi / Dana titipan) yang khusus transaksi proyek renovasi.

## Implementasi (0 rumus baru)
- `modules/finance/filter-laporan.js`: `txPenanggungKind(t)` memakai `resolveTxOwnerSplitForAccount()` + `resolveTxOwnerAssignment()` (penanggung eksplisit `t.deductionOwnerId`, S574/S608) + `getOwnerSettlement()` (S660/S665). Hasil: `self`, `titipan`, `milik_lain`, atau `null` (bukan pengeluaran). `txMatchesFilters()` menerima `f.penanggung`.
- Aturan:
  - Akun tanpa pemilik lain, atau penanggung = pemilik SELF -> Milik Sendiri.
  - Penanggung pemilik lain dengan status titipan -> Dana Titipan; status milik -> Pemilik lain (status milik).
  - Akun punya pemilik lain tetapi transaksi tidak ditandai penanggungnya (atau ID penanggung usang) -> Milik Sendiri (keputusan pemilik). Berlaku hanya di klasifikasi filter ini; `resolveTxOwnerAssignment()` (fix S608, tanpa fallback `owners[0]`) tidak diubah. Opsi "Belum ditentukan" dihapus.
  - Income/transfer tidak punya penanggung: tersaring habis saat filter aktif (sama seperti "Sumber Dana Proyek").
- `index.html` + `app_production.html`: select `kfPenanggung` (data-onchange=resetTxPageAndRender) di panel Filter.
- Tersambung ke getKeuFilters (badge "Filter (n)" ikut menghitung), simpan/pulihkan preferensi (`kw_keuFilterPrefs`), Reset Filter, dan pembukaan otomatis panel saat filter aktif. Konsumen lain `txMatchesFilters` (export laporan, backup-restore, ringkasan) otomatis ikut.
- Cache split per akun (jendela 50 ms) agar render daftar besar tidak menghitung ulang resolver per transaksi.

## S3121 (kumulatif di patch yang sama): filter per pemilik tertentu
- `kfPenanggung` mendapat grup opsi dinamis "Per pemilik" (`o:<ownerId>`) dari `OwnerRegistry.listAll()` (`populatePenanggungOwnerOptions()`, dipanggil bersama `populateProyekFilters`). `txPenanggungOwnerId(t)`: penanggung eksplisit, tanpa penanggung = SELF. Preferensi tersimpan `o:<id>` dikembalikan ke "Semua" bila pemiliknya sudah tak ada.

## Tes
- Baru: `tests/s3120-filter-transaksi-penanggung.test.js` (4 tes). Tes filter transaksi lama (s647, s654, s685) tetap hijau.

- Tambahan S3121: pref penanggung usang (`o:<id>` pemilik terhapus, atau `none` dari S3120 awal) dinormalkan ke `semua` saat pulihkan prefs, jadi panel Filter tidak terbuka oleh filter siluman.
- Tambahan S3121: chip penanggung di baris transaksi (kartu & tabel) lewat `txPenanggungBadgeHtml()` — hanya untuk pengeluaran yang ditanggung pemilik lain (`🔒 Titipan: Nama` / `✅ Nama`); Milik Sendiri tanpa chip agar daftar tidak berisik. `tx-list-cashflow.js` memanggilnya lewat guard `typeof`.
- Tambahan S3121: chip penanggung di baris transaksi (`txPenanggungBadgeHtml`, dipanggil dari `txHTML` & `txTableRowHTML`): "🔒 Titipan: Nama" / "✅ Nama" hanya untuk pengeluaran yang ditanggung pemilik lain; Milik Sendiri tanpa chip.

- S3125: ringkasan hasil filter Penanggung (jumlah & total) di atas daftar Uang; checklist uji HP `CEKLIST-UJI-HP-S3124.txt`.
