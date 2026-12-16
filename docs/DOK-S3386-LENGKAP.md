# DOKUMEN LENGKAP — Pemecahan servis.js (S3386, build 3448)

Dasar: app-main (9) + PATCH-S3385-KUMULATIF-BUILD-3447. Patch kumulatif (hanya file yang berubah). Tidak ada perubahan perilaku.

## 1. Apa yang dipecah
`servis.js` 2.095 baris (batas guard 2.100) -> 1.676 baris. Delapan metode berurutan dipindah **apa adanya** ke `modules/vehicle/servis-c.js` (427 baris), pola sama dengan `servis-b.js` (`Object.assign(Servis,{...})`):
`delSession`, `del`, `_findAutoGantiStock`, `_checkTooEarlyGanti`, `openReminderServiceForm`, `chooseReminderAction`, `markServiced`, `markServicedBatch`.

Urutan muat WAJIB: `servis.js` -> `servis-c.js` -> (s2036 dst.) -> `servis-b.js`. Terdaftar di `scripts/build.js`.

## 2. Bukti tanpa regresi / tanpa gap servis
- Sumber (VM): 212 kunci objek Servis identik; teks tiap fungsi dan deskriptor properti identik dengan versi sebelum dipecah.
- Bundle minify terkirim (VM, `loadBundlesVm`): 234 kunci, jumlah argumen dan jenis fungsi identik lama vs baru.
- Tanpa servis-c.js, `markServiced` tidak ada -> urutan muat dijaga di build dan helper tes.
- Gate `service-sot-integrity-gate` (termasuk regresi penuh 32 shard): PASS. Source-size strict, bundle-freshness, window-expose, architecture, startup-load-order, feature-regression: lulus.

## 3. Penyesuaian tes/skrip (asersi tidak diubah)
- `tests/helpers/carNotesSource.js`: `readServisMain()` = servis.js + servis-c.js; 93 tes yang membaca teks servis.js memakainya (asersi negatif tetap menjaga kode yang dipindah).
- `tests/helpers/loadSource.js`: servis-c.js ikut dimuat sebagai pendamping servis.js.
- Pin GROUP_B 351 -> 352 (s2391, s2252); loader VM kustom b9; tes ESM kzr2012.
- Skrip membaca gabungan: s2287, s2288, s2290, s2292, s2293, production-hardening-gate, service-sot-integrity-gate, verify-carnotes-scalability.
- Guard `verify-source-size.js`: batas servis.js 2.100 -> 1.750.

## 4. Batas
- Belum diuji di browser/HP nyata dan belum dengan backup JSON; uji manual hapus catatan/sesi dan "tandai diservis" disarankan.
- `build.js` di root sudah lama tidak sejajar dengan `scripts/build.js`; tidak diubah.
