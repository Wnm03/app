# S3185 — Tombol "Pindah porsi" (pengeluaran renovasi yang ditalangi dulu)

Status: RELEASE_HOLD tetap berlaku. E2E browser dan uji HP Android nyata belum dilakukan.

## Perilaku
Di detail pembayaran item renovasi (Riwayat pembayaran):
1. Pembayaran **Ditalangi** (sudah jadi piutang talangan ke pemilik): tombol "⇄ Pindah porsi ke investasi saya senilai Rp X". Konfirmasi dulu, lalu memakai konversi talangan→investasi yang sudah ada. Komitmen pemilik berkurang sebesar nominal, piutang ditutup, saldo akun tidak berubah.
2. Pembayaran biasa yang Anda bayar dulu dari akun SELF (belum talangan/investasi): tombol "⇄ Pindah porsi dana investasi senilai Rp X". Membuka form Perpindahan Dana Titipan, mode koreksi alokasi, terisi otomatis: transaksi sumber, nominal = nominal pengeluaran, catatan. Pemilik dana dipilih pengguna. Tidak membuat pengeluaran atau utang baru.
3. Setelah dipindah: teks "Porsi Rp X sudah dipindah" dan tombol "Batalkan pemindahan porsi" (append-only reversal, kas tetap).

## Lembar Pindah Porsi (jalur 2)
Lembar ringkas: dropdown "Dari Dana Titipan milik" diambil dari daftar pemilik Dana Titipan (dibaca ulang tiap dibuka) beserta sisa porsi; nominal terisi sebesar pengeluaran dan boleh dikecilkan; tanggal mengikuti pengeluaran; peringatan langsung bila melebihi porsi.

## Penempatan
1. Detail pembayaran item renovasi (utama).
2. Halaman Dana Titipan: daftar lipat "N pembayaran renovasi belum dipindah porsinya" (maks. 10) dengan tombol per baris.
3. Modal Edit Transaksi (txModal): tombol "⇄ Pindah porsi" untuk pengeluaran SELF yang eligible, tepat di atas tombol Hapus. Tombol hanya membuka lembar Pindah Porsi terpisah; tidak ada jalur simpan/investasi baru di form. Setelah berhasil, modal edit ditutup (transaksi jadi sumber realokasi dan terkunci dari edit).

## Kumulatif
Paket ini kumulatif: S3184 + S3185 (semua file berbeda dari baseline app-main 0.85.10).

## Pengaman
- Pengeluaran yang sudah piutang talangan atau kontribusi modal proyek ditolak untuk realokasi (SOURCE_EXPENSE_ALREADY_TRACKED) agar tidak terhitung dua kali.
- Akun bersama/non-SELF dan transaksi non-expense tidak menampilkan tombol.
- Tidak ada migrasi data. Tidak ada jalur investasi baru di form txModal.

## File berubah
modules/finance/dana-titipan-owner-movement-api.js (getExpensePortionState + guard),
modules/finance/dana-titipan-owner-movement-ui.js (portionButtonHtml, openForExpense, reverseForExpense),
modules/finance/renov-modal-ui.js (movePortionToInvestment), modules/home/renovasi.js,
tests/renov-pindah-porsi-s3185.test.js, bundle/versi/hash hasil build 3185.

## Bukti
- Tes baru 8/8 lulus (termasuk lembar dengan DOM tiruan); regresi terkait lulus; ESLint file berubah exit 0.
- build.js 3185 --require-minify, sync-docs, refresh-file-hashes, verify-window-expose, verify-release-ready: lulus.
- Full suite 32 shard belum dijalankan ulang di sesi ini.
