# AKUMULASI S3419 — penerapan ulang polesan tampilan (a–e) + koreksi budget CSS

Patch kumulatif, HANYA berisi file yang berubah dari baseline app-main (zip asli). Menggantikan S3418 (yang sudah memuat S3417/S3411/S3415/S3416). Build sudah dijalankan (v3539) — jangan build ulang.

## Koreksi atas S3418
S3418 menaruh CSS target sentuh/header servis di `text-polish.css` (4.165 B) sehingga melampaui budget 3.800 B yang dikunci tes `s3401` dan gate `scripts/performance-budget.js` (gagal). Di S3419 `text-polish.css` dikembalikan identik baseline (3.751 B) dan semua CSS pindah ke `minimal-ui-theme.css` (1.937 B dari budget 8.000 B). `scripts/performance-budget.js` dan tes budget TIDAK diubah.

## Perubahan (semua di minimal-ui-theme.css, selektor berawalan `html body`/ID agar menang atas CSS berikutnya)
a. Target sentuh: `.shop-edit-btn`, `.row-menu-btn` min 36px (44px di pointer:coarse / <=560px); `#poCfgAktif`, `#stockShowArchived` 22px; checkbox/radio (di luar `.tgl-switch`) min 20px.
b. Header "Pengingat Servis per Part": `card-title` flex-wrap, badge "(N TERLEWAT)" nowrap.
c. Layar PIN: margin bawah logo 14px.
d. Kartu "Perlu Perhatian": ikon judul dan ikon baris sama 24x24 dan sejajar (kiri 29/29 di HP, 277/277 di desktop; teks judul dan teks baris 63/63 di HP).
e. Hero beranda desktop (>=900px): grid `1fr auto`, saldo rata kanan, tren rata kanan, sapaan 22px.
f. TIDAK DITERAPKAN: `.u-fs10` ternyata sudah 12px di build ini (styles.css + lantai 12px di tokens.css). Menurunkannya ke 11px akan memperkecil teks, jadi dilewati.

## Test baru
- `tests/s3419-audit-tampilan-css.test.js` (4 tes: penanda stub s1942 utuh, aturan a–e ada di sumber, ada di app.css hasil build, text-polish <=3.800 & budget tidak diubah).
- FILE-HASHES-SHA256.txt disegarkan.

## Verifikasi (dijalankan, Chromium headless, backup 1.324 transaksi/9 akun/33 produk dipulihkan lewat #restoreFileInput)
- Crawl 8 halaman + semua sub-tab (42 tampilan) di 390px, 320px, 1280px: 0 error non-jaringan, 0 horizontal scroll.
- Ukuran terukur: #poCfgAktif 22x22 (sebelumnya 22x44 gepeng), tombol Ubah/⋯ Shop 44x44 di HP, hero desktop kolom `1fr auto`, sapaan 22px, margin logo PIN 14px.
- Screenshot dilihat: Beranda desktop & HP, Shop>Produk, Mobil>Servis, layar PIN.
- Test penuh: lihat ringkasan akhir di chat (dijalankan sesudah hash disegarkan).

## Belum teruji / catatan jujur
- Safari iOS/WebKit & HP fisik (tidak ada di sandbox). Grafik dari CDN (diblokir). Angka pajak UMKM (perkiraan PPh final) belum diverifikasi terhadap aturan.
- Layar PIN dilihat dengan menampilkan #pinScreen langsung (PIN backup tidak diketahui), bukan lewat alur kunci sungguhan.
- Saldo "Semua Akun" pada data uji tampil negatif (-Rp 5.012.106) — itu apa adanya dari backup, belum diselidiki penyebabnya.
- Poin audit padat-halaman dan istilah campur belum dikerjakan (menunggu keputusan).
