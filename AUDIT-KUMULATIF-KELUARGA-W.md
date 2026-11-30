# Audit Kumulatif Keluarga W — Domain Uang (Putaran 1–17) dan Putaran 18

**Basis:** `app-main (25).zip` · **Mode:** read-only, tidak ada source yang diubah · **Status:** audit Putaran 18 masih berjalan; dokumen ini akumulasi, bukan sertifikasi final.

Dokumen ini menggabungkan dua dokumen tanpa mengubah isinya (hanya tingkat heading digeser satu level agar muat di bawah judul bagian):

- **Bagian A** — `Audit_Domain_Uang__finance____Keluarga_W__10_.md`: putaran 1–17, temuan bernomor 1–107 (nomor 4 tidak terpakai, jadi 106 temuan).
- **Bagian B** — `AUDIT-PUTARAN-18-AKUMULASI.md` ditambah batch R7 (Logistics): kandidat `S18-*`, 29 buah.

Kedua bagian memakai penomoran sendiri-sendiri (angka biasa untuk A, `S18-<AREA>-<nn>` untuk B) sehingga tidak ada nomor yang bentrok. Bagian B sudah merujuk nomor Bagian A di tempat yang relevan (mis. temuan 105 dan 100). Saya tidak menyusun ulang atau menggabung temuan yang tampak mirip; kemiripan hanya ditandai di tabel di bawah.

## Status gabungan (28 Nov 2026)

| Bagian | Cakupan | Temuan | Reproduksi |
| --- | --- | --- | --- |
| A | `modules/finance` + sebagian `modules/asset`, `shop`, `home`, `business`, `shared` | 106 (nomor 1–107, tanpa 4) | sebagian diuji; sisanya dari pembacaan kode (lihat tiap temuan) |
| B | sisa Shop, Scan-OCR, Cross, Dashboard Hub, Database API, AI, Logistics, Backup | 29 kandidat `S18-*` | harness terisolasi h5–h19, bukan di browser |

**Progres Bagian B:** 57 dari 61 file terbaca penuh (≈93%). Belum: penutupan bacaan sebagian pada `dashboard-hub-registry.js`, `scan-ocr.js` (BillMultiScan), `backup-restore.js`. Full suite belum dijalankan ulang; tidak ada patch yang dibuat.

**Kandidat Bagian B per area:** Shop 01–09 · OCR 01–05 · DB 01–02 · AI 01–03 · LOG 01–04 · Backup 01–02 · Cross 01–02 · Dash 01–02.

## Kemiripan antar bagian (ditandai, belum digabung)

| Bagian B | Terkait di Bagian A | Catatan |
| --- | --- | --- |
| S18-SHOP-01 (`returnSale`) | "Pola kecil putaran 16–17", `ShopSotGovernance.returnSale` | sama-sama mengamati retur tanpa refund kas/piutang dan tidak dipanggil dari UI |
| S18-SHOP-03 (`receivePurchaseOrderBatch`) | 104, 105 (penerimaan PO) | area sama (penerimaan PO); jalur berbeda |
| S18-OCR-05 (`parseBankScreen`) | 67, 88 (parser angka) | keluarga parser nominal |
| S18-BACKUP-01 (`importCarData`) | 71, 75 (backup/impor CSV) | area sama; BACKUP-01 soal hasil `save()` yang diabaikan |
| S18-SHOP-06 (adjustment vs ledger) | 105 (`receiveGoods` tanpa metadata ledger) | sama-sama ledger inventori |
| S18-LOG-01 (profit briefing) | 100 (`Order` memakai HPP saat ini) | LOG-01 terkait field `profit`/`total` order; bukan duplikat |

Tabel ini berdasar judul dan area, bukan perbandingan kode baris per baris.

---

## Audit Domain Uang (finance) – Keluarga W (Bagian A, putaran 1–17)

Base: app-main\_\_25\_.zip · Domain: `modules/finance` (68 file, 27.283 baris) · Status: audit saja, belum ada kode diubah. Putaran 1: temuan 1–7 (nomor 4 tidak terpakai). Putaran 2: temuan 8–12 dan perluasan temuan 6. Putaran 3: temuan 13–15 (file yang belum disentuh). Putaran 4: temuan 16–24 (pembacaan penuh file yang sebelumnya hanya dipindai). Putaran 5: temuan 25–29 (sisa file Dana Titipan dibaca penuh). Putaran 6: temuan 30–33 (`titipan-expense-*` dan `titipan-sync.js`). Putaran 7: temuan 34–35 (`data-health-check.js` dan pemanggil Dana Titipan di luar `modules/finance`). Putaran 8: temuan 36–37 (sisa pemanggil). Putaran 9: temuan 38–48 (pembacaan penuh sisa `data-health-check.js`, ada di root proyek, bukan di `modules/finance`; pemindaian pola uang di `aset.js` dan `vehicle-core.js`). Putaran 10: temuan 49–55 (pembacaan penuh `aset-owners.js`, `aset-reports.js`, `aset-misc.js`), rekomendasi keputusan untuk temuan 48, dan bagian baru "Saran perbaikan terkumpul". Tidak ada kode diubah di putaran 10. Putaran 11: temuan 56–66 (sisa `modules/asset`: investasi, impor emas, presenter dan API aset). Tidak ada kode diubah di putaran 11. Putaran 12: temuan 67–68 (impor CSV Shop di `modules/business`) dan pembacaan sebagian modul uang di luar `modules/finance` dan `modules/asset` (gaji, mesin pemilik, hitungan Financial Freedom, sewa kios, Kasir). Keputusan temuan 57 diambil (opsi a). Tidak ada kode diubah di putaran 12. Putaran 13: temuan 69–70 dan perluasan temuan 68 (`modules/shop/cobek-io.js`, `modules/business/tukang-absensi.js`). Tidak ada kode diubah di putaran 13. Putaran 14: temuan 71–80 (`modules/shared/backup-restore.js` dibaca penuh; `modules-calc.js` baris 126–880 dan 960–1316; `self-reward-engine.js`; sebagian `modules-render.js`). Tidak ada kode diubah di putaran 14. Putaran 15: temuan 81–89 (pembacaan penuh sisa `modules-render.js`, `modules-render-b.js`, `modules-calc.js` baris 881–959, `feature-insights.js`, `data-archive.js`, `kalkulator-input.js`, `pajak-aset-ui-wrappers.js`, `custodian-registry.js`; dua kandidat putaran 14, `PajakInsight` dan `Pensiun.catatKontribusi`, dibuktikan menjadi temuan 84 dan 87). Tidak ada kode diubah di putaran 15. Putaran 16: temuan 90–98 (`modules/home/renovasi.js` dibaca penuh; sisa `sewakios.js`, `tukang-absensi.js`, `payroll-absensi.js`, `kasir.js`). Tidak ada kode diubah di putaran 16. Putaran 17: temuan 99–107 (`modules/shop`: `cobek-order.js`, `cobek-tx-cart.js`, `cobek-pricing.js`, `cobek-etalase.js`, `preorder.js`, engine laba/pembelian/persediaan dan fungsi penulis data di presenter bisnis). Tidak ada kode diubah di putaran 17.

### Baseline

- DELETE-FILES.txt diproses (`modules/shop/modals.js` terhapus).
- Tes terkait finance: 378 file, 2.684 tes, 2.684 lulus, 0 gagal.
- Full suite: timeout 120 dtk di sandbox (1 shard), 0 tes terhitung. Bukan bukti regresi.
- Putaran 17: tes proyek kelompok terkait (berkas yang cocok dengan `cobek|shop|preorder|kasir|renov|sewakios|absensi|payroll|tukang`): 93 berkas, 786 tes, 786 lulus, 0 gagal (`node --test`, sebelum ada kode diubah). Full suite dan gate statis belum dijalankan ulang di putaran 16–17.
- Gate statis PASS: bundle segar, window-expose, versi, inline-handler, listener-lifecycle.
- Tidak ada `catch` kosong dan tidak ada `toLocaleString` pada nilai yang mungkin null.

### Temuan

### 1. Catatan Anak mode edit crash (Tinggi)

- Lokasi: `transaksi.js:954-955`.
- `openCatatan(type, editId)` membaca `catatanSaveBtn` dan `catatanCancelEditBtn` tanpa guard.
- Kedua ID tidak ada di `catatanModal` (HTML maupun `modals.js`), jadi TypeError dan modal tidak terbuka saat tombol ✏️ ditekan.
- Tidak ada tes yang mencakupnya.
- Usulan: tambah guard dan elemen tombolnya, atau samakan dengan pola `cancelEditCatatanAnak()` yang sudah ber-guard.

### 2. Tiga elemen UI tidak ada di HTML, fitur mati diam-diam (Sedang)

- `dashEduFundMiniCard` (`edukasi-dana.js:107`): mini-card Dana Edukasi tidak pernah tampil.
- `dashZakatMiniCard` (`pajak-pbb-zakat.js:215`): mini-card Zakat tidak tampil, dan `renderDashZakatMini` sepertinya tidak dipanggil dari mana pun.
- `billBanner` (`tagihan-kalender.js:1587`): banner "N tagihan akan jatuh tempo" tidak pernah tampil karena `checkBills()` selalu return dini.
- Keputusan diperlukan: pulihkan elemen HTML atau hapus kode mati.

### 3. Akses elemen anak tanpa guard (Rendah)

- `edukasi-dana.js:118-124` dan `pajak-pbb-zakat.js:220-221`.
- Aman selama elemen induk ada. Akan ikut gagal jika induk dipulihkan tanpa anak-anaknya (terkait temuan 2).

### 5. Hapus akun memutus Dana Pensiun tanpa peringatan (Sedang)

- Lokasi: `akun.js:774-820`.
- `D.pensiun.accId` tidak ikut dimigrasi saat akun dihapus dan tidak ada di snapshot rollback.
- Dialog konfirmasi tidak menyebut pensiun.
- Dampak: kartu pensiun kembali ke "Belum diatur" (ada guard, tidak crash), tapi pengaturan hilang dari tampilan.
- Usulan: migrasi `D.pensiun.accId` ke akun tujuan dan masukkan ke snapshot rollback, atau minimal tambah peringatan di konfirmasi.

### 6. `amount` tidak divalidasi di jalur restore (Rendah)

- `_accCalcBalance` (`akun.js:61`) menjumlahkan `t.amount` langsung, dan `FinanceTxSOT.create` tidak memeriksa `amount`.
- Jalur input biasa dan AI Chat aman karena sudah memaksa angka.
- Restore JSON yang diedit manual atau data lama dengan `amount` string/NaN bisa meracuni saldo. Modul Dana Titipan sudah memakai `isFinite`.
- Usulan: sanitasi `amount` di `applyRestoredDataMigrations` atau `canonicalizeFinanceTx`.
- Putaran 2: pola `s+(t.amount||0)` / `+=t.amount` tanpa koersi ada di 17 lokasi: `akun.js` (7), `cash-projection.js` (4: baris 115, 289, 411, 412), `finance-intelligence.js` (2), `pajak-pbb-zakat.js` (2), `tx-list-cashflow.js` (2). `amount` string membuat penjumlahan jadi penggabungan teks, hasilnya NaN di kartu proyeksi dan laporan, bukan hanya saldo akun.
- Usulan tambahan: sanitasi satu kali di jalur restore (`backup-restore.js:919`) lebih murah daripada membungkus 17 lokasi.

### 7. Saldo berjalan tidak menandai transaksi masa depan (Rendah, catatan desain)

- `computeAccRunningBalances` menyertakan transaksi bertanggal masa depan, sedangkan `recalcAccBalance` tidak.
- Baris terbaru di tabel tema modern bisa berbeda dari kartu Saldo Akun jika ada transaksi terjadwal.
- Komentar di kode menyebut rumusnya "persis sama", padahal berbeda di titik ini.

### 8. `saveTransfer` tidak memvalidasi tanggal (Sedang)

- Lokasi: `tx-transfer.js`.
- `saveTx` memanggil `isTxDateImplausible` (`transaksi-b.js:51`), `saveTransfer` tidak.
- Tahun salah ketik (misal 2062) membuat kedua kaki transfer dianggap masa depan oleh `_accTxIsFuture` (`akun.js:52`). Transfer hilang dari kedua saldo tanpa pesan.
- Tanggal kosong lolos dan tersimpan sebagai `date:''` (di `createPiutangUtangAutoTx` ada fallback `todayStr()`, di transfer tidak).
- Usulan: tolak tanggal kosong atau tidak wajar, sama seperti `saveTx`.

### 9. Catatan transfer ter-escape ganda (Rendah)

- Lokasi: `tx-transfer.js` (simpan), `tx-list-cashflow.js:177` dan `:244` (render).
- Nama akun disimpan lewat `escapeHtml()`, lalu di-escape lagi saat render. Akun "BCA & Co" tampil sebagai `BCA &amp; Co`.
- Usulan: simpan teks mentah, escape hanya saat render. Data lama yang sudah ter-escape tidak perlu dimigrasi (kosmetik).

### 10. Edit dan hapus riwayat pembayaran tagihan tanpa guard dan validasi (Sedang)

- Lokasi: `tagihan-kalender.js:757` (`saveBillHistoryEdit`) dan `:882` (`deleteBillHistoryTx`).
- Tidak ada `_financeMutationBlockedByStaleState`. Hanya `saveBill` (baris 449) yang punya di file ini.
- Dampak data lebih ringan dari kelihatannya: `save()` (`features-helpers-global-security.js:787`) tetap memblokir penulisan saat tab basi. Memori berubah dan toast "berhasil" muncul, tetapi tidak tersimpan.
- Jumlah hanya dicek `>0`: tanpa batas 999 miliar, tanpa `Math.round`, tanpa `Number.isFinite`. Tanggal hanya dicek tidak kosong, bukan wajar-tidaknya.
- Usulan: tambah guard, `parseAmtStrict` + `Math.round`, dan `isTxDateImplausible`.

### 11. Mutator publik lain tanpa guard stale-state (Rendah)

- Fungsi: `markBillPaid`, `delBill`, `delBillArchive` (`tagihan-kalender.js`), `addTarget`, `delTarget` (`tx-target.js`), `deleteCatatanAnak` (`transaksi-b.js`), `recordServisLog` (`tx-servis.js`).
- Dampak sama dengan temuan 10 (toast sukses menyesatkan, penyimpanan tetap diblokir).
- Usulan: satu helper guard tipis di pintu masuk fungsi-fungsi ini.

### 12. `validateCicilanFields` tidak kuat terhadap input teks (Rendah)

- Lokasi: `cicilan.js:14-24`, dipanggil dari `transaksi-b.js:139`.
- Total cicilan dibaca dengan `parseFloat` langsung dari field teks. Fungsi ini tidak memanggil `evalAmtExpr`, jadi bergantung pada `onblur` field. Isi "6.000.000" tanpa blur terbaca 6.
- Tidak ada batas atas total (saveTx dan saveTransfer membatasi 999 miliar) dan tidak ada batas atas tenor.
- Usulan: pakai `parseAmtStrict` setelah `evalAmtExpr`, tambah batas atas.

### 13. WorthIt membaca Dana Darurat dari `dd.saved` mentah (Sedang)

- Lokasi: `worthit.js:133`.
- Target Dana Darurat yang tertaut akun (`dd.accountId`) menyimpan `saved` sebagai snapshot manual yang bisa basi. Bug yang sama sudah diperbaiki di `financial-risk-dashboard-api.js:114-128` (BUG-013), dan `modules-calc.js:408` serta `modules-render-b.js:670` sudah membaca lewat `recalcAccBalance`. WorthIt ketinggalan.
- Dampak: vonis "Worth It?" bisa menulis "dana darurat baru X%" padahal saldo akun sudah mencapai target, atau sebaliknya.
- Kasus tepi: `dd.saved` undefined membuat `ddPct` jadi NaN, lalu lolos ke cabang hijau dan menampilkan "Dana darurat sudah NaN% dari target".
- Usulan: pakai pola `dd.accountId ? recalcAccBalance(dd.accountId) : (dd.saved||0)`, dan jaga hasil non-finite.
- Terkait (di luar `modules/finance`): `modules-calc.js:822` memakai `t.saved/t.amount` mentah untuk insight "mendekati target", hanya relevan untuk target tertaut akun.

### 14. Rekomendasi kontribusi Pensiun tidak menyaring "Catatan saja" (Sedang)

- Lokasi: `modules-calc.js:487-492` (`Pensiun.avgSurplus`).
- `FI.monthlySurplus` (`modules-calc.js:96`) menyaring `t.hitungKas===false` ("Catatan saja"), `Pensiun.avgSurplus` tidak. Kedua fungsi memakai aturan jendela waktu dan `isAliranKlienSafe` yang sama, jadi selisihnya murni di guard ini.
- Dampak: transaksi yang sengaja tidak masuk saldo ikut menggeser rata-rata surplus, sehingga "Rekomendasi Kontribusi" dan sync kontribusi bulanan bisa meleset.
- Usulan: tambah `t.hitungKas===false` ke kondisi skip.

### 15. Persentase rekomendasi Pensiun tidak bisa 0% (Rendah)

- Lokasi: `modules-calc.js:521`.
- `Number(p.rekoPersen)||20` mengubah nilai 0 menjadi 20, jadi pengguna tidak bisa memilih 0%.
- Usulan: bedakan undefined/NaN dari 0.

### 16. `incomeVsExpense` tidak menyaring "Catatan saja" (Sedang)

- Lokasi: `finance-intelligence.js:96-101`.
- Loop hanya melewati `isAliranKlienSafe(t)`, tidak `t.hitungKas===false`. Semua kalkulasi kas lain menyaringnya (`akun.js:71`, `tx-list-cashflow.js:750`, `modules-render.js:1357`, `modules-calc.js:96`, `cash-projection.js:409`).
- Dampak: `cashflowSummary().currentMonth` (angka "bulan ini" di kartu Perkiraan Pemasukan/Pengeluaran), skor tabungan di `healthScore`, serta insight `deficit`/`good_savings` ikut menghitung transaksi yang sengaja tidak masuk saldo.
- Usulan: tambah `t.hitungKas===false` ke kondisi skip setelah `txCount++` (txCount tetap seperti sekarang).
- Cache `_ivxCache` sudah diinvalidasi dengan benar (save, changeMonth), bukan sumber masalah.

### 17. `Investment.portfolioSummary` membagi nilai tapi tidak biaya (Sedang, di luar `modules/finance`)

- Lokasi: `modules/asset/investasi.js` ~691-694.
- `totalValue` memakai `MultiOwnerEngine.selfOwnedValue` (nilai × porsi SELF), `totalCost` memakai `holdingCost(h)` penuh. Pada holding patungan, untung/rugi dan ROI salah.
- Diverifikasi dengan skrip: holding 50% (nilai 100 rb, biaya 80 rb) + emas 100 rb/100 rb menghasilkan totalCost 180 rb, gain -30 rb, ROI -16,7%. Seharusnya cost 140 rb, gain +10 rb, ROI +7,1%.
- Dampak: `InvestmentPlannerAPI` menulis "Portofolio sedang rugi" dan kartu Portofolio Investasi salah warna/angka.
- Usulan: skala `totalCost` dengan porsi SELF yang sama.

### 18. `Investment.assetAllocation` memakai penyebut tanpa skala (Rendah, di luar `modules/finance`)

- Lokasi: `investasi.js:727-738`.
- `totalValue` = nilai penuh, tetapi `byType` memakai `selfOwnedValue`. Pada skrip uji persentase 50% + 25% (tidak sampai 100%).
- Dampak: peringatan konsentrasi `>=70%` di Investment Planner bisa tidak muncul.
- Usulan: hitung penyebut dari nilai yang sudah diskalakan.

### 19. Filter cicilan `_overview` beda dari `computeDSR` (Rendah)

- Lokasi: `debt-optimizer-api.js:65-67` vs `piutang-utang.js:996` dan `:1173`.
- `_overview` memakai `sisaTenor != null`; `billCicilanAktif` dan `computeDSR` memakai `sisaTenor>0`. Komentar di kode menyebut filternya "sama persis".
- Dampak: cicilan dengan `sisaTenor` 0 atau negatif menambah "Cicilan/bln" di kartu Ringkasan Utang. Alur bayar normal mengarsipkan tagihan saat tenor 0 (`tagihan-kalender.js:1104`), jadi hanya relevan untuk data impor atau hasil edit.
- Usulan: pakai `Debt.billCicilanAktif()`.

### 20. Total ringkasan `showFilteredTx` (Rendah)

- Lokasi: `filter-laporan.js:503`.
- Rumus `t.type==='income'?t.amount:-t.amount` mengurangi `transfer_in`. Scope `account` tanpa `type` memang menyertakan transfer.
- Scope `dashboard`/`keuangan`/`laporan` tidak menyaring `isAliranKlienSafe`, sedangkan kartu asalnya (`modules-render.js:1355-1358`) menyaringnya, jadi total di modal bisa beda dari angka kartu.
- Belum dijalankan; berdasarkan pembacaan kode.
- Usulan: perlakukan `transfer_in` sebagai positif dan samakan guard dengan kartu.

### 21. Filter tersimpan tidak membuka panel (Rendah)

- Lokasi: `filter-laporan.js:229`.
- `hasActive` hanya memeriksa `tipe, classification, kat, sub, acc, method`. Filter `proyek`, `sumber`, `serviceCategory`, `serviceComponent` tetap diterapkan tetapi panel tidak dibuka otomatis; badge tetap menghitungnya.
- Usulan: tambahkan keempat kunci itu.

### 22. `escapeHtml` ganda di pesan toast Renovasi (Rendah, kosmetik)

- Lokasi: `tx-renov.js:199` dan `:233`.
- `toast()` memakai `textContent` (`format-tema.js`), jadi nama item/proyek berisi `&` tampil sebagai `&amp;`. Sejenis temuan 9.
- Usulan: hapus `escapeHtml` pada string toast.

### 23. Filter pemilik Dana Titipan tidak membuang ID basi (Rendah)

- Lokasi: `modules/shared/filter-prefs-store.js:43-66`, dipakai `dana-titipan-portfolio-render.js`.
- `loadOnce` hanya `map(String)`, tidak memeriksa pemilik yang masih ada. Dengan 5 pemilik atau kurang, tombol "Bersihkan" tidak muncul (`render.js:1188`), sehingga filter bisa macet di "Tidak ada pemilik yang cocok". Store yang sama dipakai Aset dan Investasi.
- Catatan desain: footer "Total Teralokasi" (`render.js:1464-1466`) dihitung dari semua pemilik, bukan yang terfilter. Perlu konfirmasi apakah disengaja.
- Usulan: buang ID yang tidak ada di `projection.owners` saat render.

### 24. Pola kecil di render Dana Titipan (Rendah)

- `dana-titipan-portfolio-render.js:539` dan `:545`: `a.id`/`h.id` dimasukkan ke atribut `value` tanpa `escapeHtml`. ID biasanya dibuat sistem, risiko hanya dari restore JSON yang diedit manual.
- `:1129` dan `:1135`: `x.id === hh.linkedAssetId` (strict), padahal bagian lain file memakai `sameId`. Jika tipe ID beda, penyelesaian jatuh diam-diam ke "titipan".

### 25. Pengembalian mode "keluar" terhitung dua kali di ringkasan pemilik (Sedang)

- Lokasi: `dana-titipan-aggregation-api.js` (`build()`, loop `usedMap` dan hitung `available`) dan `dana-titipan-commitment-return-api.js` (`recordReturnWithTransfer`, cabang `mode==='keluar'`).
- Mode "keluar" membuat transaksi `expense` dengan `titipanLinkId: ownerId` (plus `titipanReturnId`) dan juga satu baris `titipanReturns`. `build()` memasukkan transaksi itu ke `usedTotal` (semua `expense` ber-`titipanLinkId`), lalu `returnedTotal` menjumlahkan baris pengembalian yang sama. `available = principal - used - ... - returned` jadi mengurangi nominal yang sama dua kali. `titipanReturnId` tidak dipakai di mana pun selain saat tulis.
- Diverifikasi dengan skrip (`loadSource`, pokok 1.000.000, pengembalian mode keluar 300.000): `usedTotal` 300.000 padahal tidak ada pengeluaran, `available` 400.000 (seharusnya 700.000). Buku besar pemilik (`getOwnerLedger`) menampilkan satu baris "Pengeluaran Titipan" keluar 300.000 plus satu baris "Pengembalian" masuk 300.000 untuk satu kejadian.
- Jalur `recordReturn` (tanpa transaksi) mengurangi sekali saja, jadi hasilnya berbeda tergantung cara mencatat. Mode "rekening" aman (transaksinya `transfer_*`, bukan `expense`).
- Tes `s2917-catat-pengembalian-transfer.test.js` tidak memeriksa hasil `build()`, sehingga tidak menangkap ini.
- Usulan: lewati transaksi ber-`titipanReturnId` di loop `usedMap` dan `talanganMap` (dan di baris `transaction` ledger, karena baris `return` sudah mewakilinya). Jangan ubah `deductionOwnerId`, itu dipakai untuk pemotongan porsi rekening.

### 26. API Dana Titipan: validasi nominal dan tanggal longgar (Rendah)

- `saveCommitment`, `recordReturn`, dan `_addEntry` (dipakai `addDeposit`/`addOpeningBalance`) hanya menolak `!isFinite || < 0`. Nilai 0 lolos, input kosong (`Number('')` = 0) juga lolos.
- Tidak ada batas atas (999 miliar seperti `saveTx`) dan tidak ada `Math.round`. `recordReturnWithTransfer` sudah membulatkan dan mewajibkan `> 0`, jadi jalurnya tidak seragam.
- Tanggal (`committedDate`, `returnDate`, `date`) disimpan apa adanya, tanpa `isTxDateImplausible`; default `''`.
- `recordReturn` tidak membandingkan dengan sisa pokok. `outstandingPrincipal` di-clamp ke 0, jadi pengembalian berlebih tidak terlihat sebagai kelebihan.
- Catatan: ini level API. UI (`dana-titipan-portfolio-render-b.js`) bisa saja sudah menyaring sebelum memanggil; yang saya baca hanya API-nya.
- Usulan: samakan dengan `recordReturnWithTransfer` (`Math.round`, `> 0`, batas atas, tanggal wajar).

### 27. Pola pembanding ID tidak seragam di Dana Titipan (Rendah)

- Strict `===`: `allocatedExcluding` (`h.id === excludeHoldingId`, `a.id === excludeAssetId`), `getOwnerLedger` (`resolveTxOwnerAssignment(...) === ownerId`), dan `DanaTitipanPoolAPI.deleteEntry` (`e.id === id`).
- Kunci `Map` mentah di `build()` (`usedMap`, `returnedMap`, `commitMap`, `debtPinjamMap`, `bagiHasilMap`) tanpa `String()`, padahal `getOwnerLedger` memakai `String()`. Jika `ownerId` di satu sumber angka dan di sumber lain string, lookup meleset diam-diam (nilai 0, bukan error).
- Satu keluarga dengan temuan 24. Aman selama semua ID berasal dari `uid()` (string); risikonya di data impor/restore. Belum diuji dengan data tipe campur.
- Usulan: bungkus `String()` di titik baca, atau gunakan `sameId`.

### 28. `checkPendingOwnerReview` mengembalikan field yang tidak ada (Rendah)

- Lokasi: `titipan-reconcile.js`, `checkPendingOwnerReview`.
- Item hasil memakai `t.tanggal`, `t.jumlah`, `t.catatan`, padahal transaksi memakai `date`, `amount`, `note`. Ketiganya selalu `undefined`.
- Pemakai saat ini (`self-test-cases-b.js`) hanya membaca `ok`/jumlah, jadi belum terlihat. Akan tampak kosong begitu daftar ditampilkan.
- Usulan: ganti ke `t.date`, `t.amount`, `t.note`.

### 29. Fungsi repair Titipan: tanpa guard stale-state dan hasil `save()` tidak diperiksa (Rendah)

- Lokasi: `titipan-reconcile.js` (`repairOrphans`, `repairMissing`, `repairPinjamUtangLinkage`; juga `repairOwnerIdConsistency`, `repairDebtNameStaleness`, `repairTransactionOwnerRefs`).
- Tidak ada `_financeMutationBlockedByStaleState` di keenamnya (sejenis temuan 10 dan 11).
- `repairOrphans` mengganti `D.debts` lewat writer, yang tidak menyimpan, dan tidak punya snapshot/rollback. Penyimpanan bergantung pada pemanggil: `self-test.js` memanggil `save()` di akhir dan mengabaikan hasilnya.
- `repairPinjamUtangLinkage` memanggil `save()` tetapi mengabaikan hasilnya, lalu `data-health-check.js:934` menampilkan toast "N utang disamakan" walau penyimpanan gagal.
- Tiga repair lain (`OwnerIdConsistency`, `DebtNameStaleness`, `TransactionOwnerRefs`) sudah punya snapshot dan rollback, jadi hanya kekurangan guard stale.
- `_actualLinkedDebts`, `_actualLinkedInvestmentDebts`, dan `_expectedFromAssets` membaca properti entri tanpa guard null (`d.linkedAssetId`, `a.nilai`). Tidak terjadi pada data normal.
- Usulan: guard di pintu masuk, periksa `save() === false`, dan tambah `d &&` / `a &&`.

### 30. Form Pengeluaran Dana Titipan salah baca nominal berkoma (Sedang)

- Lokasi: `titipan-expense-ui.js`, `_readAmount` (dipakai `save()`, pratinjau, dan sinkron nominal per pemilik).
- Fungsi ini membuang semua karakter selain digit, `.`, dan `-`, lalu `parseFloat`. `evalAmtExpr` yang dipanggil sebelumnya hanya bekerja jika ada operator atau titik, sehingga koma tidak tersentuh.
- Diuji dengan regex yang sama: `1500,50` menjadi 150050 (salah 100x), `1,5` menjadi 15, `12abc34` menjadi 1234. Nilai itu lolos `TitipanExpenseFlow.validate` dan tersimpan sebagai pengeluaran.
- `parseAmtStrict` (S2821, `kalkulator-input.js`) dibuat persis untuk kasus ini dan menolak input seperti itu, tetapi form ini tidak memakainya.
- Kosmetik: sebelum `evalAmtExpr` jalan, pratinjau membaca `1.500.000` sebagai 1,5.
- Usulan: `_readAmount` memakai `parseAmtStrict(amtEl.value)` dan hasil NaN ditolak dengan pesan.

### 31. `TitipanExpenseFlow.validate`: nominal 0 dan tanggal tidak wajar lolos (Rendah)

- Lokasi: `titipan-expense-flow.js`, `validate`.
- Nominal hanya dicek `> 0` sebelum pembulatan. Diuji lewat `submit`: nominal 0,4 menghasilkan transaksi `amount: 0`, `ok: true`.
- Tanggal hanya dicek tidak kosong. Diuji: `2062-01-01` tersimpan. Transaksi itu dianggap masa depan oleh perhitungan saldo (sama seperti temuan 8). Tidak ada `isTxDateImplausible`.
- Usulan: cek `Math.round(nominal) > 0` dan pakai `isTxDateImplausible`.

### 32. Penandaan "Pinjam (Utang)" dilakukan setelah transaksi tersimpan (Rendah)

- Lokasi: `titipan-expense-ui.js`, blok `pinjamUtang` di `save()` (baris setelah `TitipanExpenseFlow.submit`).
- `submit` sudah selesai (atomic + `save()`), baru kemudian `titipanPinjamUtang = true` diset dan `applyTxTitipanLinkageOnSave` membuat utang. Langkah ini di luar blok atomic dan tidak punya rollback atau pemeriksaan hasil.
- Dampak kecil karena `save()` bersifat debounce dan akan ikut tersimpan pada flush berikutnya. Namun jika proses berhenti di antara keduanya, pengeluaran tersimpan sebagai biasa tanpa utang, dan `checkPinjamUtangLinkage` tidak bisa mendeteksinya karena tandanya tidak ada.
- `D.transactions.find((t) => t.id === txId)` memakai `===` (satu keluarga dengan temuan 27).
- Usulan: kirim `pinjamUtang` sebagai bagian `input` ke `submit` agar masuk blok atomic.
- Belum diuji; berdasarkan pembacaan kode.

### 33. `TitipanSync.reconcileAccounts` tidak menjaga saldo NaN atau negatif (Rendah)

- Lokasi: `titipan-sync.js`, `reconcileAccounts`.
- `Math.round(balance * porsi / 100)` langsung menjadi `nilai` utang. Saldo non-finite (misalnya dari `amount` string, temuan 6) membuat `nilai` NaN dan `lunas` false. Saldo negatif membuat `nilai` negatif dengan `lunas: true`.
- Usulan: jaga `Number.isFinite`, dan `Math.max(0, ...)` jika utang negatif memang tidak diinginkan.
- Belum diuji; berdasarkan pembacaan kode.

### 34. Gerbang health-check S2916 membaca field yang tidak pernah diisi (Sedang)

- Lokasi: `data-health-check.js:884-885` (pemakai) dan `dana-titipan-aggregation-api.js` `build()` (seharusnya produsen).
- Pemeriksaan "Dana titipan akun belum sinkron dengan Buku Utang" memakai `o.akunTitipanLive`, `o.akunTitipanTotal`, dan `o.akunTitipanDebtTotal` dari hasil `build()`. Tidak ada kode di mana pun yang mengisi ketiganya. Pencarian di seluruh repo (modul, bundle, backup, tes, dokumen) hanya menemukan pemakainya: `data-health-check.js` dan dua skrip e2e (`e2e/s2916-invarian-lintas-fitur.js`, `e2e/s2917-catat-pengembalian-browser.js`).
- Akibatnya `o.akunTitipanLive` selalu undefined, jadi peringatan itu tidak pernah muncul. Skrip e2e memfilter dengan `o.akunTitipanTotal > 0`, jadi hasilnya kosong atau bergantung pada data.
- Komentar di pesan health-check menyebut "Kartu Dana Titipan memakai saldo rekening (angka terbaru)". `build()` di ZIP ini tidak menghitung itu: pemilik yang hanya muncul lewat `owners` rekening dibuat dengan nilai 0 (`aggregation-api`, blok `D.accounts.forEach`).
- Belum bisa dipastikan apakah bagian S2916 di `build()` tidak ikut ZIP ini atau dihapus tanpa menyentuh pemakainya. Perlu konfirmasi dari Anda.
- Usulan: jika patch S2916 memang ada di versi Anda, bandingkan `dana-titipan-aggregation-api.js` dengan versi tersebut. Jika dihapus sengaja, hapus blok di `data-health-check.js` dan dua e2e itu.

### 35. Chat `add_titipan` membuat pemilik sebelum komitmen divalidasi (Rendah)

- Lokasi: `chat-action-handlers.js` (`add_titipan`) dan `owner-registry.js` (`findOrCreate`).
- `OwnerRegistry.findOrCreate(name)` langsung menambah entri registry dan menyimpannya. Setelah itu `saveCommitment` bisa melempar error (misalnya "Nominal melebihi dana yang tersedia") atau mengembalikan `ok:false`. Pemilik baru tetap tersimpan tanpa komitmen.
- `listExistingOwners` memasukkan seluruh isi `OwnerRegistry.listAll()`, jadi pemilik itu muncul sebagai pilihan di form Dana Titipan.
- Handler sudah memeriksa `rec.ok === false` dengan benar. Masalahnya hanya urutan.
- Belum diuji; berdasarkan pembacaan kode.
- Usulan: validasi nominal dan batas pool dulu, atau hapus entri registry yang baru dibuat jika `saveCommitment` gagal.

### 36. `Aset.delete` menghapus aset dan utang tertaut tanpa guard dan rollback (Rendah, di luar `modules/finance`)

- Lokasi: `modules/asset/aset.js:655-675`.
- Menghapus utang tertaut (`removeByPredicate` pada `D.debts`) dan aset, lalu `save()` tanpa memeriksa hasilnya. Tidak ada `_financeMutationBlockedByStaleState` dan tidak ada snapshot untuk dikembalikan jika penyimpanan gagal. Sejenis temuan 10 dan 11.
- Dampak: pada tab basi atau penyimpanan gagal, memori sudah berubah (aset dan utang hilang di layar) tetapi data tersimpan tidak berubah, dan tidak ada pesan.
- Usulan: guard di awal, snapshot `D.assets` dan `D.debts`, dan kembalikan jika `save()` mengembalikan `false`.
- Belum diuji; berdasarkan pembacaan kode.

### 37. Pemanggil `build()` dan `checkAll()` tanpa pengaman (Rendah, di luar `modules/finance`)

- `modules/cross/life-dashboard-summary-api.js:103-104` memanggil `TitipanReconcile.checkAll()` tanpa `try/catch`. `checkAll` menjalankan dua belas pemeriksaan dan memanggil `build()` empat kali. Jika salah satu melempar error (misalnya entri `null` di `D.debts`, lihat temuan 29), ringkasan dasbor ikut gagal. Fungsi-fungsi lain di sekitarnya tidak punya pola `try/catch` yang sama.
- `modules/vehicle/vehicle-core.js:110-111` (`resolveVehicleAssetTitipan`) memanggil `build()` penuh untuk setiap kartu kendaraan yang tertaut aset. `build()` memindai seluruh transaksi per pemilik. Pada banyak kendaraan dan transaksi, biaya render naik berlipat.
- Keduanya belum diukur atau diuji; berdasarkan pembacaan kode.
- Usulan: bungkus `checkAll()` dengan `try/catch` (hasil gagal dianggap `ok:true` dengan peringatan terpisah), dan hitung `build()` sekali per render lalu teruskan ke fungsi kartu.

### 38. `runDataHealthCheck` crash pada data rusak, padahal itulah gunanya (Rendah)

- Lokasi: `data-health-check.js:31-60` (loop `D.transactions`), `:~150` (`D.bills`), `:~200` (`D.bbmLogs`, `D.servisLogs`, `D.products`, `D.vehicles`).
- Loop awal memakai `D.transactions.forEach(t=>{ ...t.id... })` tanpa guard entri `null` dan tanpa `||[]`, sedangkan cek yang lebih baru di file yang sama memakai `t&&` dan `||[]`. Diuji lewat `loadSource`: entri `null` di `D.transactions` melempar `Cannot read properties of null (reading 'id')`; `D.bills` atau `D.bbmLogs` hilang melempar `Cannot read properties of undefined (reading 'forEach')`. Tidak ada hasil, modal tidak terbuka.
- Dampak: alat diagnosis mati tepat saat data rusak (misalnya sisa restore, lihat temuan 6).
- Usulan: `(D.x||[]).forEach(t=>{ if(!t)return; ... })` pada loop awal; bungkus tiap blok dengan `try/catch` yang menambah satu isu "pemeriksaan X gagal".

### 39. Cek "tanggal jauh di masa depan" hanya jalan jika `id` transaksi berupa timestamp ms (Rendah)

- Lokasi: `data-health-check.js`, blok `_yr+5` (`const ms=Number(t.id); if(!(ms>1e12&&ms<4e12))return;`).
- Diuji: transaksi tahun 2062 dengan `id:1700000000002` terdeteksi; dengan `id:'t-xyz'` tidak terdeteksi (nol isu). `uid()` menghasilkan `Date.now()`, jadi jalur normal aman. Transaksi hasil import/restore/sistem lain dengan ID non-timestamp lolos.
- Kaitan: ini satu-satunya jaring pengaman untuk temuan 8 (transfer bertanggal 2062 hilang dari saldo). Untuk transfer, `type` bukan `expense`/`income` tetapi cek ini tidak membedakan tipe, jadi kedua kaki terdeteksi (pada ID timestamp). Temuan 8 tetap berlaku: pencegahan di `saveTransfer` belum ada.
- Usulan: tandai berdasarkan tahun saja (`> _yr+5`), dan hanya tawarkan tombol "koreksi" bila ID berupa timestamp.

### 40. `fixFutureTxDate` dan pesannya memakai tanggal UTC, bukan lokal (Rendah)

- Lokasi: `data-health-check.js`, `DataHealth.fixFutureTxDate` dan teks isu "padahal dibuat ...".
- `new Date(Number(t.id)).toISOString().slice(0,10)` adalah tanggal UTC. Diuji dengan `TZ=Asia/Jakarta`: transaksi dibuat 2026-11-28 02:00 WIB menghasilkan `2026-11-27` (UTC) padahal tanggal lokal `2026-11-28`. Untuk pencatatan antara 00:00 dan 07:00 WIB, tanggal hasil koreksi mundur satu hari, dan bisa melompati batas bulan atau periode laporan.
- Usulan: pakai format tanggal lokal yang dipakai aplikasi (pola `todayStr`/setara) untuk pesan dan untuk nilai koreksi.

### 41. Cek jumlah transaksi tidak menangkap `Infinity` dan string (Rendah)

- Lokasi: `data-health-check.js:40` (`!t.amount || isNaN(t.amount) || t.amount<=0`).
- Diuji: `amount: Infinity` dan `amount: '5000'` sama-sama menghasilkan nol isu. Keduanya merusak penjumlahan (lihat temuan 6: sanitasi restore). `_collectFractionalAmounts` juga hanya memeriksa `typeof === 'number'`, jadi string tidak ikut dilaporkan.
- Usulan: `typeof t.amount!=='number' || !isFinite(t.amount) || t.amount<=0` (string dilaporkan sebagai "jumlah bukan angka").

### 42. Satu `throw` di blok perbaikan S2818/S2819 melewatkan empat cek sekaligus (Rendah)

- Lokasi: `data-health-check.js`, blok `try{ ... }catch(_e){ console.warn('[DataHealth] cek perbaikan S2818/S2819 dilewati:') }`.
- Urutan di dalam satu `try`: `checkPinjamUtangLinkage`, `reconcileItemAccounts(true)`, transaksi masa depan, log kendaraan belum tertaut, nominal pecahan. Jika yang pertama melempar (misalnya entri `null` di `D.debts`, lihat temuan 29), keempat cek lainnya ikut dilewati dan pengguna hanya melihat `console.warn`, tidak ada isu di modal.
- Berdasarkan pembacaan kode, belum diuji.
- Usulan: satu `try/catch` per cek, dan tambahkan isu "pemeriksaan X dilewati karena error".

### 43. Pengingat zakat penghasilan di dasbor kendaraan menghitung income tanpa saringan aliran klien (Sedang, di luar `modules/finance`)

- Lokasi: `modules/vehicle/vehicle-core.js:755` (pengingat "Zakat penghasilan bulan ini sudah WAJIB").
- Jumlah income bulan berjalan dihitung `filter(type==='income' && bulan sama).reduce((s,t)=>s+t.amount,0)`. Modul Zakat sendiri (`pajak-pbb-zakat.js:110` dan `:383`) menyaring `!isAliranKlienSafe(t)` dan menambah pencairan klien secara terpisah. Akibatnya dana klien/titipan/investor yang masuk akun non-SELF ikut dihitung dan bisa memicu pengingat "WAJIB" palsu. `t.amount` juga dipakai mentah (temuan 6) dan `hitungKas===false` tidak disaring (keluarga temuan 14/16; `pajak-pbb-zakat.js:110` juga belum menyaring).
- Zakat maal di baris `:759-760` juga memakai rumus utang sendiri (`pz.utangJT + totalDebtValue() + totalCicilanOutstanding()`), sedangkan `pajak-pbb-zakat.js:148` memakai `FI.totalDebt()` bila tersedia. Pengingat dan layar Zakat bisa memberi angka berbeda.
- Berdasarkan pembacaan kode, belum diuji dengan skrip.
- Usulan: pakai fungsi income yang sama dengan modul Zakat (satu sumber), bukan hitungan lokal. Di luar `modules/finance`, butuh persetujuan.

### 44. `Aset.investmentPerformance` dan `renderDashboard` memakai nilai penuh untuk aset patungan dan aset yang sudah tertaut Holding (Sedang, di luar `modules/finance`)

- Lokasi: `modules/asset/aset.js` `investmentPerformance()` (~1203) dan `renderDashboard()` (~1073).
- `totalValue()` sudah memakai `MultiOwnerEngine.selfOwnedValue` dan mengecualikan aset `_migratedToInvestmentId` dan `investmentId` (komentar S422d, s476a, B8). Dua fungsi tetangganya hanya menyaring `isAssetOwnershipSelf` lalu memakai `a.nilai` dan `modalInvestasi` mentah.
- Diuji lewat `loadSource` (aset.js + modul pendukung): aset patungan 60/40, nilai 1.000.000, modal 800.000. `totalValue()` = 600.000, tetapi `investmentPerformance()` memberi `totalNilai` 1.000.000, `totalModal` 800.000, `gain` 200.000 (porsi sendiri seharusnya 120.000). Dengan satu aset tambahan yang `investmentId`-nya terisi (nilai 500.000): `totalNilai` 1.500.000, `totalModal` 1.200.000, `gain` 300.000, padahal aset itu dikecualikan dari `totalValue()` dan sudah dihitung di sisi Investasi. ROI persen tidak berubah untuk aset patungan (rasio sama), tetapi nominal untung/rugi, total nilai, dan bobot `best/worst` salah.
- `renderDashboard` memakai pola `a.nilai||0` yang sama (Total Aset, Nilai Buku, per kategori); itu berdasarkan pembacaan kode, tidak diuji.
- Dampak ke domain finance: `investmentPerformance()` dipakai ulang oleh `modules/finance/investment-planner-api.js` (`portfolioOverview`, `assetAllocation`, `investmentRecommendation`).
- Keluarga dengan temuan 17 dan 18 (`modules/asset`).
- Usulan: pakai `selfOwnedValue` untuk nilai dan modal, dan saring `!a._migratedToInvestmentId && !a.investmentId`, sama dengan `totalValue()`.

### 45. `Aset._saveInner`: akun baru ditambah sebelum validasi edit dan tanpa rollback (Rendah, di luar `modules/finance`)

- Lokasi: `modules/asset/aset.js:540-545` (push akun `__new__` ke `D.accounts`), `:610-612` (`if(!a){toast;return;}` pada mode edit), `:641` (`save()` tidak diperiksa).
- Jika pilihan akun `__new__` dan aset yang sedang diedit sudah tidak ditemukan, akun baru sudah masuk `D.accounts` lalu fungsi keluar: akun yatim dengan saldo sebesar nilai aset. `akun.js` memakai `_accountPersistOrRollback(_snap)`, jalur ini tidak.
- Berdasarkan pembacaan kode, belum diuji. Keluarga dengan temuan 36 (`Aset.delete` tanpa rollback).
- Usulan: pindahkan pembuatan akun setelah aset tervalidasi, dan pakai pola snapshot/rollback yang sama dengan `akun.js`.

### 46. Impor Excel Buku Aset tidak memakai batas validasi yang sama dengan form (Sedang, di luar `modules/finance`)

- Lokasi: `modules/asset/aset.js` `importXLSX` (~1310-1369), filter `valid` di ~1335.
- Form (`_saveInner`) menolak nilai `<= 0`, bukan angka, dan `> 999.000.000.000`. Impor hanya menyaring `!isNaN(Number(nilai))`, lalu memakai `Number(...)` langsung. `modalInvestasi`, `hargaBeli`, `jumlahUnit` tidak divalidasi sama sekali; `tanggal` diambil sebagai teks apa adanya.
- Diuji lewat `loadSource` dengan `XLSX` palsu (6 baris): nilai `-500`, `0`, dan `1e15` tersimpan; `Modal Investasi` `'abc'` tersimpan sebagai `NaN`; tanggal `'45000'` (nomor seri tanggal Excel) tersimpan sebagai teks; nilai `'Infinity'` tersimpan sebagai `Infinity`. `Aset.totalValue()` setelahnya 999.999.999.999.700 (nilai `1e15` ikut dijumlah, nilai negatif mengurangi, `Infinity` tidak masuk jumlah). `NaN` di `modalInvestasi` merusak `renderDashboard` (`totalBuku`) dan `investmentPerformance`. Jalur ini juga tidak membuat akun, tidak menyentuh `TitipanSync`, dan tidak memakai `withSaveGuard`.
- Usulan: ekstrak validasi nilai/modal/tanggal dari `_saveInner` ke satu fungsi dan pakai di impor; baris tidak valid dihitung sebagai "dilewati" dan ditampilkan alasannya.

### 47. `bayarPajakKendaraan` memotong akun pertama dan tidak menyinkronkan Tagihan tertaut (Sedang, di luar `modules/finance`)

- Lokasi: `modules/vehicle/vehicle-core.js:824-839` (`bayarPajakKendaraan`), dibandingkan dengan `:785-807` (`ikatVehTaxTagihan`) dan `:898-917` (`ikatSimTagihan`).
- Transaksi pengeluaran dibuat dengan `accountId: D.accounts[0]?.id || ''`. Pengguna tidak memilih akun; saldo akun pertama berkurang walaupun uang keluar dari akun lain. Pola `D.accounts[0]` yang sama dipakai saat membuat Tagihan di `ikatVehTaxTagihan`, `ikatSimTagihan`, dan `ikatSptTagihan` (`:669`).
- Fungsi ini memajukan `v[cfg.tglKey]` tetapi tidak menyentuh Tagihan `taxLink.key === 'vehtax:<id>:<jenis>'` yang dibuat `ikatVehTaxTagihan`. Tidak ada kode lain yang menyinkronkannya (`vehtax:` hanya muncul di `vehicle-core.js:796` dan `modules-render-b.js:789`, keduanya hanya mencari tagihan). Akibatnya Tagihan lama tetap menunggak dengan `nextDue` lama; jika pengguna juga menekan "bayar" di menu Tagihan, pengeluaran tercatat dua kali.
- Berdasarkan pembacaan kode, belum diuji (butuh banyak modul). `parsePzNum('abc')` memberi 0 dan `'-5'` memberi -5, sehingga cek `biaya<=0` menolak keduanya (diuji); kekhawatiran nominal `NaN` tidak terbukti di jalur ini.
- Usulan: minta pilihan akun (default ke akun yang dipakai bayar terakhir), dan setelah membayar, perbarui atau arsipkan Tagihan `taxLink` yang sesuai lewat `BillDebtPiutangCanonicalWriter`.

### 48. Melepas tautan aset otomatis dari kendaraan membuat aset kedua bernilai 0 (Rendah, di luar `modules/finance`, perlu keputusan)

- Lokasi: `modules/vehicle/vehicle-core.js:429-456` (`saveVehicle` mode edit: `delete current.assetId` saat dropdown "Tidak terhubung") lalu `_autoCreateVehicleAsset` (`:370-387`).
- Cabang 2 dokumentasi fungsi: "assetId kosong dan ownership SELF: otomatis buat 1 entry Buku Aset baru". Jika pengguna memilih "— Tidak terhubung —" pada kendaraan yang asetnya dibuat otomatis, tautan dihapus lalu langsung dibuat aset baru bernilai 0 dan ditautkan lagi. Aset lama tetap ada tanpa tautan. Hasil: tautan tidak bisa dilepas, dan Buku Aset punya dua entri kendaraan yang sama.
- Nilai aset otomatis juga tidak divalidasi: `calcPreviewValue('-5')` memberi -5 dan `nilai||0` mempertahankannya; form Buku Aset menolak nilai `<= 0`.
- Berdasarkan pembacaan kode, belum diuji. Dokumentasi tidak menyebut kasus "pengguna sengaja melepas tautan", jadi ini ditaruh di "Belum diputuskan" (aturan 5).
- Bukti desain (putaran 10): dua aturan produk bertabrakan dan tidak ada yang menetapkan prioritas.
  - S506 §2B: komentar `vehicleAssetLinkOptionsHtml` (`vehicle-core.js:~158`) menyebut opsi "— Tidak terhubung —" ada "biar user bisa lepas link secara eksplisit".
  - Opsi A: komentar `saveVehicle` (`vehicle-core.js:~456`) dan `data-health-check.js:554-566` menyatakan kendaraan SELF tanpa tautan harus dapat aset otomatis (jalur backfill kendaraan lama), dan health-check memberi peringatan untuk kendaraan SELF tanpa aset.
  - `tests/vehicle-asset-auto-create-opsiA.test.js` hanya menguji kendaraan baru, kendaraan non-SELF, dan `assetId` yang sudah terisi. Tidak ada tes untuk "edit lalu pilih Tidak terhubung".
- Efek samping: aset lama tetap membawa `autoCreatedFromVehicleId === v.id`, tetapi sinkron nama dan kepemilikan hanya mengikuti aset yang ditunjuk `v.assetId` (yang baru). Jika kendaraan kemudian diubah ke non-SELF, aset lama tetap SELF dan tetap ikut Total Aset.
- Rekomendasi keputusan (putaran 10), menunggu pemilik:
  - **Opsi 1 (disarankan): hormati Opsi A, jangan buat duplikat.** Di `_autoCreateVehicleAsset` cabang 2, sebelum membuat aset baru, cari `D.assets.find(a => a.autoCreatedFromVehicleId === v.id)` dan tautkan ulang bila ada. Pengguna tetap bisa memilih aset kendaraan lain dari dropdown. Memilih "Tidak terhubung" pada kendaraan SELF yang punya aset otomatis berarti tautan dipulihkan, dengan toast singkat yang menjelaskannya. Alasan: konsisten dengan health-check, tanpa field baru, dan menutup duplikasi.
  - Opsi 2: opt-out eksplisit. Field baru (mis. `v.assetOptOut`) diisi saat pengguna melepas tautan; `_autoCreateVehicleAsset` dan health-check melewati kendaraan itu; aset lama dilepas dari siklus sinkron dengan menghapus `autoCreatedFromVehicleId`. Lebih fleksibel, tetapi menambah skema dan tiga titik perubahan.
  - Opsi 3: biarkan apa adanya dan hanya tambah health-check baca-saja untuk duplikat. Tidak disarankan karena duplikat tetap terbentuk.
- Saran tambahan apa pun opsinya: validasi nilai awal aset otomatis (`> 0` bila diisi, maksimum 999 miliar, sama dengan form Buku Aset), dan tambah health-check baca-saja yang mendeteksi dua aset dengan `autoCreatedFromVehicleId` sama (untuk data yang sudah terlanjur duplikat).

### 49. Panel Rebalance Porsi: tanda `+` ganda merusak HTML, mode "Manual" tidak bisa dipakai (Sedang, di luar `modules/finance`)

- Lokasi: `modules/asset/aset-owners.js:581-582` (`_renderRebalancePanel`). Baris 581 berakhir `'</div>'+` dan baris 582 diawali `+manualSelect`, sehingga ekspresinya menjadi `'...' + (+manualSelect) + '...'` (unary plus pada string).
- Diuji lewat `loadSource` (`aset-owners.js`, DOM palsu): pada mode Proporsional dan Terbesar HTML memuat teks `0` di antara kontrol segmented dan pratinjau (`+''` bernilai 0). Pada mode Manual HTML memuat `NaN` dan dropdown "Pilih pemilik…" tidak pernah dirender. Akibatnya `manualIndex` tidak bisa diisi, tombol "Terapkan Penyesuaian" tetap nonaktif, dan metode Manual tidak bisa dipakai.
- Tes yang ada (`sesi-d2-asset-owners-bagi-rata-hardening.test.js`) hanya memeriksa panel kosong atau terisi, tidak memeriksa isi mode Manual.
- Saran perbaikan: hapus satu tanda `+` (yang di awal baris 582), sehingga `manualSelect` tersambung sebagai string biasa. Tambah tes: mode `manual` memuat `<select` dan tidak memuat `NaN`; mode lain tidak memuat `</div>0<`. Pertimbangkan gate statis sederhana untuk pola `'...'+` diikuti baris yang diawali `+identifier`.

### 50. Nominal pemilik di modal Porsi Kepemilikan salah membaca format Indonesia dan tanpa batas atas (Sedang, di luar `modules/finance`)

- Lokasi: `modules/asset/aset-owners.js:481` (`onOwnerNominalInput`) dan `:635` (`_resyncOwnersFromDOM`, dipanggil dari `saveOwners:653`); nilai tersirat di `:487-489`; nilai ditulis ke aset di `:700-702`.
- Kedua tempat memakai `replace(/[^0-9.-]/g,'')` lalu `parseFloat`: koma dibuang dan titik dianggap desimal. Diuji: pada aset bernilai 1.000.000, nominal `500.000` menjadi porsi 0,05% (seharusnya 50%) dan `500,5` menjadi 0,5005%. Jika Estimasi Nilai kosong, nominal `1.500.000` pada porsi 50% menghasilkan nilai tersirat 3 (seharusnya 3.000.000), dan nominal `1000000000000` pada porsi 0,0001% menghasilkan 1e18. Form Aset menolak nilai di atas 999.000.000.000, jalur ini tidak.
- `saveOwners` menulis `a.nilai = _ownersDraftNilai` (`:700-702`), lalu menyetel saldo akun tertaut dan menyinkronkan utang titipan dari nilai itu (`:703-713`). Nilai salah ikut mengalir ke akun dan Buku Utang. Keluarga temuan 30.
- Saran perbaikan: pakai `parseAmtStrict` (`modules/shared/kalkulator-input.js:92`) di kedua tempat. Diuji: `500.000` menjadi 500000, `1.500.000` menjadi 1500000, `500,5` menjadi 500,5, dan `12abc34` ditolak (NaN). Input NaN ditolak dengan toast dan draft tidak berubah. Tolak nilai tersirat `<= 0` atau `> 999.000.000.000` sebelum mengisi `_ownersDraftNilai`. Tes: `500.000` pada nilai 1.000.000 menghasilkan porsi 50.

### 51. Laporan Aset, Insight Aset, dan Penyusutan memakai nilai penuh dan populasi aset yang tidak sama (Sedang, di luar `modules/finance`)

- Lokasi: `aset-reports.js:390-406` (`LaporanAset.nilaiAset`), `:451` (`build().daftarAset.nilai`), `:409-420` (`LaporanAset.penyusutan`), `:157-212` (`Penyusutan.renderList`, `list = D.assets` mentah), `:423-439` (`ringkasanKekayaan`); `aset-misc.js:309-318` dan `:360-367` (`AssetInsight.compute/render`), `:784-795` (`predictAssetValue`).
- Komentar S706 di `nilaiAset` menyatakan pola filternya "SAMA PERSIS Aset.totalValue()", tetapi `totalValue()` memakai `selfOwnedValue` (porsi sendiri) dan fungsi-fungsi di atas memakai `a.nilai` penuh. Keluarga temuan 44.
- Diuji lewat `loadSource` (aset-reports + aset-misc + `multi-owner-engine`), tiga aset: patungan 60/40 bernilai 1.000.000, aset zakatable bernilai 500.000 yang sudah `_migratedToInvestmentId`, dan aset ber-ownership INVESTOR bernilai 300.000 dengan penyusutan aktif:
  - `nilaiAset().totalPasar` 1.000.000 (porsi sendiri 600.000).
  - `ringkasanKekayaan()`: `jumlahAset` 1, tetapi `jumlahZakatable` 1 senilai 500.000, padahal aset zakatable itu sudah dikeluarkan dari populasi nilai (angka zakatable bisa lebih besar dari total nilai pasar).
  - `penyusutan()`: `totalBukuSekarang` 300.000 dari aset INVESTOR yang tidak ada di Daftar Aset maupun Nilai Aset pada laporan yang sama.
  - `AssetInsight` "Total nilai N aset": 1.500.000 (patungan penuh + aset termigrasi), padahal `totalValue()` 600.000.
- `LaporanAset.riwayatTransaksi` (`:365-366`) menjumlah `t.amount||0` mentah (string akan tersambung, bukan dijumlah) dan tidak menyaring `hitungKas === false`. Keluarga temuan 6, 14, 16. Berdasarkan pembacaan, tidak diuji.
- Saran perbaikan: satu helper populasi ("aset milik sendiri, belum pindah ke Holding") dan satu helper nilai ("porsi sendiri", `Aset.selfOwnedNilai`), dipakai oleh `totalValue()`, `renderDashboard`, `investmentPerformance` (temuan 44), `LaporanAset.*`, `Penyusutan.renderList`, `AssetInsight.*`, dan `predictAssetValue`. Modal (`buku`) ikut diskalakan dengan porsi yang sama. Keputusan yang perlu dari pemilik: apakah laporan boleh menampilkan nilai penuh dengan label eksplisit, atau harus porsi sendiri (disarankan, sama dengan Kekayaan Bersih). Tes: aset patungan 60/40 menghasilkan angka sama di `totalValue()` dan Laporan.

### 52. `PajakAset`: zakat menghitung aset yang sudah pindah ke Holding, PBB menghitung properti non-SELF dan memotong NJOPTKP per aset (Sedang, di luar `modules/finance`)

- Lokasi: `aset-reports.js:272-274` (`zakatableAssets`), `:284-289` (`hitungZakatAset`), `:298` dan `:263-271` (PBB); dipakai juga oleh `aset-misc.js:892-897` (`_assetZakatDueCheck`, aturan AI `asset-zakat-due`).
- Zakat: `zakatableAssets()` hanya menyaring `a.zakatable`. `Zakat.hitungMaal` (`pajak-pbb-zakat.js:143`) menyaring `!a._migratedToInvestmentId && !a.investmentId` dan menambah `Investment.zakatableValue()`. Diuji: aset zakatable yang sudah `_migratedToInvestmentId` tetap masuk daftar `hitungZakatAset().list`. Kartu Pajak Aset, Ringkasan Pajak, dan pengingat AI memuat aset yang layar Zakat sudah hitung lewat Holding, jadi angkanya berbeda dari layar Zakat.
- PBB: `properti` tidak disaring `isAssetOwnershipSelf`. Diuji: rumah ber-ownership INVESTOR bernilai 500.000.000 menambah estimasi PBB 2.440.000/tahun ke total dan ke Ringkasan Pajak.
- NJOPTKP: dipotong untuk setiap properti. Diuji: dua properti masing-masing 100.000.000 menghasilkan 440.000 + 440.000. NJOPTKP umumnya satu kali per wajib pajak per kabupaten/kota; perlu dikonfirmasi ke Perda setempat sebelum mengubah. Komentar kode sudah menyebut ini estimasi kasar.
- Saran perbaikan: `zakatableAssets()` tambah `!a._migratedToInvestmentId && !a.investmentId` (sama dengan `Zakat.hitungMaal`); `properti` pada PBB disaring `isAssetOwnershipSelf`. Soal NJOPTKP per aset, keputusan pemilik: biarkan dengan catatan di Ringkasan Pajak, atau potong sekali pada properti terbesar. Tes: aset zakatable termigrasi tidak masuk `hitungZakatAset`; properti non-SELF tidak masuk PBB.

### 53. Input Penyusutan dan setelan PBB tanpa validasi, hasil tidak konsisten antar metode (Rendah, di luar `modules/finance`)

- Lokasi: `aset-reports.js:134-149` (`Penyusutan.updateParam`), `:254-261` (`PajakAset.updateSetting`), `:54-70` (`garisLurus`), `:40-45` (`hargaPerolehan`).
- Diuji: Nilai Residu 2.000.000 pada harga perolehan 1.000.000 membuat `garisLurus` memberi nilai buku 2.000.000 (di atas harga perolehan, akumulasi 0) sedangkan `saldoMenurun` memberi 1.000.000. Tarif PBB `-5` menghasilkan `terutang` -24.400.000 pada NJOP 500.000.000, dan total Ringkasan Pajak ikut negatif. `modalInvestasi: 0` (hanya bisa lewat impor Excel, temuan 46; form menyimpan kosong sebagai `null`, `aset.js:492`) membuat `hargaPerolehan` bernilai 0 bukan `null`, sehingga peringatan "Isi dulu Modal Investasi" tidak muncul dan nilai buku 0.
- Saran perbaikan: batasi `nilaiResidu` ke 0..harga perolehan, `tarifPersen` PBB ke 0..100 (dan tarif penyusutan ke 0..100), `njoptkp >= 0`; `hargaPerolehan()` memperlakukan `modalInvestasi <= 0` sebagai tidak ada. Perbaikan di impor (temuan 46) menutup sumber modal 0.

### 54. `netWorthForecast` mengabaikan penanda `basisCampur` (Rendah, di luar `modules/finance`)

- Lokasi: `aset-misc.js:816-825` (cabang `cagr-snapshot`), dipakai oleh `_assetNetWorthDeclineCheck` (`:853-858`, aturan AI `asset-networth-declining`).
- `AssetInsight` memberi peringatan bila `cagrResult.basisCampur` (basis snapshot berubah karena dana klien tertahan tak lagi dihitung), tetapi proyeksi dan aturan AI memakai CAGR yang sama tanpa peringatan. Diuji dengan `Kekayaan` palsu (`basisCampur: true`): hasil `metode: 'cagr-snapshot'` tanpa field `basisCampur`. Aturan AI bisa menyala atau diam berdasarkan angka yang diketahui menyesatkan. `actualCAGR` mengembalikan `cagr: null` untuk baseline atau nilai terakhir negatif, jadi tidak ada NaN dari jalur itu.
- Saran perbaikan: sertakan `basisCampur` dalam hasil `netWorthForecast`, dan aturan AI menambahkan catatan di pesannya atau melewati pemicu saat `basisCampur` benar.

### 55. `Aset.saveOwners`: tanpa rollback, banyak simpan bertahap, pemilik dibuat sebelum validasi (Rendah, di luar `modules/finance`)

- Lokasi: `aset-owners.js:645-731` (`saveOwners`), `:144-170` (`_applyOwnersToAsset`), `:753-767` (`setOwnerSettlement`), `:668-671` (`OwnerRegistry.findOrCreate`).
- `saveOwners` mengubah aset (`owners`, `ownerSettlement`, `titipanAmount`, `nilai`), saldo akun tertaut, dan utang titipan tanpa snapshot dan rollback, dan hasil `save()` tidak diperiksa (keluarga temuan 36 dan 45). `akun.js` dan `Piutang._saveInner` sudah memakai pola snapshot/rollback.
- `setOwnerSettlement` memanggil `TitipanSync.reconcile` dan `save()` untuk setiap pemilik non-SELF (`:687-694`), lalu `saveOwners` menjalankan reconcile dan `save()` lagi (`:713-714`). Kegagalan di tengah menyimpan keadaan setengah jalan.
- `OwnerRegistry.findOrCreate` (`:671`) berjalan sebelum `writer.set` memvalidasi porsi (`:681-683`). Jika penulisan ditolak, pemilik baru sudah masuk registri (keluarga temuan 35).
- Pembanding ID tidak seragam: `d.linkedAssetId === a.id` dan `linkedOwnerId === ...` (`:685`, `:792`, `:797`, `:806`, `:829`) dibanding `sameId` di `:649` dan `:754`. Bila tipe ID berbeda (angka dan string setelah impor), `_syncOwnerDebts` tidak menemukan utang lama dan membuat utang baru. Keluarga temuan 27. Berdasarkan pembacaan, tidak diuji.
- `_syncOwnerDebts` hanya jalan bila `TitipanSync` tidak ada (jalur cadangan), tetapi menimpa `nilai`, `name`, `catatan`, dan `lunas` utang yang sudah ada tanpa melihat pembayaran. Perilakunya perlu dibandingkan dengan `TitipanSync.reconcile` bila jalur ini masih dianggap penting.
- Saran perbaikan: validasi draft dulu (total porsi, nama ganda) sebelum `findOrCreate`; satu `reconcile` dan satu `save()` di akhir (tulis `ownerSettlement` langsung, bukan lewat `setOwnerSettlement`); snapshot sebelum dan rollback bila `save()` gagal; samakan pembanding ke `sameId`.

### 56. `Investment.addTransaction`: harga, biaya, tanggal tidak divalidasi; jual bertanggal mundur tidak berefek (Sedang, di luar `modules/finance`)

- Lokasi: `investasi.js:558-616` (`addTransaction`), `:506-532` (`recomputeHolding`), `:621` (`deleteTransaction`).
- `price` dan `fee` tidak diperiksa. Diuji: beli dengan `price -500`, `fee -100`, tanggal 2062 lolos (avgPrice -510); `price 0` lolos.
- Cek `qty > h.unit` memakai unit saat ini, bukan unit pada tanggal transaksi. Diuji: beli 10 bertanggal 2025-02, lalu jual 10 bertanggal 2025-01 lolos. `recomputeHolding` memutar ulang urut tanggal, jadi jual terjadi sebelum ada unit: unit tetap 10, realizedGain hanya `-fee`, tetapi transaksi jual tetap tercatat dan transaksi Keuangan tertaut tetap dibuat (saldo akun berubah).
- Menghapus transaksi 'beli' yang sudah punya 'jual' menyisakan 'jual' qty 10 dengan unit 0.
- Transaksi Keuangan tertaut dibuat sebelum `investmentTx` didorong, tanpa atomic/rollback/guard stale (keluarga temuan 36 dan 55). Hasil `save()` tidak diperiksa.
- Saran perbaikan: validasi `price > 0`, `fee >= 0`, tanggal wajar (bukan masa depan jauh); cek kecukupan unit dengan memutar ulang urut tanggal termasuk transaksi baru; buat transaksi Keuangan setelah `recomputeHolding` sukses, dengan snapshot dan rollback.

### 57. Unit dan harga rata-rata manual ditimpa transaksi pertama (Sedang, diputuskan: opsi a, di luar `modules/finance`)

- Lokasi: `investasi.js:506-532`; komentar sengaja di `investasi-list-view.js:10-24`.
- Diuji: holding dibuat dengan unit manual 100, lalu 'beli' 10 menghasilkan unit 10 dan avgPrice dari transaksi itu saja. 'Jual' 10 dari 100 menghasilkan unit 0 dan realized 0. Posisi awal 100 unit hilang tanpa peringatan.
- Komentar menyatakan penimpaan itu disengaja (unit diturunkan dari riwayat). Dampaknya tetap: pengguna yang mencatat saldo awal manual lalu menambah transaksi kehilangan posisi awalnya.
- Saran perbaikan (pilih satu): (a) saat transaksi pertama ditambahkan ke holding yang unit manualnya > 0 dan belum punya transaksi, buat transaksi 'beli' saldo awal otomatis (tanggal holding, tanpa transaksi Keuangan); (b) minta konfirmasi sebelum menimpa; (c) biarkan dan beri catatan di form. Rekomendasi: (a).
- Keputusan pemilik (putaran 12): opsi (a), transaksi 'beli' saldo awal otomatis. Perubahan `modules/asset` untuk temuan ini tetap menunggu persetujuan tertulis (lihat "Belum diputuskan").

### 58. Edit holding lewat form menulis `unit` dan `avgPrice` mentah, utang titipan basi (Sedang, di luar `modules/finance`)

- Lokasi: `investasi-list-view.js` (`save()` mode edit, setelah `updateHolding`).
- Setelah `updateHolding`, form menulis `h.unit = unit; h.avgPrice = avgPrice` langsung, tanpa validasi dan tanpa `_syncTitipanDebt`. Diuji: edit dengan unit -5 dan avgPrice kosong diterima (nilai -500); cost naik jadi 2.000 sementara utang titipan tertaut tetap 1.000.
- Saran perbaikan: validasi unit > 0 dan avgPrice > 0 sebelum menulis; panggil `_syncTitipanDebt(h)` sesudahnya; simpan lewat satu jalur `updateHolding`.

### 59. `fmt` dan `fmtFull` membuang tanda minus dan menyembunyikan data rusak (Sedang, di luar `modules/finance`)

- Lokasi: definisi di `format-tema.js` (`fmtFull`: `Math.round(Number(Math.abs(n||0)))`); pemanggil di `investasi-list-view.js` (`_renderSummary`, baris holding), `investasi-tx-view.js:116` (realizedGain), `rental-management-presenter.js` (`_incomeCard`, netIncome), `asset-portfolio-presenter.js` (`_compositionCard`, kas), `aset-emas-impor.js` (`GoldZakat`, untung).
- Diuji: `fmtFull(-5000000)` = "Rp 5.000.000"; `fmtFull(NaN)` = "Rp 0"; `fmtFull(Infinity)` = "Rp ∞". Contoh dampak: rugi realisasi -200.000 tampil "-"-less berwarna merah tetapi tanpa tanda (hanya warna yang membedakan); ringkasan investasi menulis `(gain>=0?'+':'')+fmt(gain)` sehingga rugi tampil tanpa minus; kas negatif dan pendapatan sewa bersih negatif tampil positif.
- Saran perbaikan: pakai `fmtFullSigned` di pemanggil yang bisa negatif; jangan ubah `fmt` global (banyak pemanggil mengandalkan nilai absolut).

### 60. UI Porsi Investasi: nominal berformat Indonesia salah baca, basis kuota tidak konsisten (Sedang, di luar `modules/finance`)

- Lokasi: `investasi-view.js` `onOwnerNominalInput` (`parseFloat(String(val).replace(/[^0-9.-]/g,''))`), `_ownerQuotaPorsiCap` (basis `holdingValue`) vs `_ownerQuotaText` (basis `holdingCost`).
- Keluarga temuan 50. Diuji: nominal "500.000" pada nilai 1.200.000 dibaca 500 (titik sebagai desimal), jadi porsi 0,0416666667%. Tidak ada batas atas.
- "Isi dari kuota sisa" menghitung cap 50% dari basis nilai, tetapi teks kuota sesudahnya memakai basis biaya dan menampilkan sisa Rp 100000 yang berbeda.
- Saran perbaikan: `parseAmtStrict` (seperti saran temuan 50); satu basis (nilai) untuk cap dan teks.

### 61. Impor Emas (`GoldImport`): kadar salah terbaca, tanpa validasi (Sedang, di luar `modules/finance`)

- Lokasi: `aset-emas-impor.js:102-103` (kadar dari teks nota), `:193` (kadar xlsx), `:196` (total xlsx), `:258` (`commit`).
- Regex kadar `\b(700|750|...|999)\b` juga cocok pada angka total. Diuji: nota "Total Rp 999.000" terbaca kadar 999 (seharusnya default 750); "700.000" terbaca kadar 700.
- xlsx: kadar `18` tersimpan `goldKadar: 18` tanpa batas; `Number('3.118.000')` menjadi NaN lalu 0 (diganti berat x harga bila ada). Tanggal "99-99-2020" tersimpan "2020-99-99".
- `commit()` mendorong ke `D.assets` tanpa validasi, tanpa guard stale, tanpa memeriksa hasil `save()`, tanpa cek duplikat impor. Diuji: nilai 1e15, berat -3, kadar 1800, tanggal "2020-99-99" tersimpan semuanya.
- Saran perbaikan: batasi kadar ke daftar yang dikenal, cari kadar hanya pada kolom/label kadar; parser angka Indonesia (`parseMoneyID`); validasi tanggal, berat > 0, nilai 0..999 miliar; guard stale, cek `save()`, dan tandai duplikat.

### 62. `GoldZakat` menghitung aset INVESTOR dan aset yang sudah pindah ke Holding (Sedang, di luar `modules/finance`)

- Lokasi: `aset-emas-impor.js:297-310` (`_goldAssetsLengkap`).
- Hanya menyaring jenis, kadar, dan berat. Diuji: aset emas milik INVESTOR dan aset `_migratedToInvestmentId` (110 gram nominal) ikut: gram 109,89 dan nilai 109.890.000 masuk perhitungan nisab dan zakat. Keluarga temuan 52.
- Nisab dihitung dari gram yang lengkap saja, sedangkan nilai ikut aset tanpa data kadar/berat (`:310`), sehingga rasio tidak konsisten.
- Saran perbaikan: saring `isAssetOwnershipSelf` dan migrasi/tautan seperti `Aset.totalValue()`; satu populasi untuk gram dan nilai.

### 63. `AsetKeluarga.carNotes` dan `PropertyManagementAPI` memuat aset non-SELF (Rendah, di luar `modules/finance`)

- Lokasi: `aset-keluarga.js:56-68`, `property-management-api.js:36` (`_properti`).
- `carNotes` memakai `a.nilai` penuh dan tidak menyaring SELF, tetapi `jumlahKendaraan` disaring; komentar mengklaim "pola SAMA PERSIS Aset.totalValue()". Diuji: satu kendaraan SELF dan satu aset kendaraan INVESTOR menghasilkan `jumlahKendaraan 1`, `jumlahAsetKendaraan 2`, `nilaiTercatat 1.500.000`, dan pesan "Baru 2 dari 1" salah.
- `_properti` menyaring migrasi/investmentId tetapi tidak SELF. Diuji: dua properti 500 jt (satu INVESTOR) menghasilkan `totalValue 1.000.000.000` dan `totalPBB 4.880.000`. Keluarga temuan 44 dan 51.
- Saran perbaikan: `isAssetOwnershipSelf` dan nilai porsi sendiri di kedua tempat. `AsetKeluarga.keuangan()` sudah konsisten dengan `FI.totalDebt()` (bukan temuan).

### 64. `AssetPortfolioAPI.allocationBreakdown` dengan kas negatif (Rendah, di luar `modules/finance`)

- Lokasi: `asset-portfolio-api.js:138`.
- Penyebut memuat kas negatif. Diuji: kas -5 jt dan aset 100 jt menghasilkan Aset Fisik 105,26% dan Kas -5,26%; presenter menampilkan kas tanpa minus (temuan 59). `portfolioComposition.assetCount` menyaring SELF tetapi tidak migrasi.
- Saran perbaikan: pisahkan kas negatif sebagai utang/overdraft atau jepit ke 0 untuk persentase, dan beri label.

### 65. `holdingYieldPct` tidak masuk akal untuk periode pendek; `InvestAI` memakai nilai penuh (Rendah, di luar `modules/finance`)

- Lokasi: `investasi.js` (`holdingYieldPct`, `Math.pow(value/cost, 1/years)`), `invest-ai-widget.js` (`_checkPortofolio`, `_checkDiversifikasi`, `_checkVsPreset`).
- Diuji: kenaikan 1% dalam 1 hari tampil 3678%/tahun (CAGR), ditampilkan "/tahun (CAGR)" di `investasi-list-view.js`. `_checkPortofolio` memakai `portfolioSummary().roiPct` (terkena temuan 17); diversifikasi dan preset memakai `a.nilai` penuh (keluarga temuan 44).
- `_checkDanaDarurat` dengan `dd.saved` undefined menghasilkan NaN diam (keluarga temuan 13). Berdasarkan pembacaan.
- Saran perbaikan: tampilkan CAGR hanya bila umur >= 1 tahun (atau tampilkan persen total); ikuti perbaikan 17/44.

### 66. Pola kecil sisa `modules/asset` (Rendah, di luar `modules/finance`)

- `applySamakanPorsiFromAsset` (`investasi-view.js:153`) menulis `a.investmentId = h.id` dan `save()` sebelum pengguna menekan "Simpan Porsi"; aset sudah keluar dari `Aset.totalValue()` walau pengguna membatalkan. Berdasarkan pembacaan.
- `deleteHolding` membiarkan transaksi Keuangan tertaut, sedangkan `deleteTransaction` menghapusnya (tidak seragam). Berdasarkan pembacaan.
- `_syncTitipanDebt` menimpa `nilai`, `lunas`, `catatan` utang yang ada tanpa melihat pembayaran. Berdasarkan pembacaan.
- `PenyusutanAI._checkHabisManfaat` (`penyusutan-ai-widget.js:87`) memanggil `Penyusutan.hitung` tanpa try/catch, sedangkan API tetangga membungkusnya.
- ID tidak di-escape di atribut: `data-args='["'+candidate.assetId+'"]'` (`investasi-view.js:130`) dan `<option value=` akun di `investasi-tx-view.js`. ID dibuat lewat `uid()`, jadi aman di jalur normal; relevan untuk data impor.
- `RentalManagementAPI` mewarisi `riwayatTransaksi` dengan `t.amount` mentah tanpa `hitungKas` (keluarga temuan 51).
- `asset-ownership-split-presenter.js`: baca-saja dan bersih; hanya `a.owners` pada entri null tanpa guard (minor).

### 67. Parser angka impor CSV Shop dan kolom harga di pratinjau PDF/Scan membuang desimal dan tanda minus (Sedang, di luar `modules/finance`)

- Lokasi: `modules/business/shop-data-io-api.js:237-240` (`toInt` di `parseShopCSV`), `shop-pdf-import-ui.js:127-129` dan `shop-scan-ui.js:121-123` (`...EditField`, kolom `harga`).
- `toInt` dan `EditField` memakai `replace(/[^\d]/g,'')`, sehingga semua tanda baca ikut hilang, bukan hanya pemisah ribuan. Diuji dengan `parseShopCSV`: `harga_jual` `"12.500,50"` menjadi 1.250.050 (100 kali), `12500.5` menjadi 125.005 (10 kali), `-5000` menjadi 5.000, dan `stok` `2.5` serta `"2,5"` sama-sama menjadi 25 (10 kali). `Rp 1.200.000` tetap benar.
- `toFloat` (kolom `berat_kg`) memakai aturan lain dan membaca `0.5` dengan benar. Kolom uang dan stok tidak konsisten dengan kolom berat.
- Tidak ada pesan peringatan di pratinjau; pengguna baru tahu setelah produk tersimpan.
- Saran perbaikan: satu parser angka Indonesia bersama (pemisah ribuan `.`, desimal `,`, tanda minus dipertahankan lalu ditolak atau ditandai untuk harga), dipakai oleh CSV, pratinjau PDF, dan pratinjau Scan; tandai baris dengan nilai tidak wajar (harga negatif, harga jual jauh di atas harga beli) di pratinjau.

### 68. Impor CSV Shop menimpa stok dan harga beli produk yang sudah ada dengan 0 bila kolomnya tidak ada di file (Tinggi, di luar `modules/finance`)

- Lokasi: `shop-data-io-api.js:252-258` (`parseShopCSV` mengisi `0` untuk kolom yang tidak ada) dan `:34-65` (`commitShopRows` hanya melewati nilai `undefined`/`null`).
- `parseShopCSV` mengembalikan `hargaBeli: 0`, `hargaJual: 0`, `stok: 0` bila header kolom itu tidak ada. `commitShopRows` pada produk yang sudah ada menulis nilai itu lewat `mutateSetPrice` dan `mutateSetStock`, dan keduanya menerima 0 sebagai angka sah.
- Diuji (skrip `loadSource`): produk `Batu Merapi` (stok 40, `hargaBeli` 8.000, `hargaJual` 12.000), impor CSV `nama,harga_jual` dengan harga 13.000. Hasil: `hargaJual` 13.000, tetapi `stock` 40 menjadi 0 dan `hargaBeli` 8.000 menjadi 0. Lembar yang hanya memperbarui harga jual akan mengosongkan stok dan modal semua produk yang namanya cocok. `hargaBeli` 0 membuat laba Kasir dan laporan Shop terlalu besar.
- Putaran 13: jalur impor Excel Etalase (`cobek-io.js:556-564`, `commit` `:655-662`) terkena juga. `_parse` mengisi `stock`, `hargaBeli`, `hargaJual`, `diskonPersen` dengan `Number(...)||0` bila kolom tidak ada, lalu `commitShopRows` menulisnya. Diuji: file Excel hanya berisi `Nama Produk` dan `Harga Jual` pada produk stok 40, `hargaBeli` 8.000, diskon 10% menghasilkan stok 0, `hargaBeli` 0, diskon 0. `hargaReseller` aman (dibaca `null`, dilewati).
- Jalur JSON (`importShopJSON`, mode `gabung`) tidak terkena, karena melewati field `undefined`/`null`. Jalur PDF dan Scan memetakan `r.harga || 0` ke `hargaBeli` (`shop-pdf-import-ui.js:180`), jadi baris tanpa harga terbaca juga menimpa `hargaBeli` dengan 0; belum diuji.
- Saran perbaikan: `parseShopCSV` mengembalikan `undefined` untuk kolom yang tidak ada (bukan 0) dan `commitShopRows` melewati `undefined`; pratinjau menampilkan kolom apa saja yang akan ditimpa; baris update dengan `stok`/`hargaBeli` berbeda dari data lama ditandai.

### 69. `ImportKatalog._parsePrice` (tempel katalog): desimal dan singkatan "rb"/"k" salah baca (Sedang, di luar `modules/finance`)

- Lokasi: `modules/shop/cobek-io.js:37-44`.
- Fungsi membuang semua non-digit lalu mengalikan 1.000 bila ada akhiran `rb`/`ribu`/`k`. Diuji: `12.5rb` menjadi 125.000 (seharusnya 12.500), `1.5k` menjadi 15.000 (seharusnya 1.500), `12.500,50` menjadi 1.250.050, `1,5 jt` menjadi 15 (akhiran `jt` tidak dikenali). `12.500` dan `Rp 15rb` benar.
- Saran perbaikan: pakai parser angka bersama (temuan 67), baca desimal sebelum menerapkan pengali, dan kenali `jt`/`juta`.

### 70. Impor Excel Etalase memakai `Number(sel)`: angka bertulisan format Indonesia jadi salah atau 0 tanpa peringatan (Sedang, di luar `modules/finance`)

- Lokasi: `cobek-io.js:558-564`.
- Sel berisi teks (bukan angka Excel) dibaca `Number(...)`. Diuji: `"Rp 12.500"` menjadi 0 dan `"12.500"` menjadi 12,5. Pratinjau hanya menampilkan `stock pcs · harga jual`, jadi produk baru bisa tersimpan dengan harga jual 0 atau 12,5; produk lama menerima nilai itu lewat `commitShopRows`.
- Saran perbaikan: parser angka bersama (temuan 67); baris dengan harga jual 0 atau bukan bilangan bulat ditandai di pratinjau.

### 71. Backup kustom tidak bertanda parsial; restore menimpa seluruh transaksi dengan subset (Tinggi, di luar `modules/finance`)

- Lokasi: `modules/shared/backup-restore.js:271-286` (`runBackup`, filter `inRange` dan `tipe` pada transaksi), `:762` (`D={...D,...imp}`), `:1077-1084` (`_validateRestoreShape`), `:637-643` (`_restoreRenovPartialRisk`), `:470` (`D.lastBackup`), `pwa-production-hardening.js:57-60` (`verifyBackupPayload`).
- Backup kustom hanya memuat `schemaVersion` dan `backupCreatedAt` sebagai penanda; tidak ada `_integrity` dan tidak ada penanda parsial. `verifyBackupPayload` mengembalikan `ok` + `legacy` bila `_integrity` tidak ada. `_validateRestoreShape` hanya memeriksa bentuk array. `_restoreRenovPartialRisk` hanya membandingkan transaksi vs Renovasi. Hasilnya `importData` memperlakukan file ini seperti backup penuh dan merge dangkal mengganti seluruh `D.transactions`.
- Diuji (skrip `loadSource`, `/home/claude/scratch/r14b.js`): 5 transaksi, backup kustom periode "bulan" tipe "income" berisi 1 transaksi; setelah merge, transaksi 5 menjadi 1 dan saldo akun (baseBalance 1.000.000 + transaksi) dari 6.400.000 menjadi 4.000.000. Restore melaporkan sukses.
- `runBackup` juga mengisi `D.lastBackup` (`:470`) dan mencatat riwayat sukses, sehingga banner "backup lama" hilang walau yang tersimpan hanya sebagian. Satu-satunya pengaman adalah snapshot `kw_v4_prerestore` (`:719`), satu slot, ditimpa restore berikutnya (berdasarkan pembacaan).
- Saran perbaikan: tandai backup kustom (`partial:true`, rentang, tipe); restore menolak atau meminta konfirmasi eksplisit dan tidak mengganti `transactions` untuk file parsial (gabung berdasarkan ID); backup kustom tidak memperbarui `lastBackup`.

### 72. CSV backup kustom: transfer berlabel "Pengeluaran", catatan berbaris baru memecah record (Sedang, di luar `modules/finance`)

- Lokasi: `backup-restore.js:365` (`toCSVRow`), `:371` (label tipe), bandingkan `:40` (`exportCSV` membuang transfer).
- `runBackup` tidak menyaring `transfer_in`/`transfer_out`, tetapi label tipe hanya `income` atau "Pengeluaran". Diuji: transfer_out 100.000 keluar sebagai "Pengeluaran". `transfer_in` memakai ekspresi yang sama (berdasarkan pembacaan). Menjumlahkan CSV melipatgandakan atau salah arah angka. `toCSVRow` hanya mengutip nilai berisi koma atau kutip, bukan baris baru; diuji: catatan `a\nb` menjadi dua baris.
- Saran perbaikan: label `Transfer Keluar`/`Transfer Masuk` atau buang transfer seperti `exportCSV`; kutip nilai berisi `\n`/`\r`; satu fungsi sel CSV bersama dengan `_reportCsvCell`.

### 73. Impor CSV transaksi umum salah baca nominal dan tanggal (Tinggi, di luar `modules/finance`)

- Lokasi: `backup-restore.js:1530` (`parseCSVImport`, jalur non-Cashew), `:1471-1481` (`parseCashewDate`), `:1146-1159` (konfirmasi).
- Nominal: `replace(/[^0-9.-]/g,'')` + `parseFloat` + `Math.abs`. Diuji: `1.500.000` menjadi 1,5; `Rp 1.500.000` menjadi 1,5; `12.500` menjadi 12,5; `1500,50` menjadi 150050; `1.234,56` menjadi 1,23456; `-25000` menjadi 25000. Tanpa kolom tipe, semua baris menjadi pengeluaran. Panduan di UI (`:1038`) menyebut CSV umum, Money Manager, dan Spendee, yang lazim berformat Indonesia. Konfirmasi hanya menampilkan jumlah transaksi, tidak total nominal, jadi kesalahan 1000 kali tidak terlihat sampai saldo berubah. Jalur Cashew memakai `parseFloat` pada format titik-desimal dan benar.
- Tanggal: diuji, `2026/11/15` menjadi `15-11-2026`, `15/11/26` menjadi `26-11-15`, `11/15/2026` menjadi `2026-15-11` (string tersimpan sebagai tanggal), `15-11-2026` dan `15 Nov 2026` menjadi hari ini tanpa peringatan. Apakah `_importImplausibleDateNote` menandai string-string ini tidak diuji.
- Kategori yang tidak ada di taksonomi membuat `FinanceTxSOT.createMany` melempar `FINANCE_CATEGORY_UNRESOLVED` untuk seluruh impor (aman, atomik, tetapi pesan tidak jelas; jalur CSV umum tidak membuat kategori; berdasarkan pembacaan `finance-tx-sot.js:20-60`).
- Saran perbaikan: parser angka Indonesia bersama (satu dengan temuan 67); tampilkan total nominal dan 3 baris contoh di konfirmasi; tolak format tanggal tak dikenal dengan jumlah baris yang dilewati; tentukan tipe dari tanda minus bila kolom tipe tidak ada.

### 74. `splitCSVRecords` memadatkan kutip ganda, catatan hasil ekspor sendiri berubah saat diimpor (Rendah, di luar `modules/finance`)

- Lokasi: `backup-restore.js:1388` (`row+='"';i++;continue`), `:1405` (`splitCSVLine`).
- Pemisah record mengubah `""` menjadi satu `"` sebelum `splitCSVLine` membaca ulang. Diuji dengan `_reportCsvCell` (ekspor Laporan) lalu parser: `Beli "kopi", enak` kembali `Beli kopi, enak`; `He said "hi"` kembali `He said hi`. Jumlah kolom tetap benar pada kasus yang diuji; isi catatan berubah.
- Saran perbaikan: `splitCSVRecords` mempertahankan `""` apa adanya (hanya `splitCSVLine` yang membukanya).

### 75. Impor CSV Car Notes memakai parser angka yang sama (Sedang, di luar `modules/finance`)

- Lokasi: `backup-restore.js:1329-1331` (`amount`, `liter`, `km`).
- Diuji (`importCarData` dengan `FileReader` tiruan): `Rp 50.000` menjadi biaya 50 dan harga/liter 10; servis `150.000` menjadi 150; km `1.300` menjadi 1,3. `50,000` menjadi 50.000 (benar). Biaya BBM dan servis salah masuk laporan biaya kendaraan; tidak membuat transaksi Keuangan saat impor.
- Saran perbaikan: parser angka Indonesia bersama (temuan 67/73); tolak km tidak bulat.

### 76. `SalaryAllocation` dan variasi pemasukan `DanaDaruratAI` tidak menyaring aliran bukan pribadi (Sedang, di luar `modules/finance`)

- Lokasi: `modules/shared/modules-calc.js:333-348` (`avgMonthlyIncome`), `:379-387` (`monthlyIncomes`), bandingkan `FI.monthlySurplus` (`:96`) yang memanggil `isAliranKlienSafe`.
- Kedua fungsi menyaring `hitungKas===false` tetapi tidak `isAliranKlienSafe` (akun non-SELF, dana klien, pelunasan talangan). Diuji dengan predikat `isAliranKlienSafe` distub (akun `aT` non-SELF): `FI.monthlySurplus` 2.000.000 (benar), `avgMonthlyIncome` 25.000.000 padahal pemasukan pribadi 5.000.000; saran target dana darurat 150.000.000 padahal seharusnya 30.000.000. Pada `DanaDaruratAI`, dampaknya hanya pada koefisien variasi (pengali 6/9/12), bukan nominal rekomendasi. Predikat aslinya (`akun.js:446`) tidak dimuat di uji ini.
- Saran perbaikan: satu helper "pemasukan pribadi bulan ini" (saringan `hitungKas` + `isAliranKlienSafe` + pencairan klien) dipakai bersama `FI`, `SalaryAllocation`, `DanaDaruratAI`, `PajakInsight`.

### 77. Gerbang Self Reward dan FinCoach membaca `t.saved` mentah (Sedang, di luar `modules/finance`)

- Lokasi: `modules/self-reward/self-reward-engine.js:80-84` (`checkDanaDarurat`), `:90-96` (`checkTargetInvestasi`), `modules-calc.js:822` (FinCoach #9). Bandingkan `modules-render-b.js:670` dan `DanaDaruratAI.currentSaved` (`modules-calc.js:405-409`), yang memakai saldo akun tertaut.
- Satu-satunya penulis `.saved` adalah `DanaDaruratAI.updateSaved` (`:460`) dan form target. Target tertaut akun tidak menyinkronkan `saved`. Diuji: target Dana Darurat 10.000.000 tertaut akun bersaldo 12.000.000, `saved` 0: `checkDanaDarurat` mengembalikan `ok:false`, `pct:0`. Self Reward menganggap Dana Darurat belum tercapai dan "belum layak", sedangkan kartu target menunjukkan tercapai. Kasus sebaliknya (saldo akun turun, `saved` lama tinggi) memberi lampu hijau palsu (berdasarkan pembacaan). Keluarga temuan 13.
- Saran perbaikan: satu fungsi `targetSaved(t)` (akun tertaut memakai `recalcAccBalance`, selain itu `saved`), dipakai kartu target, Self Reward, FinCoach, WorthIt, dan `TimelineW`.

### 78. CAGR kekayaan dari rentang 25 hari dipakai sebagai return skenario FI (Rendah, di luar `modules/finance`)

- Lokasi: `modules-calc.js:1031-1043` (`actualCAGR`, ambang `days<25`), `:138-144` (`FI.renderScenarios`), `:101-117` (`estimateMonthsToTarget` tanpa batas `retOverride`).
- Diuji: dua snapshot 30 hari dengan kenaikan 10% menghasilkan 219%/tahun; `estimateMonthsToTarget` memakai angka itu: 14 bulan, versus 278 bulan dengan return asumsi 8% (netAssetFund, targetNominal, monthlySurplus distub). Kenaikan kekayaan bersih juga memuat setoran, bukan hanya return. Keluarga temuan 65.
- Saran perbaikan: tampilkan CAGR hanya bila rentang ≥ 365 hari; jepit `retOverride` pada rentang yang sama dengan validasi asumsi (-20..30%).

### 79. Pengaturan Self Reward tanpa batas atas (Rendah, di luar `modules/finance`)

- Lokasi: `self-reward-view.js:198-212`, `self-reward-engine.js:48-52` dan `maxRewardForLevel`.
- `getSettings` hanya menolak nilai negatif. Diuji: `level3Pct` 500 tersimpan; `maxRewardForLevel(3, 1.000.000)` menjadi 5.000.000. `parseFloat(el.value)` memotong `2,5` menjadi 2 bila input teks (berdasarkan pembacaan; tipe input di form tidak diperiksa).
- Saran perbaikan: batasi 0..100 untuk persen dan 0..365 untuk hari tenggang.

### 80. `renderBillHistory` mengubah data saat render dengan tautan heuristik (Sedang, di luar `modules/finance`)

- Lokasi: `modules/shared/modules-render.js:464-468` (`findFallbackBillPaymentTxIdsForActiveBill`), `:484-493` (penautan + `save()`), `:494` (`===` pada `billLinkId`); pemicu efek: `tagihan-kalender.js:805-840` (`revertBillFromDeletedTx`); heuristik serupa `tagihan-kalender.js:139`.
- Setiap kali modal riwayat dibuka, pengeluaran tanpa `billLinkId` yang selisih nominalnya < 1 dan catatannya memuat nama tagihan ditautkan permanen. Contoh: tagihan "Wifi" 350.000 dan pengeluaran "Beli kabel wifi" 350.000. Menghapus transaksi itu kelak membuat `revertBillFromDeletedTx` menambah `sisaTenor` dan memundurkan `nextDue` tagihan cicilan (berdasarkan pembacaan; belum diuji). Tidak ada konfirmasi, tidak lewat `FinanceTxSOT.patchMetaById`, tidak ada guard stale-state.
- Saran perbaikan: jangan menulis saat render; tawarkan "Tautkan?" dengan konfirmasi per transaksi, lewat `patchMetaById`; `sameId` untuk pembanding.

### 81. Arsip data tahun lama menghapus transaksi tanpa menyesuaikan saldo awal akun; saldo semua akun berubah (Tinggi, di luar `modules/finance`)

- Lokasi: `modules/shared/data-archive.js:149-167` (`archiveDeleteStep`), terutama `:157-160` (`D[m.key]=D[m.key].filter(...)` untuk 6 modul, termasuk `transactions`) dan `:162-163` (`archiveHistory` hanya mencatat jumlah, `save()` tanpa pemeriksaan); rumus saldo: `modules/finance/akun.js:61-80` (`_accCalcBalance`: `baseBalance` ditambah SEMUA transaksi akun).
- Saldo akun tidak disimpan, melainkan dihitung dari `baseBalance` ditambah seluruh transaksi akun. Menghapus transaksi satu tahun tanpa memindahkan efek bersihnya ke `baseBalance` membuat saldo akun berubah sebesar efek bersih tahun itu. Tidak ada kode lain yang menyentuh `baseBalance` saat arsip (pencarian `archiveBaseline`/`baseBalance` di jalur arsip: tidak ada), dan `tests/data-archive.test.js` tidak menguji saldo.
- Hasil uji (skrip `loadSource` memuat `akun.js` dan `data-archive.js`; `r15c.js` T6): akun A `baseBalance` 1.000.000; 2024: pemasukan 5.000.000, pengeluaran 2.000.000, transfer keluar 300.000 (31/12/2024); 2026: pengeluaran 500.000. Saldo A sebelum arsip 3.200.000, sesudah arsip 2024 **500.000** (hilang 2.700.000 = efek bersih 2024). `baseBalance` tetap 1.000.000.
- Efek samping yang ikut terbukti pada uji yang sama: transfer yang kakinya berbeda tahun menjadi yatim. Kaki `transfer_out` 31/12/2024 terhapus, kaki `transfer_in` 01/01/2025 (`transferPairId` sama) tetap ada, sehingga saldo akun B naik sendiri tanpa pasangan (kelas yang sama dengan Bug D/S631).
- Jalur lain yang belum ditangani (berdasarkan pembacaan): transaksi yang direferensikan `billLinkId`, `titipanLinkId`, `linkedPayoffTxId`, dan tautan servis ke transaksi ikut terhapus tanpa pembersihan; tahun berjalan boleh dipilih (hanya peringatan teks, `:78`); langkah hapus mengumpulkan ulang data (`:152`) alih-alih memakai salinan yang diekspor; tidak ada jalur pemulihan di aplikasi dari file arsip; tidak ada atomic/rollback dan hasil `save()` tidak diperiksa. Risiko tambahan belum diuji: pemeriksa kontinuitas rilis (`features-helpers-global-security.js:373`) menghitung `transactions` sebagai koleksi kritis; arsip semua tahun membuat koleksi kosong, dan perilakunya pada transisi build berikutnya belum dicek.
- Saran perbaikan: sebelum menghapus, hitung efek bersih transaksi yang diarsipkan per akun (aturan sama dengan `_accCalcBalance`: lewati `hitungKas:false`, pertimbangkan transfer dan tanggal masa depan) lalu tambahkan ke `baseBalance` dalam satu snapshot/rollback (pola `akun.js`); setelah operasi, bandingkan saldo semua akun sebelum dan sesudah dan batalkan bila selisih lebih dari 0,01; arsipkan atau tahan transaksi berpasangan (`transferPairId`) bersama; jangan arsipkan transaksi bertanggal masa depan; blokir atau minta konfirmasi lebih kuat untuk tahun berjalan; pakai salinan yang diekspor, bukan koleksi ulang; periksa hasil `save()`. Keputusan: lihat "Belum diputuskan".

### 82. Ringkasan bulan di Keuangan dan insight Keuangan memasukkan transaksi "Catatan saja" (Sedang, di luar `modules/finance`)

- Lokasi: `modules/shared/modules-render.js:301-313` (agregasi `incReal`/`expReal`, tidak menyaring `hitungKas===false`), `:325` (hasilnya dioper sebagai `ctx` ke `KeuanganInsight.render`), `modules/ai/feature-insights.js:57-59` (saringan `hitungKas` hanya ada pada jalur tanpa `ctx`). Pembanding yang benar: `_dashMonthlyIncExp` (`modules-render-b.js:65-66`), `laporanTotalsSafe` (`akun.js:480`, komentarnya menyatakan "Catatan saja" tidak masuk total "selaras Beranda, saldo, filter-laporan, cashflow").
- Hasil uji (`r15a.js` T1, `r15b.js`): bulan berjalan dengan pemasukan 10.000.000, pengeluaran 1.000.000, plus pengeluaran "Catatan saja" 15.000.000 dan pemasukan "Catatan saja" 20.000.000. Kartu Keuangan menampilkan Pemasukan 30.000.000, Pengeluaran 16.000.000, Bersih 14.000.000; Beranda 10.000.000 dan 1.000.000. Dengan pengeluaran "Catatan saja" 35.000.000, kartu insight Keuangan (jalur `ctx`) menulis "Bulan ini pengeluaran (Rp 36.000.000) sudah melebihi pemasukan (Rp 10.000.000) — defisit Rp 26.000.000", sedangkan jalur tanpa `ctx` (Beranda/FinCoach) tidak menampilkan insight apa pun.
- Dampak: dua layar menampilkan angka berbeda untuk bulan yang sama, dan peringatan defisit bisa muncul karena catatan non-kas. Hanya bulan berjalan yang terkena karena `ctx` hanya dioper pada bulan berjalan (`:324-325`).
- Saran perbaikan: lewati `t.hitungKas===false` pada loop `:302-313` (transfer tetap dihitung sebagaimana kini), atau pakai satu fungsi agregasi bersama dengan `_dashMonthlyIncExp`; tes: kartu Keuangan dan Beranda sama untuk set data berisi "Catatan saja".

### 83. Grafik 6 bulan, rincian kategori, dan rata-rata Laporan tidak memakai aturan total yang sama dengan Laporan (Sedang, di luar `modules/finance`)

- Lokasi: `modules/shared/modules-render-b.js:648-660` (`renderGrafik`: tidak menyaring `hitungKas`), `:598-599` (`km` per kategori dibangun dari `txs`, bukan dari `_lapT.txsDipakai`), `:574` (`lapAvg` membagi total basis fisik dengan jumlah semua `txs`); pembanding: `laporanTotalsSafe` (`akun.js:471-498`).
- Hasil uji untuk Grafik (`r15a.js` T2): pemasukan 1.000.000 dan pengeluaran 500.000 menghasilkan batang bulan ini [100%, 50%]; setelah ditambah pemasukan "Catatan saja" 9.000.000 menjadi [100%, 5%]. Batang pengeluaran mengecil 10 kali lipat karena skala ikut pemasukan yang tidak dihitung kas.
- Berdasarkan pembacaan (belum diuji): pada basis "Pribadi" dengan proyek klien atau akun non-SELF, total Laporan memakai `_lapT.inc/exp` (tanpa aliran klien dan "Catatan saja"), sedangkan rincian kategori dan daftar transaksi di bawahnya memakai `txs` penuh, jadi jumlah batang kategori tidak sama dengan total di atasnya. `lapAvg` memakai `incFisik+expFisik` (tanpa "Catatan saja") dibagi `txs.length` (dengan "Catatan saja").
- Saran perbaikan: grafik memakai saringan `hitungKas` dan basis yang sama dengan `laporanTotalsSafe`; `km` dan `lapAvg` memakai `_lapT.txsDipakai`; tes: jumlah kategori sama dengan Masuk+Keluar pada basis pribadi.

### 84. `PajakInsight` menghitung estimasi Zakat Penghasilan dari pemasukan tanpa saringan "Catatan saja" (Sedang, di luar `modules/finance`)

- Lokasi: `modules/ai/feature-insights.js:103`. Saringan lain di berkas yang sama sudah memakai `hitungKas!==false` (`:57`, `:72`); baris ini hanya menyaring `isAliranKlienSafe`.
- Hasil uji (`r15a.js` T5, `nisabPenghasilanBulan` 5.000.000): pemasukan 10.000.000 menghasilkan estimasi Rp 250.000; ditambah pemasukan "Catatan saja" 20.000.000 menjadi "Pemasukan bulan ini (Rp 30.000.000) … estimasi Zakat Penghasilan Rp 750.000" (3 kali lipat); bila hanya ada "Catatan saja" 20.000.000, insight tetap muncul dengan estimasi Rp 500.000 padahal tidak ada pemasukan kas.
- Saran perbaikan: sama dengan temuan 43: satu fungsi pemasukan zakat bersama (`hitungKas`, aliran klien, pencairan) yang dipakai `PajakInsight`, `vehicle-core.js:755`, dan halaman Zakat; tambahkan `t.amount||0`. Tes: "Catatan saja" tidak memicu atau menaikkan insight zakat.

### 85. Auto-save Profil menimpa Kiriman Mingguan 0 (dan nilai lain yang 0) dengan angka bawaan (Sedang, di luar `modules/finance`)

- Lokasi: `modules/shared/profil-pengaturan.js:20-21, 26-27` (`parseInt(...)||65000`, `||500000`, `parseFloat(...)||1.5`, `||139000`), `modules/shared/modules-render-b.js:1109-1113` (`renderSettings` menampilkan `D.profile.kiriman||500000` dan sejenisnya); pembanding: `modules-render.js:1051-1054` (panel Proyeksi Kas sengaja membolehkan 0: `v>=0 ? v : 0`).
- `autoSaveProfile` terpasang pada `data-oninput` kolom Gaji, Kiriman, Kali Lipat Lembur, dan Tarif Minggu (`index.html:1973-1982`) dan menulis ulang semua kolom profil setiap kali dipicu. Hasil uji (`r15a.js` T4): `D.profile.kiriman=0` dengan input `0` atau kosong menjadi 500000 setelah `autoSaveProfile`; panel Proyeksi Kas menyetel 0 dengan benar. Karena `renderSettings` mengisi kolom dengan 500000 saat nilainya 0, mengubah salah satu kolom profil di atas sudah cukup untuk menyimpan 500000.
- Dampak: `cash-projection.js:256-263` mengurangi `kirimanPerMinggu × weeksInMonth` (500.000 × 4–5 minggu, sekitar 2–2,5 juta) dari Proyeksi Kas, dan `:721-722` memakai nilai itu untuk status target kiriman mingguan. Pengguna yang tidak mengirim uang tidak bisa menyimpan 0 lewat Pengaturan.
- Saran perbaikan: bedakan "kosong/tidak valid" (pertahankan nilai lama) dari 0 yang sah: `const n=parseInt(v,10); if(Number.isFinite(n)&&n>=0) D.profile.kiriman=n;`; tampilan memakai `?? default` hanya bila nilai belum pernah diatur; terapkan juga pada `gajiPokok` dan `tarifMinggu` sesuai aturan domainnya. Tes: kiriman 0 tetap 0 setelah mengubah nama.

### 86. Kartu cicilan menampilkan "NaN%" atau persen negatif untuk `sisaTenor` tidak ada atau melebihi tenor (Rendah, di luar `modules/finance`)

- Lokasi: `modules/shared/modules-render.js:689-697` (`b.sisaTenor!==null` lalu `tenor-sisaTenor`); kalender di `:825` memakai `!=null` untuk guard yang sama, jadi guard tidak seragam.
- Hasil uji (`r15a.js` T3): cicilan tenor 12 tanpa `sisaTenor` (undefined) menampilkan "Cicilan ke-NaN dari 12x" dan "NaN%"; `sisaTenor` 15 menampilkan "Cicilan ke--3 dari 12x" dan "-25%". `sisaTenor` melebihi tenor bisa terjadi setelah `revertBillFromDeletedTx` menambah `sisaTenor` (temuan 80, berdasarkan pembacaan; belum diuji).
- Saran perbaikan: `b.sisaTenor!=null&&Number.isFinite(b.sisaTenor)`; jepit `sudah` ke 0..tenor dan `pct` ke 0..100; tes: ketiga kasus di atas.

### 87. `Pensiun.catatKontribusi`: tanda minus dibuang, notasi `e` salah baca, tanpa batas atas dan pembulatan, catatan ter-escape ganda, tanpa guard stale (Rendah, di luar `modules/finance`)

- Lokasi: `modules/shared/modules-calc.js:640` (`parseFloat(amtStr.replace(/[^0-9.]/g,''))`), `:663-667` (catatan transfer memakai `escapeHtml(toAcc.name)`, `createMany`, `riwayatKontribusi.push`, `save()` tanpa pemeriksaan hasil).
- Hasil uji (`r15c.js` T8): masukan `-500000` menjadi +500000 (tanda dibuang), `1e6` menjadi 16, `1e21` menjadi 121, `1500.5` disimpan 1500,5 (tanpa pembulatan). Kolom input bertipe `number`, sehingga browser menerima `-` dan `e`. Tidak ada batas atas dan tidak ada pemeriksaan saldo akun sumber.
- Berdasarkan pembacaan: nama akun ter-escape pada catatan (keluarga temuan 9); tidak ada guard stale-state (keluarga 11); `createMany` lalu `push` riwayat lalu `save()` tanpa rollback bila `save()` gagal (keluarga 29).
- Saran perbaikan: `parseAmtStrict` atau `Number(...)`, tolak `<=0`, `Math.round`, batas 999.000.000.000; catatan tanpa `escapeHtml`; guard stale dan snapshot/rollback; periksa hasil `save()`. Tes: `-500000` dan `1e6` ditolak.

### 88. Enam parser nominal memberi hasil berbeda untuk masukan yang sama (Rendah, catatan desain untuk Paket F, di luar `modules/finance`)

- Lokasi: `modules/shared/kalkulator-input.js:22-31` (`normalizeAmtToken`), `:32-76` (`safeCalc`), `:92-102` (`parseAmtStrict`); `pajak-aset-ui-wrappers.js:9-23` (`parsePzNum`), `:28-39` (`parseMoneyID`), `:40-52` (`parseDecimalID`), `:53-66` (`parseDecStr`), `:67-90` (`normalizeOcrNumber`).
- Hasil uji (`r15c.js` T7, nilai hasil parser berurutan `parsePzNum / parseMoneyID / parseDecStr / normalizeOcrNumber / parseAmtStrict`):
  - `1.500` → 1500 / 1500 / **1,5** / 1500 / 1500
  - `1,500` → 1500 / 1500 / **1,5** / 1500 / 1500 (semantik Indonesia untuk koma adalah desimal, jadi 1,5)
  - `0.500` → 500 / **0,5** / **0,5** / 500 / 500 (`safeCalc` juga 500)
  - `12.5` → **13** / 12,5 / 12,5 / 12,5 / 12,5; `1500,50` → **1501** / 1500,5 / 1500,5 / 1500,5 / 1500,5
  - `-25.000` → -25000 / -25000 / **-25** / -25000 / -25000
  - `Rp 12.500` → 12500 / 12500 / **12,5** / NaN / NaN
- Tidak ada yang rusak pada jalur yang dirancang untuknya (mis. `parsePzNum` sengaja membulatkan ke rupiah utuh); masalahnya muncul bila satu jalur memakai parser yang salah, seperti temuan 30, 50, 60, 67, 69, 70, 73, 75. `parseDecStr` (untuk kuantitas/tarif) memberi `1.500` → 1,5 dan `Rp 12.500` → 12,5, jadi tidak boleh dipakai untuk uang.
- Saran perbaikan (satu keputusan untuk Paket F): tetapkan satu parser nominal rupiah (calon: `parseMoneyID`, yang menangani awalan `Rp`, minus, dan `0.xxx`) dan satu parser kuantitas (`parseDecStr`), tambahkan tabel uji di atas sebagai tes, lalu pindahkan pemanggil temuan 67, 69, 70, 73, 75 ke sana. Tolak masukan ambigu (`1,500`, `1.5`) pada jalur impor atau tampilkan pratinjau nilai.

### 89. `isNoSpendDay` menganggap pengeluaran "Catatan saja" sebagai belanja (Rendah, di luar `modules/finance`)

- Lokasi: `pajak-aset-ui-wrappers.js:178-193` (`isNoSpendDay`, `computeNoSpendLast30`): `D.transactions.some(t=>t.type==='expense'&&t.date===dateStr)`.
- Hasil uji (`r15c.js` T9): hari yang hanya memuat pengeluaran 5.000.000 "Catatan saja" tidak dihitung sebagai hari tanpa belanja (`isNoSpendDay` mengembalikan `false`). Berdasarkan pembacaan: pengeluaran di akun non-SELF atau aliran dana klien juga memutus hitungan; pembanding tanggal memakai `===` sehingga transaksi bertanggal berjam tidak cocok.
- Saran perbaikan: saring `hitungKas===false` dan `isAliranKlienSafe`, bandingkan `String(t.date).slice(0,10)`.

### 90. `deleteItemPayment` dan `deleteItem` di Renovasi tidak membersihkan piutang talangan (Sedang, di luar `modules/finance`)

- Lokasi: `modules/home/renovasi.js:768` (`deleteItemPayment`) dan `:939` (`deleteItem`) memakai `FinanceTxSOT.removeById` langsung. Pembersihan piutang talangan (`Renov.onTalanganTxDeleted`) hanya dipanggil dari `delTx` (`modules/finance/tx-list-cashflow.js:474`).
- Hasil uji (putaran 16, `loadSource`): pada kedua jalur transaksi pembayaran hilang, tetapi piutang "Talangan proyek" Rp 1.000 tetap belum lunas.
- Saran perbaikan: satu helper penghapus transaksi pembayaran proyek yang memanggil `onTalanganTxDeleted` sebelum `removeById`, dipakai oleh `delTx`, `deleteItemPayment`, dan `deleteItem`. Tes: hapus pembayaran bertalangan menghapus atau menutup piutang tertaut di tiga jalur.

### 91. `saveProject` mode edit mengubah objek proyek hidup sebelum konfirmasi klasifikasi (Sedang, di luar `modules/finance`)

- Lokasi: `modules/home/renovasi.js:249` (`saveProject`): nama, klien, dan RAB ditulis langsung ke objek proyek sebelum konfirmasi klasifikasi dana. Bila konfirmasi dibatalkan atau klasifikasi ditolak, fungsi `return` tanpa rollback.
- Hasil uji (putaran 16): perubahan tetap ada di memori dan ikut tersimpan pada `save()` berikutnya, padahal pengguna membatalkan.
- Saran perbaikan: kerjakan pada salinan (`draft`), terapkan ke objek proyek hanya setelah konfirmasi dan validasi lolos; periksa hasil `save()`. Tes: batal pada konfirmasi tidak mengubah `D.renovProjects`.

### 92. Panel Dana Proyek dan ekspor menjumlahkan DP bertanda "Catatan saja" (Sedang, di luar `modules/finance`)

- Lokasi: `modules/home/renovasi.js:111` (`_renovFundCalc`), panel `:314`, ekspor CSV/Excel/PDF (`:476`, `:513`). `renovClientFundState` (`:134`) menyaring `hitungKas===false` dan mencatatnya sebagai isu.
- Hasil uji (putaran 16): DP 500.000 (catatan saja) ditambah 300.000 normal menghasilkan `incoming` 300.000 di state (status KUNING), tetapi "DP + Termin Masuk" di Excel 800.000.
- Saran perbaikan: satu fungsi `renovIncoming(p)` yang menyaring `hitungKas===false`, dipakai panel, ekspor, dan `renovClientFundState`. Tes: angka panel, ekspor, dan state sama untuk set data campuran.

### 93. `submitRefund` tidak membatasi jumlah ke dana tertahan (Sedang, di luar `modules/finance`)

- Lokasi: `modules/home/renovasi.js:364` (`submitRefund`): hanya memeriksa `amount>0` dan kelayakan akun; transaksi bertanda `renovRefundProjectId` dianggap aliran klien (`isAliranKlien`, `:144`).
- Hasil uji (putaran 16): proyek klien tanpa DP dengan refund 500.000 menghasilkan `isAliranKlien` true dan `danaTertahan` −500.000.
- Saran perbaikan: tolak refund melebihi `danaTertahan` (atau minta konfirmasi eksplisit untuk "nombok"); jangan memperlakukan refund sebagai aliran klien bila tidak ada dana klien yang masuk. Tes: refund 500.000 pada proyek tanpa DP ditolak.

### 94. Harga item Renovasi bisa pecahan dan membuat tombol Cash/Lunas menolak sisa kecil (Rendah, di luar `modules/finance`)

- Lokasi: impor CSV (`modules/home/renovasi.js:461`, tanpa pembulatan) dan `saveItem` (`:870`, `parseFloat`). Pelunasan cash membulatkan.
- Hasil uji (putaran 16): harga 100,4 pada item dengan `payments[]` terbayar 100; tombol Cash/Lunas menolak sisa 0,4.
- Saran perbaikan: `Math.round` pada harga di `saveItem` dan impor; tes: harga 100,4 disimpan 100.

### 95. `_renovParsePrice` salah membaca angka (Rendah–Sedang, keluarga temuan 67–69 dan 88, di luar `modules/finance`)

- Lokasi: `modules/home/renovasi.js:407` (`_renovParsePrice`), dipakai impor CSV/Excel (`:461`, `:553`).
- Hasil uji (putaran 16): `0.125` menjadi 125, `1e3` menjadi 13, `1.5jt` menjadi 1,5.
- Saran perbaikan: pakai parser rupiah tunggal hasil keputusan temuan 88 (Paket F); tabel uji di atas menjadi tes.

### 96. `SewaKios.pendingUnitId` tidak direset saat modal dibatalkan; transaksi berikutnya otomatis tertaut (Sedang, di luar `modules/finance`)

- Lokasi: `modules/business/sewakios.js:167` (set), `:177-187` (`applyPaymentLink`). `applyPaymentLink` dipanggil pada setiap transaksi baru di `modules/finance/transaksi-b.js:653` tanpa pemeriksaan tipe.
- Hasil uji (putaran 16): pengeluaran 250.000 dihitung sebagai "sewa diterima" dan `roi.diterima` menjadi 250.000.
- Saran perbaikan: reset `pendingUnitId` saat modal ditutup; `applyPaymentLink` memeriksa `type==='income'` dan token yang cocok dengan transaksi yang baru dibuat. Tes: batal lalu catat pengeluaran tidak menautkan unit.

### 97. `Tukang._pendingPaymentEntryIds` punya pola sama: nominal tidak dicocokkan (Sedang, di luar `modules/finance`)

- Lokasi: `modules/business/tukang-absensi.js:510, 594, 714` (set), `:726` (`applyPendingPayment`); dipanggil di `transaksi-b.js:654` untuk setiap transaksi baru.
- Hasil uji (putaran 16): transaksi 5.000 mengunci dua absensi senilai Rp 140.000 sebagai "sudah dibayar".
- Saran perbaikan: reset saat modal dibatalkan; cocokkan nominal transaksi dengan total entri yang dikunci (atau tolak bila tidak sama); tes: nominal tidak sama tidak mengunci absensi.

### 98. `jamKerjaNormal` negatif lolos validasi tukang (Rendah, di luar `modules/finance`)

- Lokasi: `modules/business/tukang-absensi.js:89` (`parseFloat(...)||7`) dan `:160` (`w.jamKerjaNormal||7`).
- Hasil uji (putaran 16): normal −3 memberi `jamKerja` −3, lembur 10, upah 120.000 (seharusnya 70.000 untuk tarif contoh).
- Saran perbaikan: tolak `<=0` dan batasi `<=24` di form; jepit di `hitungHari`. Tes: normal −3 ditolak.

### 99. Edit Order yang piutangnya sudah lunas membuka kembali piutang dan menghapus pemasukan pelunasan (Sedang, di luar `modules/finance`)

- Lokasi: `modules/shop/cobek-order.js:279-324` (`syncShopSalePayment`: cabang `sisa>0` dan `else if(existingPiutangId)` memanggil `reverseShopReceivablePayoff` tanpa memeriksa `lunas`), prefill DP `:383-388` (`total - linkedPiutang.nilai`), `Order._saveInner` `:523-598`.
- Hasil uji (putaran 17, `v10a.js` T1): penjualan 10.000, DP 4.000, piutang 6.000 dilunasi lewat `markShopReceivablePaid` (total pemasukan 10.000). Edit tanpa mengubah angka (hanya catatan), DP terisi otomatis 4.000: piutang menjadi `lunas:false` dengan `nilai` 6.000, pemasukan pelunasan terhapus, total pemasukan turun menjadi 4.000 (satu transaksi). Tidak ada konfirmasi atau peringatan.
- Berdasarkan pembacaan: `paymentDate` dan `realizedDate` di record penjualan (`business-flow-presenter.js:886, 968`) tetap terisi walau piutang dibuka lagi.
- Saran perbaikan: bila piutang lunas dan total/akun/DP tidak berubah, pertahankan status lunas dan pemasukan pelunasan; bila angka berubah, minta pengguna membatalkan pelunasan dulu (pesan jelas) atau konfirmasi eksplisit; simpan nilai DP asli di record (`dpAmount`) agar prefill tidak diturunkan dari `piutang.nilai`. Tes: edit catatan pada order berpiutang lunas tidak mengubah kas dan status.

### 100. Edit Order menghitung ulang laba dengan harga beli saat ini, sementara HPP baris memakai snapshot (Sedang, di luar `modules/finance`)

- Lokasi: `modules/shop/cobek-order.js:455-482` (`computeTotals`: `modal+=hargaBeliP*it.qty`), `modules/shop/cobek-tx-cart.js:712-718` (`historicalCost` dari `previousItem.unitCost`) dan `:755-762` (`totalCogs` hanya diisi pada jalur edit; baris baru di `:766-771` tidak menyimpan `totalCogs`).
- Hasil uji (putaran 17, `v10a.js` T4): dua cobek terjual @10.000, modal 5.000, `profit` 10.000. Harga beli produk naik menjadi 8.000; edit hanya catatan: `computeTotals` memberi modal 16.000 dan `profit` 4.000, sedangkan `totalCogs` 10.000. Penjualan − laba − `totalCogs` = 6.000 (angka tidak tutup). Pada baris baru `totalCogs` undefined.
- Saran perbaikan: hitung `modal` pada edit dari `unitCost` historis per baris (fallback harga beli saat ini hanya untuk produk baru di keranjang); isi `totalCogs` juga pada baris baru. Tes: edit catatan tidak mengubah `profit` setelah harga beli produk berubah.

### 101. Edit transaksi Keuangan bertaut penjualan Shop menimpa piutang tanpa membalik pelunasan (Sedang, di luar `modules/finance`)

- Lokasi: `modules/shop/cobek-tx-cart.js:868-883` (`applyTxShopSaleFromTx`): `Object.assign(existingPiutang,{...,lunas:false})` langsung (tanpa `BillDebtPiutangCanonicalWriter`) dan tanpa `reverseShopReceivablePayoff`; guard `validateTxShopSaleUnlink` (`:807-813`) hanya untuk jalur lepas tautan; pemanggilan `BillDebtPiutangCanonicalWriter.add/removeById` (`:877, 881`) tanpa guard `typeof` seperti di `syncShopSalePayment`.
- Hasil uji (putaran 17, `v10a.js` T2): setelah piutang lunas, edit lewat jalur ini menghasilkan piutang `lunas:false` bernilai 6.000, sementara `linkedPayoffTxId` masih menunjuk pemasukan pelunasan 6.000 yang tetap ada; melunasi lagi dilewati dengan `ALREADY_RECORDED`.
- Berdasarkan pembacaan: bila total berubah sehingga sisa berubah, pemasukan pelunasan lama (nominal lama) tidak disesuaikan, sehingga kas dan piutang tidak lagi cocok.
- Saran perbaikan: ganti blok piutang di `applyTxShopSaleFromTx` dengan pemanggilan `syncShopSalePayment` (satu jalur dengan Order, bersama perbaikan temuan 99). Tes: edit transaksi bertaut dengan piutang lunas tidak membuka piutang atau mengubah kas.

### 102. Form produk dan repository menerima diskon di luar 0–100 dan harga beli negatif (Sedang, di luar `modules/finance`)

- Lokasi: `modules/shop/cobek-etalase.js:495-533` (`_saveInner`: hanya `hargaJual<=0` dan batas atas 999 miliar yang diblokir); input `pDiskon` dan `pBeli` bertipe `number` tanpa `min`/`max`; `modules/shop/generic/product-repository.js` (`createProduct`/`updateProduct`) tidak memvalidasi rentang.
- Hasil uji (putaran 17, `v10b.js`): `createProduct` menerima `hargaBeli` −5.000, `hargaJual` −100, `diskonPersen` 150 dan −20, `hargaReseller` −1, `stock` −5; `updateProduct` menerima diskon 150. `mutateSetPrice(hargaJual, -5)` justru dijepit ke 0 (perilaku tidak seragam). `Order.computeTotals` dengan `diskonPersen` 150 dan modal −3.000: harga −5.000, `lineTotal` −10.000, subtotal −10.000, total 0, laba 6.000 pada penjualan bernilai 0.
- Saran perbaikan: validasi `0<=diskonPersen<=100`, `hargaBeli>=0`, `hargaReseller>=0` di `_saveInner` dan di repository (satu fungsi validasi bersama dengan jalur impor temuan 67–68); jepit `hargaDefault>=0` di `computeTotals`. Tes: diskon 150 dan harga beli −5.000 ditolak; total tidak pernah negatif.

### 103. Margin dan "modal" Laporan Shop memasukkan ongkir ke omzet tetapi tidak ke laba (Rendah, di luar `modules/finance`)

- Lokasi: `modules/shop/cobek-order.js:661-670` (`revenueAmount` mode `include-shipping`, default) dan `:785-806` (`lapMargin`, `lapOmzetBarModal = omzet - untung`); `modules/shop/profit-engine.js:250-259` (`summarize`); laba dihitung `calculateNetProfit(subtotal, modal, diskon)` (`modules/shared/format-tema.js:52`) tanpa ongkir.
- Berdasarkan pembacaan (belum diuji): penjualan 20.000 dengan ongkir 1.000 dan laba 10.000 memberi omzet 21.000, margin 48% (bukan 50%), dan bar "modal" 11.000 (ongkir terhitung sebagai modal).
- Saran perbaikan: hitung margin dari penjualan tanpa ongkir atau masukkan ongkir (pendapatan dan biaya) ke laba secara konsisten; minimal beri label. Perlu keputusan pemilik tentang perlakuan ongkir (pendapatan, biaya, atau netral).

### 104. Penerimaan PO mencatat pengeluaran ke akun pertama dan tanpa rollback (Sedang, di luar `modules/finance`)

- Lokasi: `modules/shop/business-flow-presenter-inventory.js:59-96` (`receivePurchaseOrder`): `accId=(D.accounts||[])[0]?.id` (`:88`), `amount:receiveQty*unitCost` tanpa pembulatan, stok dan `receipts[]` diubah sebelum `FinanceTxSOT.create`, `save()` tidak diperiksa. Snapshot JSON hanya ada pada pembungkus `ShopSotGovernance.receivePurchase` (`shop-sot-governance.js:46-60`); `receivePurchaseOrderBatch` memanggil fungsi yang sama per item.
- Berdasarkan pembacaan (belum diuji): pengeluaran selalu ke akun pertama (bisa akun non-SELF atau Dana Titipan), bukan pilihan pengguna; bila `create` melempar (kategori/akun), stok dan `receivedQty` sudah bertambah tanpa pengeluaran; `D.accounts` kosong membuat `accountId` undefined.
- Saran perbaikan: minta akun pembayaran (default akun terakhir dipakai Shop, hanya akun SELF); `Math.round`; snapshot dan rollback seperti `receivePurchase`; periksa `save()`. Tes: PO diterima tidak memakai akun non-SELF; kegagalan `create` tidak mengubah stok.

### 105. `receiveGoods` menambah stok tanpa biaya dan tanpa metadata ledger (Rendah–Sedang, di luar `modules/finance`)

- Lokasi: `modules/shop/business-flow-presenter.js:440-473` (`receiveGoods`: `mutateStockDelta(D.products[idx], qty)` tanpa `meta`), dipakai `completeTrip` (`:481`), `receiveItem` (`:755-779`), `receiveAll` (`:784`). `StockRekoWidget.applyAll` (`cobek-pricing.js:529-550`) sama, tetapi konfirmasinya memperingatkan "TIDAK otomatis tercatat sbg pengeluaran"; `completeTrip` dan `receiveItem` hanya menampilkan toast sukses.
- Berdasarkan pembacaan (belum diuji): stok dan nilai persediaan (`totalModalStok`) naik tanpa pengeluaran di Keuangan, dan entri ledger bersumber `adjustment` tanpa `refId`/kunci idempoten. `receiveItem` menerima barang per baris pesanan (`D.cobek`) yang stoknya sudah dikurangi saat penjualan; maksud bisnisnya perlu dikonfirmasi pemilik.
- Saran perbaikan: arahkan penerimaan barang ke jalur PO (temuan 104) atau minta biaya; beri `meta` (`source`, `refType`, `refId`, `idempotencyKey`). Tes: dua kali `receiveItem` untuk qty sama tidak menambah stok dua kali.

### 106. Penjualan produk bundel alu/muntu tidak memeriksa stok komponen (Sedang, di luar `modules/finance`)

- Lokasi: `modules/shop/cobek-tx-cart.js:649-675` (`_bundleMutate`, `applyBundleLinkedStock`) dan `:699-751` (`recordShopSale` hanya memeriksa `qty>p.stock` untuk produk yang dijual). `mutateStockDelta` menjepit hasil ke 0, jadi kekurangan komponen disembunyikan.
- Hasil uji (putaran 17, `v10c.js`): bundel "Cobek 20 cm alu" stok 5, produk dasar stok 0, add-on "Alu 20 cm" stok 0; jual 3: `ok:true`, stok bundel 2, dasar 0, alu 0, `linked` berisi qty 0 dan 0, tanpa peringatan.
- Saran perbaikan: periksa stok produk dasar dan add-on di `recordShopSale` (pesan jelas seperti pemeriksaan stok biasa) atau minta konfirmasi; tes: bundel dengan komponen kosong ditolak atau diberi peringatan.

### 107. Rekomendasi harga Etalase memakai harga BBM per liter sebagai biaya angkut per unit (Rendah–Sedang, di luar `modules/finance`)

- Lokasi: `modules/shop/cobek-pricing.js:284-288` (`PriceRekoWidget.avgTransport`), `:312-317` (`recommend`), `:354` (isi otomatis `priceRekoBulkTransport`), `:397-412` (`applyBulk`).
- Hasil uji (putaran 17, `v10b.js`): BBM 12.000 per liter, produk modal 5.000 dan harga jual 10.000, margin bawaan 50%: rekomendasi 26.000, ditandai "62% di bawah estimasi". `applyBulk` menimpa harga jual seluruh produk dengan transport yang terisi otomatis 12.000 (setelah konfirmasi "Harga Jual lama akan ditimpa"); margin tanpa batas atas.
- Saran perbaikan: jangan mengisi transport otomatis dari harga BBM per liter (kosongkan, atau hitung dari `OngkirCalc`/rute); batasi margin ke rentang wajar; tampilkan pratinjau harga lama dan baru per produk sebelum menimpa. Tes: tanpa input transport, rekomendasi memakai transport 0.

#### Pola kecil putaran 16–17 (belum diuji, kecuali disebutkan)

- Renovasi (putaran 16): `confirmLinkTx` (`renovasi.js:1006`) tidak memeriksa tipe transaksi atau apakah transaksi sudah tertaut ke item lain; hasil `save()` tidak diperiksa di `saveItem`, `deleteItem`, dan `confirmLinkTx`; setelah `pencairanFinal` tidak ada penjaga yang memblokir hapus DP, pembayaran, atau refund (hanya dicek lewat grep); DP bertanggal masa depan ikut dihitung sebagai dana tertahan.
- Sewa Kios dan Tukang (putaran 16): borongan dibagi per orang dengan `Math.round` sehingga total bisa selisih beberapa rupiah; `roi` Sewa Kios memakai rencana item, bukan yang terbayar, dan ikut proyek klien; potongan dan tambahan di payroll bisa negatif karena `parsePzNum` mempertahankan minus; `save()` di `checkout` Kasir tidak diperiksa.
- `Laporan.delete` (retur, `cobek-order.js:710-748`) tidak atomik: `rollbackShopItems` dijalankan lebih dulu, lalu `FinanceTxSOT.removeById` dan penulis piutang tanpa `try/catch`/snapshot; bila ada pengecualian setelah stok dikembalikan, penjualan masih ada dan percobaan ulang mengembalikan stok dua kali. `BillDebtPiutangCanonicalWriter` dipanggil tanpa guard `typeof` dan hasil `save()` tidak diperiksa.
- `Order._saveInner` jalur edit (`cobek-order.js:560-584`): bila `syncShopSalePayment` melempar atau mengembalikan `!ok`, hanya baris baru yang dibatalkan; pada edit, perubahan stok dan baris dari `recordShopSale` tetap ada di memori.
- `Etalase._saveInner` (`cobek-etalase.js:560-625`): stok produk diubah sebelum `FinanceTxSOT.create` pengeluaran restock tanpa rollback; `cost=delta*hargaBeli` tidak dibulatkan.
- `Etalase.confirmMerge` (`cobek-etalase.js:252-272`): `parseFloat(...)||0` menerima harga negatif; `mutateSetPrice` menjepit ke 0, sehingga seluruh produk gabungan berharga jual 0 (jepit diuji di `v10b.js`; alur gabung berdasarkan pembacaan).
- `Preorder.canFulfil` (`preorder.js:112-121`) hanya memeriksa produk ada di keranjang; qty keranjang kurang dari qty preorder hanya memunculkan peringatan (`cobek-order.js:488-491`) dan preorder tetap ditandai terpenuhi.
- `ShopSotGovernance.returnSale` (`shop-sot-governance.js:64-85`) mengembalikan stok tanpa refund kas atau piutang dan tanpa mengubah total/laba penjualan; tidak dipanggil dari UI. Bila penjualan yang sudah di-return kemudian dihapus lewat `Laporan.delete`, stok kembali dua kali. `receivePurchase` mengganti `D.products` dengan objek baru lewat `JSON.parse` saat rollback (referensi lama usang) dan menelan kegagalan parse.
- `InventoryService.valueAt` (`generic/inventory-service.js:29-34`) memakai stok dan harga negatif apa adanya, sehingga stok negatif dari koreksi yang dikonfirmasi menurunkan nilai persediaan.
- `ShopCartAdvice.parsePrice` (`cobek-pricing.js:910-919`) mengganti hanya koma dengan titik: `1.500` menjadi 2 bila dipakai pada input teks (saat ini dipanggil dengan nilai input bertipe `number`); keluarga temuan 88.

### Dikonfirmasi benar

- `recalcAccBalance` dan `_accCalcBalance` konsisten (guard `hitungKas:false`, pemisahan transaksi masa depan, cache per hari).
- Rollback hapus akun mencakup 11 koleksi.
- `investAccId`, `assetAccId`, `targetAccId` hanya dipakai sebagai elemen DOM atau pada objek yang sudah dimigrasi.
- Pola JSON.parse di `akun.js` dan Dana Titipan adalah restore snapshot buatan sendiri, bukan input luar.
- Putaran 2: transfer atomik lewat `createMany`, `transferPairId` konsisten di kedua kaki, `delTx` menghapus pasangannya, hapus transaksi dibungkus `FinanceCrossEntityAtomic` (14 koleksi).
- Putaran 2: `Piutang._saveInner` punya guard stale, snapshot/rollback (`_bdpAtomicSnapshot`/`_bdpAtomicRestore`), validasi nilai (`>0`, maks 999 miliar), dan idempotensi pelunasan lewat `linkedPayoffTxId`.
- Putaran 2: `titipan-reconcile.js` membandingkan nominal dengan `Number.isFinite` dan toleransi 0,01.

- Putaran 3: kartu presenter (`financial-goal`, `budget-recommendation`) meng-escape `label`, `value`, `sub` saat render. `Pensiun.proyeksi` menangani return 0% (`r≈0`) dan `sisaBulan` menangani usia pensiun ≤ usia sekarang. `filter-laporan.js` membungkus `JSON.parse` prefs dengan try/catch.

- Putaran 4: `financial-forecast-*`, `financial-health-score-*`, `investment-planner-*`, `debt-optimizer-*` (termasuk `DebtStrategy`), dan UI `dana-titipan-portfolio-render-b.js` dibaca penuh tanpa temuan di file itu sendiri. Cache `FinanceIntelligence` diinvalidasi benar.

- Putaran 5: `saveCommitment` punya guard stale, validasi pemilik terdaftar, batas alokasi terhadap pool, dan rollback saat `save()` gagal. `recordReturnWithTransfer` atomik (`createMany` + undo), memeriksa porsi pemilik, rekening tujuan harus milik pemilik sepenuhnya, dan batas hak pemilik di rekening sumber. `DanaTitipanPoolAPI` punya guard stale dan rollback di semua mutator. Fungsi `check*` di `titipan-reconcile.js` membandingkan ID dengan `String()`. Tiga repair (`OwnerIdConsistency`, `DebtNameStaleness`, `TransactionOwnerRefs`) punya snapshot dan rollback.

- Putaran 6: `TitipanExpenseFlow.submit` atomik (`FinanceCrossEntityAtomic`, rollback setelah commit saat `save()` gagal), punya guard stale dan penjaga `_submitting`. `validate` memeriksa pemilik terdaftar, duplikat, total porsi, dan pembagian residual. Form `titipan-expense-ui.js` meng-escape nama pemilik dan nama akun. `TitipanSync.reconcileAccounts` memakai `String()` pada pembanding ID dan membulatkan nominal.

- Putaran 7: pemeriksaan `checkPinjamUtangLinkage` di `data-health-check.js` konsisten dengan `repairPinjamUtang` (keduanya menangani `amountMismatch` dan `missingDebt`). `chat-action-handlers.js` memeriksa `rec.ok === false` dari `saveCommitment`. Pemanggil `allocatedExcluding` di `investasi-view.js` dan `aset-owners.js` memberi ID yang sesuai tanda tangan fungsinya.

- Putaran 8: `resolveVehicleAssetTitipan` mencocokkan `linkedAssetId` dengan `sameId` dan hanya menjumlahkan `allocatedPrincipal` dari holding aset. `smoke-test.js` memanggil `TitipanReconcile.check()` dengan `try/catch` dan hanya mencatat log (pemeriksaan pengembangan). Pada `Aset.delete`, pembersihan utang tertaut memakai `sameId` dan mencakup semua entri `linkedAssetId`.

- Putaran 15: `_renderCashProjectionCard` (`modules-render.js:1308-1414`) menyaring `hitungKas===false` dan `isAliranKlienSafe` pada fallback pemasukan/pengeluaran; `renderTarget` memakai `recalcAccBalance` untuk target tertaut akun (benar, beda dari temuan 77); `_dashMonthlyIncExp` menyaring `hitungKas` dan aliran klien; `renderCashflowForecast`, `renderBillCalendar`, `renderStorageUsage` tidak punya masalah angka; `CustodianRegistry` (`custodian-registry.js`, dibaca penuh) tidak mengandung logika uang dan `remove()` meninggalkan `custodianId` menggantung sesuai desain yang dicatat; `safeCalc`/`parseAmtStrict` menolak huruf dan koma ambigu (batasannya dicatat di temuan 88); `KeuanganInsight.compute` tanpa `ctx` menyaring `hitungKas` dengan benar (temuan 82 hanya pada jalur `ctx`).

- Putaran 16: ledger laba Renovasi (append-only, kunci idempoten, rollback saat `save()` gagal), `renovCairkanFinal` (rollback transfer dan utang), dan awalan anti-injeksi formula pada ekspor CSV. `parseInt` pada `whGaji` aman karena inputnya `type=number`; `payroll-absensi.js` tidak punya temuan uang yang kuat; `Kasir.dailyRecap` dan alur checkout konsisten, termasuk rollback saat sinkron pembayaran gagal.
- Putaran 17: `Order.computeTotals` menjepit diskon ke 0..subtotal dan ongkir tidak negatif (S2307); `Etalase.delete` atomik (snapshot produk, preorder, override; rollback bila `save()` gagal); `Preorder.create/cancel/setConfig/cancelForProduct` punya `_persist` dan rollback; `ShopInventoryLedger.record` idempoten dan menolak angka tidak finite; `ProfitEngine.analyzeSale` menolak masukan negatif dan persentase di atas 100 serta tidak mengisi nol diam-diam; `recordShopReceivablePayoff` idempoten lewat `linkedPayoffTxId`; `markShopReceivablePaid` membatalkan pemasukan bila `save()` gagal; `syncShopSalePayment` menolak tautan piutang hilang dan `recordShopSale` memvalidasi qty dan stok produk yang dijual; `rollbackShopItems` melewati produk yang sudah dihapus; `PurchaseEngine.recordCost` hanya mencatat biaya untuk selisih stok positif.

### Cakupan audit

- Dibaca rinci: `tx-transfer.js`, `finance-tx-sot.js`, `cicilan.js` (validasi), `piutang-utang.js` (`Piutang._saveInner`, `Debt` awal simpan), `tagihan-kalender.js` (riwayat pembayaran, guard), `cash-projection.js` (awal file dan pola amount).
- Hanya dipindai dengan pola (grep): `titipan-reconcile.js`, `dana-titipan-aggregation-api.js`, `finance-intelligence.js`. Belum dibaca penuh, jadi "tidak ada temuan" di sini bukan jaminan.
- Putaran 3, dibaca rinci: `retirement-planner-api.js` dan `Pensiun` di `modules-calc.js`, `worthit.js` (`hitung`), `piutang-utang.js` (jalur return setelah transaksi otomatis).
- Putaran 3, hanya dipindai dengan pola: `tx-renov.js`, `filter-laporan.js`, `financial-*-presenter.js`, `dana-titipan-portfolio-render*.js` (hanya pola interpolasi nama tanpa `escapeHtml`, tidak ada hasil).
- Putaran 4, dibaca penuh (baris kode; baris komentar murni dilewati, baris sangat panjang terpotong ±300–420 karakter): `finance-intelligence.js`, `financial-forecast-*`, `financial-health-score-*`, `investment-planner-*`, `debt-optimizer-*`, `filter-laporan.js`, `tx-renov.js`, `dana-titipan-portfolio-render.js`, `dana-titipan-portfolio-render-b.js`, `DebtStrategy` (`piutang-utang.js:1108-1330`).
- Putaran 5, dibaca penuh (baris kode; komentar murni dilewati, baris panjang terpotong ±300 karakter): `titipan-reconcile.js`, `dana-titipan-aggregation-api.js`, `dana-titipan-commitment-return-api.js`, `dana-titipan-pool-api.js`.
- Putaran 6, dibaca penuh (baris kode): `titipan-expense-ui.js`, `titipan-expense-flow.js`, `titipan-sync.js`. Dengan ini seluruh `modules/finance/*titipan*` sudah dibaca penuh.
- Putaran 7, dibaca: bagian Dana Titipan di `data-health-check.js` (baris 215–262, 760–772, 879–900, 930–935) dan pemanggil `DanaTitipanPortfolioAPI` di `chat-action-handlers.js`, `investasi-view.js`, `aset-owners.js`. Bukan pembacaan penuh file-file itu.
- Putaran 8, dibaca (hanya bagian yang memakai Dana Titipan): `vehicle-core.js:104-160`, `aset.js:650-675`, `life-dashboard-summary-api.js:95-130`, `smoke-test.js:230-255`.
- Putaran 9, dibaca penuh (baris kode; komentar murni dilewati, baris panjang terpotong ±250 karakter): sisa `data-health-check.js` (1.066 baris, termasuk `DataHealth.*`). Diverifikasi dengan skrip `loadSource` (`runDataHealthCheck`): temuan 38, 39, 41; zona waktu diuji dengan `TZ=Asia/Jakarta`: temuan 40. Temuan 42 berdasarkan pembacaan.
- Putaran 9, diperiksa dan TIDAK dijadikan temuan: `accIds.has(t.accountId)` memakai `Set` ID mentah, beda dari `sameId` di cek lain. Akun baru dibuat dengan `id:'acc_'+Date.now()` (string) dan transaksi menyimpan `value` dropdown (string), jadi pada jalur normal cocok. Diuji hanya dengan ID akun angka (menghasilkan isu "akun tidak valid"); relevan hanya untuk data import dengan ID angka. Dicatat sebagai pola, bukan bug terbukti.
- Putaran 9 (lanjutan), dibaca penuh (baris kode; komentar murni dilewati, komentar dibaca bila terkait temuan; baris panjang terpotong ±230–330 karakter): `modules/asset/aset.js` (1.472 baris) dan `modules/vehicle/vehicle-core.js` (1.536 baris). Diverifikasi dengan `loadSource`: temuan 44 dan 46. Temuan 45, 47, 48 berdasarkan pembacaan; temuan 43 diperluas. Yang bukan temuan setelah diperiksa: pengingat tagihan di `vehicle-core.js:718` (tagihan lunas sudah diarsipkan dan dihapus dari `D.bills` oleh `markBillPaid`, `tagihan-kalender.js:1092-1122`); kekhawatiran nominal `NaN` di `ikatVehTaxTagihan` (`parsePzNum` mengembalikan 0). Bagian lain `vehicle-core.js` (BBM, KM, servis, tab) bukan uang dan hanya dibaca sekilas.
- Putaran 10, dibaca penuh (komentar dibaca bila terkait temuan): `modules/asset/aset-owners.js` (838 baris), `modules/asset/aset-reports.js` (509 baris), `modules/asset/aset-misc.js` (969 baris). Diverifikasi dengan skrip `loadSource` (`/tmp/claude-0/-home-claude/53acf215-9e9d-561d-8d9e-e56267246546/scratchpad/verify_r10.js`, `TZ=Asia/Jakarta`): temuan 49, 50, 51, 52, 53, 54, serta perbandingan `parseAmtStrict` dan `parsePzNum` untuk temuan 50. Temuan 55 dan bagian `LaporanAset.riwayatTransaksi` di temuan 51 berdasarkan pembacaan. Tes proyek dan gate statis belum dijalankan.
- Putaran 10, diperiksa dan TIDAK dijadikan temuan:
  - `InvestmentListUI.unmigrateGhost` (`investasi-list-view.js:866`) meminta konfirmasi sebelum `unmigrateAssetFromInvestment` menghapus Holding.
  - `IDBStore` punya timeout 8 detik, retry, dan nilai cadangan. Kegagalan hanya `console.error` dan mengembalikan `false`/`undefined`; pemeriksaan hasil oleh pemanggil tidak diaudit.
  - `Penyusutan._monthsBetween` memakai `new Date('YYYY-MM-DD')` (UTC) dengan getter lokal. Aman untuk WIB/WITA/WIT (offset positif), tidak diuji pada zona negatif.
  - Form menyimpan `modalInvestasi` kosong sebagai `null` (`aset.js:492`), sehingga `modalInvestasi: 0` hanya bisa datang dari impor (temuan 46, dicatat di temuan 53).
  - `migrateAssetInvestmentsToHoldings` tidak membungkus `Investment.addHolding` dengan `try/catch`. Impor Excel mewajibkan nama, sehingga `addHolding` (yang melempar bila nama kosong) tidak terjangkau dari jalur itu. Dicatat sebagai pola, bukan bug terbukti.
  - Pola kecil yang belum diverifikasi: `TimelineW.goals` memakai `t.saved` mentah (keluarga temuan 13); `AlokasiAset.renderOne` menampilkan `NaN%` bila `dd.amount` kosong; `assetInvestmentLinkOptionsHtml` tidak meng-escape `h.id` di `value` (ID dari `uid()`); `registerAssetAIRules` menandai diri terdaftar walau `AssetOwnershipSplitPresenter` belum dimuat, sehingga dua aturan AI tidak terdaftar bila presenter dimuat belakangan (urutan manifest tidak diperiksa).
- Putaran 11, dibaca penuh (komentar dibaca bila terkait temuan): `aset-emas-impor.js`, `aset-keluarga.js`, `asset-ownership-split-presenter.js`, `asset-maintenance-*`, `asset-portfolio-*`, `rental-management-*`, `property-management-*`, `penyusutan-ai-widget.js`, `invest-ai-widget.js`, `investasi.js` (980), `investasi-tx-view.js`, `investasi-watch-view.js`, `investasi-view.js` (1.065), `investasi-list-view.js` (880), `format-tema.js`. Diverifikasi dengan skrip `loadSource` (`/home/claude/scratch/verify_r11.js`, `verify_r11b.js`, `verify_r11c.js`): temuan 56, 57, 58 (sebagian), 59, 60, 61, 62, 63, 64, 65 (yieldPct). Sisanya berdasarkan pembacaan. `modals.js` (string HTML) dan `modal-navigasi.js` hanya dipindai dengan pola uang: tidak ada logika uang. `filter-prefs-store.js` dibaca: bentuk data divalidasi; ID basi tidak dibuang (keluarga temuan 23, dianggap disengaja). Tes proyek dan gate statis belum dijalankan. Dengan ini seluruh `modules/asset` sudah dibaca.
- Putaran 12, dibaca penuh (baris kode; komentar dibaca bila terkait temuan): `modules/business/gaji-calc.js`, `gaji-bulanan.js`, `reset-gaji-mingguan.js`, `modules/shared/ownership-engine.js`, `realokasi-sisa-kuota.js`, `multi-owner-engine.js` (bagian `validateOwners`, `getOwners`, `setOwners`, `selfPorsi`), `modules/shared/modules-calc.js` baris 6-125 (`FI`), `modules/business/sewakios.js` baris 30-140, `payroll-absensi.js` (`hitungHari`, `quickSave`, `addWorkDay`, migrasi pokok prorata), `kasir.js` baris 335-470 (`computeTotals`, `renderCart`, panel edit harga), `shop-data-io-api.js` baris 25-262 dan 328-420 (`commitShopRows`, `parseShopCSV`, `importShopJSON`), `shop-pdf-import-ui.js` dan `shop-scan-ui.js` (fungsi edit kolom harga), `finance-tx-sot.js` (`create`, `createMany`, `updateById`), `product-repository.js` (`mutateSetStock`, `mutateSetPrice`). Diverifikasi dengan skrip `loadSource` (`/home/claude/scratch/t1.js`, `t2.js`): temuan 67 dan 68. Tes proyek dan gate statis belum dijalankan.
- Putaran 12, dipindai dengan pola (bukan pembacaan penuh): `scan-ocr.js` dan `scan-ocr-b.js` (pola parser nominal; normalisasi desimal koma dan titik pada baris 222, 267, 501, 545, 593 menangani `12.500,50` dengan benar), `home/renovasi.js` (pola `parseFloat`), `logistics-engine.js` (semua masukan dibungkus `Math.max(0, ...)`), `self-reward-view.js`.
- Putaran 13, dibaca penuh (baris kode): `modules/shop/cobek-io.js` (`ImportKatalog._parsePrice`/`_parse`, `ImportShopExcel._parse`/`_renderPreview`/`commit`), `modules/business/tukang-absensi.js` baris 70-135 dan pemakaian tarif (grep seluruh file). Diverifikasi dengan skrip `loadSource` (`/home/claude/scratch/t3.js`): temuan 69, 70 dan perluasan temuan 68.
- Putaran 13, diperiksa dan TIDAK dijadikan temuan: upah absensi tukang disimpan per entri (`a.upah`, `tukang-absensi.js:163`), jadi mengubah tarif pekerja tidak mengubah upah lama. Rincian "Pokok × tarif" di `:222-223` memakai tarif pekerja saat ini, sehingga bisa tidak sama dengan `a.upah` lama setelah tarif diedit (tampilan saja, Rendah).
- Putaran 12, diperiksa dan TIDAK dijadikan temuan:
  - `FI.annualExpense` dan `FI.monthlySurplus` tidak menyaring `deductionOwnerId`, tetapi `isAliranKlienSafe` (`akun.js:446`) sudah memanggil `isTxDeductionNonSelfSafe`, dan `Budget.matchesTx` memanggil `isAliranKlienSafe`. Pengeluaran porsi pemilik non-SELF tidak ikut.
  - `Kasir.computeTotals` membatasi diskon ke 0..subtotal dan ongkir tidak negatif (S2725/S2726); `parseFloat` pada input `type="number"` aman.
  - `FinanceTxSOT.create` tidak memvalidasi `amount`, `date`, atau `accountId`; jalur gaji (`confirmMonthlyGaji`, `confirmWeeklyReset`) memvalidasi nominal sendiri sebelum memanggilnya. Bila `ensureGajiCategory()` atau `create` melempar, pengecualian keluar dari handler klik tanpa toast; data absensi belum terhapus pada titik itu. Dicatat sebagai pola.
  - `Payroll.hitungHari`: jam istirahat yang mulai sebelum jam masuk pada shift lewat tengah malam tidak terdeteksi (tumpang tindih dihitung 0); jarang terjadi, dicatat sebagai pola.
  - `RealokasiSisaKuota.applyAllocationRow` mencocokkan pemilik dengan `String(ownerId)` sementara `validateOwners` membandingkan huruf kecil; ID yang hanya beda huruf besar-kecil membuat baris gagal dengan pesan duplikat (tidak merusak data).
  - `new Date(w.date)` (UTC) dibanding batas minggu lokal di `reset-gaji-mingguan.js`: aman untuk WIB/WITA/WIT, sama seperti catatan putaran 10.
- Putaran 14, dibaca penuh (baris kode; komentar dibaca bila terkait temuan; baris panjang terpotong ±230–300 karakter): `modules/shared/backup-restore.js` (1–1567), `modules/shared/modules-calc.js` baris 126–880 dan 960–1316 (sisa `FI`, `SalaryAllocation`, `DanaDaruratAI`, `Pensiun`, `FinCoach.compute`, `Kekayaan`, `calculateRemainingShare`, `calculateRebalance`), `modules/self-reward/self-reward-engine.js` (216), `self-reward-view.js` baris 40–60 dan 190–220. Diverifikasi dengan skrip `loadSource` (`/home/claude/scratch/r14a.js`–`r14d.js`, `TZ=Asia/Jakarta`): temuan 71, 72, 73, 74, 75, 76, 77, 78, 79 (batas atas). Temuan 80 dan sebagian 72 (`transfer_in`), 77 (arah sebaliknya), 79 (`parseFloat`) berdasarkan pembacaan. Uji 76 dan 78 memakai stub (predikat `isAliranKlienSafe`; `netAssetFund`, `targetNominal`, `monthlySurplus`). Tes proyek dan gate statis belum dijalankan.
- Putaran 14, dibaca sebagian: `modules/shared/modules-render.js` baris 132–560 (kartu akun, saldo, riwayat dan arsip tagihan), 834–967 (LDR, pengingat Sewa Kios), 1051–1115 (setelan proyeksi kas; input bertipe `number`); baris 560–780 hanya dipindai pola angka. `modules/shared/modules-render-b.js` baris 64–135 (`renderDashboard`). `modules/ai/feature-insights.js` baris 50–110 saja. `self-reward-ai-widget.js` hanya dipindai pola.
- Putaran 14, diperiksa dan TIDAK dijadikan temuan:
  - `actualWealthCAGR` tidak ada di `modules/`, tetapi didefinisikan di `pajak-aset-ui-wrappers.js:218` (root); guard `typeof` di `modules-calc.js:138` benar.
  - `renderDashboard` memasukkan transaksi "Catatan saja" ke `txM`, tetapi `inc`/`exp` dihitung terpisah dan diteruskan ke `FinCoach`/`KeuanganInsight`, sehingga tidak berdampak (selama `ctx.inc` dan `ctx.exp` diberikan).
  - `Pensiun.avgSurplus` (`modules-calc.js:487`) tetap tanpa saringan `hitungKas` (sudah temuan 14).
  - Pola kecil yang belum diverifikasi: `Pensiun.catatKontribusi` (`:663`) menyimpan `escapeHtml(toAcc.name)` di catatan transfer (keluarga temuan 9) tanpa guard stale-state dan tanpa memeriksa hasil `save()` (keluarga temuan 11/29); `fi.avgMonths=parseInt(...)||6` (`:297`) tanpa rentang; `PajakInsight` (`feature-insights.js:103`) menjumlahkan pemasukan bulan ini tanpa `hitungKas!==false` (kandidat; file belum dibaca penuh); `calculateRebalance.finalize` menaruh residu pembulatan pada baris terakhir walau tidak ikut dikurangi (selisih ≤ 0,0001 poin).
- Putaran 15, dibaca penuh (baris kode; komentar dibaca bila terkait temuan): `modules/shared/modules-render.js` (sisa: 15–131, 560–833, 968–1050, 1115–1490; dengan pembacaan putaran 14 berkas ini sudah penuh), `modules/shared/modules-render-b.js` (1–63 dan 135–1419; dengan baris 64–135 dari putaran 14 berkas ini sudah penuh), `modules/shared/modules-calc.js` baris 878–963 (ekor `FinCoach`; berkas ini sudah penuh), `modules/ai/feature-insights.js` (1–49 dan 100–456; dengan baris 50–110 dari putaran 14 berkas ini sudah penuh), `modules/shared/data-archive.js` (167), `modules/shared/kalkulator-input.js` (156), `pajak-aset-ui-wrappers.js` (225), `modules/shared/custodian-registry.js` (129), `modules/shared/profil-pengaturan.js` baris 1–60, `modules/finance/akun.js` baris 14–48, 60–149, dan 430–505 (pembanding saldo dan `laporanTotalsSafe`), `modules/finance/cash-projection.js` baris 360–420 (snapshot). Diverifikasi dengan skrip `loadSource` (`/tmp/claude-0/-home-claude/1f2581f8-e7f1-5829-8fc9-6e0c4ef2a412/scratchpad/r15a.js`, `r15b.js`, `r15c.js`, `TZ=Asia/Jakarta`): temuan 81, 82, 84, 85, 86, 87 (parser), 88, 89 dan sebagian 83 (Grafik). Temuan 83 (kategori/`lapAvg`) dan bagian lain 81, 86, 87 berdasarkan pembacaan. Tes proyek dan gate statis belum dijalankan.
- Putaran 15, diperiksa dan TIDAK dijadikan temuan: `recordCashProjectionSnapshot` (`cash-projection.js:381`) dipanggil dari render dan menulis `D.cashProjSnapshots`, tetapi idempoten per bulan dan hanya menulis memori (disimpan pada `save()` berikutnya); dicatat sebagai pola (tulis-saat-render, keluarga temuan 80), bukan bug uang. `healFuelStateReferenceKm` pada `renderCnTab` juga menulis saat render, tetapi domain BBM, bukan uang. `archiveGetYear` memakai `new Date(str).getFullYear()` (UTC lawan lokal): aman untuk WIB/WITA/WIT, tidak diuji pada zona negatif. `MobilInsight.sudahDibayar` mencocokkan catatan teks (bukan uang).
- Putaran 15, pola kecil yang belum diverifikasi: `renderTarget` (`modules-render-b.js:671`) menjepit persen hanya ke atas, jadi saldo akun tertaut negatif tampil sebagai persen negatif; `renderReminder` (`:699`) menampilkan tiga pengingat bawaan berbunga nominal tetap (BPJS Rp 85.000, Wifi Pekalongan Rp 50.000) kepada semua pengguna dan tidak bisa dihapus; `renderBillList` mode Lunas menjumlahkan `b.amount` saat ini, bukan nominal yang dibayar pada periode itu (`modules-render.js:670`); variabel `inc`/`exp` (transfer-inklusif) di `renderKeuangan` terhitung tetapi tidak dipakai; `normalizeAmtToken` membaca desimal tiga digit sebagai ribuan (`0.125 × 8` di kalkulator menjadi 1000), konsisten dengan desain S2821 tetapi berbeda dari `parseMoneyID`.
- Belum dibaca (status akhir putaran 13, dipertahankan untuk rujukan; lihat daftar putaran 14 di bawahnya): bagian lain `tukang-absensi.js` (baris 135 dan seterusnya), bagian lain `payroll-absensi.js` dan `sewakios.js`, sisa `kasir.js`, `modules/home/renovasi.js` (penuh), `modules/shared/` (`backup-restore.js`, `modules-render*.js`, sisa `modules-calc.js`, `custodian-registry.js`, `data-archive.js`, `kalkulator-input.js`, `scan-ocr*.js` secara penuh), `modules/cross/*`, `modules/dashboard-hub/*`, `modules/engine/database-api.js`, `modules/ai/*`, `modules/self-reward/*`, `modules/logistics/*`, dan modul `modules/shop/*` di luar `cobek-io.js`. `modules/vehicle` hanya `vehicle-core.js` yang dibaca (putaran 9).
- Belum dibaca (status akhir putaran 14, urutan prioritas): (1) sisa `modules-render.js` (baris 15–131, 560–780 penuh, 968–1050, 1115–1490: Proyeksi Kas, Dashboard) dan `modules-render-b.js` baris 1–63 dan 135–1419 (`renderKeuangan`, `renderLaporan`, `renderGrafik`, `renderTarget`, `renderSettings`, `renderPajakZakat`), serta `modules-calc.js` baris 881–959; (2) `modules/home/renovasi.js`; (3) `scan-ocr.js`, `scan-ocr-b.js` (penuh), `custodian-registry.js`, `data-archive.js`, `kalkulator-input.js`, `pajak-aset-ui-wrappers.js` (root, baru satu baris); (4) sisa `tukang-absensi.js` (baris 135+), `payroll-absensi.js`, `sewakios.js`, `kasir.js`, sisa `modules/shop`; (5) `modules/cross`, `dashboard-hub`, `engine/database-api.js`, `ai` (`feature-insights.js` penuh, `ai-service.js`, `chat-action.js`, dll.), `self-reward-view.js` dan `self-reward-ai-widget.js` (penuh), `logistics`; (6) `backup-restore.js`: `BackupHistoryAPI`/`BackupHealthAPI` ada di bundel tetapi tidak di berkas sumber yang dibaca; belum diperiksa. Catatan: `modules/shared/pwa-production-hardening.js` baru dibaca baris 30–66.
- Belum dibaca (status akhir putaran 15, urutan prioritas): (1) `modules/home/renovasi.js` (1.265 baris, dana proyek dan aliran klien); (2) `scan-ocr.js`, `scan-ocr-b.js` (penuh); (3) sisa `tukang-absensi.js` (baris 135+), `payroll-absensi.js`, `sewakios.js` (baris 140+), `kasir.js` (di luar 335–470), sisa `modules/shop` di luar `cobek-io.js`; (4) `modules/cross`, `dashboard-hub`, `engine/database-api.js`, `ai` (`ai-service.js`, `chat-action.js`, `ai-core.js`, dll.; `feature-insights.js` sudah penuh), `self-reward-view.js` dan `self-reward-ai-widget.js` (penuh), `logistics`; (5) `BackupHistoryAPI`/`BackupHealthAPI` (ada di bundel tetapi tidak di berkas sumber yang dibaca). Seluruh `modules-render.js`, `modules-render-b.js`, `modules-calc.js`, `feature-insights.js`, `data-archive.js`, `kalkulator-input.js`, `custodian-registry.js`, `pajak-aset-ui-wrappers.js`, `backup-restore.js`, dan `self-reward-engine.js` kini sudah dibaca penuh.
- Putaran 16, dibaca penuh (baris kode; komentar murni dilewati): `modules/home/renovasi.js` (1.265 baris), `modules/business/sewakios.js` baris 140+, `tukang-absensi.js` baris 135+, sisa `payroll-absensi.js`, sisa `kasir.js` (di luar baris 335–470). Diverifikasi dengan skrip `loadSource` (`TZ=Asia/Jakarta`): temuan 90–95 (Renovasi) dan 96–98. Pola kecil dan hal yang tidak jadi temuan: lihat bagian "Pola kecil putaran 16–17" dan "Dikonfirmasi benar". `cobek-order.js` baris 1–24 dan 225–325 dibaca sebagian pada putaran 16 (`syncShopSalePayment`, pelunasan piutang).
- Putaran 17, dibaca penuh (baris kode; komentar murni dilewati, baris panjang terpotong ±200–260 karakter): `modules/shop/cobek-order.js` (1.142), `cobek-tx-cart.js` (899), `cobek-pricing.js` (972), `cobek-etalase.js` (1.044), `preorder.js` (275), `profit-engine.js` (278), `purchase-engine.js` (93), `inventory-engine.js` (118), `trip-engine.js` (90), `shop-inventory-ledger.js` (59), `generic/inventory-service.js`, `generic/pricing-service.js`, `generic/product-repository.js` (validasi stok dan `mutateStockDelta`, baris 266–345), `shop-sot-governance.js` baris 1–135. Dibaca terarah (fungsi penulis uang/stok saja): `business-flow-presenter-inventory.js` baris 15–145 (PO), `business-flow-presenter.js` baris 425–500, 715–790, 800–975 (terima barang, pelunasan, realisasi). Dipindai dengan pola mutasi (`FinanceTxSOT`, `save()`, `.stock=`, `lunas`, `push`): sisa `business-flow-presenter*.js`, `business-intelligence-presenter.js`, `delivery-plan-ui.js`, `shop-business-engine-presenter.js`, `trip-presenter.js`, `shop-restock-reminder.js` (komentar header menyebut read-only; grep tidak menemukan `save()` di sana).
- Putaran 17, verifikasi: skrip `loadSource` `v10a.js` (T1, T2, T4), `v10b.js`, `v10c.js` (`TZ=Asia/Jakarta`; harness mengikuti `tests/preorder-saldo-rekonsiliasi.test.js`, dengan stub `Etalase` dan elemen DOM seperlunya): temuan 99, 100, 101, 102, 106, 107 dan jepit `mutateSetPrice` pada pola `confirmMerge`. Temuan 103, 104, 105 dan pola kecil berdasarkan pembacaan. Tes proyek kelompok terkait: 93 berkas, 786 tes, 786 lulus (sebelum kode diubah); full suite dan gate statis belum dijalankan.
- Belum dibaca (status akhir putaran 17, urutan prioritas): (1) sisa `modules/shop`: presenter bisnis di luar bagian di atas (`business-flow-presenter.js` baris 1–424, 500–715, 790–800, 975–1599; `business-flow-presenter-inventory.js` baris 145+; `business-intelligence-presenter.js`, `delivery-plan-ui.js`, `trip-presenter.js`, `shop-business-engine-presenter.js` penuh), `shop-sot-governance.js` baris 135+, `generic/product-repository.js` (di luar baris 266–345), `generic/attribute-store.js`, `category-store.js`, `product-store.js`, `supplier-store.js`; (2) `modules/business/shop-pdf-import-ui.js` dan `shop-scan-ui.js` (di luar fungsi edit kolom harga), `shop-data-io-api.js` (baris 1–24, 263–327, 421–678), `sewakios.js` baris 1–30; (3) `scan-ocr.js`, `scan-ocr-b.js` (penuh); (4) `modules/cross`, `dashboard-hub`, `engine/database-api.js`, `ai` (kecuali `feature-insights.js`), `self-reward-view.js`, `self-reward-ai-widget.js` (penuh), `logistics`; (5) `BackupHistoryAPI`/`BackupHealthAPI` (ada di bundel tetapi tidak di berkas sumber yang dibaca).
- Bukti untuk keputusan 1–5 (putaran 9): lihat bagian "Belum diputuskan".
- Tidak ada tes proyek yang dijalankan di putaran 2–4. Putaran 4 hanya menjalankan satu skrip kecil (`loadSource`) untuk memverifikasi temuan 17 dan 18. Putaran 5 menjalankan satu skrip kecil (`loadSource` pada `aggregation-api` + `commitment-return-api`) untuk temuan 25. Putaran 6 menjalankan satu skrip `loadSource` pada `titipan-expense-flow` untuk temuan 31 dan satu uji regex untuk temuan 30. Putaran 7 dan 8 hanya memakai pencarian teks; tes proyek belum dijalankan.

### Ringkasan

| # | Temuan | Tingkat |
| --- | --- | --- |
| 1 | Catatan Anak mode edit crash | Tinggi |
| 2 | 3 elemen UI tidak ada di HTML | Sedang |
| 5 | Hapus akun memutus `D.pensiun.accId` | Sedang |
| 8 | `saveTransfer` tanpa validasi tanggal | Sedang |
| 10 | Edit/hapus riwayat tagihan tanpa guard dan validasi | Sedang |
| 13 | WorthIt memakai `dd.saved` mentah untuk Dana Darurat | Sedang |
| 14 | `Pensiun.avgSurplus` tidak menyaring "Catatan saja" | Sedang |
| 16 | `incomeVsExpense` tidak menyaring "Catatan saja" | Sedang |
| 17 | `portfolioSummary` nilai diskalakan, biaya tidak (ROI patungan salah) | Sedang |
| 25 | Pengembalian mode "keluar" terhitung dua kali (`available`, ledger) | Sedang |
| 30 | Form Pengeluaran Titipan salah baca nominal berkoma (1500,50 jadi 150050) | Sedang |
| 34 | Gerbang health-check S2916 membaca `akunTitipan*` yang tidak pernah diisi | Sedang |
| 6 | `amount` tidak divalidasi (restore, 17 lokasi penjumlahan) | Rendah |
| 9 | Catatan transfer ter-escape ganda | Rendah |
| 11 | 7 mutator tanpa guard stale-state | Rendah |
| 12 | `validateCicilanFields` bergantung onblur, tanpa batas atas | Rendah |
| 15 | Rekomendasi Pensiun tidak bisa 0% | Rendah |
| 18 | `assetAllocation` penyebut tanpa skala | Rendah |
| 19 | Filter cicilan `_overview` beda dari DSR | Rendah |
| 20 | Total `showFilteredTx`: transfer_in dan aliran klien | Rendah |
| 21 | Filter proyek/sumber/servis tidak membuka panel | Rendah |
| 22 | `escapeHtml` ganda di toast Renovasi | Rendah |
| 23 | Filter pemilik Dana Titipan: ID basi | Rendah |
| 24 | Pola kecil render Dana Titipan | Rendah |
| 26 | API Dana Titipan: nominal 0, tanpa batas atas/pembulatan, tanggal tidak divalidasi | Rendah |
| 27 | Pembanding ID tidak seragam (`===`, kunci `Map` mentah) | Rendah |
| 28 | `checkPendingOwnerReview`: field `tanggal/jumlah/catatan` tidak ada | Rendah |
| 29 | Repair Titipan: tanpa guard stale, hasil `save()` diabaikan | Rendah |
| 31 | `TitipanExpenseFlow.validate`: nominal 0 dan tanggal 2062 lolos | Rendah |
| 32 | Penandaan Pinjam (Utang) di luar blok atomic | Rendah |
| 33 | `reconcileAccounts`: saldo NaN/negatif jadi nilai utang | Rendah |
| 35 | Chat `add_titipan` membuat pemilik sebelum komitmen divalidasi | Rendah |
| 36 | `Aset.delete` tanpa guard stale dan rollback | Rendah |
| 37 | `checkAll()` tanpa try/catch di dasbor, `build()` per kartu kendaraan | Rendah |
| 3, 7 | Akses tanpa guard, catatan saldo berjalan | Rendah |
| 38 | `runDataHealthCheck` crash pada entri `null` / array hilang | Rendah |
| 39 | Cek tanggal masa depan hanya untuk ID timestamp | Rendah |
| 40 | `fixFutureTxDate` memakai tanggal UTC (mundur 1 hari 00:00–07:00 WIB) | Rendah |
| 41 | Cek jumlah tidak menangkap `Infinity` dan string | Rendah |
| 42 | Satu `throw` melewatkan 4 cek di blok S2818/S2819 | Rendah |
| 43 | Pengingat zakat penghasilan di `vehicle-core.js:755` tanpa saringan aliran klien | Sedang |
| 44 | `investmentPerformance`/`renderDashboard` memakai nilai penuh untuk aset patungan dan aset tertaut Holding | Sedang |
| 45 | `Aset._saveInner`: akun baru ditambah sebelum validasi edit, tanpa rollback | Rendah |
| 46 | Impor Excel Buku Aset: nilai negatif/nol/1e15, modal `NaN` lolos | Sedang |
| 47 | `bayarPajakKendaraan` memotong `D.accounts[0]` dan tidak menyinkronkan Tagihan tertaut | Sedang |
| 48 | Lepas tautan aset otomatis kendaraan membuat aset kedua bernilai 0 | Rendah |
| 49 | Panel Rebalance Porsi: `+` ganda menyisipkan `0`/`NaN`, mode Manual mati | Sedang |
| 50 | Nominal pemilik: `500.000` dibaca 0,05%, nilai tersirat tanpa batas atas (1e18) | Sedang |
| 51 | Laporan Aset, Insight, Penyusutan: nilai penuh dan populasi aset beda dari `totalValue()` | Sedang |
| 52 | `PajakAset`: zakat memuat aset termigrasi, PBB memuat properti non-SELF, NJOPTKP per aset | Sedang |
| 53 | Input Penyusutan/PBB tanpa validasi (residu > harga, tarif negatif, modal 0) | Rendah |
| 54 | `netWorthForecast` mengabaikan `basisCampur` | Rendah |
| 55 | `Aset.saveOwners` tanpa rollback, simpan bertahap, `findOrCreate` sebelum validasi | Rendah |
| 56 | `Investment.addTransaction`: harga/biaya/tanggal tanpa validasi, jual bertanggal mundur tak berefek tapi transaksi Keuangan tetap | Sedang |
| 57 | Unit/avgPrice manual ditimpa transaksi pertama (perlu keputusan) | Sedang |
| 58 | Edit holding menulis unit/avgPrice mentah, utang titipan basi | Sedang |
| 59 | `fmt`/`fmtFull` membuang minus, `NaN` jadi "Rp 0" | Sedang |
| 60 | Nominal pemilik investasi: `500.000` dibaca 500; basis kuota nilai vs biaya | Sedang |
| 61 | `GoldImport`: kadar salah terbaca, `commit` tanpa validasi | Sedang |
| 62 | `GoldZakat` memuat aset INVESTOR dan termigrasi | Sedang |
| 63 | `carNotes` dan `PropertyManagementAPI` memuat aset non-SELF | Rendah |
| 64 | `allocationBreakdown` dengan kas negatif (105,26%) | Rendah |
| 65 | `holdingYieldPct` 3678%/tahun untuk 1 hari; `InvestAI` nilai penuh | Rendah |
| 66 | Pola kecil sisa `modules/asset` | Rendah |
| 67 | Parser angka impor CSV Shop dan pratinjau PDF/Scan membuang desimal dan minus | Sedang |
| 68 | Impor CSV dan Excel Shop menimpa stok, harga beli, diskon produk lama dengan 0 bila kolom tidak ada | Tinggi |
| 69 | `ImportKatalog._parsePrice`: desimal dan "rb"/"k" salah baca | Sedang |
| 70 | Impor Excel Etalase: `Number(sel)` pada teks berformat Indonesia | Sedang |
| 71 | Backup kustom tanpa penanda parsial; restore menimpa semua transaksi dengan subset (5 menjadi 1, saldo 6,4 jt menjadi 4 jt) | Tinggi |
| 72 | CSV backup kustom: transfer berlabel "Pengeluaran", catatan berbaris baru memecah record | Sedang |
| 73 | Impor CSV umum: `1.500.000` menjadi 1,5, `1500,50` menjadi 150050, minus hilang; tanggal `2026/11/15`, `15/11/26` rusak | Tinggi |
| 74 | `splitCSVRecords` memadatkan `""`; kutip pada catatan hilang saat impor | Rendah |
| 75 | Impor CSV Car Notes: `Rp 50.000` menjadi 50, km `1.300` menjadi 1,3 | Sedang |
| 76 | `SalaryAllocation` dan variasi `DanaDaruratAI` tanpa saringan `isAliranKlienSafe` (saran dana darurat 5 kali) | Sedang |
| 77 | Self Reward dan FinCoach membaca `t.saved` mentah untuk target tertaut akun | Sedang |
| 78 | CAGR dari rentang 25 hari dipakai sebagai return skenario FI (219%/th) | Rendah |
| 79 | Pengaturan Self Reward tanpa batas atas (level 500% menjadi maxReward 5 kali surplus) | Rendah |
| 80 | `renderBillHistory` menulis data saat render dengan tautan heuristik; penghapusan kelak memundurkan cicilan | Sedang |
| 81 | Arsip tahun lama menghapus transaksi tanpa menyesuaikan `baseBalance`; saldo akun 3,2 jt menjadi 0,5 jt; transfer lintas tahun jadi yatim | Tinggi |
| 82 | Ringkasan bulan di Keuangan dan insight Keuangan memasukkan "Catatan saja" (Pemasukan 30 jt vs 10 jt di Beranda; defisit palsu) | Sedang |
| 83 | Grafik 6 bulan, rincian kategori, dan rata-rata Laporan tidak mengikuti aturan total Laporan (batang pengeluaran 50% menjadi 5%) | Sedang |
| 84 | `PajakInsight`: estimasi zakat penghasilan memuat pemasukan "Catatan saja" (250 rb menjadi 750 rb) | Sedang |
| 85 | `autoSaveProfile` menimpa Kiriman Mingguan 0 dengan 500.000 (Proyeksi Kas turun ±2 jt) | Sedang |
| 86 | Kartu cicilan: "NaN%" bila `sisaTenor` tidak ada, persen negatif bila melebihi tenor | Rendah |
| 87 | `Pensiun.catatKontribusi`: `-500000` menjadi +500000, `1e6` menjadi 16, tanpa batas, escape ganda, tanpa guard | Rendah |
| 88 | Enam parser nominal memberi hasil berbeda (`1.500` = 1500 atau 1,5; `Rp 12.500` = 12500 atau 12,5) | Rendah |
| 89 | `isNoSpendDay` menghitung pengeluaran "Catatan saja" sebagai belanja | Rendah |
| 90 | Renovasi: hapus pembayaran/item tidak membersihkan piutang talangan | Sedang |
| 91 | Renovasi `saveProject` mengubah proyek hidup sebelum konfirmasi, tanpa rollback | Sedang |
| 92 | Renovasi: DP "Catatan saja" ikut panel dan ekspor (800.000 vs 300.000) | Sedang |
| 93 | Renovasi `submitRefund` tanpa batas ke dana tertahan (dana tertahan −500.000) | Sedang |
| 94 | Renovasi: harga item pecahan (100,4) membuat Cash/Lunas menolak sisa 0,4 | Rendah |
| 95 | Renovasi `_renovParsePrice`: `0.125` jadi 125, `1e3` jadi 13, `1.5jt` jadi 1,5 | Rendah–Sedang |
| 96 | Sewa Kios: `pendingUnitId` tidak direset; pengeluaran 250.000 jadi "sewa diterima" | Sedang |
| 97 | Tukang: `_pendingPaymentEntryIds`; transaksi 5.000 mengunci absensi Rp 140.000 | Sedang |
| 98 | Tukang: `jamKerjaNormal` negatif lolos (upah 120.000, seharusnya 70.000) | Rendah |
| 99 | Edit Order berpiutang lunas: piutang dibuka lagi, pemasukan pelunasan 6.000 terhapus (kas 10.000 jadi 4.000) | Sedang |
| 100 | Edit Order: laba memakai harga beli saat ini, HPP baris memakai snapshot (selisih 6.000) | Sedang |
| 101 | Edit transaksi Keuangan bertaut penjualan Shop: piutang dibuka lagi, pelunasan lama tertinggal | Sedang |
| 102 | Produk: diskon 150%, harga beli −5.000 diterima; harga baris −5.000, laba 6.000 pada penjualan 0 | Sedang |
| 103 | Laporan Shop: margin dan "modal" memasukkan ongkir ke omzet tetapi tidak ke laba | Rendah |
| 104 | Penerimaan PO: pengeluaran ke akun pertama, tanpa rollback, tanpa pembulatan | Sedang |
| 105 | `receiveGoods` menambah stok tanpa biaya dan tanpa metadata ledger | Rendah–Sedang |
| 106 | Penjualan bundel alu/muntu: stok komponen 0 tidak diperiksa, `linked` qty 0 | Sedang |
| 107 | Rekomendasi harga memakai harga BBM per liter sebagai transport per unit (26.000 untuk modal 5.000) | Rendah–Sedang |

### Belum diputuskan

### Keputusan pemilik (putaran 9)

Pemilik menyetujui kelima rekomendasi di atas: (1) temuan 2 hapus kode mati; (2) izin mengubah `modules/asset` untuk temuan 17, 18, 36, 37 (hanya `try/catch` untuk 37) dan temuan 43; (3) temuan 23 dianggap disengaja; (4) temuan 25 diperbaiki, pengembalian mode "keluar" tidak masuk "Dipakai"; (5) temuan 34: patch S2916 dianggap tidak ikut ZIP, menunggu versi benar `dana-titipan-aggregation-api.js` dari pemilik. Pemilik juga meminta pembacaan penuh `aset.js` dan `vehicle-core.js`.

### Keputusan pemilik (putaran 12)

Pemilik menyetujui rekomendasi untuk temuan 57: opsi (a), buat transaksi 'beli' saldo awal otomatis (tanggal holding, tanpa transaksi Keuangan) saat transaksi pertama ditambahkan ke holding yang punya unit manual dan belum punya transaksi. Izin mengubah `modules/asset` untuk temuan 56–66 dan `modules/business` untuk temuan 67–68 belum diberikan secara tertulis, jadi tetap dianggap belum ada.

### Rekomendasi untuk keputusan 1–5 (putaran 9, bukti dari kode)

1. **Temuan 2: hapus kode mati, jangan pulihkan HTML.** `docs/PERF-REMEDIATION-LOG.md` (B4) mencatat ketiga elemen sudah diketahui tidak ada dan penanganannya "aman karena early return". Tidak ada elemen di `index.html`/`app_production.html`. Memulihkan berarti merancang UI baru; menghapus cukup guard-nya. Jika tidak ingin menyentuh sekarang, biarkan dan tutup sebagai "diterima", karena tidak crash.
2. **Temuan 17 (setuju), 18 (setuju, satu paket), 36 (setuju), 37 (setuju hanya `try/catch`; optimasi `build()` ditunda sampai diukur).** Tidak ada tes yang mengunci rumus ROI patungan (`portfolioSummary` hanya dites lewat kesesuaian dengan dirinya sendiri), jadi perbaikan tidak bentrok dengan tes lama. Tambahkan temuan 43 ke daftar izin.
3. **Temuan 23: anggap disengaja, ubah jadi catatan, bukan bug.** Komentar di `dana-titipan-portfolio-render.js:1453` menyebut "Total Teralokasi" sengaja "selalu tampil apa adanya", dan nilainya dihitung dari `projection.owners` (semua pemilik), bukan `filteredOwners`. Saran: biarkan, tambah label "(semua pemilik)" bila filter aktif.
4. **Temuan 25: perbaiki (pengembalian tidak masuk "Dipakai").** Tes yang ada (`dl-next-9-owner-quota-sisa-spent-sync`) hanya mengunci `usedTotal` = pengeluaran bertautan `titipanLinkId`; tidak ada tes yang memakai `titipanReturnId`, jadi tidak ada bukti maksud desain sebaliknya. Uji saya: pokok 1.000.000, kembali 300.000 menghasilkan `available` 400.000, seharusnya 700.000.
5. **Temuan 34: anggap patch S2916 tidak ikut ZIP.** `akunTitipanLive/Total/DebtTotal` tidak ditulis di mana pun di `modules/`, tetapi dibaca oleh `data-health-check.js` dan oleh `e2e/s2916-invarian-lintas-fitur.js` (invarian I2: total "Dana di rekening" = saldo akun non-SELF). Dua konsumen yang menuntut field itu menandakan `build()` seharusnya mengisinya. Saran: kirim versi benar `dana-titipan-aggregation-api.js`, jangan menulis ulang dari nol.

- ZIP kumulatif perbaikan, strictly additive: usulan 1, 5, 6, 8, 9, 10, 13, 14, 16, 17, 25, 30 (11, 12, 15, 18–24, 26–29, 31–33 opsional). Temuan 17 dan 18 ada di `modules/asset`, perlu persetujuan karena di luar domain finance.
- Temuan 2: pulihkan elemen HTML atau hapus kode mati?
- Temuan 25: konfirmasi bahwa pengembalian mode "keluar" memang tidak boleh masuk "dipakai" (saya menilai ini bug, tetapi hanya Anda yang tahu maksud tampilan "Dipakai").
- Temuan 34: apakah bagian `akunTitipan*` di `build()` memang seharusnya ada (patch S2916 tidak ikut ZIP) atau sengaja dihapus?
- Temuan 48: apakah memang boleh melepas tautan aset otomatis kendaraan? Rekomendasi putaran 10 (lihat temuan 48): Opsi 1, kendaraan SELF tidak dibiarkan tanpa aset; tautan aset otomatis dipulihkan, bukan dibuat ulang. Alasan: komentar S506 mengizinkan lepas tautan, tetapi Opsi A dan health-check menganggap kendaraan SELF tanpa aset sebagai masalah, dan tidak ada tes yang menetapkan prioritasnya. Menunggu jawaban pemilik (Opsi 1, 2, atau 3).
- Temuan 51: apakah Laporan Aset boleh menampilkan nilai penuh (dengan label) atau harus porsi sendiri? Rekomendasi: porsi sendiri, sama dengan `totalValue()` dan Kekayaan Bersih.
- Temuan 52: NJOPTKP dipotong per properti. Pilih: biarkan dengan catatan di Ringkasan Pajak, atau potong sekali pada properti terbesar (setelah dicek ke Perda setempat).
- Temuan 57: DIPUTUSKAN (putaran 12), opsi (a): buat transaksi 'beli' saldo awal otomatis. Tinggal persetujuan mengubah `modules/asset`.
- Persetujuan untuk temuan baru di luar `modules/finance`: 56–66 (`modules/asset`), 67 dan 68 (`modules/business`), 69 dan 70 (`modules/shop`), 44, 45, 46, 49, 50, 51, 52, 53, 54, 55 (`modules/asset`), 47, 48 (`modules/vehicle`). Keputusan 2 hanya mencakup 17, 18, 36, 37, 43.
- Persetujuan untuk temuan putaran 14 di luar `modules/finance`: 71–75, 76, 78, 80 (`modules/shared`), 77 dan 79 (`modules/self-reward`; 77 juga `modules/shared`). Belum diberikan.
- Temuan 71: apakah backup kustom (periode/tipe) tetap dipertahankan sebagai fitur dan hanya diberi penanda parsial, atau dihapus? Rekomendasi: pertahankan, tandai parsial, restore parsial digabung per ID.
- Persetujuan untuk temuan putaran 15 di luar `modules/finance`: 81, 82, 83, 85, 86, 87 (`modules/shared`), 84 (`modules/ai`), 88 dan 89 (`modules/shared` dan `pajak-aset-ui-wrappers.js` di root). Belum diberikan.
- Temuan 81: apakah arsip data lama tetap dipertahankan sebagai fitur? Rekomendasi: pertahankan dan perbaiki dengan memindahkan efek bersih transaksi yang diarsipkan ke `baseBalance` akun (satu snapshot/rollback, dengan pemeriksaan saldo sebelum dan sesudah), transaksi berpasangan diarsipkan bersama, transaksi masa depan tidak diarsipkan. Pilihan lain: (b) nonaktifkan arsip untuk modul `transactions` sampai perbaikan siap (arsip BBM/servis/KM tetap jalan); (c) hapus fitur. Sampai diputuskan, jangan memakai tombol "Hapus dari HP" pada data transaksi.
- Persetujuan untuk temuan putaran 16 di luar `modules/finance`: 90–95 (`modules/home`), 96–98 (`modules/business`). Belum diberikan.
- Persetujuan untuk temuan putaran 17 di luar `modules/finance`: 99–107 (`modules/shop`; 99, 101, 106 menyentuh `cobek-order.js` dan `cobek-tx-cart.js`, 104 dan 105 menyentuh presenter bisnis). Belum diberikan.
- Temuan 99: saat order berpiutang lunas diedit, apakah status lunas dan pemasukan pelunasan dipertahankan bila total, akun, dan DP tidak berubah, dan edit yang mengubah angka diblokir sampai pelunasan dibatalkan? Rekomendasi: ya (perilaku sekarang membuka piutang dan menghapus pemasukan tanpa peringatan).
- Temuan 103: bagaimana ongkir diperlakukan dalam laba Shop (pendapatan, biaya, atau netral)? Angka margin dan "modal" di Laporan bergantung pada jawabannya.
- Temuan 105: apakah "Terima Barang" per pesanan (`receiveItem`/`receiveAll`) memang menambah stok (penjualan sudah mengurangi stok saat dicatat), dan apakah penambahan itu harus tercatat sebagai pengeluaran? Rekomendasi: arahkan ke jalur PO.
- Lanjut (usulan): menyusun ZIP perbaikan sesuai "Saran perbaikan terkumpul" di bawah setelah izin dan keputusan di atas. Seluruh `modules/finance` dan `modules/asset` sudah dibaca penuh; `modules/home/renovasi.js` dan inti `modules/shop` (Order, keranjang, Etalase, harga, preorder) sudah dibaca penuh pada putaran 16–17.

### Saran perbaikan terkumpul (temuan 43–107, belum dikerjakan)

Semua baris di bawah adalah usulan. Tidak ada yang diterapkan. Kolom Izin: "Sudah" berarti sudah disetujui di keputusan 2 putaran 9; "Perlu" berarti file di luar `modules/finance` dan butuh persetujuan.

| # | File | Perubahan yang disarankan | Izin | Tes yang perlu ditambah |
| --- | --- | --- | --- | --- |
| 43 | `vehicle-core.js:755-760` | Income zakat memakai fungsi yang sama dengan `pajak-pbb-zakat.js` (satu sumber, termasuk saringan aliran klien dan `hitungKas`); utang memakai `FI.totalDebt()` bila ada | Sudah | Dana klien masuk akun non-SELF tidak memicu pengingat "WAJIB" |
| 44 | `aset.js` `investmentPerformance`, `renderDashboard` | `selfOwnedValue` untuk nilai dan modal; saring `_migratedToInvestmentId` dan `investmentId` | Perlu | Patungan 60/40 bernilai 1.000.000, modal 800.000: gain porsi sendiri 120.000 |
| 45 | `aset.js:540-545, 610-612` | Buat akun baru setelah aset tervalidasi; snapshot dan rollback seperti `akun.js` | Perlu | Edit aset yang sudah hilang dengan akun `__new__` tidak meninggalkan akun yatim |
| 46 | `aset.js` `importXLSX` (~1310-1369) | Satu validator nilai/modal/tanggal bersama dengan `_saveInner`; baris tidak valid dihitung "dilewati" dengan alasan | Perlu | `-500`, `0`, `1e15`, `'abc'`, `'Infinity'`, tanggal `'45000'` ditolak atau dikonversi |
| 47 | `vehicle-core.js:824-839` | Minta pilihan akun (default akun pembayaran terakhir); perbarui atau arsipkan Tagihan `vehtax:` lewat `BillDebtPiutangCanonicalWriter` | Perlu | Bayar pajak: saldo akun terpilih berkurang, Tagihan tertaut tidak menunggak, tidak tercatat dua kali |
| 48 | `vehicle-core.js:370-387` | Opsi 1: tautkan ulang aset `autoCreatedFromVehicleId === v.id` sebelum membuat baru; validasi nilai awal; health-check baca-saja untuk duplikat | Perlu + keputusan | Edit kendaraan SELF, pilih "Tidak terhubung": tidak ada aset kedua |
| 49 | `aset-owners.js:582` | Hapus satu `+` | Perlu | Mode `manual` memuat `<select` dan tidak memuat `NaN`; mode lain tidak memuat `</div>0<` |
| 50 | `aset-owners.js:481, 635, 700-702` | `parseAmtStrict` untuk nominal; tolak NaN; batas atas 999.000.000.000 untuk nilai tersirat | Perlu | `500.000` pada nilai 1.000.000 menjadi 50%; nilai tersirat dari `1.500.000` pada porsi 50% menjadi 3.000.000 |
| 51 | `aset-reports.js`, `aset-misc.js` | Helper populasi dan nilai "porsi sendiri", dipakai bersama `totalValue()` (satu paket dengan 44) | Perlu + keputusan | Angka Laporan, Insight, Penyusutan sama dengan `totalValue()` untuk set data tiga aset di temuan 51 |
| 52 | `aset-reports.js:272-274, 298` | `zakatableAssets` saring migrasi/tautan; PBB saring `isAssetOwnershipSelf` | Perlu + keputusan NJOPTKP | Aset termigrasi tidak masuk `hitungZakatAset`; properti INVESTOR tidak masuk PBB |
| 53 | `aset-reports.js:40-45, 134-149, 254-261` | Batasi residu 0..harga, tarif 0..100, NJOPTKP >= 0; `modalInvestasi <= 0` dianggap tidak ada | Perlu | Residu 2.000.000 pada harga 1.000.000 tidak menaikkan nilai buku; tarif `-5` ditolak |
| 54 | `aset-misc.js:816-825, 853-858` | Sertakan `basisCampur` di hasil; aturan AI beri catatan atau lewati | Perlu | Aturan AI tidak memicu diam-diam saat `basisCampur` benar |
| 55 | `aset-owners.js:645-731, 753-767` | Validasi draft sebelum `findOrCreate`; satu reconcile dan satu `save()`; snapshot dan rollback; `sameId` | Perlu | `saveOwners` ditolak tidak meninggalkan pemilik baru di registri |
| 56 | `investasi.js:558-632` | Validasi price/fee/tanggal; cek unit dengan memutar ulang urut tanggal; transaksi Keuangan setelah recompute, dengan snapshot dan rollback | Perlu | Jual bertanggal sebelum beli ditolak; `price -500` ditolak |
| 57 | `investasi.js:506-532` | Transaksi 'beli' saldo awal otomatis (keputusan: opsi a) | Perlu | Unit manual 100 + beli 10 = unit 110 |
| 58 | `investasi-list-view.js` `save()` | Validasi unit/avgPrice; panggil `_syncTitipanDebt` | Perlu | Unit -5 ditolak; utang titipan mengikuti cost baru |
| 59 | pemanggil `fmt` di presenter/view | Pakai `fmtFullSigned` pada nilai yang bisa negatif | Perlu | Rugi -200.000 tampil dengan minus |
| 60 | `investasi-view.js` | `parseAmtStrict`; satu basis kuota | Perlu | `500.000` pada nilai 1.200.000 menjadi 41,67% |
| 61 | `aset-emas-impor.js:102,193,196,258` | Kadar dari kolom/label saja; parser angka ID; validasi di `commit`; guard stale | Perlu | "Total Rp 999.000" tidak jadi kadar 999 |
| 62 | `aset-emas-impor.js:297` | Saring SELF dan migrasi | Perlu | Emas INVESTOR/termigrasi tidak masuk zakat |
| 63 | `aset-keluarga.js:56`, `property-management-api.js:36` | `isAssetOwnershipSelf` | Perlu | Aset kendaraan INVESTOR tidak ikut |
| 64 | `asset-portfolio-api.js:138` | Pisahkan kas negatif dari penyebut | Perlu | Persentase tidak melebihi 100% |
| 65 | `investasi.js` `holdingYieldPct` | CAGR hanya bila umur >= 1 tahun | Perlu | 1 hari +1% tidak menjadi 3678% |
| 67 | `shop-data-io-api.js:237-240`, `shop-pdf-import-ui.js:127`, `shop-scan-ui.js:121` | Satu parser angka Indonesia bersama; tolak atau tandai minus dan nilai tidak wajar | Perlu | `12.500,50` menjadi 12500,5 (bukan 1250050); `2,5` pada stok menjadi 2,5; `-5000` ditolak |
| 68 | `shop-data-io-api.js:252-258, 34-65` | `parseShopCSV` mengembalikan `undefined` untuk kolom yang tidak ada; `commitShopRows` melewatinya | Perlu | CSV `nama,harga_jual` tidak mengubah `stock` dan `hargaBeli` produk yang ada |
| 69 | `cobek-io.js:37-44` | Pakai parser angka bersama; kenali `jt`; desimal sebelum pengali | Perlu | `12.5rb` menjadi 12.500; `1.5k` menjadi 1.500 |
| 70 | `cobek-io.js:558-564` | Parser angka bersama untuk sel teks; tandai harga 0 di pratinjau | Perlu | `"Rp 12.500"` menjadi 12.500 |
| 71 | `backup-restore.js:271-286, 470, 762, 1077` | Tandai backup kustom parsial; restore parsial digabung per ID atau ditolak; jangan perbarui `lastBackup` | Perlu | Backup periode bulan ini direstore: transaksi lama tetap ada, saldo tidak berubah |
| 72 | `backup-restore.js:365-371` | Label transfer atau buang transfer; kutip `\n`/`\r` | Perlu | Catatan `a\nb` tetap satu record; transfer tidak berlabel Pengeluaran |
| 73 | `backup-restore.js:1530, 1471-1481, 1146` | Parser angka Indonesia bersama; total nominal di konfirmasi; format tanggal ketat | Perlu | `1.500.000` menjadi 1500000; `2026/11/15` menjadi `2026-11-15`; `15/11/26` menjadi `2026-11-15` |
| 74 | `backup-restore.js:1388` | Pertahankan `""` di pemisah record | Perlu | `Beli "kopi", enak` kembali utuh |
| 75 | `backup-restore.js:1329-1331` | Parser angka bersama (satu dengan 73) | Perlu | `Rp 50.000` menjadi biaya 50.000; km `1.300` menjadi 1300 |
| 76 | `modules-calc.js:333-348, 379-387` | Helper pemasukan pribadi bersama `FI` | Perlu | Pemasukan akun non-SELF tidak menaikkan saran alokasi |
| 77 | `self-reward-engine.js:80-96`, `modules-calc.js:822` | Satu fungsi `targetSaved(t)` (akun tertaut memakai saldo) | Perlu | Target tertaut akun bersaldo 12 jt, target 10 jt: `ok:true` |
| 78 | `modules-calc.js:138-144, 1031` | CAGR hanya bila rentang ≥ 365 hari; jepit `retOverride` | Perlu | 10% dalam 30 hari tidak dipakai sebagai return |
| 79 | `self-reward-view.js:198-212`, `self-reward-engine.js:48-52` | Batasi persen 0..100 dan hari 0..365 | Perlu | `500` ditolak |
| 80 | `modules-render.js:464-494` | Jangan menulis saat render; tawarkan tautan dengan konfirmasi lewat `patchMetaById` | Perlu | Membuka riwayat tidak mengubah `billLinkId` |
| 81 | `data-archive.js:149-167` | Hitung efek bersih per akun lalu tambahkan ke `baseBalance` dalam satu snapshot/rollback; arsipkan pasangan `transferPairId` bersama; jangan arsipkan tanggal masa depan; periksa saldo sebelum dan sesudah; periksa `save()` | Perlu + keputusan | Arsip 2024: saldo semua akun sama sebelum dan sesudah; tidak ada kaki transfer yatim |
| 82 | `modules-render.js:301-313` | Lewati `hitungKas===false` atau pakai agregator bersama dengan `_dashMonthlyIncExp` | Perlu | Kartu Keuangan dan Beranda sama untuk data berisi "Catatan saja"; tidak ada defisit palsu |
| 83 | `modules-render-b.js:574, 598-599, 648-660` | Grafik, `km`, dan `lapAvg` memakai aturan dan populasi yang sama dengan `laporanTotalsSafe` | Perlu | Batang pengeluaran tidak berubah oleh "Catatan saja"; jumlah kategori sama dengan total pada basis pribadi |
| 84 | `feature-insights.js:103` | Satu fungsi pemasukan zakat bersama (satu paket dengan 43); `t.amount||0` | Perlu | "Catatan saja" tidak memicu atau menaikkan insight zakat |
| 85 | `profil-pengaturan.js:20-27`, `modules-render-b.js:1109-1113` | Pertahankan nilai lama untuk masukan kosong/tidak valid; izinkan 0 pada kiriman; tampilan tidak memakai `||` default | Perlu | Kiriman 0 tetap 0 setelah mengubah kolom profil lain |
| 86 | `modules-render.js:689-697` | `sisaTenor!=null&&Number.isFinite`; jepit `sudah` dan `pct` | Perlu | Tidak ada "NaN%" atau persen negatif |
| 87 | `modules-calc.js:640-667` | `parseAmtStrict`, tolak `<=0`, `Math.round`, batas atas; catatan tanpa `escapeHtml`; guard stale dan rollback | Perlu | `-500000` dan `1e6` ditolak |
| 88 | `kalkulator-input.js`, `pajak-aset-ui-wrappers.js` | Tetapkan satu parser nominal rupiah dan satu parser kuantitas; tabel uji sebagai tes | Perlu + keputusan | Tabel uji temuan 88 lulus untuk parser rupiah |
| 89 | `pajak-aset-ui-wrappers.js:178-193` | Saring `hitungKas` dan `isAliranKlienSafe`; bandingkan `slice(0,10)` | Perlu | Pengeluaran "Catatan saja" tidak memutus hari tanpa belanja |
| 90 | `renovasi.js:768, 939` | Helper penghapus transaksi pembayaran yang memanggil `onTalanganTxDeleted`, dipakai `delTx`, `deleteItemPayment`, `deleteItem` | Perlu | Hapus pembayaran bertalangan menutup piutang tertaut di tiga jalur |
| 91 | `renovasi.js:249` | Kerjakan pada salinan; terapkan setelah konfirmasi lolos; periksa `save()` | Perlu | Batal konfirmasi tidak mengubah proyek |
| 92 | `renovasi.js:111, 314, 476, 513` | Satu fungsi `renovIncoming(p)` yang menyaring `hitungKas===false` | Perlu | Panel, ekspor, dan state sama (300.000) |
| 93 | `renovasi.js:364` | Tolak refund melebihi `danaTertahan` atau minta konfirmasi nombok | Perlu | Refund 500.000 tanpa DP ditolak |
| 94 | `renovasi.js:461, 870` | `Math.round` pada harga item di `saveItem` dan impor | Perlu | Harga 100,4 disimpan 100 |
| 95 | `renovasi.js:407` | Parser rupiah tunggal (keputusan 88, Paket F) | Perlu + keputusan | `0.125`, `1e3`, `1.5jt` sesuai tabel temuan 88 |
| 96 | `sewakios.js:167-187`, `transaksi-b.js:653` | Reset `pendingUnitId` saat modal ditutup; `applyPaymentLink` periksa tipe `income` dan token | Perlu | Batal lalu catat pengeluaran tidak menautkan unit |
| 97 | `tukang-absensi.js:510, 594, 714, 726`, `transaksi-b.js:654` | Reset saat modal dibatalkan; cocokkan nominal dengan total entri | Perlu | Transaksi 5.000 tidak mengunci absensi Rp 140.000 |
| 98 | `tukang-absensi.js:89, 160` | Tolak `jamKerjaNormal<=0` dan `>24`; jepit di `hitungHari` | Perlu | Normal −3 ditolak |
| 99 | `cobek-order.js:279-324, 383-388` | Pertahankan lunas bila angka tidak berubah; blokir edit nominal saat lunas; simpan `dpAmount` asli | Perlu + keputusan | Edit catatan order berpiutang lunas tidak mengubah kas dan status |
| 100 | `cobek-order.js:455-482`, `cobek-tx-cart.js:712-771` | `modal` edit dari `unitCost` historis; isi `totalCogs` juga pada baris baru | Perlu | Edit catatan tidak mengubah laba setelah harga beli berubah |
| 101 | `cobek-tx-cart.js:868-883` | Pakai `syncShopSalePayment` di `applyTxShopSaleFromTx` (satu jalur dengan 99) | Perlu | Edit transaksi bertaut dengan piutang lunas tidak membuka piutang atau mengubah kas |
| 102 | `cobek-etalase.js:495-533`, `product-repository.js` | Validasi diskon 0..100, harga beli dan reseller >= 0; jepit harga default >= 0 | Perlu | Diskon 150 dan harga beli −5.000 ditolak; total tidak negatif |
| 103 | `cobek-order.js:661-670, 785-806` | Margin dari penjualan tanpa ongkir atau ongkir masuk laba; label | Perlu + keputusan | Margin 50% untuk penjualan 20.000, ongkir 1.000, laba 10.000 |
| 104 | `business-flow-presenter-inventory.js:59-96` | Pilih akun SELF; `Math.round`; snapshot dan rollback; periksa `save()` | Perlu | PO tidak memakai akun non-SELF; kegagalan `create` tidak mengubah stok |
| 105 | `business-flow-presenter.js:440-473, 755-784` | Arahkan ke jalur PO atau minta biaya; beri `meta` ledger | Perlu + keputusan | Dua kali `receiveItem` tidak menambah stok dua kali |
| 106 | `cobek-tx-cart.js:649-675, 699-751` | Periksa stok produk dasar dan add-on sebelum menjual bundel | Perlu | Bundel dengan komponen stok 0 ditolak atau diberi peringatan |
| 107 | `cobek-pricing.js:284-317, 354, 397-412` | Jangan isi transport otomatis dari BBM per liter; batasi margin; pratinjau harga sebelum menimpa | Perlu | Tanpa transport, rekomendasi memakai transport 0 |

Urutan paket yang diusulkan (sama dengan pola ZIP kumulatif strictly additive):

1. **Paket A, risiko rendah dan kecil:** 49, 52 (saringan zakat dan PBB), 53, 54.
2. **Paket B, satu helper nilai dan populasi:** 44, 51, 17, 18 (sudah disetujui), dan 50.
3. **Paket C, atomik dan rollback:** 45, 55, 36 (sudah disetujui), 46.
4. **Paket D, kendaraan:** 43 (sudah disetujui), 47, 48 (setelah keputusan).
5. **Paket E, investasi dan emas:** 56, 58, 59, 60, 61, 62, 63, 64, 65 (57 dengan opsi a).
6. **Paket F, impor dan parser angka (`modules/business`, `modules/shop`, `modules/shared`):** 67, 68, 69, 70, ditambah 73 dan 75 (parser angka yang sama; `modules/shared`, izin terpisah), 74, dan 88 (keputusan parser tunggal; sebaiknya diputuskan lebih dulu agar 67, 69, 70, 73, 75 memakai parser yang sama). Prioritas tinggi karena 68 menghapus stok dan modal secara diam-diam; bisa dikerjakan lebih dulu dari paket lain.
7. **Paket G, backup, restore, dan arsip (`modules/shared`):** 81 (Tinggi: arsip mengubah saldo akun; sebaiknya didahulukan setelah keputusan pemilik), 71 (Tinggi, bisa dikerjakan segera setelah Paket F), 72.
8. **Paket H, kalkulasi, saringan "Catatan saja", dan Self Reward (`modules/shared`, `modules/ai`, `modules/self-reward`):** 76, 77 (satu paket dengan temuan 13), 78, 79, 80, ditambah 82, 83, 84 (satu paket dengan 16 dan 43), 85, 86, 87, 89.
9. **Paket I, Renovasi (`modules/home/renovasi.js`):** 90, 91, 92, 93, 94, ditambah 95 (setelah keputusan parser tunggal, Paket F). 90 dan 93 prioritas karena menyentuh piutang dan dana tertahan.
10. **Paket J, Shop: Order, keranjang, Etalase, PO (`modules/shop`):** 99 dan 101 (satu jalur `syncShopSalePayment`; 99 prioritas tinggi karena menghapus pemasukan tanpa peringatan), 100, 102 (satu validasi dengan Paket F), 104, 106, 107; 103 dan 105 setelah keputusan pemilik.
11. **Paket K, Sewa Kios dan Tukang (`modules/business`):** 96, 97, 98 (96 dan 97 memerlukan token tautan pada alur `transaksi-b.js`).

---

## Audit Putaran 18 — Akumulasi Temuan Read-only (Bagian B)

**Basis:** `app-main (25).zip`  
**Mode:** Read-only; tidak ada source yang diubah. Tidak ada patch/build/full test dijalankan pada putaran ini.  
**Status:** Audit masih berjalan; dokumen ini merupakan akumulasi temuan dan area yang belum diverifikasi, bukan sertifikasi final.

### Batas audit / pencegahan duplikasi

Putaran ini melanjutkan cakupan yang tersisa dari Putaran 17, tanpa mengulang audit modul yang telah dinyatakan selesai di putaran sebelumnya. Area cakupan: sisa Shop, Scan-OCR, Cross, Dashboard Hub, Database API, AI, Logistics, dan Backup API/Restore.

### Temuan kandidat

#### S18-SHOP-01 — Mekanisme return membatasi satu return POSTED per transaksi penjualan

- **File:** `modules/shop/shop-sot-governance.js`
- **Fungsi:** `returnSale(saleId, {reason, qtyByProduct}={})`
- **Bukti source:** sebelum memproses item, fungsi mencari record `D0.shopReturns` dengan `saleId` sama dan `status === 'POSTED'`; bila ada, langsung mengembalikan hasil duplicate. Sementara itu, quantity pada pemrosesan item dihitung sebagai `Math.min(requestedQty, saleItemQty)` tanpa menghitung kumulatif return terdahulu per produk.
- **Dampak potensial:** return parsial pertama dapat menutup peluang mencatat return parsial berikutnya untuk sale yang sama. Misalnya, bila 10 unit dijual dan 3 unit dikembalikan lalu kemudian 2 unit lagi, call kedua akan diperlakukan duplicate. Ini berpotensi menyebabkan kuantitas return/stock/COGS reversal tidak merepresentasikan total pengembalian aktual.
- **Status:** Kandidat kuat dari source, belum runtime-verified.
- **Test terkait:** `tests/shop-s1932-s1940-governance.test.js` menguji return satu kali dan duplicate call, tetapi bukti yang ditemukan belum mencakup skenario beberapa return parsial bertahap.
- **Verifikasi yang disarankan:** uji return 3/10, lalu 2/10 pada sale yang sama; periksa saldo stok, total return qty, idempotency, COGS reversal, dan audit trail. Pastikan juga request melebihi sisa qty return ditolak.

#### S18-SHOP-02 — Approval opname dapat menerapkan sebagian adjustment sebelum gagal

- **File:** `modules/shop/shop-sot-governance.js`
- **Fungsi:** `approveOpname(opnameId)`
- **Bukti source:** loop line opname menjalankan `adjustStock()` satu per satu. Jika sebuah adjustment gagal, fungsi segera mengembalikan hasil gagal; adjustment dari line sebelumnya sudah diterapkan. Status opname baru menjadi `APPROVED` setelah seluruh loop selesai.
- **Dampak potensial:** opname multi-produk dapat berakhir dengan sebagian stok sudah berubah sementara opname masih belum approved. Retry mungkin berinteraksi dengan idempotency key per opname/product, tetapi keseluruhan workflow tidak tampak atomik dari source yang dibaca.
- **Status:** Kandidat source-level; perlu verifikasi failure injection untuk menentukan dampak retry dan apakah ada mekanisme kompensasi.
- **Test terkait:** test governance yang ditemukan menguji opname satu produk sukses; belum terlihat test multi-line dengan kegagalan pada line tengah.
- **Verifikasi yang disarankan:** opname 3 produk, paksa adjustment produk kedua gagal, lalu audit stok, ledger, status opname, dan retry approval.

### Area yang sudah ditinjau pada putaran ini — belum dinaikkan menjadi temuan

- **Cross:** slice `action-queue.js`, `decision-center-api.js` awal; rendering action-queue memiliki guard per-item; belum ada bug terverifikasi dari slice ini.
- **Logistics / Trip:** `logistics-service.js` dan `trip-engine.js` awal; facade/wrapper dan integrasi belum tampak aktif penuh pada slice yang diperiksa; belum ada bug terverifikasi.
- **Backup History / Health:** `backup-history-api.js`, `backup-health-api.js` awal; batas riwayat 50 dan summary status; belum ada bug terverifikasi pada slice.

### Area belum selesai dibaca/verifikasi

- Sisa Shop (presenter, inventory, generic stores/services, canonical writer, ledger, reminder, professional audit, trip presenter)
- Scan-OCR (`scan-ocr.js`, `scan-ocr-b.js`)
- Cross seluruh slice yang tersisa
- Dashboard Hub seluruh file
- Database API (`modules/engine/database-api.js`)
- AI (command center, core, decision engine, service, chat action, feature insights, categorization)
- Logistics (pendalaman engine/service)
- Backup API dan restore (pendalaman alur dan failure paths)

### Status keseluruhan

- Temuan kandidat yang tercatat: **2** (Shop governance).
- Temuan yang runtime-verified: **0**.
- Perubahan source: **0**.
- Patch: **belum dibuat**.
- Audit: **belum selesai**.

### Update progres lanjutan (28 Nov 2026)

#### Pendalaman source — S18-SHOP-01/02

Kedua kandidat di atas dipertahankan. Pemeriksaan source menguatkan alur yang disebutkan: return memblokir berdasarkan satu return berstatus `POSTED` per sale; opname menjalankan adjustment berurutan dan status approval baru ditulis setelah loop. Belum dilakukan failure injection/runtime, sehingga keduanya tetap kandidat, bukan bug runtime terverifikasi.

#### S18-OCR-01 — Import scan akun menggunakan save-failure rollback terbatas pada D.accounts

- **File:** `modules/shared/scan-ocr-b.js`
- **Fungsi:** `UniversalScan.importSelected()`
- **Bukti source:** fungsi membuat snapshot `D.accounts`, melakukan mutasi akun selected, lalu memanggil `save()`. Jika `save()===false`, hanya `D.accounts` dikembalikan dari snapshot dan fungsi keluar. Jalur normal menutup modal dan refresh beberapa presenter.
- **Penilaian:** mekanisme rollback akun terlihat eksplisit; belum ada bukti source yang cukup bahwa ini menyebabkan kehilangan data. Perlu uji persistensi gagal dan state writer lintas-tab untuk memastikan rollback/persistence benar-benar konsisten. **Tidak dinaikkan sebagai bug.**

#### S18-DB-01 — Database API vehicle: race dedup dan fallback perlu uji kontrak

- **File:** `modules/engine/database-api.js`
- **Fungsi:** `dbVehicleEnsureLoaded()`, `_vehicleDbDoLoad()`, `dbVehicleInvalidateCache()`.
- **Bukti source:** pemuatan IndexedDB didedup melalui `_vehicleDbLoadPromise`; pada storage tidak tersedia/gagal, API menetapkan fallback dan `_vehicleDbLoaded=true`. Invalidate reset cache dan promise.
- **Penilaian:** desain ini tampak sengaja menangani race dan fallback. Tidak ada bug yang dinaikkan. Area uji yang masih relevan: invalidate saat load sedang berlangsung, kegagalan write seed, serta apakah caller render sync selalu menunggu ensureLoaded (catatan file menyatakan load utama telah await).

#### Status slice cross yang diperiksa

Pencarian pola dan pembacaan slice pada `action-queue.js`, `life-priority-panel.js`, `decision-center-api.js`, dan `priority-engine.js` menemukan guard try/catch per-item di presenter yang rentan serta filter warning/rekomendasi. Tidak ada temuan baru yang cukup kuat untuk dinaikkan. Pemeriksaan ini belum menggantikan pembacaan penuh seluruh slice Cross.

### Peta pekerjaan yang masih tersisa

- [ ] Shop remainder: presenter, generic stores/services, ledger/writer, restock, audit, trip presenter — pembacaan penuh dan cross-check test.
- [ ] Scan-OCR: pembacaan penuh `scan-ocr.js` serta parser dan jalur preview/import, uji kontrak yang tersedia.
- [ ] Cross: seluruh file API/presenter/home/summary dan dependensi.
- [ ] Dashboard Hub: seluruh registry/settings/search/favorit/overview/hub/dedup.
- [ ] Database API: master categories, model/manufacturer APIs, caller contract dan test.
- [ ] AI: core/decision/service/command-center/chat action/insights/kategorisasi dan persistence/recovery.
- [ ] Logistics: engine/service serta caller/wiring UI.
- [ ] Backup: API, restore, import guards, snapshot consistency, failure paths.

### Angka checkpoint

- Kandidat Shop: **2** (belum runtime-verified).
- Kandidat tambahan terangkat dari OCR/DB/Cross: **0**.
- Area yang dinyatakan selesai secara keseluruhan: **0**; pemeriksaan slice saja tidak dianggap audit area selesai.
- Source modified: **0**.
- Runtime/full regression: **belum dijalankan**.

#### Update checkpoint — pembacaan lanjutan (28 Nov 2026)

##### Dashboard Hub / Database API / OCR / AI (source review lanjutan, belum full-area sign-off)

- **Dashboard Hub:** pembacaan `dashboard-hub.js` dan `dashboard-hub-search.js` memperlihatkan peta navigasi tab/page eksplisit, guard target modal/page, serta switch section untuk goTo yang berada pada section tersembunyi. Search menggunakan FEATURE_REGISTRY dan target metadata. Belum ada bug tambahan yang dapat dibuktikan pada potongan ini; perlu cross-check seluruh registry, favorit, settings, overview, dedup dan tests.
- **Database API:** pembacaan bagian vehicle database menegaskan loader memakai promise dedup, fallback seed, cache invalidation, serta registered source; belum ada bug tambahan. Race invalidation ketika load sedang berlangsung tetap menjadi area uji, bukan temuan.
- **Scan-OCR:** bagian worker/recognize menunjukkan promise worker dedup, reset worker ketika recognize gagal, timeout initialization/recognize dan retry, serta modal epoch stale guard pada hasil scan. Ini adalah mitigasi yang terlihat; belum selesai memeriksa seluruh parser dan import workflow sehingga belum ada sign-off.
- **AI Core:** outbox event memiliki queue write chain, dedup eventId, replay menunggu emitAsync, dan listener async pada emit biasa dipantau serta dijournal ketika gagal. Belum ditemukan bug pada potongan yang diperiksa; pemeriksaan AI belum mencakup keseluruhan rule/service dan persistence recovery.

Tidak ada kandidat temuan baru yang dinaikkan dari potongan review tersebut. Source tetap tidak diubah.

#### Update checkpoint — Scan-OCR BillMultiScan import guard (28 Nov 2026)

##### S18-OCR-02 — BillMultiScan.importSelected tidak terlihat memakai stale-state mutation guard

- **File:** `modules/shared/scan-ocr.js`
- **Fungsi:** `BillMultiScan.importSelected()`
- **Bukti source:** fungsi mem-filter item checked, lalu loop memanggil `BillDebtPiutangCanonicalWriter.add('bills', ...)`, dilanjutkan `save()`, close modal, refresh, dan toast sukses. Tidak terlihat pemeriksaan `_financeMutationBlockedByStaleState()` sebelum mutasi atau pemeriksaan hasil `save()`.
- **Kontras source:** `UniversalScan.importSelected()` pada `modules/shared/scan-ocr-b.js` menjalankan `_financeMutationBlockedByStaleState()` sebelum mutasi dan memeriksa `save()===false`, dengan snapshot/rollback `D.accounts`. `saveBill()` pada `modules/finance/tagihan-kalender.js` juga memeriksa stale-state guard.
- **Potensi dampak:** pada kondisi tab finansial stale akibat perubahan lintas-tab, import batch tagihan bisa melakukan mutasi lokal yang tidak mengikuti guard yang dipakai jalur mutasi finansial lain; hasil persistence/overwrite bergantung kontrak save dan mekanisme stale-state.
- **Status:** kandidat untuk verifikasi runtime; belum dinyatakan bug terverifikasi karena perlu uji stale-tab dan kontrak `save()`/guard lengkap.
- **Verifikasi:** buka dua tab, ubah data finance di tab kedua hingga tab pertama stale, jalankan scan/preview/import pada tab pertama, periksa apakah import diblokir dan state/persistence konsisten.

##### S18-OCR-03 — Import BillMultiScan mengabaikan hasil return writer dan save

- **File:** `modules/shared/scan-ocr.js`
- **Fungsi:** `BillMultiScan.importSelected()`
- **Bukti source:** hasil `BillDebtPiutangCanonicalWriter.add()` tidak dikumpulkan/diperiksa; `save()` dipanggil tanpa memeriksa hasil, tetapi UI kemudian menutup modal, refresh dan menampilkan toast sukses.
- **Potensi dampak:** bila writer melempar exception (misalnya ID duplicate) atau save gagal secara kontrak, proses dapat berhenti/berakhir tanpa status hasil yang akurat; jalur ini tidak memiliki rollback batch eksplisit.
- **Status:** kandidat lemah-menengah, perlu uji failure injection pada writer/save. Tidak diklaim sebagai kehilangan data aktual.

#### Status checkpoint OCR

- Parser multi-item dan alur preview/import dibaca pada source slice ini.
- UniversalScan rollback/guard akun terlihat; tidak dinaikkan menjadi bug.
- BillMultiScan stale-state guard dan hasil persistence menjadi dua kandidat untuk diuji, bukan bug runtime terverifikasi.
- Tidak ada source yang dimodifikasi.

#### Update checkpoint — Shop Purchase Order Batch Receiving (28 Nov 2026)

##### S18-SHOP-03 — `receivePurchaseOrderBatch()` mengabaikan hasil penerimaan tiap PO dan selalu melaporkan sukses

- **File:** `modules/shop/business-flow-presenter-inventory.js`
- **Fungsi:** `receivePurchaseOrderBatch(batchId)`
- **Bukti source:** fungsi mengambil semua PO dalam batch, menjalankan `items.forEach((p) => this.receivePurchaseOrder(p.id))`, tidak mengumpulkan/memeriksa hasil return per-item, kemudian langsung mengembalikan `{ ok: true, batchId, purchases: items }`.
- **Kontras:** `receivePurchaseOrder()` sendiri dapat mengembalikan `{ok:false}` bila produk tidak ditemukan, validasi gagal, ProductRepository mutation gagal, atau jalur FinanceTxSOT gagal/exception. Batch wrapper tidak memeriksa status per-item maupun memastikan semua item telah RECEIVED.
- **Dampak potensial:** batch penerimaan yang hanya berhasil sebagian atau gagal pada item tertentu dapat tetap dilaporkan `ok:true` oleh wrapper. Caller/UI yang hanya memeriksa hasil batch dapat menganggap seluruh batch selesai. Data tiap PO mungkin tetap mencerminkan kegagalan, sehingga ini kandidat masalah status/result contract dan konsistensi workflow, bukan bukti stok hilang.
- **Status:** kandidat source-level kuat; runtime failure injection belum dilakukan.
- **Test terkait:** `tests/purchase-order-batch-s381.test.js` (sekitar baris 120–148) menguji batch sukses, idempotensi ketika dipanggil ulang, dan batch tidak dikenal; belum mencakup satu item receiving gagal di tengah batch dan pemeriksaan aggregate result.
- **Verifikasi yang disarankan:** batch minimal 3 PO; inject kegagalan receiving pada item kedua; periksa status/stock/ledger/transaction untuk tiap item dan result wrapper. Pastikan wrapper melaporkan partial/failed dan retry tidak menggandakan side effect.

##### Penilaian Shop tambahan

S18-SHOP-03 ditambahkan sebagai kandidat baru. S18-SHOP-01 dan S18-SHOP-02 tetap kandidat, belum runtime-verified. Pembacaan slice ini tidak menghasilkan temuan lain yang dinaikkan.

### Angka checkpoint terbaru

- Kandidat Shop: **3** (belum runtime-verified).
- Kandidat Scan-OCR: **2** (belum runtime-verified; S18-OCR-01 tetap catatan mitigasi, bukan bug).
- Kandidat runtime-verified: **0**.
- Source modified: **0**.
- Audit Putaran 18: **belum selesai**.

#### Update checkpoint — Backup/Restore: Import Car Notes persistence contract (28 Nov 2026)

##### S18-BACKUP-01 — `importCarData()` tidak memeriksa hasil `save()` pada batch Car Notes

- **File:** `modules/shared/backup-restore.js`
- **Fungsi:** `importCarData(e)` (jalur JSON/CSV)
- **Bukti source:** setelah batch BBM/servis diolah dan validasi odometer dilewati, fungsi memanggil `save();` lalu render, menampilkan hasil import selesai dan toast sukses. Berbeda dengan jalur import transaksi finansial dalam file yang sama (sekitar baris 1177), yang memeriksa `save()===false`, melakukan rollback snapshot dan melempar error.
- **Dampak potensial:** bila `save()` mengembalikan `false` saat persistensi menolak mutasi, import Car Notes dapat menampilkan sukses dan meninggalkan perubahan hanya di state memori/berisiko tidak tersimpan. Jalur catch tidak dipicu oleh return false.
- **Status:** kandidat source-level; belum failure-injection/runtime verified. Risiko persisten aktual bergantung kontrak `save()` dan pipeline writer.
- **Test terkait:** `tests/fuel-import-csv-integration-s2748.test.js` menguji idempotensi dan rollback odometer; stub `save()` tidak memodelkan kegagalan. `tests/backup-restore-regression-s266.test.js` menguji import JSON dedup dan backup/restore, tetapi tidak membuktikan penanganan save false pada Car Notes.
- **Verifikasi yang disarankan:** inject `save:()=>false` pada import BBM/servis CSV dan JSON; pastikan import tidak mengumumkan sukses dan domain serta derived fuel state di-rollback.

##### Test slice Backup/Restore yang dijalankan

Perintah: `node --test tests/fuel-import-csv-integration-s2748.test.js tests/backup-restore-regression-s266.test.js`

- **Hasil:** 25/25 PASS.
- Ini hanya hasil dua test file tersebut; bukan full test repository.
- Test restore mengeluarkan diagnostic log untuk kasus simulasi init gagal yang memang ditangani dalam test rollback; tidak mengubah status test menjadi gagal.

### Angka checkpoint terbaru (setelah Backup/Restore slice)

- Kandidat Shop: **3**.
- Kandidat Scan-OCR: **2**.
- Kandidat Backup/Restore: **1** (S18-BACKUP-01).
- Kandidat runtime-verified: **0**.
- Test slice dijalankan: **25/25 PASS** (dua file test; bukan full suite).
- Source modified: **0**.
- Audit Putaran 18: **belum selesai**.

#### Update checkpoint — verifikasi regression test slice lanjutan (28 Nov 2026)

Dilakukan eksekusi test pada source ZIP yang diekstrak di `/mnt/data/audit18/app-main`, bukan pada source yang diubah.

Perintah test:

`node --test tests/dashboard-hub-goto-subtab.test.js tests/dashboard-hub-registry.test.js tests/dashboard-hub-settings.test.js tests/dashboard-hub-overview-s2612.test.js tests/scan-ocr-epoch-guard.test.js tests/scan-ocr-wallet.test.js tests/scan-ocr-bibit-detail.test.js tests/ai-decision-engine-s286.test.js tests/ai-service-wireevents-account-product-investment-sesi-c.test.js tests/s2473-ai-event-outbox-recovery.test.js tests/s2474-ai-outbox-backup-restore.test.js tests/s2475-ai-outbox-snapshot-flush.test.js tests/database-api-vehicledb-ensureloaded-dedup-sesi-b-followup.test.js tests/database-api-vehicledb-registersource-sesi-gap-a.test.js`

- **112/112 test PASS, 0 FAIL**.
- Ini hasil test terpilih dari 14 file, bukan full repository test.
- Test mencakup dashboard-hub navigation/registry/settings/overview, scan epoch/wallet/Bibit parser, AI decision/wire events/outbox recovery+backup+flush, serta database API loader dedup/registerSource.
- Output log error AI listener dan rule error berasal dari skenario test yang memang menguji penanganan error; test terkait tetap PASS.
- Test ini tidak memverifikasi kandidat failure injection S18-SHOP-01/02/03, S18-OCR-02/03, atau S18-BACKUP-01.

##### Penilaian slice lanjutan

Tidak dinaikkan temuan baru dari slice yang diuji ini. Hasil test PASS mendukung regression coverage untuk perilaku yang test tersebut nyatakan, bukan sign-off seluruh file/domain.

- Kandidat Shop: **3**.
- Kandidat Scan-OCR: **2**.
- Kandidat Backup/Restore: **1**.
- Kandidat runtime-verified: **0**.
- Slice test lanjutan: **112/112 PASS**.
- Source modified: **0**.
- Audit Putaran 18: **belum selesai**.

#### Update checkpoint — Cross/Personal Decision Center test slice (28 Nov 2026)

Eksekusi test:

`node --test tests/priority-engine-s286.test.js tests/cross-module-dependency-graph-s286.test.js tests/cross-module-own-contract-s286.test.js tests/cross-module-sync-finalisasi-s201.test.js tests/s691-cross-dashboard-card-combinedattention-splitclick.test.js`

- **66/66 PASS, 0 FAIL** (5 file test).
- Cakupan: dependency graph cross tanpa siklus, kontrak cross, summary/briefing reuse, PriorityEngine filtering/order, dashboard card combined attention navigation, dan konsistensi aset lintas finance.
- Review source `priority-engine.js`, `life-dashboard-summary-api.js`, `unified-summary-api.js`: flow menggabungkan sumber summary dengan filter severity/over dan order yang ditentukan. Pada slice ini tidak ada mismatch yang dapat dibuktikan; tidak dinaikkan temuan baru.
- Test terpilih ini bukan full suite dan tidak membuktikan semua domain dashboard.

Angka kandidat tetap: **3 Shop + 2 Scan-OCR + 1 Backup/Restore = 6**, semuanya kandidat source-level; runtime-verified **0**. Source modified **0**. Audit Putaran 18 belum selesai.

#### Update checkpoint — Reproduksi terisolasi Shop Governance (28 Nov 2026)

Dilakukan pemeriksaan ulang source dan eksekusi harness Node terisolasi terhadap `ShopSotGovernance` dari ZIP sumber. Harness menggunakan helper repository `tests/helpers/loadSource`; bukan browser/runtime produksi.

##### S18-SHOP-02 — Stock opname multi-line partial application saat approval gagal (reproduksi harness)

- **Source:** `modules/shop/shop-sot-governance.js`, `approveOpname(opnameId)`.
- **Mekanisme:** fungsi memproses setiap line berurutan melalui `adjustStock()`, lalu langsung return `{ok:false}` bila satu line gagal. Tidak ada rollback terhadap line yang sudah berhasil di-adjust sebelumnya; status opname baru diubah ke `APPROVED` setelah loop selesai.
- **Reproduksi terisolasi:** opname dua produk (p1 stock 5 → fisik 8; p2 stock 2 → fisik 4). Setelah kedua line dihitung, p2 dihapus dari katalog sebelum approval. Approval menghasilkan `{ok:false, reason:'Produk tidak ditemukan'}` pada line p2.
- **Observed state setelah gagal:** p1 sudah berubah dari stock 5 menjadi 8; satu adjustment dan satu ledger entry sudah tercatat; p2 tidak ditemukan; opname tetap `COUNTING`; hasil approval gagal.
- **Kesimpulan:** partial application pada approval opname direproduksi di harness terisolasi, dengan data setup yang sengaja memicu kegagalan line kedua. Ini membuktikan perilaku fungsi dalam harness, bukan bukti insiden pada data pengguna/production.
- **Status:** <text>Reproduced in isolated harness; runtime aplikasi/browser belum diverifikasi.</text>
- **Risiko:** opname tetap pending/counting walau sebagian stock sudah diubah. Retry berpotensi melanjutkan, namun hasilnya perlu dianalisis terhadap line/idempotency dan data produk yang berubah.

##### S18-SHOP-01 — Return bertahap untuk sale yang sama terblokir (reproduksi harness)

- **Source:** `modules/shop/shop-sot-governance.js`, `returnSale(saleId,{reason,qtyByProduct})`.
- **Mekanisme:** sebelum menghitung qty yang diminta, fungsi mengembalikan `duplicate:true` jika sudah ada return record dengan `saleId` yang sama dan `status==='POSTED'`. Ini merupakan pemeriksaan tingkat sale, bukan per-return/per-item kumulatif.
- **Reproduksi terisolasi:** sale satu produk qty 5; return pertama qty 2 berhasil (stock menjadi 2 dari awal 0). Return kedua qty 1 pada saleId sama menghasilkan `ok:true, duplicate:true`, mengembalikan record return pertama, dan tidak membuat record baru atau menambah stock.
- **Kesimpulan:** satu return parsial yang sudah POSTED membuat permintaan return kedua untuk saleId sama diperlakukan duplicate; harness mengonfirmasi jalur tersebut.
- **Status:** <text>Reproduced in isolated harness; runtime aplikasi/browser belum diverifikasi.</text>
- **Catatan:** kode ini mungkin merupakan kebijakan return sekali per sale; source mengizinkan qty parsial (`qty=Math.min(...)`) dan menandai status `PARTIAL_OR_FULL`, sehingga ketidakjelasan/kontradiksi kontrak perlu ditetapkan sebelum menyimpulkan bug domain definitif.

##### Test slice yang dijalankan pada checkpoint ini

Perintah:

`node --test tests/shop-s1932-s1940-governance.test.js tests/purchase-order-batch-s381.test.js`

- **41/41 PASS**, dua file test.
- Test existing menguji jalur return standar, opname standar, batch PO sukses, idempotensi dan berbagai kondisi UI/keranjang.
- Test existing tidak menguji partial return tahap kedua maupun kegagalan approval opname di tengah multi-line.
- Reproduksi kandidat di atas dilakukan dengan skrip harness terpisah (bukan test suite existing dan tidak menulis ke repository).

##### Status akumulasi setelah verifikasi terisolasi

- Kandidat Shop: **3** (S18-SHOP-01 dan S18-SHOP-02 direproduksi di harness terisolasi; S18-SHOP-03 source-level).
- Kandidat Scan-OCR: **2**.
- Kandidat Backup/Restore: **1**.
- Reproduksi harness: **2 perilaku** (return bertahap terblokir; opname partial application).
- Bug runtime aplikasi/browser: **belum diverifikasi**.
- Test slice Shop: **41/41 PASS**.
- Source modified: **0**.
- Audit Putaran 18: **belum selesai**.

#### Update checkpoint — Database API focused regression slice (28 Nov 2026)

Eksekusi 10 file test Database API dan wiring master/service interval:

`node --test tests/database-api-vehicledb-ensureloaded-dedup-sesi-b-followup.test.js tests/database-api-vehicledb-registersource-sesi-gap-a.test.js tests/database-api-vehicledb-storage-sesi-b.test.js tests/database-api-master-generic-wiring-followup.test.js tests/database-api-mastercategory-sesi-d.test.js tests/database-api-manufacturer-vehiclemodel-s-a1.test.js tests/database-api-vehicle-modelid-resolve-s-a2.test.js tests/database-api-vehicle-migration.test.js tests/database-api-vehiclemodel-storage-sync-followup.test.js tests/suggest-service-interval-database-api-wiring-v1645.test.js`

- **84/84 PASS**, 10 test file.
- Cakupan yang test nyatakan: ensureLoaded dedup/cache, invalidasi, fallback seed, registerSource, pairing toleran, model/storage sync, parity record model kendaraan, master category, generic master wiring, suggest service interval wiring, serta copy semantics.
- Diagnostic log fallback akibat simulasi `IDBStore.get()` error merupakan bagian test yang lulus.
- Dari test slice ini tidak ditemukan mismatch yang dapat dinaikkan sebagai temuan tambahan; ini bukan sign-off seluruh Database API.
- Audit source/test area ini tidak menghasilkan temuan baru pada checkpoint.

##### Status checkpoint setelah Database API slice

- Kandidat Shop: **3** (2 perilaku direproduksi di harness terisolasi, 1 source-level).
- Kandidat Scan-OCR: **2**.
- Kandidat Backup/Restore: **1**.
- Test slice Database API: **84/84 PASS** (10 file).
- Source modified: **0**.
- Audit Putaran 18: **belum selesai**.

---

### Update checkpoint — Validasi ulang 6 kandidat dari source ZIP (28 Nov 2026, sesi lanjutan)

**Metode:** `app-main (25).zip` diekstrak ke workspace sesi (tanpa `node_modules`); repository tidak diubah. Source dibaca langsung; harness Node terisolasi (`audit-artefak/h1..h4`) memakai `tests/helpers/loadSource` dari repo. **Harness bukan bukti runtime browser.** Angka test dari sesi sebelumnya tidak dipakai sebagai bukti; test slice dijalankan ulang (lihat bagian Test).

#### Ringkasan perubahan status (histori dipertahankan)

| ID | Status lama | Status baru | Severity | Catatan singkat |
|---|---|---|---|---|
| S18-SHOP-01 | Kandidat / reproduced harness | **OBSERVATION** (perilaku by design) | P3 | Kontrak "return sekali per sale" tertulis di source dan test; tanpa pemanggil di luar test |
| S18-SHOP-02 | Kandidat / reproduced harness | **REPRODUCED (harness)** — dipertahankan, dikoreksi dampaknya | P3 | Partial application nyata, tetapi retry konvergen untuk stok; API tidak terpasang ke UI |
| S18-SHOP-03 | Kandidat source-level | **REPRODUCED (harness)** — dengan koreksi klaim | P3 | Wrapper batch mengembalikan `ok:true` saat satu PO gagal; klaim "FinanceTxSOT → ok:false" tidak akurat |
| S18-SHOP-04 | — | **REPRODUCED (harness)** — BARU | P3 | Retry `approveOpname` menggandakan record adjustment dan audit trail |
| S18-OCR-02 | Kandidat | **Klaim awal gugur; residu digabung ke OCR-03** | — | `save()` menolak tulis saat tab stale, jadi tidak ada overwrite data baru |
| S18-OCR-03 | Kandidat lemah-menengah | **REPRODUCED (harness)** | P2 | `save()===false` tetap menampilkan toast sukses, modal ditutup, data tertinggal di memori |
| S18-BACKUP-01 | Kandidat source-level | **REPRODUCED (harness)** | P2 | Pola sama dengan OCR-03 pada import Car Notes CSV/JSON |

#### S18-SHOP-01 — `returnSale` (OBSERVATION, bukan defect terbukti)

- **File/fungsi:** `modules/shop/shop-sot-governance.js`, `returnSale(saleId,{reason,qtyByProduct})`, baris 63–85.
- **Bukti kontrak:** komentar baris 63 menyatakan "Stock is restored exactly once". Test `tests/shop-s1932-s1940-governance.test.js` bernama "S1934 return posts stock and COGS reversal once" dan menegaskan `duplicate:true` pada panggilan kedua. Idempotency key per `return:saleId:productId` (baris 74) juga akan memblokir pengembalian ulang pada level ledger, jadi menghilangkan cek baris 67 saja tidak cukup untuk mendukung multi-return.
- **Pencarian pemanggil:** `grep` seluruh repo (js/html) untuk `returnSale|approveOpname` hanya menemukan file ini dan test-nya. API belum terpasang ke UI.
- **Harness (h1):** sale qty 5; return qty 2 → OK, stok 2. Return qty 1 → `{ok:true,duplicate:true}`, stok tetap 2, 1 record. Gagal di item kedua (produk hilang) lalu retry: stok p1 tetap 2 (tidak ganda), p2 menjadi 1, COGS reversal 3 → **retry konvergen**.
- **Pertanyaan dari prompt:** multi-partial-return tidak didukung → *ya, by design*. Qty return sebelumnya tidak dihitung kumulatif karena hanya satu return yang boleh ada. Inkonsistensi saldo stok/penjualan: **tidak ditemukan** pada jalur ini.
- **Residu (OBSERVATION):** panggilan kedua dengan `qtyByProduct` berbeda mengembalikan `ok:true,duplicate:true` tanpa sinyal bahwa qty diabaikan. Jika bisnis ingin return bertahap, itu keputusan produk, bukan perbaikan bug.
- **Confidence:** tinggi untuk "by design"; sedang untuk dampak bisnis (tidak ada kebijakan bisnis tertulis selain komentar kode).

#### S18-SHOP-02 — `approveOpname` partial application (REPRODUCED harness, P3)

- **File/fungsi:** `shop-sot-governance.js`, `approveOpname(opnameId)`, baris 122–126.
- **Bukti source:** loop `adjustStock()` per line; `return r` saat gagal (baris 124); status `APPROVED` baru di baris 125. Tidak ada snapshot/rollback (berbeda dengan `receivePurchase`, baris 45–60, yang punya snapshot).
- **Harness (h1):** p1 5→8, p2 2→4; p2 dihapus lalu approve → `{ok:false,'Produk tidak ditemukan'}`; p1 sudah 8, ledger 1 entry, opname tetap `COUNTING`.
- **Retry (diverifikasi, koreksi dari checkpoint lama):** p2 dipulihkan lalu approve ulang → `ok:true`, p1=8 (tidak ganda), p2=4, status `APPROVED`, `ShopInventoryLedger.reconcileAll` PASS untuk keduanya. Idempotency key `opname:<id>:<productId>` bekerja untuk stok.
- **Observation tambahan (dari source, belum direproduksi):** `difference` dihitung saat `countOpname` (baris 120) dan dipakai sebagai delta saat approve; jika stok berubah di antara hitung dan approve, hasil akhir tidak sama dengan `physicalQty`.
- **Dampak:** terbatas; API tanpa pemanggil UI. **Status:** REPRODUCED di harness; runtime browser tidak diverifikasi.

#### S18-SHOP-04 (BARU) — Retry `approveOpname` menggandakan evidence adjustment/audit

- **File/fungsi:** `shop-sot-governance.js`, `adjustStock()` baris 102–113.
- **Bukti source:** `ProductRepository.mutateStockDelta` mengembalikan `{ok:true,duplicate:true}` saat idempotency key sudah ada (`product-repository.js:319–321`), tetapi `adjustStock` tidak memeriksa `duplicate` dan tetap `push` record `shopStockAdjustments` dan `_audit('STOCK_ADJUSTMENT')`.
- **Harness (h1, skenario retry di atas):** `shopStockAdjustments` = 3 record (p1 dua kali; yang kedua `ledgerId:null`), audit `STOCK_ADJUSTMENT` = 3, ledger hanya 2 entry. Stok benar; yang ganda adalah evidence.
- **Severity P3:** tidak mengubah stok; mengotori jejak audit dan `o.adjustments`. **Confidence:** tinggi (reproduksi + source).
- **Rekomendasi (tanpa patch):** perlakukan `duplicate` pada `adjustStock` sebagai no-op evidence, atau kembalikan record yang sudah ada.

#### S18-SHOP-03 — `receivePurchaseOrderBatch` (REPRODUCED harness, P3, dengan koreksi)

- **File/fungsi:** `modules/shop/business-flow-presenter-inventory.js`, baris 155–161.
- **Bukti source:** `items.forEach(p => this.receivePurchaseOrder(p.id)); return {ok:true,...}`. Hasil per item dibuang.
- **Harness (h2-A):** batch 3 PO, produk PO ke-2 dihapus → wrapper `ok:true`, status `a:RECEIVED,b:ORDERED,c:RECEIVED`.
- **Koreksi klaim lama:** `FinanceTxSOT.create` **melempar exception**, tidak mengembalikan `ok:false` (`modules/finance/finance-tx-sot.js:66–72`), dan `receivePurchaseOrder` tidak punya try/catch. Jadi kegagalan jalur finance akan memutus `forEach` dan melempar keluar, bukan menghasilkan `ok:true`. Jalur `ok:false` yang nyata untuk batch: produk PO tidak ditemukan, validasi `mutateStockDelta` gagal. Jalur throw **NOT VERIFIED** (harness h2-B tidak memicu throw).
- **Dampak UI:** `receivePurchaseOrderBatchFromUI` (baris 1242–1245) mengabaikan return dan me-render ulang list dari data, sehingga status per PO tetap tampil benar; namun item yang gagal **tidak menampilkan pesan** apa pun. Tidak ada pemanggil lain selain UI dan test.
- **Test yang ada:** `purchase-order-batch-s381.test.js` tidak mencakup kegagalan satu item.
- **OBSERVATION (belum direproduksi):** dalam `receivePurchaseOrder` urutan mutasi adalah stok → `receivedQty/status/receipts` → `FinanceTxSOT.create` → `save()`. Jika `create` melempar, stok dan status sudah berubah tanpa transaksi pengeluaran dan tanpa `save()`; jalur UI tidak punya rollback (jalur `ShopSotGovernance.receivePurchase` punya).

#### S18-OCR-02 / S18-OCR-03 — `BillMultiScan.importSelected()` (OCR-03 REPRODUCED, P2)

- **File/fungsi:** `modules/shared/scan-ocr.js`, baris 1118–1141.
- **Bukti source:** loop `BillDebtPiutangCanonicalWriter.add('bills',…)`; `save();` tanpa cek hasil; lalu `closeModal`, refresh, toast sukses. Tidak ada preflight `_financeMutationBlockedByStaleState()` (berbeda dengan `scan-ocr-b.js:593`).
- **Koreksi OCR-02:** `save()` (`features-helpers-global-security.js` baris 712) mengembalikan `false` bila `_crossTabStateStale`, dan juga bila `__kwPersistenceRecoveryRequired === true` (baris 706–709). Jadi **data stale tidak menimpa data baru** di storage. Klaim "overwrite" gugur. Yang tersisa adalah mutasi memori + pesan sukses palsu (OCR-03).
- **Harness (h3):**
  - `save()=true`: 3 tagihan, toast sukses (normal).
  - `save()=false`: 3 tagihan di memori, `save` dipanggil 1x, modal ditutup, refresh jalan, toast "✅ 3 tagihan diimpor dari scan". **Sukses palsu.**
  - writer melempar (id duplikat dipaksa): 1 dari 3 tagihan masuk memori, tanpa `save()`, modal tetap terbuka, tanpa toast. Trigger realistis rendah karena `uid()` unik, sehingga ini **P3**, bukan P2.
- **Dampak:** pada tab stale atau mode recovery, pengguna melihat tagihan terimpor, tetapi hilang setelah muat ulang.
- **Gugur:** duplicate import lewat buka ulang modal. `billMultiScanModal` hanya dibuka dari `scan()` (`scan-ocr.js:1075`) yang me-reset `items=[]`, dan `importSelected` sinkron sehingga tidak ada reentrancy. **NO FINDING** untuk duplicate import.
- **Epoch/stale result untuk scan:** `scan()` memakai `_scanEpochNow/_scanEpochStale` sebelum menulis hasil OCR (baris 1079–1081). Test `scan-ocr-epoch-guard` PASS (lihat Test).
- **Rekomendasi (tanpa patch):** preflight stale guard, periksa `save()===false` dengan rollback batch, dan pesan hasil yang akurat — mengikuti pola `UniversalScan.importSelected`.

#### S18-BACKUP-01 — `importCarData` mengabaikan `save()===false` (REPRODUCED harness, P2)

- **File/fungsi:** `modules/shared/backup-restore.js`, `importCarData(e)`, baris 1228–1382.
- **Bukti source:** `save();` (baris 1370) tanpa cek hasil, lalu `renderCnTab`, `resultEl` sukses, toast sukses. Rollback snapshot `_v26ImportSnapshot` (baris 1235, dipakai di catch baris 1377) hanya terpicu oleh exception. Tidak ada preflight stale seperti jalur import transaksi (baris 1169) yang juga memeriksa `save()===false` dan rollback.
- **Harness (h4):** `save()=false` untuk CSV (1 BBM + 1 servis) dan JSON (1 BBM): data tetap di memori, toast "✅ Import Car Notes selesai", pesan hasil sukses.
- **Dampak:** sama dengan OCR-03; Car Notes terlihat terimpor, hilang setelah reload pada tab stale/recovery.
- **Test yang ada:** `fuel-import-csv-integration-s2748` dan `backup-restore-regression-s266` menstub `save(){}` dan tidak memodelkan `false`.

#### Risiko lintas modul (baru)

- Pola umum: pemanggil yang mengabaikan `save()===false` lalu melapor sukses (OCR-03, BACKUP-01). **Belum dihitung** seberapa banyak pemanggil lain memakai pola ini; itu butuh audit tersendiri (NOT VERIFIED).
- Pola API governance tanpa pemanggil UI (`returnSale`, `approveOpname`): risiko hanya muncul bila kelak dipasang ke UI.

#### Test yang benar-benar dijalankan sesi ini

Semua dijalankan di ekstrak ZIP, tanpa mengubah source:

- `node --test tests/shop-s1932-s1940-governance.test.js tests/purchase-order-batch-s381.test.js` → **41/41 PASS**
- `node --test tests/fuel-import-csv-integration-s2748.test.js tests/backup-restore-regression-s266.test.js` → **25/25 PASS**
- `node --test tests/scan-ocr-epoch-guard.test.js tests/scan-ocr-wallet.test.js tests/scan-ocr-bibit-detail.test.js tests/shop-scan-ui.test.js` → **24/24 PASS**
- **Full suite: TIDAK dijalankan.** Test PASS di atas tidak menutup skenario kandidat (tidak ada test untuk `save()===false`, batch gagal sebagian, atau retry opname).

#### Test yang belum dijalankan ulang

Slice Dashboard Hub/AI/Outbox/Database API (112, 84), Cross/Priority (66): angka dari sesi lama, **belum diverifikasi ulang** pada sesi ini.

#### Scope: yang benar-benar dibaca sesi ini vs belum

- **Dibaca penuh:** `shop-sot-governance.js` (153 baris), `shop-inventory-ledger.js` (59 baris), `bill-debt-piutang-canonical-writer.js`.
- **Dibaca sebagian (slice):** `business-flow-presenter-inventory.js` (baris 30–175, 1236–1246 dari 1246); `scan-ocr.js` (`BillMultiScan` 1065–1151 dari 1151); `backup-restore.js` (1160–1200, 1228–1420 dari 1567); `product-repository.js` (`mutateStockDelta`/`mutateSetStock`, 305–348); `finance-tx-sot.js` (55–110); `features-helpers-global-security.js` (`save`, `withSaveGuard`, stale guard).
- **Belum dibaca pada sesi ini:** sisa R1 (17 file), `scan-ocr-b.js`, R3 (17 file), R4 (8), R5, R6 (7), R7 (2), R8 sisanya (4 file).
- **Progress jujur:** pembacaan file penuh ≈ 2 dari 61 file scope (≈3%), ditambah slice parsial pada 4 file lain. Pembacaan sesi lama tidak dihitung karena tidak dapat diverifikasi ulang dari dokumen ini.

#### Next audit cursor

`modules/shop/business-flow-presenter-inventory.js` baris 176–1235 (sisa file), lalu `modules/shop/business-flow-presenter.js` jika diperlukan sebagai pemanggil, kemudian lanjut urutan R1: `generic/product-repository.js` (sisa), `generic/inventory-service.js`, `shop-canonical-writer.js`, `shop-restock-reminder.js`, `shop-professional-audit.js`, `trip-engine.js`, `trip-presenter.js`, dst; baru ke R2 (`scan-ocr-b.js`), R3–R8.

---

### Update checkpoint — Batch R1-b: Shop inventory presenter, generic layer, ledger/writer (28 Nov 2026)

**Dibaca penuh pada batch ini:** `business-flow-presenter-inventory.js` (baris 176–1235 melengkapi pembacaan sebelumnya), `shop-canonical-writer.js`, `generic/inventory-service.js`, `generic/pricing-service.js`, `generic/product-store.js`, `generic/category-store.js`, `generic/attribute-store.js`, `generic/supplier-store.js`, `shop-restock-reminder.js`, `shop-professional-audit.js`, `trip-engine.js`. `generic/product-repository.js` dibaca **kode-nya saja** (baris komentar dilewati). Pembacaan baris ini tidak menggantikan Putaran 17.

#### S18-SHOP-05 (BARU) — `locationSummary()` mengabaikan arah transfer (REPRODUCED harness, P3)

- **File/fungsi:** `modules/shop/business-flow-presenter-inventory.js`, `locationSummary()` baris 767–786, `_availableAtSource()` baris 507–518, `createInventoryTransfer()` baris 636–680.
- **Bukti source:** `onTripQty`/`pekalonganQty` dijumlah hanya dari `t.status` (`ON_TRIP` / `RECEIVED`), tanpa memakai `t.from`/`t.to` (baris 774–782). `magelangQty = total − onTrip − pekalongan` (baris 784).
- **Pemicu yang dapat dicapai UI:** modal transfer menawarkan `Pekalongan Storage` sebagai asal (`itFrom`), dan test `inventory-transfer-chip-ui-s374.test.js` (baris ~201–209) memodelkan transfer dari Pekalongan, jadi arah balik adalah skenario yang diakui.
- **Harness (h5):** stok 10, transfer 10 pcs `PEKALONGAN_STORAGE → MAGELANG_STORAGE` diterima (`ok:true`). Setelah `receiveTransfer`, ringkasan menunjukkan `pekalonganQty:10, magelangQty:0`, padahal tujuan adalah Magelang.
- **Dampak:** kartu "Inventory Transfer" di dashboard (`_transferCard`) salah menunjukkan lokasi barang setelah transfer arah balik. Stok total (`D.products[].stock`) tidak terpengaruh.
- **Catatan desain:** `_availableAtSource` memakai stok global dikurangi transfer yang berangkat dari lokasi sama (baris komentar 495–506 mendokumentasikannya), sehingga transfer dari Pekalongan diterima walau tidak ada barang yang pernah tiba di sana. Ini perilaku yang terdokumentasi (OBSERVATION), bukan klaim defect terpisah.
- **OBSERVATION:** `createInventoryTransfer` menerima `from === to` (harness: `ok:true`). Dropdown tujuan dapat dipilih sama dengan asal.
- **Test yang ada:** belum terlihat test yang menegaskan `locationSummary` untuk transfer arah balik (NOT VERIFIED penuh; hanya grep file `inventory-transfer-*`).
- **Rekomendasi (tanpa patch):** tetapkan kontrak arah (hitung per `to` saat `RECEIVED`, per `from` saat berangkat) dan tolak `from===to`.

#### S18-SHOP-06 (BARU) — Record adjustment bertentangan dengan ledger saat stok di-clamp ke 0 (REPRODUCED harness, P3)

- **File/fungsi:** `shop-sot-governance.js`, `adjustStock()` baris 102–113; `product-repository.js`, `validateStockDelta()` baris 275–281 dan `mutateStockDelta()` baris 313–327.
- **Bukti source:** gate menjepit stok `Math.max(0, cur+delta)` dan ledger mencatat delta aktual (`v.value − before`), tetapi `adjustStock` menulis `before: r.stock − d` dan `delta: d` dari nilai yang diminta.
- **Harness (h6):** stok 2, `adjustStock(−5)` → stok 0; record adjustment `{delta:-5,before:5,after:0}`, ledger `{delta:-2,before:2}`.
- **Dampak:** `shopStockAdjustments` dan audit trail menyimpan `before/delta` yang salah, sementara rekonsiliasi ledger tetap PASS. Terkait S18-SHOP-02: karena `approveOpname` memakai `difference` yang dihitung saat hitung fisik, stok yang berubah sebelum approve dapat memicu clamp yang sama. Tidak ada UI pemanggil `adjustStock` yang ditemukan di luar governance (NOT VERIFIED penuh: grep hanya pada `modules`).
- **Rekomendasi:** catat delta aktual dari hasil gate, atau tolak delta yang akan menjadi negatif.

#### Observation / kandidat lemah (tanpa reproduksi)

- **PARTIAL PO tidak dikenali UI:** `receivePurchaseOrder(id, qty)` dapat menghasilkan status `PARTIAL` (baris 59–82), tetapi `renderPurchaseOrderBox` hanya menangani `ORDERED` (baris 320), `purchaseOrderBatches` memetakan selain `RECEIVED` ke `ORDERED` (baris 188–194), dan riwayat menampilkan "Dipesan (belum diterima)" (baris 352–354). `PARTIAL` hanya dapat dicapai lewat `ShopSotGovernance.receivePurchase(id, qty)` yang tidak punya pemanggil di luar test, jadi risiko **latent**.
- **`mutateStockDelta` mengembalikan `ok:true,duplicate:true`** tanpa menambah stok (`product-repository.js:319–321`), dan `receivePurchaseOrder` tetap memajukan `receivedQty/status` setelahnya (baris 75–81). Dapat terjadi bila ledger memuat key `po-receive:<id>:<n>` tetapi PO belum tercatat (mis. data campuran setelah restore sebagian). NOT VERIFIED.
- **`shop-restock-reminder.js`:** `daysLeft` yang `undefined` menghasilkan `severity:'due-soon'` dan pesan "NaN hari" (`undefined<=0` false, `Math.ceil(undefined)`). Tergantung kontrak `restockScan` (Putaran 17). NOT VERIFIED.
- **`ProductStore.findByName`** memanggil `p.name.toLowerCase()` tanpa guard (product-store.js:132); `ProductRepository.mutateDelete` dan `CategoryStore/SupplierStore.mutateDelete` memakai `p.id` tanpa guard `p&&` bila array memuat `null`. Risiko hanya pada data korup.

#### Kandidat yang gugur

- **Tabrakan id `SupplierStore.mutateCreate` (`'prd_'+Date.now()`):** pemanggil bulk (`shop-data-io-api.js:469`, `cobek-io.js:633`) menimpa id dengan id ber-`uid()` sendiri; pemanggil tunggal (`cobek-order.js:55`, `cobek-tx-cart.js:142`) digerakkan pengguna. Tidak ada jalur tabrakan yang terbukti.

#### NO FINDING (scope dibaca, tidak ada defect terbukti)

`generic/inventory-service.js`, `generic/pricing-service.js`, `generic/attribute-store.js`, `generic/category-store.js`, `trip-engine.js` (wrapper murni dengan guard `typeof`), `shop-professional-audit.js` (read-only), `shop-canonical-writer.js` (delegasi ke repository; `create` tidak mem-`push` sebelum validasi sukses).

#### Test batch ini

Tidak ada test tambahan yang dijalankan pada batch ini selain harness h5 dan h6. Slice Shop 41/41 dari sesi ini tetap berlaku untuk file yang sama.

#### Progress jujur (menggantikan angka sebelumnya)

- **File scope yang terbaca penuh pada dokumen ini:** 14 dari 19 file R1 (`business-flow-presenter-inventory`, 7 file `generic/`, `shop-canonical-writer`, `shop-inventory-ledger`, `shop-professional-audit`, `shop-restock-reminder`, `shop-sot-governance`, `trip-engine`) = **14 dari 61 file scope ≈ 23%**. `product-repository.js` hanya kodenya (komentar dilewati).
- **Sebagian:** `scan-ocr.js` (BillMultiScan), `backup-restore.js` (import transaksi dan `importCarData`).
- **Belum:** R1 sisa (`business-flow-presenter.js` 1599 baris, `business-intelligence-presenter.js` 562, `delivery-plan-ui.js` 279, `shop-business-engine-presenter.js` 231, `trip-presenter.js` 165), `scan-ocr-b.js`, R3, R4, R5, R6, R7, R8 sisa.

#### Next audit cursor

`modules/shop/trip-presenter.js` (165 baris) → `modules/shop/shop-business-engine-presenter.js` → `modules/shop/delivery-plan-ui.js` → `modules/shop/business-intelligence-presenter.js` → `modules/shop/business-flow-presenter.js`, lalu R2 `scan-ocr-b.js`.

---

### Update checkpoint — Batch R1-c (Shop presenter tersisa) + R2 (`scan-ocr-b.js`) + R3 (Cross penuh) (28 Nov 2026, sesi lanjutan 2)

**Metode:** `app-main (25).zip` diekstrak ulang; source tidak diubah. Harness Node terisolasi `audit-artefak/h7..h10` (pakai `tests/helpers/loadSource`, `TZ=Asia/Jakarta`; jalur `/home/claude/a18/app-main` di dalam skrip perlu disesuaikan bila dijalankan di tempat lain, dan skrip dijalankan dari root repo). **Harness bukan bukti runtime browser.**

**Dibaca penuh (baris kode; komentar murni dilewati):**
- R1 sisa (5 file): `trip-presenter.js` (165), `shop-business-engine-presenter.js` (231), `delivery-plan-ui.js` (279), `business-intelligence-presenter.js` (562), `business-flow-presenter.js` (1.599 baris, 936 baris kode). Dengan ini **R1 = 19 dari 19 file selesai**.
- R2: `modules/shared/scan-ocr-b.js` (645 baris, 397 baris kode).
- R3: seluruh `modules/cross/*` (17 file): `action-queue`, `cross-ai-hook`, `cross-dashboard-card`, `cross-insight-presenter`, `cross-module-widgets`, `decision-center-api`, `decision-center-home`, `finance-vehicle-cross-summary`, `life-dashboard-summary-api`, `life-priority-panel`, `personal-overview-presenter`, `priority-engine`, `recommendation-panel`, `unified-ai-briefing`, `unified-briefing-presenter`, `unified-dashboard-home`, `unified-summary-api`.

#### Ringkasan status

| ID | Status | Severity | Catatan singkat |
|---|---|---|---|
| S18-SHOP-07 | **REPRODUCED (harness)** — BARU | P3 | `DeliveryPlanUI.onProductChange` tidak mereset produsen saat produk baru tak punya `produsenId`; rencana ongkir memakai produsen produk sebelumnya |
| S18-SHOP-08 | **REPRODUCED (harness)** — BARU | P3 | Business Health Score toko kosong = 100/100 "Sehat" |
| S18-SHOP-09 | **REPRODUCED (harness)** — BARU | P3 | Trip rugi tidak dihitung "margin tipis" di `costPricingKPI`; ambang 10 hard-code; cakupan periode campur |
| S18-OCR-04 | **REPRODUCED (harness)** — BARU | P2 | `UniversalScan.importSelected` mengimpor item tercentang walau nominal `null` → saldo akun `null` |
| S18-OCR-05 | **REPRODUCED (harness)** — BARU | P3 | `parseBankScreen` menyambung angka baris berikutnya → saldo salah ÷1000 dengan confidence 0,9 |
| S18-CROSS-01 | **REPRODUCED (harness)** — BARU | P3 | Briefing berkata "tidak ada hal mendesak" bersamaan dengan "⚠️ N hal butuh perhatian" |
| S18-CROSS-02 | **REPRODUCED (harness)** — BARU | P4 (kosmetik) | Ikon ⛔ (fallback kendaraan) dipakai untuk tagihan/piutang/zakat/dll di panel prioritas |

#### S18-SHOP-07 — `DeliveryPlanUI.onProductChange` meninggalkan produsen produk sebelumnya (P3)

- **File/fungsi:** `modules/shop/delivery-plan-ui.js`, `onProductChange()` baris 72–80.
- **Bukti source:** `if (product && product.produsenId) produsenSel.value = product.produsenId;` tanpa `else`. `dpProduct` memanggil `onProductChange` lewat `onchange` (modals), `dpProdusen` hanya memanggil `calc()`. `calculateSmartDelivery` (`cobek-order.js:1058`) memakai `produsen.jarakKm` dan `produsen.biayaPerKm` dari `produsenId` yang dikirim.
- **Harness (h7):** produk A (`produsenId: pr1`, 100 km, Rp1.000/km) lalu ganti ke produk B tanpa produsen → dropdown tetap `pr1`, dan `TripEngine.plan` menerima `produsenId = 'pr1'`.
- **Dampak:** simulasi ongkir dan "estimasi untung dasar" memakai jarak/biaya produsen yang salah sampai pengguna mengganti dropdown sendiri. Modal ini hanya membaca, tidak menulis `D`, jadi tidak ada data rusak; risiko adalah keputusan harga dari simulasi.
- **Pola serupa:** bug v1701 (nilai DOM lama bocor antar buka modal), tetapi di sini terjadi di dalam satu sesi modal.
- **Rekomendasi (tanpa patch):** set `produsenSel.value = (product && product.produsenId) || ''` sebelum `calc()`.

#### S18-SHOP-08 — Business Health Score toko kosong menampilkan 100/100 "Sehat" (P3)

- **File/fungsi:** `modules/shop/business-intelligence-presenter.js`, `healthScore()` baris 26–53.
- **Bukti source:** bagian `restock` selalu di-push (skor 25 bila `purchaseStatus === 'clear'`), sedangkan bagian `margin`, `pricing`, `delivery` hanya masuk bila ada data. `purchaseStatus` bernilai `clear` bila tidak ada kandidat restock, termasuk saat tidak ada produk sama sekali. `ok` hanya bergantung pada `maxScore > 0`.
- **Harness (h8, T1):** `D.products=[]`, `D.cobek=[]` → `{ok:true, score:100, label:'Sehat', parts:[restock]}`. Cabang "Belum ada data transaksi Shop bulan ini" di `_drillHealth` tidak pernah tercapai.
- **Dampak:** kartu Health Score menampilkan "Sehat" untuk toko yang belum punya data; setelah ada satu trip, skor langsung berubah drastis karena penyebut bobot bertambah.
- **Rekomendasi:** anggap `ok:false` bila tidak ada bagian berbasis transaksi, atau jangan hitung `restock` bila `restockScan` tidak punya produk.

#### S18-SHOP-09 — Sinyal "margin tipis" tidak seragam; trip rugi lolos; periode campur (P3)

- **File/fungsi:** `modules/shop/business-flow-presenter.js`, `costPricingKPI()` (`t.marginPct > 0 && t.marginPct < 10`), `profitPerTrip()` (seluruh `D.cobek` SELF, tanpa filter bulan), `_recommendationCompute()`; `business-intelligence-presenter.js`, `healthScore()` dan `_drillDecision('pricing')`; pembanding: `trip-presenter.js` `summary()` (`t.marginPct < thinThreshold`, ambang dari `getAIDeliveryThinMarginThreshold()`).
- **Harness (h8, T2):** dua trip bulan ini, margin −20% dan +30%. `BusinessFlowPresenter.costPricingKPI().thinMarginCount = 0 / 2`, `TripPresenter.summary().thinMarginCount = 1 / 2`; bagian Pricing Health Score = 25/25 (100%) walau satu trip merugi.
- **Dampak:** (1) kartu "Decision: Pricing" menyatakan "Harga jual sehat" saat ada trip rugi; (2) dua kartu di dashboard yang sama (Trip vs Cost/Pricing) menghitung "tipis" dengan aturan berbeda; (3) ambang di `costPricingKPI`, `_recommendationCompute`, `_decisionCard` dan teks drill ("<10%") di-hard-code 10 padahal `TripPresenter` memakai ambang yang dapat diatur.
- **Periode (berdasarkan pembacaan, belum direproduksi):** `profitPerTrip()` tidak memfilter bulan, tetapi `_recommendationCompute` menulis "Trip margin terendah **bulan ini**" dan Health Score mencampur bagian bulanan (`margin`) dengan bagian seumur-data (`pricing`, `delivery`). Trip rugi lama terus memicu peringatan.
- **Rekomendasi:** satu definisi "tipis" (`< ambang`, termasuk ≤ 0) yang dibaca dari `getAIDeliveryThinMarginThreshold()`, dan tentukan apakah KPI Pricing/Delivery bulanan atau seumur-data.

#### S18-OCR-04 — `UniversalScan.importSelected` mengimpor item tercentang berapa pun validitasnya (P2)

- **File/fungsi:** `modules/shared/scan-ocr-b.js`, `updateItemField()` baris ~345–360 dan `importSelected()` baris ~361–394.
- **Bukti source:** `updateItemField('nominal', …)` memakai `normalizeOcrNumber`; hasil NaN menjadi `it.nominal = null`, `valid=false`, tetapi `checked` tidak diubah. `importSelected` hanya memfilter `it.checked`; tidak memeriksa `nominal`/`valid`. Akun baru ditulis `baseBalance:it.nominal, balance:it.nominal`; akun lama `existing.baseBalance = it.nominal - txDelta`.
- **Harness (h9):** item baru dengan nominal dikosongkan lalu diimpor → akun `{baseBalance:null, balance:null}`. Update ke akun lama dengan nominal `'abc'` → `{baseBalance:0, balance:null}`.
- **Dampak:** saldo `null` masuk ke `D.accounts` dan disimpan; penjumlahan saldo, dashboard, dan proyeksi kas turun ke `NaN`/0 (keluarga temuan 6). Pengguna masih melihat peringatan "nominal tidak terbaca", tetapi tombol impor tidak menolak.
- **Catatan:** `UniversalScan.importSelected` sudah memeriksa stale-state dan `save()===false` (S18-OCR-01 tetap mitigasi yang benar); celahnya ada di validasi isi item.
- **Rekomendasi:** lewati/tolak item dengan `nominal == null` atau tak finite sebelum mutasi, dan beri pesan jumlah yang dilewati.

#### S18-OCR-05 — `parseBankScreen` menyambung angka dari baris berikutnya (P3)

- **File/fungsi:** `modules/shared/scan-ocr-b.js`, `parseBankScreen()` baris 33–50.
- **Bukti source:** regex `total\s*saldo[^\d]{0,20}(\d[\d.,]*(?:\s+\d[\d.,]*){0,3})`, lalu `m[1].replace(/\s+/g,'')`. `\s+` mencakup baris baru, sehingga angka di awal baris berikutnya ikut disambung. Tujuannya menangani OCR yang memisahkan digit dengan spasi.
- **Harness (h9, teks contoh buatan, bukan hasil OCR nyata):** `"Total saldo Rp 2.000.000\n3 transaksi bulan ini"` → nominal `2000`, confidence 0,9; `"Total saldo\nRp 2.000.000\n1234567890 a.n. Budi"` → `2000`, confidence 0,9; teks normal tanpa angka di baris bawah → `2000000`.
- **Dampak:** saldo bank terbaca ÷1000 dengan confidence tinggi (hijau). Mitigasi: pratinjau "cek & koreksi sebelum impor" tetap ada.
- **Belum diverifikasi:** seberapa sering layar bank nyata menaruh angka di baris tepat setelah saldo. Uji dengan sampel OCR asli sebelum memutuskan.
- **Rekomendasi:** batasi sambungan ke spasi/tab pada baris yang sama (`[ \t]+`), bukan `\s+`.

#### S18-CROSS-01 — Briefing dan hitungan prioritas saling bertentangan (P3)

- **File/fungsi:** `modules/cross/unified-ai-briefing.js` `generate()` (`totalAttention = budgetOver + vehicleOverdue`); `modules/cross/life-dashboard-summary-api.js` `summary()` (`priorityCount` menjumlah juga kendaraan due-soon, piutang/utang, tagihan, restock Shop, Dana Titipan, risiko finansial, zakat); `personal-overview-presenter.js`.
- **Harness (h10):** anggaran lewat batas 0, servis kendaraan lewat jatuh tempo 0, dua tagihan lewat jatuh tempo → teks yang tampil: "Tidak ada hal mendesak yang butuh perhatian saat ini." diikuti "⚠️ 2 hal butuh perhatian dari Finance & Vehicle."
- **Dampak:** pesan saling menyangkal pada kartu ringkasan harian; briefing yang sama dipakai di chat AI (`UnifiedBriefingPresenter`). Label "dari Finance & Vehicle" juga tidak lagi benar karena hitungan memuat domain lain.
- **Rekomendasi:** pakai `PriorityEngine.getItems().count` (satu sumber) di briefing, atau samakan definisi "mendesak"; ubah label menjadi "dari seluruh modul".

#### S18-CROSS-02 — Ikon ⛔ untuk item non-kendaraan (P4, kosmetik)

- **File/fungsi:** `life-priority-panel.js` `_row()` dan `action-queue.js` `_label()`/`_vehicleIcon()`. Semua `kind` selain `finance` memakai `_vehicleIcon(item.vehicleType)`; untuk `tagihan`, `piutangUtang`, `shopRestock`, `danaTitipan`, `financialRisk`, `zakat` nilainya `undefined` → ⛔.
- **Harness (h10):** baris tagihan tampil "⛔ Tagihan Listrik lewat jatuh tempo".
- **Dampak:** tampilan saja.

#### Observation / penguat temuan lama (tanpa reproduksi baru)

- **Temuan 105 (`receiveGoods` tanpa biaya/ledger) terjangkau dari UI**, bukan latent: kartu Purchase di `BusinessFlowPresenter.render()` punya tombol `data-action="BusinessFlowPresenter.completeTrip"` yang memanggil `receiveGoods` (menambah stok kandidat restock teratas). `receiveGoods` tidak memeriksa hasil `ProductRepository.mutateStockDelta` maupun `save()` dan mengembalikan `ok:true`.
- **API tanpa pemanggil di luar file/test (latent):** `receiveItem`, `receiveAll`, `markPaid`, `processReturn` (`processReturn` memanggil `Laporan.delete`, jadi "return" = hapus penjualan). `markRealized` dipanggil dari `cobek-order.js:190`.
- **Guard `null`:** `ShopBusinessEnginePresenter.summary()` dan `BusinessIntelligencePresenter._cobekBetween()` membaca `t.date` tanpa `t &&` (berbeda dari `TripPresenter`). Hanya relevan untuk data korup.
- **Kinerja (dari pembacaan, belum diukur):** `LifeDashboardSummaryAPI.summary()` (yang memanggil `UnifiedSummaryAPI`, `UnifiedAIBriefing`, dan enam reminder) dipanggil berulang pada satu render dashboard: `DecisionCenterAPI.summary()` memanggilnya dua kali (langsung dan via `PriorityEngine`), lalu `ActionQueue`, `RecommendationPanel`, `LifePriorityPanel`, `PersonalOverviewPresenter`, `CrossModuleWidgets` masing-masing memicu lagi.
- **Keluarga temuan 100:** `BusinessFlowPresenter.costPerProduct` memakai `product.hargaBeli` saat ini, bukan snapshot HPP baris.

#### NO FINDING (dibaca penuh, tidak ada defect terbukti)

`trip-presenter.js`, `shop-business-engine-presenter.js` (selain guard `null` di atas), `cross-ai-hook.js`, `cross-insight-presenter.js`, `cross-module-widgets.js`, `cross-dashboard-card.js`, `decision-center-api.js`, `decision-center-home.js`, `finance-vehicle-cross-summary.js`, `priority-engine.js` (urutan item sesuai niat: overdue dulu, lalu due-soon, lalu warning), `recommendation-panel.js`, `unified-briefing-presenter.js`, `unified-dashboard-home.js`, `unified-summary-api.js`; di `scan-ocr-b.js`: `detectScreenType*`, `parseWalletScreen`, `parseBibitScreen`, `parseJagoPocketScreen`, `UniversalScanHistory`, dan jalur `scan()` (epoch guard ada).

#### Test yang benar-benar dijalankan sesi ini

- `node --test` pada 19 file test yang namanya cocok dengan `delivery-plan|business-intelligence|business-flow|trip-presenter|shop-business-engine|scan-ocr|unified|priority|personal-overview|life-priority|action-queue|decision-center|cross-dashboard|cross-insight|cross-module|life-dashboard|recommendation-panel` → **238/238 PASS**. Test ini tidak mencakup skenario S18-SHOP-07/08/09, S18-OCR-04/05, maupun S18-CROSS-01/02. **Full suite: TIDAK dijalankan.**

#### Scope: progres jujur (menggantikan angka sebelumnya)

- **Terbaca penuh pada dokumen ini:** R1 19/19, R2 `scan-ocr-b.js` 1, R3 17/17 = **37 dari 61 file scope ≈ 61%**.
- **Sebagian:** `scan-ocr.js` (`BillMultiScan`), `backup-restore.js` (import transaksi dan `importCarData`).
- **Belum:** R4 `modules/dashboard-hub/*` (8 file, ±2.300 baris), R5 `modules/engine/database-api.js`, R6 `modules/ai/*` (7 file, ±2.400 baris; `feature-insights.js` sudah penuh di Putaran 15), R7 `modules/logistics/*` (2 file), R8 sisa (Backup API/Restore, riwayat/health).
- Catatan: angka test Dashboard Hub, AI, Database API (112, 84) dari sesi lama masih belum diverifikasi ulang.

#### Angka kandidat setelah batch ini

- Shop: S18-SHOP-01 (OBSERVATION), 02, 03, 04, 05, 06, **07, 08, 09**.
- Scan-OCR: S18-OCR-02 (gugur), 03, **04, 05**; S18-OCR-01 mitigasi.
- Backup/Restore: S18-BACKUP-01.
- Cross: **S18-CROSS-01, S18-CROSS-02**.
- Source modified: **0**. Audit Putaran 18: **belum selesai**.

#### Next audit cursor

R4: `modules/dashboard-hub/dashboard-hub.js` (934 baris) → `dashboard-hub-overview.js` → `dashboard-hub-registry.js` → `dashboard-insight-dedup.js` → `dashboard-hub-settings.js` → `dashboard-hub-search.js` → `dashboard-hub-favorit-view.js` → `dashboard-hub-favorit.js`; lalu R5 `database-api.js`, R6 AI (`ai-service.js`, `ai-core.js`, `ai-decision-engine.js`, `chat-action.js`, `ai-command-center.js`, `kategorisasi-ai.js`), R7 logistics, R8 backup.

### Update checkpoint — Batch R4: Dashboard Hub (28 Nov 2026, sesi lanjutan 3)

Source tidak diubah. Semua temuan di bawah diverifikasi dengan harness terisolasi atau Chromium (Playwright); bukan bukti dari perangkat pengguna.

#### Ringkasan status

- Dibaca penuh: `dashboard-hub.js` (934), `dashboard-hub-overview.js`, `dashboard-insight-dedup.js`, `dashboard-hub-settings.js`, `dashboard-hub-search.js`, `dashboard-hub-favorit-view.js`, `dashboard-hub-favorit.js`.
- `dashboard-hub-registry.js`: tidak dibaca baris demi baris; datanya divalidasi harness h11/h13 (70 target, 63 fitur + 10 kategori, key unik, 4 `action` terdefinisi). Status: sebagian.
- Temuan baru: S18-DASH-01 (P2), S18-DASH-02 (P4).

#### S18-DASH-01 — `DashboardInsightDedup.hideEmpty()` menyembunyikan wrapper Insight secara permanen (P2, REPRODUCED di Chromium)

- Akar: `renderSection()` bersifat lazy, jadi saat tab Ringkasan aktif body `crossBriefWrap`, `crossInsightWrap`, `recommendationPanelWrap`, `actionQueueWrap` masih kosong. `hideEmpty()` (dipicu `DashboardHub.render()` + MutationObserver) menandai wrapper `hidden=true` dengan `data-dashboard-dedup-reason="empty"` dan `dashboardDedupHidden='1'`.
- Semua fungsi dedup melewati elemen yang sudah bertanda `dashboardDedupHidden==='1'`, dan `restoreRoleVisibility()` hanya memulihkan elemen `dashboardRoleHidden`. Tidak ada jalur yang membuka kembali wrapper "empty" setelah isinya terisi.
- Hasil harness h12/h12b (Chromium 390px, `index.html`, tab default `ringkasan`): setelah `setSectionTab('insight')` isi body terisi (Cross Brief 182, Insight 162, Action Queue 369 karakter) tetapi wrapper tetap `hidden`, computed `display:none`, tinggi 0. Dengan reload langsung di tab Insight hasilnya sama. 0 pageerror.
- Dampak: kartu Cross Brief, Finance & Vehicle Insight, dan Action Queue tidak pernah terlihat di tab Insight Dashboard Hub, padahal `SECTION_GROUPS.insight` dan presenter-nya mendaftarkannya. `recommendationPanelWrap` berisi 0 karakter pada skenario ini (tidak dinilai).
- Test `dashboard-insight-dedup.test.js` (36/36 pass bersama slice hub) tidak mencakup urutan "kosong dulu, terisi kemudian".
- Arah perbaikan (belum dikerjakan, menunggu persetujuan): buka kembali wrapper yang reason-nya `empty` saat body sudah berisi, atau jangan sembunyikan wrapper kosong pada tab yang belum dirender.

#### S18-DASH-02 — Render Dashboard Hub melempar error bila `localStorage` diblokir (P4, REPRODUCED harness h14)

- `DashboardHub._currentSectionTab()` menangkap error `localStorage`, lalu cabang `catch` memanggil `DashboardSettings.getDefaultTab()` yang memanggil `localStorage.getItem` tanpa try/catch. `applyDashDisplayPrefs()` (dipanggil di akhir `DashboardHub.render()`) juga membaca `localStorage` tanpa guard.
- Harness: `getItem` yang melempar `SecurityError` membuat `_currentSectionTab()` dan `applyDashDisplayPrefs()` (saat `#page-dashboard-hub` ada) melempar. Penyimpanan diblokir adalah kondisi langka; severity rendah.

#### Observation (tanpa reproduksi, bukan temuan)

- `DashboardAttentionReadOnly.read()` memakai `else if`: tagihan lewat jatuh tempo dan segera jatuh tempo tidak tampil bersamaan. Hanya jalur cadangan.
- Backup: payload dibangun sebelum `D.lastBackup` dan riwayat diperbarui, jadi file backup pertama berisi `lastBackup=null`. Setelah restore dari file itu, Hub bisa menampilkan "Belum pernah backup" (bila transaksi ≥ 20). Belum direproduksi.
- Status backup `partial` tampil sebagai "Backup terakhir tidak berhasil: partial" walau file lokal berhasil tersimpan (kosmetik wording).
- `ROLE_RULES[*].keep` tidak pernah dibaca; `aset.keep` memuat `investPlannerWrap` dua kali. `DASHHUB_GOTO_SECTION_MAP` memuat id yang selalu disembunyikan `applySectionTab()` (`eieWrap` dkk); tidak ada target registry yang memakainya.
- `DashboardHubFavoritView.toggle` hanya mengubah class ★ pada kartu lain, `aria-label` tidak ikut diperbarui.
- Hard-code ambang margin 10% di tile Shop Overview (pola sama dengan S18-SHOP-09).

#### NO FINDING (dibaca penuh)

- `dashboard-hub.js`: peta indeks tab/subtab lengkap untuk seluruh target registry (harness h11: 70 target, 0 masalah); `goTo` ke widget tersembunyi sudah ditangani; cache agregat bulan berjalan benar.
- `dashboard-hub-overview.js`: semua `kind` PriorityEngine terdaftar di `DASHHUB_OVERVIEW_ORDER`; angka utama Kekayaan Bersih bersumber dari `Kekayaan.currentNetWorth()` (SSOT).
- `dashboard-hub-search.js`, `dashboard-hub-favorit.js`: tidak ada defect terbukti.

#### Test yang benar-benar dijalankan sesi ini

`node --test tests/dashboard-insight-dedup.test.js tests/dashboard-hub.test.js tests/dashboard-hub-goto-subtab.test.js tests/dashboard-hub-registry.test.js tests/dashboard-hub-settings.test.js tests/dashboard-hub-favorit.test.js tests/dashboard-hub-search.test.js` → 36/36 pass. Full suite tidak dijalankan.

#### Scope: progres jujur

- Terbaca penuh: R1 19, R2 1, R3 17, R4 7 = **44 dari 61 file ≈ 72%**. `dashboard-hub-registry.js` sebagian (data divalidasi harness).
- Belum: R5 `modules/engine/database-api.js`, R6 `modules/ai/*` (7 file; `feature-insights.js` sudah penuh di Putaran 15), R7 `modules/logistics/*` (2), R8 sisa Backup/Restore.
- Kandidat Putaran 18 sekarang: Shop 01–09, OCR 02–05, Backup 01, Cross 01–02, **Dash 01–02**.

#### Next audit cursor

R5 `modules/engine/database-api.js` → R6 AI (`ai-service.js`, `ai-core.js`, `ai-decision-engine.js`, `chat-action.js`, `ai-command-center.js`, `kategorisasi-ai.js`) → R7 logistics → R8 backup/restore sisa.

Catatan harness: h11–h14 dijalankan dari root repo (`/home/claude/a18/app-main`); h12/h12b memakai Playwright global dan `file://index.html`.

### Update checkpoint — Batch R5: `modules/engine/database-api.js` (28 Nov 2026, sesi lanjutan 3b)

Source tidak diubah. Temuan diverifikasi dengan harness terisolasi (h15), bukan di browser.

#### Ringkasan status

- Dibaca penuh: `database-api.js` (818 baris). Bagian data literal (`VEHICLE_DB_RECORDS`, 13 kategori master) dibaca sebagai data, bukan diverifikasi nilainya satu per satu terhadap buku pedoman.
- Temuan baru: S18-DB-02 (P3).

#### S18-DB-02 — Snapshot Vehicle DB di IndexedDB mengalahkan data kode yang baru selamanya (P3, REPRODUCED harness h15)

- `_vehicleDbDoLoad()` hanya menyemai dari `_registeredVehicleSource`/`VEHICLE_DB_RECORDS` bila `IDBStore.get('vehicledb:active')` kosong. Begitu tersimpan, isi storage selalu menang. Tidak ada versi seed, hash, atau merge; pencarian kode juga tidak menemukan penulis lain ke key itu di luar `database-api.js`.
- Harness: IDB berisi torsi Busi 16 N·m, kode baru meregistrasi 99 → setelah `ensureLoaded()` `findTorsiByName` tetap mengembalikan 16.
- Dampak: koreksi atau penambahan data torsi/spesifikasi (`TORSI_DB`/`VEHICLE_SPEC_DB`) pada rilis berikutnya hanya sampai ke instalasi baru; perangkat yang sudah pernah memuat tetap memakai data lama. Komentar kode menyebut TORSI_DB sebagai "satu-satunya sumber kebenaran untuk seed baru", jadi ini mungkin disengaja untuk CRUD Fase 2; tetapi belum ada mekanisme pembaruan seed.
- Arah perbaikan (belum dikerjakan, menunggu persetujuan): simpan versi/hash seed bersama snapshot dan semai ulang (atau merge per `id`) bila berbeda.

#### Kandidat yang gugur

- Balapan `invalidateCache()` saat `ensureLoaded()` sedang berjalan: diuji h15 skenario B, hasil akhir mengikuti isi storage terbaru. Tidak ada defect.

#### Observation

- `GENERIC_GROUP_BY_NAME_RECORDS` memuat `kampas rem` → "Sistem Rem" dan `kampas rem depan/belakang` → "Sistem Pengereman" (dua label grup untuk domain yang sama); tampaknya disengaja bertahap, tidak diuji dampak tampilannya.
- Pencocokan model memakai substring `includes` (disalin dari kode lama); "vario 110" dipetakan ke record BeAT FI. Dicatat di `sourceNote`, spesifikasi non-mesin Vario 110 belum diverifikasi.

#### Test yang benar-benar dijalankan

`node --test tests/database-api*.test.js` (10 file) → 79/79 pass. Tidak mencakup skenario S18-DB-02.

#### Scope: progres jujur

- Terbaca penuh: R1 19, R2 1, R3 17, R4 7, R5 1 = **45 dari 61 file ≈ 74%**.
- Belum: R6 `modules/ai/*` (6 file; `feature-insights.js` sudah penuh di Putaran 15), R7 `modules/logistics/*` (2), R8 sisa Backup/Restore (4 file), serta penutupan bacaan sebagian: `dashboard-hub-registry.js`, `scan-ocr.js` (BillMultiScan), `backup-restore.js`.
- Kandidat Putaran 18: Shop 01–09, OCR 02–05, Backup 01, Cross 01–02, Dash 01–02, DB 01 (mitigasi/uji kontrak), **DB 02**.

#### Next audit cursor

R6 `modules/ai/ai-service.js` → `ai-core.js` → `ai-decision-engine.js` → `chat-action.js` → `ai-command-center.js` → `kategorisasi-ai.js` → R7 logistics → R8 backup/restore.

### Update checkpoint — Batch R6: modul AI (28 Nov 2026, sesi lanjutan 3c)

Source tidak diubah. Temuan diverifikasi dengan harness terisolasi h16, h16b, h17 (bukan di browser).

#### Ringkasan status

- Dibaca (kode, komentar panjang dilewati): `ai-service.js`, `ai-core.js`, `ai-decision-engine.js`, `chat-action.js`, `ai-command-center.js`, `kategorisasi-ai.js`. `feature-insights.js` sudah penuh di Putaran 15.
- Temuan baru: S18-AI-01 (P3), S18-AI-02 (P4), S18-AI-03 (P4).

#### S18-AI-01 — `aiEnsureLoaded()` tanpa dedup: dua pemuatan bersamaan membuang keputusan dan cooldown yang sudah ditulis (P3, REPRODUCED harness h16)

- `aiEnsureLoaded()` memanggil `aiLoad()` selama `_aiLoaded` masih false, tanpa menyimpan promise. Dua pemanggil sebelum pemuatan pertama selesai memicu dua `aiLoad()`; yang selesai terakhir mengganti `AIStore` dengan hasil baca yang lebih tua. Bandingkan dengan `dbVehicleEnsureLoaded()` di `database-api.js`, yang sudah memakai `_vehicleDbLoadPromise`.
- Harness: `decide()` pertama menulis 1 keputusan ke IDB; `aiEnsureLoaded()` kedua (dimulai sebelum penulisan, selesai sesudahnya) mengganti `AIStore` → `decisionLog` di memori 0. Penyimpanan berikutnya menimpa IDB menjadi 0 keputusan.
- Pemicu nyata: saat boot, `wireEvents()` + `aiReplayEventOutbox()` + event bisnis + widget AI dapat memanggil `aiEnsureLoaded()` hampir bersamaan, sebelum store pertama termuat. Dampak: riwayat keputusan AI dan cooldown rule hilang; rule bisa muncul lagi lebih cepat dari cooldown. Data keuangan tidak terpengaruh.
- Arah perbaikan (belum dikerjakan, menunggu persetujuan): simpan `_aiLoadPromise` dan reset di `aiInvalidateCache()`, pola sama dengan database-api.

#### S18-AI-02 — `AI_STORE_DEFAULT` dipakai bersama lewat `Object.assign` dangkal (P4, REPRODUCED harness h16b)

- `aiLoad()` memakai `Object.assign({}, AI_STORE_DEFAULT, raw)`. Bila `raw` tidak punya `ruleCooldowns`/`learningData`, store memakai objek default yang sama; `_markCooldown()` dan `recordOutcome()` mengubahnya di tempat.
- Harness: cooldown dan data pembelajaran `r1` ditulis, cache diinvalidate (seperti setelah `applyRestoredData()`), IDB kosong → muat ulang tetap menampilkan cooldown dan `accepted:3`. Data lama bocor melewati restore dari backup yang tidak memuat `ai:store`. Dampak kecil (kebocoran state AI).
- Arah perbaikan: salin default per-load (`structuredClone` atau literal baru).

#### S18-AI-03 — `AutoKat._lastNoteQueried` tidak pernah di-reset (P4, REPRODUCED harness h17)

- `runAiSuggest()` mengisi `_lastNoteQueried` sebelum request dan keluar dini bila catatan sama. Tidak ada reset saat form ditutup, saran diabaikan/dipakai, atau request gagal.
- Harness: catatan sama pada transaksi kedua → 0 panggilan AI tambahan; request yang gagal (error jaringan) lalu dicoba lagi dengan catatan sama → tidak dikirim ulang. Dampak: saran kategori AI tidak muncul untuk catatan berulang dalam satu sesi (tebakan lokal tetap jalan).
- Arah perbaikan: set `_lastNoteQueried` hanya setelah sukses, dan kosongkan saat `hideSuggest()`/form dibuka.

#### Observation (tanpa reproduksi)

- `aiReplayEventOutbox()`: satu event yang terus gagal menghentikan loop dan memblokir event sesudahnya (`attempts` bertambah tanpa batas).
- `AICommandCenter.execute()` hanya menangkap error sinkron; `run` yang mengembalikan promise ditolak tidak tertangkap.
- `AIDecision.formatRecommendation()` memakai `decision.message.slice(0, 60)`; entri `decisionLog` tanpa `message` (data lama/rusak) akan melempar di `dailyBriefing()`.
- `recordOutcome()` menambah `stats[outcome]` tanpa memastikan angka; data pembelajaran rusak memberi NaN. `_inCooldown()` bila jam perangkat mundur tetap dalam cooldown sampai waktu menyusul.
- `decide()` non-simulasi menulis `lastRunAt` dan `aiSave()` pada tiap event walau tidak ada rule yang terpicu.

#### NO FINDING

- `AIService.dailyBriefing/simulate/simulateScenarios`: simulasi tidak menulis cooldown maupun decisionLog (diverifikasi dari kode dan test); filter ownership SELF dipakai konsisten di `_aiContext*`.
- `AIDecision.decide()` dedup per `eventId` (in-flight Map dan `processedEventIds`) konsisten.
- `chat-action.js`: validasi `type` terhadap `CHAT_ACTION_HANDLERS`, batas 20 aksi per balasan, dan escape HTML pada ringkasan aksi benar.

#### Test yang benar-benar dijalankan

`node --test` untuk 6 file (`ai-decision-engine-s286`, `s2473/s2474/s2475` outbox, `ai-service-wireevents-...-sesi-c`, `sa18e-kategorisasi-ai-...`) → 37/37 pass. Tidak ada test yang mencakup S18-AI-01..03. Full suite tidak dijalankan.

#### Scope: progres jujur

- Terbaca penuh: R1 19, R2 1, R3 17, R4 7, R5 1, R6 6 = **51 dari 61 file ≈ 84%**.
- Belum: R7 `modules/logistics/*` (2), R8 sisa Backup/Restore (4), serta penutupan bacaan sebagian: `dashboard-hub-registry.js`, `scan-ocr.js` (BillMultiScan), `backup-restore.js`.
- Kandidat Putaran 18: Shop 01–09, OCR 02–05, Backup 01, Cross 01–02, Dash 01–02, DB 01–02, **AI 01–03**.

#### Next audit cursor

R7 `modules/logistics/logistics-engine.js` → `logistics-service.js` → R8 backup/restore sisa → penutupan bacaan sebagian.

### Update checkpoint — Batch R7: modul Logistics (28 Nov 2026, sesi lanjutan 3d)

Source tidak diubah. Temuan diverifikasi dengan harness terisolasi h18 (`audit-artefak/h18-logistics-engine.js`: memuat `logistics-engine.js` asli di `vm`, `OngkirCalc.leg` dan `PriceReko.roundNice` disalin dari `cobek-pricing.js`; bukan di browser).

#### Ringkasan status

- Dibaca penuh (kode; komentar panjang dilewati): `modules/logistics/logistics-engine.js` (414 baris) dan `logistics-service.js` (129 baris). Bagian yang bergantung pada fungsi lain dicek ke sumbernya: `OngkirCalc.leg`, `PriceReko.roundNice`, `estimateRpPerKm`, `Order.computeTotals`, `_aiLastPendingCobekOrder`.
- Temuan baru: S18-LOG-01 (P3), S18-LOG-02 (P4), S18-LOG-03 (P4), S18-LOG-04 (P4).
- Keterjangkauan: `LogisticsEngine.deliverySummary` hanya dipanggil dari `AIService.dailyBriefing()` dan `AIService.simulate()`. Tidak ada konsumen UI yang membaca `.deliverySummary`/`.deliverySimulation` (grep di `modules`). `optimizeRoute` tidak punya pemanggil di luar facade `LogisticsService`. Jadi semua temuan di bawah bersifat **latent** (data keluaran AI, bukan angka di layar atau buku keuangan).

#### S18-LOG-01 — `dailyBriefing().deliverySummary.profit`: diskon dikurangkan dua kali, tanpa HPP, ongkir order tidak diteruskan (P3, REPRODUCED harness h18-A)

- `dailyBriefing()` (`ai-service.js:300-310`) memanggil `deliverySummary({ totalPenjualan: order.total, diskon: order.diskon })`. Pada order tersimpan, `total = subtotal − diskonEfektif + ongkir` (`cobek-order.js:479`), jadi `total` sudah net diskon dan sudah memuat ongkir. `profitCalculator` lalu menghitung `penjualanBersih = total − diskon` sehingga diskon terpotong dua kali.
- Harness: order `subtotal 100000, diskon 10000, ongkir 5000, total 95000, profit 30000` → `penjualanBersih 85000`, `profitBersih 85000`, `marginPct 89,47`. Order itu sendiri punya field `profit` 30000 (sudah memperhitungkan HPP) yang tidak dipakai. Karena tanpa HPP, `profitBersih` nyaris sama dengan omzet; angkanya bukan laba.
- Dampak: bila ada order Cobek yang belum dikirim, briefing AI membawa angka "profit" yang salah. Belum ada layar yang menampilkannya, tetapi field itu bagian dari kontrak `dailyBriefing()`.
- Arah perbaikan (belum dikerjakan, menunggu persetujuan): teruskan `order.profit` apa adanya (atau `subtotal`, `diskonEfektif`, `ongkir`, HPP) dan jangan kurangkan `diskon` dari `total` yang sudah net.

#### S18-LOG-02 — `deliverySummary` menghitung BBM, biaya operasional, dan margin dua kali saat parameter pengiriman diisi (P4, REPRODUCED harness h18-B)

- `smartOngkir` memasukkan `operational.total` (termasuk BBM) sebagai `biayaOperasional` ke `subtotal`, lalu menambah margin. `profitCalculator` kemudian mengurangkan `ongkir.totalOngkir` **dan** `biayaBBM` **dan** `operational.total − BBM`. Ongkir diperlakukan sebagai biaya, padahal isinya sudah biaya yang sama ditambah margin.
- Harness: jarak 100 km, Rp1.000/km, 10 km/liter, BBM Rp10.000/liter, omzet 1.000.000, margin 0 → BBM 100.000 ada di ongkir 200.000 lalu dikurangkan lagi → `profitBersih 700000`. Dengan margin ongkir 50% → ongkir 300.000, profit 600.000 (margin ongkir ikut menjadi biaya).
- Jalur terjangkau: `AIService.simulate({ delivery: {...} })`. Pada jalur `dailyBriefing()` parameter jarak kosong sehingga komponen ini bernilai 0 dan LOG-01 yang berlaku.
- Arah perbaikan: tentukan dulu apakah ongkir adalah pendapatan dari pelanggan (tambahkan ke omzet) atau biaya sendiri (jangan tambahkan BBM/operasional ke dasar ongkir). Keputusan semantik ini perlu dari pemilik.

#### S18-LOG-03 — `optimizeRoute` menjumlahkan biaya per-pcs antar stop dengan pcs berbeda (P4, REPRODUCED harness h18-C)

- `OngkirCalc.leg(rp, km, pcs)` mengembalikan `rp×km÷pcs` (bagian per-pcs). `optimizeRoute` memanggilnya per stop dengan `s.pcs` lalu menjumlahkan hasilnya menjadi `totalOngkir`, dan membandingkannya dengan `totalBiayaBBM` (biaya satu trip penuh) untuk `profitKasar`.
- Harness: stop A 10 km × 10 pcs, stop B 20 km × 1 pcs, Rp1.000/km → `totalKm 20`, `totalOngkir 11000` (biaya jalan penuh 20×1000 = 20000), BBM 10000, `profitKasar 1000`. Tanpa `pcs` (default 1) `totalOngkir` = 20000. Jadi hasil hanya benar bila semua stop 1 pcs.
- Catatan terkait: `optimizeRoute` mengurutkan stop menurut km dari titik awal dan menghitung leg sebagai selisih km antar stop (asumsi satu garis lurus, satu arah, tanpa pulang). Ini keputusan desain yang sudah dikomentari di kode, bukan defect.

#### S18-LOG-04 — `vehicleCapacityCheck` melaporkan `AMAN` saat kapasitas kendaraan tidak diketahui (P4, REPRODUCED harness h18-D)

- Bila `kapasitasBeratKg` dan `kapasitasVolumeM3` tidak diisi (atau 0), `percentUsed` bernilai `null` dan `status` = `AMAN`. Harness: muatan 5000 kg / 20 m³ tanpa kapasitas → `AMAN`, `percentUsed null`.
- Kontrak blueprint membatasi status pada tiga nilai (`AMAN`/`HAMPIR_OVERLOAD`/`OVERLOAD`), jadi arah perbaikan yang aman adalah menambah penanda terpisah (mis. `kapasitasDiketahui: false`) tanpa menambah nilai status.

#### Observation (reproduksi harness h18, bukan temuan terpisah)

- `load()`: `capacityPerTrip` 0, 0,5, atau negatif diam-diam menjadi 1 sehingga 100 pcs menjadi 100 rit (h18-E). `route()`/`plan()` dengan `pcs` 0 menghasilkan ongkir 0 dan harga jual tanpa transport, tanpa penanda (h18-F). `optimizeRoute` mengubah `pcs: 0` menjadi 1 (`parseFloat(0)||1`, h18-C3).
- `smartOngkir`: `pcs` tidak berpengaruh karena `leg(...)×p` membatalkan pembagian oleh `p`. Komentar `optimizeRoute` menyebut parameter `pcs` yang tidak ada di signature.
- `vehicleCapacityCheck` dengan `items` tetapi tanpa `packingCalculator` memberi muatan 0 dan `AMAN` (h18-D2). Di aplikasi `packingCalculator` dimuat lebih dulu dari `cobek-etalase.js`, jadi ini hanya relevan bila urutan build berubah.
- `LogisticsService.healthCheck().ok` tidak menyertakan `estimateRpPerKmReady`; `fuel()` kembali `null` diam-diam bila fungsi itu belum dimuat.
- Semua method `LogisticsService` bertanda `async` padahal engine sinkron; tidak berdampak selain tipe pengembalian berupa promise.

#### NO FINDING

- `route()` memakai rumus yang sama dengan `OngkirCalc.calc()` (leg produsen + leg konsumen bila `antar`); `price()` sama dengan `PriceReko.calc()` (`(modal+transport)×(1+margin/100)` lalu `roundNice`).
- Engine stateless: tidak ada `save()`, tidak ada akses `D.*` (satu-satunya kecocokan grep adalah komentar), tidak ada penyimpanan. `fuel()` membungkus `estimateRpPerKm` dengan benar (bentuk hasil `rpPerKm/kmPerLiter/avgHarga` cocok), `formatSummary` memakai `toFixed` hanya pada angka yang terisi.
- `profitCalculator`, `operationalCost`, `fuelCalculator`, `volumeCylinder` sendiri konsisten (masukan dijepit ≥0, pembagian nol dijaga).

#### Test yang benar-benar dijalankan

`node --test tests/cobek-vehicle-capacity.test.js tests/trip-engine.test.js tests/delivery-plan-ui.test.js tests/shop-net-profit-analysis.test.js` → 49/49 pass; `tests/business-flow-presenter.test.js` → 51/51 pass. Tidak ada test yang memanggil `deliverySummary`, `smartOngkir`, `profitCalculator`, atau `optimizeRoute` dari `LogisticsEngine`, jadi LOG-01..04 tidak tercakup. Full suite tidak dijalankan.

#### Scope: progres jujur

- Terbaca penuh: R1 19, R2 1, R3 17, R4 7, R5 1, R6 6, R7 2 = **53 dari 61 file ≈ 87%**.
- Belum: R8 sisa Backup/Restore (4 file), serta penutupan bacaan sebagian: `dashboard-hub-registry.js`, `scan-ocr.js` (BillMultiScan), `backup-restore.js`.
- Kandidat Putaran 18: Shop 01–09, OCR 01–05, Backup 01, Cross 01–02, Dash 01–02, DB 01–02, AI 01–03, **LOG 01–04** (total 28).

#### Next audit cursor

R8 sisa Backup/Restore (`backup-history-api.js`, `backup-health-api.js`, `backup-history-presenter.js`, `backup-health-presenter.js`, semuanya di `modules/shared/`) → penutupan bacaan sebagian (`dashboard-hub-registry.js`, `scan-ocr.js`, `backup-restore.js`).

### Update checkpoint — Batch R8: Backup History/Health (28 Nov 2026, sesi lanjutan 3e)

Source tidak diubah. Diverifikasi dengan harness terisolasi h19 (`audit-artefak/h19-backup-health.js`, memuat `backup-history-api.js` dan `backup-health-api.js` asli di `vm`; bukan di browser).

#### Ringkasan status

- Dibaca penuh: `backup-history-api.js` (92 baris), `backup-health-api.js` (59), `backup-history-presenter.js` (48), `backup-health-presenter.js` (44), semuanya di `modules/shared/`. Pemanggil `recordEntry` di `backup-restore.js` (baris 150, 225, 474) dicek untuk urutan `save()`.
- Temuan baru: S18-BACKUP-02 (P4).

#### S18-BACKUP-02 — Kartu kesehatan backup menyebut "aman" bila `D.lastBackup` rusak atau di masa depan (P4, REPRODUCED harness h19)

- `BackupHealthAPI.daysSinceLastBackup()` hanya menolak nilai falsy. `D.lastBackup = 'bukan-tanggal'` menghasilkan `NaN`, lalu `status()` melewati `days === null` dan `NaN >= 7` (false) sehingga levelnya `ok` dengan label "Backup aman (NaN hari lalu)". Tanggal 3 hari di masa depan (jam perangkat mundur, atau nilai dari backup) menghasilkan `days = -3` dan label "Backup aman (-3 hari lalu)". Kontrol: 8 hari lalu → `overdue`; `0`/kosong → `never`.
- `checkBackup()` lama (`backup-restore.js:1026-1030`) memakai pola hitung yang sama, jadi banner juga tidak muncul pada nilai rusak. Kartu baru konsisten dengan yang lama, bukan regresi.
- Dampak kecil: pengingat backup padam diam-diam bila field itu rusak; data keuangan tidak terpengaruh.
- Arah perbaikan (belum dikerjakan): perlakukan `NaN` sebagai `never`/tidak valid dan negatif sebagai 0 atau tidak valid, di `daysSinceLastBackup()` dan `checkBackup()` sekaligus.

#### Observation (tanpa reproduksi kecuali disebut)

- Pada backup penuh (`backup-restore.js:177`), `D.lastBackup` hanya diperbarui bila **file lokal** berhasil. Backup Google Drive atau Sheets yang sukses tanpa file lokal tidak mengatur ulang penanda, sehingga kartu bisa tetap "terlambat". Dari pembacaan kode, belum diuji.
- `recordEntry({})` mencatat status `unknown`: ikut `total` dan menurunkan `successRate` (h19: 1 sukses + 1 tanpa status = 50%), dan presenter menampilkannya dengan ikon ❌. Semua pemanggil di kode memberi status eksplisit, jadi hanya relevan bila ada pemanggil baru.
- `new Date(h.timestamp).toLocaleString` pada timestamp rusak menampilkan "Invalid Date" (tanpa error). Batas 50 entri berfungsi (h19).

#### NO FINDING

- Ketiga pemanggil `recordEntry` mencatat riwayat **sebelum** `save()` (komentar S2313 di `fullBackup` menegaskan urutan itu), jadi entri tidak tertinggal hanya di memori. Presenter meng-escape tanggal dan teks `done`, memeriksa container dan dependensi sebelum render, dan tidak menulis ke `D`. `D.backupHistory` ikut diekspor (`backup-restore.js:343`).

#### Test yang benar-benar dijalankan

Harness h19 saja (6 skenario). Test proyek untuk file ini tidak dijalankan ulang di batch ini; `tests/backup-restore-regression-s266.test.js` sudah lulus di checkpoint sebelumnya (25/25 bersama `fuel-import-csv-integration-s2748`). Full suite tidak dijalankan. Tidak ada test yang mencakup S18-BACKUP-02.

#### Scope: progres jujur

- Terbaca penuh: R1 19, R2 1, R3 17, R4 7, R5 1, R6 6, R7 2, R8 4 = **57 dari 61 file ≈ 93%**.
- Belum: penutupan bacaan sebagian pada `dashboard-hub-registry.js`, `scan-ocr.js` (BillMultiScan, 1065–1151 sudah dibaca) dan `backup-restore.js` (baru 1160–1200 dan 1228–1420 dari 1567 baris, plus potongan yang disebut di atas).
- Kandidat Putaran 18: Shop 01–09, OCR 01–05, Backup 01–02, Cross 01–02, Dash 01–02, DB 01–02, AI 01–03, LOG 01–04 (total 29).

#### Next audit cursor

Penutupan bacaan sebagian: sisa `backup-restore.js` (kecuali baris yang sudah dibaca) → sisa `scan-ocr.js` → sisa `dashboard-hub-registry.js`. Setelah itu audit Putaran 18 bisa ditutup dengan ringkasan akhir.

---

## R19 — Kumulatif hardening (Build 2999, 30 Nov 2026)

### Hasil implementasi

- **T0 — E2E lint:** semua akses helper saldo di `e2e/sesi-e-roundtrip-d3.js` memakai `window.getAccBalance`, mempertahankan wrapper invalidasi cache dan menghilangkan referensi global implisit.
- **T1 — Hapus penjualan Shop:** kuantitas yang dipulihkan dihitung setelah mengurangi seluruh retur `POSTED`; distribusi retur pada baris produk duplikat dilakukan sekali per produk. Hapus transaksi sekarang memakai snapshot yang juga mencakup ledger stok, audit, retur, penyesuaian stok, dan preorder; `save() === false` atau exception memulihkan state.
- **T2 — Renovasi:** `confirmLinkTx` hanya menerima transaksi expense, menolak transaksi yang sudah tertaut ke item/proyek lain, memeriksa hasil patch SOT, dan rollback jika persist gagal. `saveItem` memulihkan proyek, transaksi, piutang, `workDays`, `tukangAbsensi` (tautan entri tukang), serta state kalkulator ketika update/persist gagal; event outbox edit transaksi dikirim setelah persist sukses.
- **T3 — Etalase merge:** harga gabungan diparse dengan parser nominal Indonesia dan menolak nilai kosong, tidak valid, nol, atau negatif sebelum produk disentuh.
- **T4 — Preorder:** `canFulfil` menjumlahkan semua baris cart untuk produk preorder dan menolak total qty di bawah qty pesanan.
- **T5 — Restock Etalase:** snapshot produk/transaksi/ledger/audit/koreksi stok; kegagalan pencatatan ledger, pembuatan transaksi restock, atau penyimpanan memulihkan state. Emit `product.updated` dipindah sesudah commit agar rollback tidak memancarkan event sukses palsu. Biaya restock dibulatkan ke rupiah utuh.
- **T6 — Payroll:** potongan dan tambahan negatif ditolak pada mode borongan maupun harian sebelum entri absensi dimutasi.
- **T7 — Kasir:** kegagalan `save()` akhir atau exception memulihkan snapshot penjualan, pembayaran, stok, dan struk; cart tidak direset sehingga transaksi bisa dicoba ulang.
- **T8 — Regresi:** tes perilaku untuk label saldo proyeksi, guard DOM parsial Dana Pendidikan/Zakat, kesetaraan ID number/string, serta guard basis snapshot campuran pada rule AI. Jalur yang sudah benar dipertahankan dan diberi coverage.
- **T9 — OCR tagihan:** tes stale-state membuktikan import berhenti sebelum writer, `save()`, atau penutupan modal.

### Keputusan pemilik yang tetap tidak diubah

- Semantik dana DP Renovasi bertanggal masa depan dan lock perubahan setelah pencairan final tetap menunggu keputusan kebijakan.
- Nilai stok negatif pada `InventoryService.valueAt`, kontrak parsing harga `ShopCartAdvice.parsePrice`, definisi ROI Sewa Kios (rencana vs biaya aktual), serta pembagian sisa pembulatan upah borongan Tukang tidak diubah.

### Catatan batas verifikasi

- E2E browser yang membutuhkan backup pribadi tidak dijalankan; tidak ada backup pribadi yang dimasukkan ke repo/patch.
- Build bundle dan suite otomatis dilaporkan pada laporan R19 terpisah setelah gate selesai.


### R19 — hasil gate final

- Full suite forced rerun: 10.722 tes, 10.721 pass, 0 fail, 1 skipped, 0 todo; 32/32 shard; 184 detik.
- ESLint: exit 0, 0 error; 1.871 warning non-blocking pada output penuh.
- Build 2999, minify, bundle freshness, version integrity, window expose, runtime lifecycle, service SoT, app SoT, deep release firewall, docs sync, no-personal-data, no-inline-handlers: PASS.
- Release-ready: PASS. Patch integrity: 261 apply files + 1 delete entry. Delete manifest: 12 retired paths terverifikasi absent.
- E2E browser tidak dijalankan karena memerlukan backup pribadi yang tidak disediakan.

- ZIP dry-run: base + overlay patch + DELETE-FILES menghasilkan tree identik di luar backup build/checkpoint lokal; integrity/version/bundle/docs/hash checks pada overlay PASS.

---

# R20 — Build 3000 (2026-11-30)

## T10 — backup penuh bertanda `backupCreatedAt`

- `buildBackupPayload()` menghapus `backupCreatedAt`, `backupScope`, dan `_backupScope` dari salinan ekspor sebelum sealing/checksum.
- `isPartialBackupPayload()` tetap menolak `backupScope.partial === true`. Penanda tanggal legacy hanya menjadi indikasi parsial jika payload tidak memiliki empat koleksi inti (`transactions`, `accounts`, `products`, `vehicles`).
- Restore memverifikasi checksum atas payload asli terlebih dahulu, lalu membersihkan marker pada salinan sebelum merge ke `D`.
- Tes sintetis checksum SHA-256 valid, penolakan custom parsial, kontaminasi `D`, dan round-trip: lulus.

## T11 — lunas manual sebelum pencairan laba

Belum diubah. Kode menerima status lunas manual, tetapi kebijakan bisnis perlu keputusan pemilik.

## T12 — E2E backup asli

Belum ditriase final. Backup asli dan log harness lengkap tidak tersedia; tidak ada data pribadi yang dimasukkan ke patch/tes/laporan.

## T13 — fixture KM servis

Fixture E2E servis disamakan menjadi 10.000 km dengan BBM terakhir pada tanggal yang sama. Guard odometer aplikasi tidak diubah. Tes guard unit lulus; browser E2E tidak dapat dijalankan karena Playwright tidak tersedia.

## Gate R20

Full suite: 10.724 tes, 10.723 lulus, 0 gagal, 1 dilewati; 32/32 shard PASS. Build 3000, bundle freshness, window expose, version integrity, delete manifest, patch contamination, docs sync, reproducible build, dan source-size strict lulus. ESLint pada file yang berubah lulus; full-repo ESLint tidak dapat diselesaikan dalam batas eksekusi, sehingga release-ready tetap blocked pada lint penuh. Tidak ada klaim 0-gap.

## Addendum R20c — fixture E2E dan triase (30 November 2026)

- **s2845:** fixture browser tidak lagi mengunci ID pemilik `home in`; memilih pemilik Dana Titipan aktif dari portfolio, menyiapkan porsi 100% di akun BRI dan SELF di Cash pada salinan data browser.
- **s2850/s2851:** fixture menormalkan proyek target menjadi non-klien dan membersihkan penanda pencairan final pada salinan browser; owner aktif dipakai dinamis. ID tagihan/proyek lama tetap dapat diganti melalui `E2E_BILL` dan `E2E_PROJECT`.
- **s2896:** kandidat harus proyek dana-klien yang belum `pencairanFinal`; backup tanpa kandidat yang sesuai dilewati dengan alasan eksplisit.
- **s2902/s2903:** preflight hanya menerima fixture `wallpanel` pra-final yang sesuai; proyek yang sudah final tidak dipakai ulang untuk menguji alur pra-final. Jika tidak ada kandidat, E2E dilewati (exit 3, atau 0 dengan `E2E_SKIP_OK=1`).
- **s2854:** tanggal uji memakai tanggal runtime; piutang terbuka dan produk cobek dipilih dari data yang tersedia; browser menunggu kartu/ringkasan hasil, bukan mengandalkan jeda tetap. Tes unit domain tetap lulus. E2E browser belum dapat dijalankan di lingkungan ini karena Playwright/backup asli tidak tersedia.
- **s2917:** pemilik harus memiliki hak aktif dan rekening sumber yang cocok; pemanggilan batas nominal memakai `accountId` hasil seleksi, sehingga kasus tanpa rekening tidak lagi memanggil `.id` pada `undefined`.
- **Batas verifikasi:** tidak ada data backup pribadi yang disalin ke patch. E2E berbasis backup harus dijalankan ulang pada backup pra-final yang sesuai.
