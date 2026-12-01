# Patch UI/UX kumulatif, build 3031 (menumpuk 3030)

## Tambahan sesi 3031
- Judul halaman Mobil: "Car Notes" -> "Mobil" (index.html, app_production.html); `carnotes-permanent-integrity-gate` dan 2 kasus di `s-uiux-warna-geser-nama.test.js` diperbarui. Salinan di docs/ dan tests/ tidak diubah (tidak dibaca tes/skrip).
- Warna Saldo Akun (`#kbSaldoAkun`, modules-calc.js): kelas `green` statis diganti `moneyTone(saldoAkun)` (negatif merah, nol netral).
- Tinjauan screenshot ujung gulir: Uang, Shop, Mobil, Pajak x light/modern; Uang dan Mobil x dark/graphite. Tidak ada konten tertutup nav atau kata terpecah; 0 teks < 12px; 0 pageerror.
- Tes: akar 32 kegagalan = tes memformat tanggal LOKAL dengan toISOString() (UTC); di WIB tengah malam tanggal 1 jatuh ke bulan sebelumnya. 11 file tes memakai pemformat lokal `__ymd`; `s19-r7-finance-guardrails` memakai min(10, hari ini) untuk bulan berjalan; `s19-r9-asset-ownership-population` membekukan Date ke 29 Nov 2026. Kode aplikasi tidak disentuh.
- Hasil: 10781 tes, 10780 lulus, 0 gagal, 1 dilewati, baik TZ=Asia/Jakarta maupun TZ=UTC. Bundle segar, hash basi=0.
- Baru: `scripts/audit-uiux-browser.js` (opsional, di luar `npm test`, Playwright tidak jadi dependensi): ukur teks < 12px dan jarak konten ke navigasi (elemen dipotong wadah overflow, fixed/tersembunyi diabaikan). Dijalankan dgn backup nyata, 8 halaman x dark/light: semua gap 66-181px, 0 teks < 12px, 0 pageerror.
- Snapshot HTML lama (docs/index.html, docs/app_production.html, tests/index.html, tests/app_production.html) DIHAPUS atas persetujuan pemilik; zip tidak bisa menghapus, jalankan `sh hapus-snapshot-html.sh` di root repo (daftar: HAPUS-FILE-3031.txt). Tidak dibaca tes/skrip mana pun. Gaya angka: tabular-nums sudah global (tokens.css baris 27), monospace graphite/modern disengaja; tanpa perubahan CSS.
- Tidak dikerjakan (disengaja): daftar BBM max-height 420px adalah scroller dalam yang disengaja (peek baris berikut); kartu Pemasukan/Pengeluaran memang berwarna tetap menurut kategori; salinan HTML di docs/ dan tests/ belum dihapus.

# Patch UI/UX tahap ringan (kumulatif, build 3030)

Kumulatif terhadap `app-main.zip`: memuat seluruh patch 3020 (A, C, G, H, I, E, D, F, J, K, B) ditambah perubahan sesi ini.

## Tambahan sesi 3030
- Tema light, Aset > Histori Kekayaan: tombol "📸 Catat Sekarang" terpecah di tengah kata ("SEKARAN / G") karena `.card-title{overflow-wrap:anywhere}` (modern-ui-layer.css). Perbaikan: `.card-title .card-setting-btn{overflow-wrap:normal;word-break:normal}` (boleh pindah baris di spasi, tidak di tengah kata). Hanya CSS. Sesudah: "CATAT / SEKARANG" (screenshot). Tes baru: 1 kasus di `tests/s-uiux-investasi-grid-auto-fit.test.js`.
- Batas: pemindai otomatis kata-terpecah yang saya coba tidak menangkap kasus ini sebelum perbaikan, jadi tidak dipakai sebagai bukti; tombol lain bertipe sama di halaman/tema lain belum ditinjau satu per satu (aturan berlaku global untuk semua `.card-title .card-setting-btn`).
- Build 3030; 10779 tes, 10778 lulus, 0 gagal, 1 dilewati. Bundle segar, hash basi=0.

## Verifikasi browser lanjutan (build 3029, tanpa perubahan kode)
Chromium 390x844, backup-keluarga-W-2026-11-29.json (restore: 1301 transaksi / 9 akun / 5 kendaraan), 0 pageerror.
- Teks tampil < 12px (ukuran render): 0 di 8 halaman x tema dark/light/modern/graphite. Kontrol: ambang <13px di Mobil menghasilkan 263 elemen, jadi pengukur bekerja.
- Sub-tab: semua tab/chip diklik di Uang (3 dark, 10 modern), Shop (11), Pengaturan (9), Mobil (5), Aset (5) pada tema dark dan modern: 0 teks < 12px.
- Langkah J (formulir Transaksi baru Shop): toggle "Sudah diserahkan" ada di dalam fold `orderCustomerFold`. Fold dibuka di tema dark dan graphite: tepi bawah kartu utuh, tidak terpotong -> tidak terreproduksi.
- Langkah K: tinggi halaman Pengaturan 2438px (sebelumnya sekitar 4000px). Ujung bawah: jarak kosong ke navigasi sekitar 120px (screenshot).
- Langkah B: Mobil dan Pengaturan diperiksa lewat screenshot ujung gulir, ada ruang kosong sekitar 150px / 120px di atas navigasi. Pengukur otomatis jarak konten-ke-nav tidak dipercaya pada halaman dengan daftar tersembunyi (menghasilkan angka negatif palsu); hanya Aset (86-93px), Uang (76-79px) dan AI (75px) terukur bersih.
- Belum diverifikasi: tampilan tema light/modern/graphite untuk semua halaman (screenshot Aset/Pengaturan/Beranda tema tersebut diambil tetapi tidak saya tinjau satu per satu); Pajak ujung gulir.

## Tambahan sesi 3029 (Langkah G)
- Input nominal Pengaturan (sGaji, sGajiPokokMingguan, sGajiBulananTetap, sKirim, sTarifMinggu): type number -> text inputmode numeric; tampil `65.000` saat tidak fokus, angka murni `65000` saat fokus; petunjuk "= Rp ..." hanya tampil saat fokus. Pembaca simpan memakai `_angkaNominal` (profil-pengaturan.js), nilai tersimpan tetap angka murni. Hanya field rupiah; persen/jumlah/KM tidak disentuh.
- Diverifikasi di Chromium 390x844 dengan backup-keluarga-W-2026-11-29.json: restore 1301 transaksi / 9 akun / 5 kendaraan; tampil 65.000 / 500.000 / 139.000; ketik 70000 -> blur `70.000`, tersimpan 70000, tetap 70.000 setelah muat ulang; 0 pageerror.
- Batas: ekspresi (mis. 50000+15000) tidak dievaluasi di kolom ini (sebelumnya memang tidak bisa, type number); teks tak valid ditolak saat simpan (nilai lama dipertahankan) tetapi tetap terlihat di kolom sampai diedit lagi.
- Tes: `s-money-hint-pengaturan.test.js` diperluas (2 kasus baru, 2 kasus lama disesuaikan). 10778 tes, 10777 lulus, 0 gagal, 1 dilewati. Build 3029, bundle segar, hash basi=0.

## Tambahan sesi 3028
- Aset: kartu "Ringkasan Performa Investasi" (`#assetInvestasiDashboard`) memakai aturan auto-fit yang sama dengan Dashboard Aset (`modern-ui-layer.css`), sehingga "%/tahun" tidak terpecah. Hanya CSS. Tes baru: `tests/s-uiux-investasi-grid-auto-fit.test.js`.
- Build 3028; `node --test tests/*.test.js`: 10776 tes, 10775 lulus, 0 gagal, 1 dilewati. Bundle segar, hash basi=0.
- Gambar sebelum/sesudah kartu ini di data nyata: belum diverifikasi di browser (hanya aturan CSS dan tes).

## Tambahan sesi 3027
- A  Ringkasan Shop: diverifikasi dengan backup-keluarga-W-2026-11-29.json di browser (390x844). Sebelum patch header Shop 0/Rp 0 sampai sub-tab Riwayat dibuka (kartu hanya dihitung di render() Riwayat); sesudah: 19 transaksi, omzet Rp 3.518.000, untung Rp 1.796.502, modal stok Rp 277.000, nilai jual stok Rp 694.000 (cocok dengan hitungan manual dari JSON). Periode Bulanan: 5 / Rp 893.000 / Rp 463.000. Baru: label kartu menyebut periode aktif ("Omzet · Bulan ini") karena periode dipilih di chip Riwayat tapi kartu tampil di semua sub-tab (`cobek-order.js` renderKpi). Hanya tampilan.
- C  Grafik BBM Mobil (`car-notes.js` svgCostBar/svgEffLine): label SVG 8-9px (render lebih kecil lagi karena viewBox diskalakan) -> 12px; lebar minimum 1:1 + wadah overflow-x:auto; jarak antar-batang/titik dilebarkan agar label tidak bertabrakan.
- Aset: kartu Dashboard Aset memecah angka miliaran di tengah digit pada grid 3 kolom -> kolom otomatis turun (auto-fit) di `modern-ui-layer.css` (sebelum penanda MOCKUP LAYOUT V2; styles.css tidak disentuh karena terikat batas 180000 byte).

## Tes dan build
- `node scripts/build.js --require-minify` lalu `python3 scripts/refresh-file-hashes.py --write` (sudah dijalankan; basi=0).
- `node --test tests/*.test.js`: 10775 tes, 10774 lulus, 0 gagal, 1 dilewati. `verify-bundle-freshness`: segar. ESLint: 0 error.
- Tes baru: 1 kasus di `tests/s-shop-kpi-render-on-enter.test.js` (label periode).

## Pengukuran (data nyata, 8 halaman x tema dark/light/modern/graphite, sub-tab default)
- Teks tampil < 12px (ukuran render): 0 di semua halaman. Jarak konten terakhir ke atas nav bawah: >= 75px.

## Belum selesai / keputusan terbuka
- Judul halaman Mobil masih "Car Notes" (menu bawah "Mobil"); dikunci tes `carnotes-permanent-integrity-gate`. Perlu keputusan pemilik.
- Ditinjau lewat screenshot ujung gulir: Pajak (dark), Beranda (graphite), Aset (light, modern, setelah perbaikan light), Pengaturan (graphite), Mobil (dark): ruang bawah aman, tidak ada teks terpecah.
- Belum ditinjau satu per satu: sisa kombinasi halaman x tema (mis. Uang/Shop/Mobil/Pajak di light dan modern).
