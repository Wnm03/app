# Dokumen Lanjutan — SOT Absensi Tukang, Pembayaran Upah, Kepemilikan

Status: **Tahap 1, 2, 3a–3f selesai + 3g (perapihan hasil audit browser) — patch v3353, kumulatif dari v3336 + v3340 + v3344–v3350**. Sisa: butir 4 (tarif, ditunda) dan 8 (non-tunai, tetap wajib tunai).
Baseline kode: `app-main (5).zip` (v3336) + patch v3350 (kumulatif; cukup timpa dengan isi ZIP). Backup acuan: `backup-keluarga-W-2026-12-14`.

## 1. Prinsip desain (dikunci)
1. **Absensi** = SOT kewajiban upah (pekerja, tanggal, metode, nominal upah).
2. **Transaksi keuangan** (`FinanceTxSOT`, jalur `saveTx`) = SOT pembayaran kas. Tidak ada kas/dompet/tabel pembayaran tukang terpisah.
3. **Kepemilikan** = mesin existing (`OwnerRegistry`, `MultiOwnerEngine`, `OwnershipCanonicalWriter`, `acc.owners[]`, `bagiHasil.owners`). Tidak ada mesin kepemilikan baru, tidak ada salinan pemilik ke absensi.
4. Status bayar absensi **diturunkan**, tidak disimpan (tidak ada nominal bayar yang disalin ke absensi).
5. Biaya upah proyek dicatat penuh **satu kali**; pengaruh kepemilikan kas mengikuti akun sumber dana (`deductionOwnerId`), bukan rumus baru.

## 2. Model data
- Transaksi pengeluaran pembayaran upah: `tukangPayAlloc: [{entryId, amount}]` (otoritatif) + `tukangPaymentEntryIds: [entryId]` (kompat guard lama, hanya entri beralokasi > 0).
- Absensi: tidak ada field pembayaran baru. `paidTxId` lama hanya dibaca (data lama), tidak ditulis lagi.
- Fungsi turunan (`modules/business/tukang-absensi.js`): `paidAmount`, `remaining`, `isPaid`, `payNote`, `allocate`, `workerSummary`, `summaryLine`.
- Aturan alokasi: FIFO (tanggal terlama, lalu id); jumlah alokasi = nominal transaksi; tiap alokasi ≤ sisa absensi; nominal ≤ 0 atau > total sisa ditolak.
- Kompat data lama: absensi ber-`paidTxId`, atau tx ber-`tukangPaymentEntryIds` tanpa alokasi = lunas penuh.
- Rekonsiliasi per tukang: `total = dibayar + di Renovasi + sisa` (ditampilkan di kartu pekerja).

## 3. Yang sudah dikerjakan
**Tahap 1 (v3341):** alokasi pembayaran, pembayaran sebagian, hapus transaksi otomatis melepas alokasi, guard edit nominal memakai total alokasi, daftar bayar memakai sisa, "Pakai ke Item Renovasi" hanya absensi belum dibayar sama sekali (cegah biaya ganda).
**Tahap 2 (v3342):** petunjuk di form transaksi ("Sisa upah terpilih … Kurangi nominal untuk bayar sebagian", live memperlihatkan sisa setelah bayar / peringatan melebihi sisa); ringkasan Total/Dibayar/Di Renovasi/Sisa per tukang; label "dibayar sebagian" di kalender dan riwayat; catatan di panel Hitung Total bila ada absensi sebagian; `calcRange` hanya mode item bila argumen `=== true` (handler data-action dapat mengirim event).

**Tahap 3a (v3343):** audit kepemilikan pada jalur bayar upah (hasil di §4a) + petunjuk di form bayar: bila kategori transaksi Renovasi, ditampilkan bahwa tanpa tautan proyek (panel "Catat juga ke Proyek Renovasi") pembayaran hanya mengurangi kas dan tidak masuk biaya proyek; petunjuk ikut berubah saat kategori diganti. Tes baru: DOM tiruan untuk petunjuk + tes baca-sumber guard pemilik.

**Tahap 3b (v3344) — alokasi manual per absensi:** di form bayar upah ada tombol "✏️ Atur alokasi per absensi". Panel menampilkan tiap absensi terpilih (tanggal, tukang, sisa) dengan input nominal; nilai awal diambil dari alokasi otomatis (FIFO). Mengisi baris otomatis menyetel nominal transaksi = jumlah alokasi; tombol "↩ Kembali ke alokasi otomatis" membatalkan mode manual. Validasi di `Tukang.allocate(ids, amount, manual)` (dipakai `validatePendingPayment` pra-simpan **dan** `applyPendingPayment` saat simpan): tiap baris 0..sisa, tidak negatif, kunci harus termasuk absensi terpilih, jumlah alokasi harus sama dengan nominal transaksi; hasil disimpan ke `tukangPayAlloc` hanya untuk baris > 0. State `Tukang._manualAlloc` dibersihkan saat batal/tutup modal, sukses simpan, dan setiap kali form dibuka ulang. Mengubah nominal manual di kolom jumlah saat mode manual aktif memunculkan peringatan dan simpan ditolak.

**Tahap 3c (v3345) — idempotensi, integritas, rekonsiliasi:**
- *Butir 6 (idempotensi):* `payAsExpense()` membuat `Tukang._payToken`; `applyPendingPayment` menulisnya ke transaksi sebagai `tukangPayToken`; `validatePendingPayment` menolak token yang sudah ada di transaksi mana pun ("Pembayaran upah ini sudah tercatat"). Token dibersihkan saat batal/sukses. Alur tanpa token (data lama) tidak berubah. Perlindungan in-flight tetap `_txSaving` di `saveTx()`.
- *Butir 7 (backup/integritas):* `Tukang.integrityCheck()` (read-only) mendeteksi `alloc-absensi-hilang`, `alloc-total-beda`, `alloc-melebihi-upah`, `ids-alloc-beda`, `paidTxId-yatim`; dipasang sebagai kasus self-test (`self-test-cases-a.js`). Round-trip Sheets (`tukangPayAlloc`, `tukangPaymentEntryIds`, `tukangPayToken` lewat kolom `extra`) dan backup JSON (array transaksi disalin utuh) dikunci tes.
- *Butir 5 (rekonsiliasi):* `Tukang.reconcile()` + `renderReconcileHtml()` — blok `<details>` "📊 Rekonsiliasi upah" di bawah daftar pekerja: per tukang (total = dibayar + Renovasi + sisa), per proyek (upah absensi yang dipakai ke item proyek), 10 transaksi pembayaran terakhir (alokasi = nominal), dan temuan integritas. Murni turunan, tidak ada data baru disimpan.
- Tes: `tests/s3345-tukang-idempotensi-integritas-rekonsiliasi.test.js` (9 tes).
- Catatan build: konstanta `MODULE_FEATURES_VERSION` di `chat-action-handlers.js` pada patch v3344 sudah `-3344` sementara sumber kanonik `-3343` (preflight build gagal); diselaraskan ke `-3343` lalu build eksplisit `s3330-iscasheffective-batch5-3345`.

**Tahap 3d (v3346) — `projectId` opsional (butir 3):** absensi baru membawa `projectId:null`; data lama tanpa field tetap valid. `Tukang.projectOf(a)` = `projectId` eksplisit, atau turunan dari item Renovasi yang dipakai. `Tukang.setProject(ids,projectId)` menandai/melepas proyek (ditolak bila proyek tak ada atau absensi sudah dipakai ke item). `integrityCheck()` menambah `project-hilang`; rekonsiliasi per proyek menampilkan "ditandai" terpisah dari biaya item. `renovItemLinkId` dan kunci identitas `workerId+date` TIDAK diubah. **Belum ada UI pemilih proyek** (perlu perubahan HTML modal; fungsi siap dipanggil).

**Tahap 3e (v3347) — desain proyek pribadi (tanpa laba) vs proyek klien:** memakai klasifikasi existing `p.dana` (`'pribadi'|'klien'|belum`), tanpa field baru.
- *Proyek pribadi:* upah = pengeluaran pribadi. Tidak ada laba, bagi hasil, atau pencairan; satu-satunya ukuran adalah **total biaya proyek** (item Renovasi) dan rekonsiliasi upah (total = dibayar + sisa). Kepemilikan kas tetap mengikuti akun sumber dana (`deductionOwnerId`), tanpa rumus baru.
- *Proyek klien:* upah = biaya proyek yang mengurangi laba (alur sumber dana/talangan existing, tidak disentuh).
- Kode: `Tukang.projectPolicy(projectId)` → `{dana,countsAsProfitCost,hasProfitShare}`; `pendingProjectPolicy()` (hanya bila semua absensi terpilih satu proyek); petunjuk di form bayar menyebut "Proyek pribadi … tanpa laba/bagi hasil" bila kategori Renovasi; rekonsiliasi memberi label "pribadi, tanpa laba" / "klien".
- **Rekomendasi keputusan (menunggu persetujuan):**
  1. *Proyek pribadi:* selalu tautkan pembayaran upah ke proyek lewat panel "Catat juga ke Proyek Renovasi" agar total biaya lengkap; jangan buat tabel/rumus laba untuk proyek pribadi. **Disarankan: ya.**
  2. *Butir 4 (tarif per proyek):* **tunda/tidak perlu** untuk proyek pribadi — tarif per pekerja (global) sudah cukup; pertimbangkan hanya untuk proyek klien yang punya RAB upah per proyek.
  3. *Butir 8 (bayar non-tunai):* **pertahankan wajib tunai** untuk sekarang; guard mencegah absensi terkunci tanpa pembayaran. Buka hanya bila ada kebutuhan nyata (mis. transfer ke tukang) dan setelah rollback atomik diuji untuk jalur non-tunai.
  4. *UI pemilih proyek di modal absensi (butir 3):* **kerjakan berikutnya**, opsional (default kosong), muncul hanya bila ada proyek Renovasi; prioritas proyek pribadi.
  5. *Proyek belum diklasifikasi:* tampil netral; dorong klasifikasi lewat `renovClassifyProject` sebelum menautkan upah.

**Tahap 3f (v3348) — UI pemilih proyek (rekomendasi 4, disetujui):** di modal "Absen Harian" muncul field "Proyek Renovasi (opsional)" (disuntik via JS ke `#tkDayProjWrap`, tanpa mengubah HTML `modals.js`). Default kosong; tersembunyi bila tidak ada proyek Renovasi; opsi diberi label "pribadi"/"klien". Simpan menulis `projectId` (divalidasi `normalizeProjectPick`, id tak dikenal → null). Mode Borongan Bersama tidak mengubah `projectId` yang sudah ada. Absensi yang sudah dibayar/dipakai ke item tetap terkunci seperti sebelumnya. **Belum diuji di browser/perangkat** (tata letak field di modal sempit).

**Tahap 3g (v3349) — perapihan dari audit browser (Chromium 390px, backup acuan):** hasil audit alur nyata (tambah tukang → absen → bayar penuh/sebagian → pakai ke item) menemukan empat hal; semuanya diperbaiki tanpa mengubah model data.
- *Proyek terbawa ke form bayar:* `Tukang.pendingProjectInfo()` ({projectId} bila SEMUA absensi terpilih satu proyek; {mixed:true} bila campuran/ada yang belum ditandai) dan `_prefillProjectLink()` (dipanggil `payAsExpense`) mencentang panel "Catat juga ke Proyek Renovasi" dan memilih proyek absen (dulu default ke proyek pertama dan tidak tercentang). Campuran → tidak mencentang, hanya toast "bayar per proyek". Hint ikut berubah ("Dicatat juga sebagai biaya proyek …; klien: mengurangi laba / pribadi: tanpa laba"), repaint pada perubahan panel/proyek.
- *"Pakai Total Ini ke Item Renovasi" aman:* dulu dari tombol "Absensi Tukang" mandiri, total ditulis diam-diam ke `renovItemHarga` di modal item yang TERSEMBUNYI (+ `_pendingDetail`), modal ditutup, tanpa form terlihat. Sekarang `applyToItem` menolak bila form item tidak terlihat (`offsetParent===null`) dengan petunjuk jalur benar (Proyek → Tambah Item Biaya → "Hitung Upah dari Absensi Tukang"), dan `_syncApplyBtn()` menyembunyikan tombol bila modal tidak dibuka dari form item. Jalur resmi (dari form item) tidak berubah (teruji 5 tap).
- *Label "Di Renovasi" tidak menyesatkan:* `workerSummary` menambah `renovLunas`/`renovBelum` (dari `item.paid`); `summaryLine` menampilkan "Di Renovasi (lunas)" atau "Di Renovasi (belum dibayar)". Angka Total/Dibayar/Sisa dan identitas total = dibayar + renov + sisa tidak berubah.
- *Layout HP:* hint, tombol "Atur alokasi per absensi", dan panel alokasi kini dalam wrapper `#txTukangWrap` SESUDAH baris jumlah (dulu di dalam baris flex sehingga teks tombol pecah vertikal).
- Tes: `tests/s3349-tukang-proyek-terbawa-label-layout.test.js` (6 tes); `s19-r8-r7-findings.test.js` diperbarui (kontrak `workerSummary` + tiruan DOM).
- **v3350 (lanjutan 3g):** grup "Cara Bayar" (Tunai/Cicilan/Rutin) disembunyikan selama form bayar upah aktif (`_togglePayMethod`, dipulihkan saat batal/sukses/tutup) karena pembayaran upah wajib tunai; tombol duplikat "Kalkulator Upah" di kartu proyek dihapus (membuka modal yang sama dengan "Absensi Tukang"). Koreksi audit: tanggal transaksi pada form bayar ternyata hari ini (default form), bukan awal periode — tidak perlu diubah.
- **Belum dikerjakan dari audit (kosmetik/di luar modul tukang):** toast "Absen tersimpan" menempel lama; teks "lebih dari 1 pemilik" tampil untuk akun satu pemilik (form transaksi generik); FIFO bayar sebagian menyisakan pecahan kecil (bisa dipakai panel alokasi manual); modal Absensi tertutup setelah simpan bayar.

**Tahap 3h (v3352) — hasil uji browser skenario proyek rumah pribadi (titipan → cash, upah mingguan):** audit Chromium 390px memakai backup W 14 Des (proyek pribadi, 2 tukang, absen Sen–Sab, belanja dari Saldo tagihan lalu sisa dari Cash, upah mingguan) menemukan empat celah; semuanya ditutup tanpa mengubah model data.
- *Penanggung otomatis:* `applyPendingPayment` mengisi `deductionOwnerId` bila akun sumber punya tepat satu pemilik (`renovAccountOwners`). Dulu bayar upah dari Cash menghasilkan peringatan palsu "1 transaksi tak sinkron" (`tanpa-penanggung`) di detail proyek setiap minggu.
- *Konfirmasi titipan (v3352 saldo akun, v3353 + sisa pemilik):* `renovTitipanPayWarning(accountId,ownerId,amount)` (tx-renov.js) dipakai `Renov.submitItemPayment` dan `_saveTxInner` (bayar upah). Peringatan bila saldo akun titipan (`recalcAccBalance`) < nominal, atau bila sisa titipan PEMILIK (`DanaTitipanPortfolioAPI.build()` + `_ownerAlign().sisa`, sama dengan kartu Dana Titipan) < nominal. Tidak memblokir dan tidak pindah akun otomatis; pesan menyarankan kekurangan dibayar dari Cash. Pemilik tanpa pokok tercatat tidak dicek.
- *Item upah yatim:* `Renov.onLinkedTxDeleted` menghapus item proyek bila transaksi yang dihapus adalah pembayaran upah (`tukangPaymentEntryIds`/`tukangPayAlloc`). Dulu item sisa "belum dibayar" tertinggal sehingga total proyek menggandakan upah setelah dibayar ulang.
- *Laporan proyek:* Export CSV menambah seksi `=== SUMBER DANA ===` (akun, penanggung, Titipan/Pribadi, nominal) dan `=== ABSENSI TUKANG ===` (tanggal, pekerja, jam, upah, dibayar, sisa). Seksi baru tidak mengganggu impor CSV (hanya DAFTAR ITEM yang dibaca).
- Tes: `tests/s3352-tukang-penanggung-saldo-titipan-item-yatim.test.js` (4 tes). Suite penuh 11.857 tes hijau; gate SOT/architecture/persistence/window-expose/bundle-freshness lolos.
- **Belum dikerjakan:** total Laporan per Penanggung belum diverifikasi di browser; pemilik tanpa pokok tercatat tidak mendapat peringatan sisa.

## 4. Temuan audit (referensi)
- Pembayaran upah sudah lewat jalur existing sebelum patch ini: form transaksi biasa + `applyPendingPayment` + `FinanceTxSOT.patchMetaById`.
- Rollback atomik (`_txCreateSnapshot`, S629) mengembalikan data bila `applyPendingPayment` gagal setelah transaksi dibuat → tidak ada transaksi yatim.
- `deductionOwnerId` (tercatat di `link-registry.js`) = mekanisme pemilik penanggung biaya pada transaksi; `bagiHasil` proyek = porsi × laba, nominal tidak disimpan.
- Akun "Saldo tagihan" di backup multi-pemilik (SELF 7,86% / "renov" 92,14%): contoh nyata akun sumber dana multi-pemilik.
- Proyek "wallpanel": selisih 304.482 antara `biayaDanaProyek` di ledger (4.332.418) dan `pencairanFinal.biaya` (4.636.900) = sisa tagihan cicilan home in yang item-nya tanpa `txId` (dikonfirmasi pemilik data; bukan bug).
- `link-registry.js` hanya mendukung field tunggal; tautan tukang (lama maupun baru) tidak didaftarkan di sana. Koreksi atas pernyataan awal bahwa pendaftaran "wajib".
- Backup saat ini: `tukangWorkers` & `tukangAbsensi` kosong → tidak ada data lama yang bisa rusak, tetapi juga belum ada data nyata untuk uji e2e.

## 4a. Hasil audit kepemilikan jalur bayar upah (Tahap 3a)
- Bayar upah memakai **jalur simpan transaksi generik** (`txModal` → `transaksi-b.js`). Untuk akun dengan >1 pemilik (`resolveOwnerDefaultForAccount(...).owners.length>1`), simpan **ditolak** bila "Pemilik Sumber Potongan" kosong, dan bila terisi `deductionOwnerId` disimpan pada transaksi (jalur CREATE generik). Kedua pemeriksaan terjadi sebelum `FinanceTxSOT.create`. Jadi pengaruh kepemilikan kas ditangani mesin existing; modul tukang tidak menyentuhnya.
- **Biaya proyek = item Renovasi** (`item.payments`, tautan `renovItemLinkId`/`renovPaymentId`), bukan jumlah absensi. Pengeluaran upah biasa (tanpa tautan proyek) tidak masuk biaya proyek. Absensi dipakai ke item (biaya proyek) **atau** dibayar sebagai pengeluaran — tidak keduanya (guard `forItem`/`remaining` + `renovItemLinkId`) → tidak ada biaya ganda.
- Pembagian laba proyek tetap `bagiHasil.owners` × laba; tidak disentuh.
- Pada data Anda kategori upah otomatis jatuh ke **"Renov"** (satu-satunya yang cocok `/tukang|upah|gaji|renov/i`). Untuk akun berpemilik jamak, transaksi bernuansa Renovasi tanpa tautan proyek memunculkan temuan data-health `tanpa-proyek` (tx-renov.js). Karena itu petunjuk di §3 ditambahkan; perilaku alur tidak diubah.
- **Belum diverifikasi (butuh e2e/uji manual):** alur penuh bayar upah + panel "Catat juga ke Proyek Renovasi" (tx membawa `tukangPayAlloc` sekaligus `renovItemLinkId`) — cascade hapus `delTx` menangani kedua tautan menurut kode, tetapi belum dijalankan di browser.

## 5. Verifikasi yang sudah dijalankan
- Tes unit/regresi terkait modul dan pemilik (1335 tes, 167 berkas) lulus; `tests/s19-r8-r7-findings.test.js` 31 lulus (2 tes lama diperbarui karena mengunci kontrak "nominal harus sama persis").
- Gate: SOT, architecture, persistence, window-expose PASS; `verify-bundle-freshness` OK; build `--require-minify` OK.
- v3345: full suite per berkas `tests/*.test.js` hijau (≈11.8k tes, 0 gagal); `verify-release-ready.js` lolos dengan override standar lint/minify tidak tersedia di sandbox; `docs/index.html`, `docs/app_production.html`, `docs/sw.js` disinkron ke root.
- **Belum dijalankan:** e2e browser (`npm run test:e2e*`), uji manual di perangkat, `npm run test:full` penuh, ESLint seluruh repo (hanya file terubah; 0 error).

## 6. Backlog Tahap 3 (urut prioritas)
1. ~~Verifikasi kepemilikan pada form bayar upah~~ — **selesai di level kode & tes (§4a)**. Sisa: uji e2e/manual alur bayar upah + panel proyek pada akun multi-pemilik (mis. "Saldo tagihan") dan cek laba proyek tidak terpotong ganda saat pencairan.
2. ~~Pilih alokasi manual~~ — **selesai (§3, Tahap 3b)**; teruji unit + DOM tiruan, **belum diuji di browser/perangkat** (tata letak panel di modal transaksi sempit, perilaku input angka di mobile, interaksi dengan format/kalkulator `txAmt`).
3. ~~`projectId` opsional~~ — **selesai di level data/fungsi (§3, Tahap 3d)**. UI pemilih proyek **selesai (Tahap 3f)**. Sisa: kunci identitas `workerId+date+projectId` hanya setelah audit pembaca/penulis.
4. **Tarif**: default global + override per proyek (opsional) — belum dikerjakan; butuh UI pemilih proyek (butir 3) dan keputusan aturan prioritas tarif.
5. ~~Laporan rekonsiliasi per tukang/proyek/transaksi~~ — **selesai (§3, Tahap 3c)**. Sisa: tautan ke Dana Proyek Klien & pencairan laba.
6. ~~Idempotensi simpan pembayaran~~ — **selesai (§3, Tahap 3c)**.
7. ~~Backup/restore + self-test integritas~~ — **selesai di level kode & tes unit (§3, Tahap 3c)**. Sisa: jalankan `test:e2e:sesi-e` / `test:e2e:backup` di lingkungan dengan browser.
8. Pembayaran upah non-tunai (saat ini wajib metode tunai pada form transaksi) bila memang diperlukan.

## 7. Cara melanjutkan di sesi baru
1. Ekstrak `app-main` (v3336), timpa dengan isi patch ini (kumulatif v3340 + v3344 + v3345) (cukup unggah SEMUA file di ZIP; bundel `app-bundle-*.min.js`, HTML, `sw.js` sudah sinkron versi 3350).
2. Edit sumber di `modules/…`, jalankan `node scripts/build.js --require-minify` (otomatis menaikkan versi di HTML/sw/konstanta sumber; jangan edit `?v=` manual; **setiap build menaikkan versi**, jadi bangun satu kali per patch).
3. Verifikasi: `node scripts/verify-bundle-freshness.js`, gate `sot/architecture/persistence`, `node --test` pada tes terkait.
4. Berkas kunci: `modules/business/tukang-absensi.js`, `modules/finance/transaksi-b.js` (validasi + guard edit), `modules/finance/tx-list-cashflow.js` (cascade hapus), `modules/finance/finance-tx-sot.js` (`patchMetaById`), `tests/s19-r8-r7-findings.test.js`.

## 8. Batasan yang harus dijaga
Jangan: buat `WorkerOwnershipEngine`/tabel pemilik tukang, salin pemilik akun ke absensi, simpan nominal bayar di absensi, hitung ulang kepemilikan dengan rumus baru, atau mengizinkan satu absensi terhitung biaya proyek lewat item Renovasi **dan** pembayaran pengeluaran sekaligus.
