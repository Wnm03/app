# S3119 — Filter Pemilik "siluman": ID pemilik usang di localStorage (build 3121, kumulatif di atas baseline app-main__4_ v3118)

## Gejala
Tab Aset > Investasi: semua checkbox "Filter Pemilik" kosong, tetapi baris info menampilkan "Menampilkan: 0 dari 13 holding" dan daftar kosong ("Tidak ada holding yang cocok dengan filter ini").

## Akar masalah
`FilterPrefsStore.loadOnce()` memulihkan `filterOwnerIds` dari localStorage hanya dengan memeriksa bentuk array. Checkbox dibangun dari pemilik yang ada SEKARANG, jadi ID pemilik yang sudah tidak ada (dihapus/di-merge/ID lama) tidak punya checkbox tetapi tetap dipakai predicate (`_holdingMatchesFilter` dst.) -> semua item ditolak. Dropdown Status juga tetap aktif, dan tombol "Bersihkan" hanya muncul bila pemilik > 5, jadi pengguna tidak punya jalan keluar selain menghapus data situs.

## Perbaikan
- `modules/shared/filter-prefs-store.js`: `FilterPrefsStore.pruneStale(target, validIds)` — buang ID yang tidak valid, kosongkan `filterSettlement` bila hasilnya kosong, simpan ulang ke localStorage, return true bila berubah.
- `InvestmentListUI._pruneStaleFilter()` (dipanggil di `_renderSummary()` dan `_renderList()` sebelum predicate dipakai), `Aset._pruneStaleFilter()` (di `renderList()`, daftar valid dari D.assets penuh di luar filter tipe), `DanaTitipanPortfolioPresenter._pruneStaleFilter()` (di `_renderNow()`).
- Aman saat boot: daftar sumber kosong (data belum termuat) -> prune dilewati, filter sah tidak terhapus. Guard `typeof FilterPrefsStore.pruneStale === 'function'` di ketiga konsumer.
- Audit bug serupa: `Aset._renderFilterBar()` — pemilik yang SEDANG dipilih tetapi tidak muncul di `list` (tersembunyi oleh filter tipe kepemilikan `assetOwnFilter`) kini tetap punya checkbox tercentang (0 aset) supaya filter aktif selalu terlihat dan bisa dilepas.
- Dicek, tidak diubah: `Servis` master-category filter (sudah memvalidasi ID terhadap `DatabaseAPI.masterCategory`), filter transaksi `kw_keuFilterPrefs` (dibaca dari DOM; nilai usang pada `<select>` menjadi '' lalu 'semua' = tidak menyaring), `dashHubSectionTab`/`cardCollapsePrefs` (bukan filter data).

## Tes
- Baru: `tests/s3119-filter-prefs-prune-stale-owner-ids.test.js` (12 tes: store terisolasi, skenario screenshot di InvestmentListUI, pemilik sah tetap dipertahankan, boot dengan data kosong, Aset, Dana Titipan, wiring, checkbox pemilik tersembunyi).
- Diperbarui (3 tes lama yang memakai persis skenario bug sebagai fixture "filter tidak cocok"): `s668-dana-titipan-owner-status-filter`, `s670-dana-titipan-ringkas-filter` (kini pemilik sah `budi1` + status `milik`), `s672-investmentlistui-filter-persist-localstorage` (uid unik per holding).
- Bundle dibangun ulang (`SKIP_LINT=1`, eslint tidak tersedia di sandbox), `FILE-HASHES-SHA256.txt` disegarkan.

## Catatan
- Tidak ada data pengguna yang diubah; yang dibersihkan hanya kunci localStorage `investmentListFilterPrefs`/`assetListFilterPrefs`/`danaTitipanFilterPrefs`.
- Pengguna yang sedang terjebak: setelah patch dipasang dan halaman dimuat ulang, filter siluman terbuang otomatis pada render pertama tab.
