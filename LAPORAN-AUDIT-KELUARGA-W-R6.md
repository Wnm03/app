# Laporan pengerjaan audit Keluarga W — R4b sampai R7

**Basis:** `app-main (25).zip` + patch akumulatif R4 `PATCH-AKUMULASI-S18-S19-R4-BUILD2961.zip`  
**Hasil akhir sesi yang selesai:** build 2965  
**Status:** sesi R4b, R5, dan R6 selesai serta terverifikasi; keseluruhan daftar prompt belum selesai. Tidak ada klaim bahwa seluruh audit sudah 0 gap.

## 1. Temuan selesai

### R4b
- **#73:** dialog konfirmasi impor transaksi menampilkan total nominal pemasukan dan pengeluaran terpisah.
- **#60:** label basis kuota ditambahkan; basis nilai dan basis biaya tetap dipertahankan tanpa mengubah rumus.

### R5
- **#34:** pencarian seluruh repo tidak menemukan produsen `akunTitipanLive`, `akunTitipanTotal`, atau `akunTitipanDebtTotal`. Sesuai keputusan pemilik, blok health-check dan konsumen E2E yang bergantung pada field mati dihapus; tidak dibuat produsen baru.
- **#48:** aset otomatis kendaraan yang sudah ada ditautkan ulang sebelum membuat aset baru. Nilai awal divalidasi > 0 dan <= Rp999 miliar. Toast menjelaskan aset otomatis tetap tertaut.
- **#52:** aset zakat yang sudah termigrasi/tertaut ke Holding dikecualikan; PBB hanya menghitung properti SELF. NJOPTKP tidak diubah dan tetap mengikuti keputusan pemilik.
- **#103:** omzet tetap ditampilkan termasuk ongkir; margin dan komposisi modal memakai omzet tanpa ongkir. Data tersimpan tidak diubah.
- **#105:** `receiveGoods` meneruskan metadata ledger dan kunci idempotensi; peringatan kegagalan/duplikasi ditambahkan. Tidak ada transaksi pengeluaran otomatis.

### R6
- **#57:** unit manual Holding menjadi transaksi `beli` saldo awal otomatis saat transaksi beli/jual pertama; tanggal memakai `purchaseDate` bila tersedia. Saldo awal tidak membuat arus kas Keuangan kedua.
- **#72:** CSV backup mengutip koma, tanda kutip, CR, dan LF; transfer masuk/keluar diberi label terpisah.
- **#82:** sudah tertutup sebelumnya; tes kunci-regresi ditambahkan untuk filter Catatan saja di helper ringkasan dashboard.
- **#83:** grafik laporan enam bulan mengecualikan transaksi `hitungKas:false`.
- **#84:** insight zakat penghasilan mengecualikan pemasukan `hitungKas:false`.


### R7
- **#32:** arah `pinjamUtang` diteruskan sebagai metadata sebelum `FinanceTxSOT.createMany()` dan linkage berjalan di dalam boundary atomic. Mutasi pasca-commit dari UI dihapus.
- **#76:** `SalaryAllocation.avgMonthlyIncome()` dan `DanaDaruratAI.computeRecommendation()` mengecualikan transaksi yang teridentifikasi sebagai aliran klien, selain tetap mengecualikan `hitungKas:false`.
- **#77:** Self Reward membaca saldo aktual akun untuk target tertaut, bukan nilai cache `saved`; FinCoach memakai saldo aktual yang sama untuk sinyal target hampir tercapai.
- **#80:** `renderBillHistory()` menjadi baca-saja. Kandidat pembayaran legacy tetap ditampilkan berdasarkan nama/nominal, tetapi render tidak lagi menulis `billLinkId` atau memanggil `save()`.
- **#87:** kontribusi pensiun memakai parser nominal bersama dengan batas Rp1–999 miliar, menolak nilai negatif/tidak valid, menghindari HTML-escape pada catatan tersimpan, memeriksa stale state, dan membatalkan transfer/riwayat bila penyimpanan gagal.
- **#90:** penghapusan pembayaran/item Renovasi menghapus piutang talangan yang belum lunas; piutang yang sudah lunas dilindungi dan penghapusan ditolak sampai direkonsiliasi. Snapshot piutang dipulihkan jika save gagal.
- **#91:** edit proyek memakai candidate terpisah; pembatalan konfirmasi atau kegagalan klasifikasi tidak lagi meninggalkan perubahan parsial pada objek proyek aktif.
- **#92:** helper `renovIncoming()` menjadi sumber pemasukan kas proyek untuk panel dan ekspor CSV/PDF/XLSX; transaksi `hitungKas:false` tidak masuk total pemasukan proyek.
- **#93:** pengembalian dana klien ditolak bila melebihi dana tertahan yang masih tersedia setelah biaya/pencairan.
- **#100:** edit Order menggunakan `unitCost` historis per baris, bukan harga beli katalog terkini; penjualan baru juga menyimpan `totalCogs`.
- **#102:** ProductRepository memvalidasi harga beli/jual/reseller dan diskon pada create/update; Etalase juga menolak harga negatif dan diskon di luar 0–100.
- **#106:** penjualan bundel ditolak sebelum mutasi stok bila komponen dasar atau kandidat add-on yang tersedia tidak mencukupi. Tes B5 diperbarui agar menguji kebijakan baru serta tetap menjaga rollback/restore saat stok komponen cukup.
- **#107:** harga BBM per liter tidak lagi dipakai sebagai biaya angkut otomatis per unit; margin bulk dibatasi 0–200% dan konfirmasi menampilkan pratinjau lima produk pertama.

## 2. Sudah tertutup sebelumnya
- #82 diverifikasi pada kode dan dipertahankan dengan tes kunci-regresi.
- Daftar temuan ringan yang menurut prompt sudah selesai sebelum R4 tidak dikerjakan ulang.
- Bagian B / Putaran 18 berstatus selesai menurut prompt; `S18-SHOP-01` tetap tidak diubah sesuai desain.

## 3. Ditahan / keputusan
- **#34:** tidak ada produsen field yang diminta; keputusan pemilik adalah menghapus pemakai, bukan membangun produsen.
- **#55:** tetap ditunda sesuai keputusan pemilik; tidak mengubah reconcile/save() tunggal tanpa bug nyata.
- **#23, #2, #66b:** tidak diubah sesuai keputusan pemilik.
- NJOPTKP per properti tidak diubah; hanya label/penjelasan estimasi yang sudah menjadi keputusan desain sebelumnya.

## 4. Belum dikerjakan

### Sisa R6–R7
- **Masih terbuka:** #47, #56, #96, #97, #104. Temuan lain dalam batch R7 (#32, #76, #77, #80, #87, #90–93, #100, #102, #106, #107) sudah ditangani.
- #57, #82, #83, #84, #72 sudah ditangani pada sesi ini.

### Paket berat
- #44 + #51: porsi sendiri/populasi aset bersama pada performa, dashboard, laporan, insight, dan penyusutan.
- #68: impor Shop CSV parsial yang berisiko menghapus stok/modal.
- #71: backup kustom parsial dan restore.
- #81: arsip transaksi dengan saldo akun tetap sama dan transfer berpasangan.
- #88 + #95: satu parser nominal dan kuantitas.
- #99 + #101: sinkronisasi status lunas piutang Shop dan perubahan transaksi tertaut.

### R8–R9
- Tes kunci-regresi untuk #3, #7, #24, #27, dan #54 belum ditambahkan.
- Sisa temuan sedang yang belum dikerjakan tetap terbuka.

## 5. Tes kode lama vs kode baru
- R4b: 2 tes baru lulus; pada pohon bersih (basis + R4) kedua tes gagal.
- R5: 7 kegagalan pada pohon bersih (basis + R4); tes yang sama lulus pada kode perbaikan. Satu tes #34 bertanda `[baca-sumber]`.
- R6: pada pohon bersih, tes baru untuk #57, #72, #83, dan #84 gagal; #82 lulus sebagai tes kunci-regresi karena sudah tertutup sebelumnya. Tes #72 bertanda `[baca-sumber]`.
- Total tes `[baca-sumber]`: R4b #73/#60, R5 #34, R6 #72.
- Total tes kunci-regresi yang tidak diharapkan gagal di kode lama: R6 #82.

## 6. Pipeline akhir build 2965
- Full suite: **10.615 total, 10.614 lulus, 0 gagal, 1 dilewati**.
- `node scripts/build.js`: PASS, build `s2854-chat-aksi-bayar-lunasi-titipan-renov-stok-2965`.
- `python3 scripts/refresh-file-hashes.py --write`: dijalankan.
- Full suite setelah build/hash: PASS — 10.615 total, 10.614 lulus, 0 gagal, 1 dilewati.
- `node scripts/verify-window-expose.js`: PASS — 86 modul, seluruh pemakai `data-action` sudah `window-expose`.
- `node scripts/verify-bundle-freshness.js`: PASS — kedua bundle segar.
- Full suite pra-build R7: 10.597 tes, 10.559 lulus, 37 gagal, 1 dilewati; kegagalan mencakup gate bundle yang menunggu build serta tes kontrak lama B5 yang kemudian diselaraskan dengan kebijakan stok bundel baru. Hasil pasca-build adalah acuan final.

## 7. Batas dan yang tidak dijalankan
- Tidak menjalankan lint lengkap terpisah.
- `verify-release-ready.js` dijalankan tetapi proses tidak mengeluarkan hasil akhir sebelum timeout; statusnya tidak diklaim PASS.
- Tidak menjalankan E2E browser dengan backup keluarga asli / Playwright.
- Tidak melakukan uji manual UI browser untuk dialog impor, CSV hasil unduhan, atau alur penerimaan barang langsung.
- Tes perilaku terisolasi menggunakan `loadSource`; tes `[baca-sumber]` hanya memeriksa kontrak sumber dan diberi label eksplisit.

## 8. Batas ukuran file
- `modules/shared/backup-restore.js`: 1.597 baris.
- `modules/shop/business-flow-presenter.js`: 1.599 baris.
- `modules/vehicle/vehicle-core.js`: 1.542 baris.
- File-file tersebut tetap di bawah batas 1.600 baris.

## 9. Tes R7 dan bukti kode lama
- Tes terarah R7: 16/16 lulus setelah seluruh perubahan.
- Tes regresi terpilih lintas Renovasi, Shop, Dana Titipan, Product Repository, dan transfer pensiun: 105/105 lulus.
- Seluruh 16 tes R7 yang sama dijalankan pada pohon bersih basis + R4: 16 gagal; ini menunjukkan perilaku baru tidak sudah ada pada kode lama. Empat tes yang berlabel `[baca-sumber]` hanya memverifikasi kontrak sumber dan ditandai eksplisit.
- Tes B5 lama diperbarui untuk kebijakan #106: bundel tidak boleh mengurangi komponen yang stoknya kurang; skenario stok cukup tetap memverifikasi consume/restore simetris.

## 10. Keputusan implementasi tambahan
- #57: transaksi saldo awal hanya dibuat bila belum ada transaksi beli/jual untuk holding tersebut; dividen sebelumnya tidak menghapus kebutuhan seed unit manual. Tanggal mengikuti `purchaseDate`, tanpa membuat transaksi kas.
- #72: label transfer hanya membedakan arah; tidak mengubah data sumber atau struktur backup.
- #83/#84: `hitungKas:false` tetap tersimpan dan dapat dilihat sebagai catatan, tetapi tidak boleh masuk angka kas/grafik/sinyal zakat.
