# AUDIT — Keluarga W sebagai Penasihat Profesional (Keuangan · Aset · Risiko)

Tanggal: 4 Des 2026 · Sifat: **read-only** (tidak ada kode diubah)
Basis: `app-main__4_.zip` + overlay `PATCH-S3125-KUMULATIF-S3124` + `backup-keluarga-W-2026-12-04.json`
Pertanyaan audit: *apakah semua domain sudah menjadi data pendukung agar aplikasi bisa menasihati secara profesional, menjelaskan risiko, dan mudah dipahami orang awam?*

---

## 1. Kesimpulan singkat

Fondasi sudah kuat: ada mesin insight, skor kesehatan, optimizer utang, dashboard risiko, proyeksi kas, dan chat AI yang bisa mencatat aksi. Tetapi **penasihatnya belum satu otak**. Datanya tersebar di banyak jalur yang tidak saling sepakat, sebagian fakta di prompt chat sudah usang dan bisa menyesatkan, dan penjelasan untuk orang awam belum punya kerangka.

Lima temuan utama:

1. **P0 — Prompt chat berisi fakta pribadi yang di-hardcode dan bertentangan dengan data.** Chat bisa menyebut dana darurat "✅ aman", padahal data menunjukkan 31%.
2. **P0 — Polis/proteksi tidak sampai ke chat maupun `AIContext`.** Padahal ada tanggungan 2 orang.
3. **P0 — Chat dan laporan AI memakai rumus kekayaan bersih sendiri.** (Koreksi: Dashboard, portofolio, dan proyeksi sudah satu sumber lewat `Kekayaan.currentNetWorth()`; hanya `ai-chat.js` yang menyimpang.)
4. **P1 — Tingkat risiko hanya menghitung jumlah peringatan (0 / 1–2 / 3+),** bukan bobot dampak, dan tidak mencakup likuiditas, konsentrasi aset, kestabilan penghasilan, maupun proteksi secara berbobot.
5. **P1 — Tidak ada glosarium, kerangka jawaban awam, atau batas tanggung jawab** di chat. Istilah DSR, haul, nisab, SWR, PTKP muncul tanpa penjelasan.

---

## 2. Kondisi data nyata (dari backup 4 Des 2026)

Angka di tabel ini sudah **dikoreksi** memakai fungsi aplikasi sendiri (bundle dijalankan di VM dengan backup 4 Des 2026), menggantikan hitungan mentah saya di versi awal.

| Hal | Temuan |
|---|---|
| Arus kas (proyeksi aplikasi) | Pemasukan rata-rata Rp 4,41 jt vs pengeluaran Rp 4,72 jt per bulan: **kurang ≈ Rp 0,31 jt/bln** (±7%). Basis pribadi: dana klien sudah dikeluarkan oleh aplikasi. (Versi awal saya menulis −Rp 0,56 jt dari transaksi mentah; itu salah karena belum memisahkan dana klien/titipan.) |
| Dana darurat | Tersimpan Rp 11 jt dari target Rp 35,06 jt (**31%**). Setara ≈ **2,3 bulan** pengeluaran rata-rata (Rp 4,72 jt/bln menurut aplikasi). |
| Saldo akun | Cash **−Rp 5,18 jt**, BRI −Rp 0,12 jt, akun "p" −Rp 0,08 jt. Saldo negatif berarti saldo awal atau pemasukan tak tercatat. |
| Aset tercatat (SELF) | Aset fisik Rp 324,3 jt + investasi Rp 15,2 jt; **tanah ≈ 93%** (Rp 314,3 jt dari Rp 339,5 jt). Kas pribadi minus Rp 5,3 jt. |
| Utang aktif (menurut aplikasi) | 5 utang ≈ **Rp 1,31 jt**; cicilan rutin ≈ Rp 170 rb/bln (DSR ≈ 3,9%). Rp 33 jt di data mentah sebagian besar catatan dana titipan tertaut aset milik pihak lain, bukan utang pribadi. (Versi awal saya salah menyebutnya risiko Rp 33 jt.) |
| Proteksi | `D.profile.polis` kosong. BPJS hanya ada sebagai tagihan Rp 72,5 rb/bln. Tanggungan = 2. |
| Tujuan jangka panjang | `eduFunds` = 0, `pensiun.aktif` = false, `tanggalLahir` = null, target tabungan hanya 1 (dana darurat). |
| Profil risiko investasi | `assetAllocation.risk = "agresif"`, tidak selaras dengan kas tipis dan defisit rutin. |
| Kekayaan bersih | Rumus SSOT (Dashboard) **Rp 333,29 jt**; rumus lama di chat Rp 317,73 jt (kurang Rp 15,56 jt). Tren snapshot: 5 Jul = 0 → 2 Ags = 28,3 jt → 1 Sep = **330,5 jt**. Lompatan karena data aset baru dicatat, bukan karena kekayaan naik. |

---

## 3. Peta domain → apakah sudah menjadi data pendukung penasihat?

Legenda: ✔ masuk · ◐ sebagian/ringkas · ✘ tidak masuk

| Domain | `AIContext.snapshot` | Chat AI | Risiko / skor | Ringkasan lintas-domain |
|---|---|---|---|---|
| Arus kas & saldo akun | ✔ | ✔ | ✔ | ✔ |
| Tagihan & cicilan | ✔ (30 hari) | ✔ | ✔ | ✔ |
| Utang / piutang | ✘ | ◐ (daftar, tanpa analisis) | ✔ (DSR) | ✔ |
| Dana darurat / target | ✘ | ◐ (**teks hardcode**) | ✔ | ✘ |
| Anggaran | ✘ | ◐ | ✔ | ✔ |
| Aset & investasi | ◐ (jumlah, nilai, tren) | ◐ (daftar) | ✘ (tidak ada konsentrasi/likuiditas) | ✘ |
| Dana titipan | ✘ | ◐ (nama pemilik) | ✘ | ◐ (cek rekonsiliasi) |
| **Polis & proteksi** | ✘ | ✘ | ◐ (kartu proteksi) | ✘ |
| Pensiun / FI | ✘ | ◐ | ✘ | ✘ |
| Dana pendidikan | ✘ | ◐ | ✘ (hanya aturan insight) | ✘ |
| Zakat / pajak | ✘ | ✔ | ✘ | ✘ |
| Renovasi / proyek klien | ✘ | ◐ | ✘ | ✘ |
| Sewa kios / properti | ✘ | ◐ | ✘ | ✘ |
| Kendaraan | ✔ (biaya/km) | ✔ | ✘ (bukan sebagai aset susut) | ✔ |
| Shop / bisnis | ✔ (margin, stok) | ✔ | ✘ | ✘ |
| Hidup seimbang / refleksi | ✘ | ◐ (hanya di widget) | ✘ | ✘ |
| Profil (usia, tanggungan, pekerjaan) | ✘ | ◐ | ✘ | ✘ |

`AIContext.snapshot()` (`modules/ai/ai-core.js`) hanya memuat **4 domain**: finance, asset, vehicle, shop. `UnifiedSummaryAPI.summary()` hanya **finance + vehicle** (`modules/cross/unified-summary-api.js`).

---

## 4. Temuan terperinci

### F1 — P0 · Fakta usang di-hardcode di prompt chat
`ai-chat.js` (blok `systemPrompt`, sekitar baris 422–470) memuat teks tetap:
- "Dana darurat: Rp 10jt (BKK) ✅ | RDPU Bibit: Rp 11jt (aset tetap, belum tercatat di modul Buku Aset)"
- "Kios Borobudur ±34m² milik sendiri (rencana dikontrakkan)"
- "pria Indonesia kerja di toko mebel Borobudur, LDR dengan keluarga di Pekalongan"

Bertentangan dengan data: target Dana Darurat Rp 35,06 jt dengan tersimpan Rp 11 jt, dan `sewaKios.units` kosong. **Dampak:** penasihat bisa memberi rasa aman palsu, dan menjadi salah total bila profil berubah. Semua fakta ini harus berasal dari data, bukan teks tetap.

### F2 — P0 · Proteksi tidak terhubung ke penasihat
Fitur polis (S3114, `polis-proteksi.js`, jenis: bpjs / kesehatan / jiwa / kendaraan / lainnya) sudah tampil di kartu risiko dan `cash-projection.js`, tetapi `ai-chat.js` memiliki **0 referensi** ke polis, dan `AIContext` tidak memuatnya. Pesan "belum ada polis jiwa" tidak pernah bisa dibahas AI. Data polis juga belum diisi pengguna, jadi saat ini mesin hanya menebak lewat tagihan.

### F3 — P0 · Chat & laporan AI memakai rumus kekayaan bersih sendiri
**Koreksi atas versi awal audit:** saya sempat menulis ada ≥3 rumus berbeda. Setelah diverifikasi, Dashboard (`renderBersih`), `AssetPortfolioAPI.netWorthSnapshot` dan `netWorthForecast` **sudah satu sumber**: `Kekayaan.currentNetWorth()` (saldo pribadi + aset + holding investasi SELF + inventori + piutang − utang). Yang menyimpang hanya `ai-chat.js` (2 tempat: chat dan widget laporan), yang memakai saldo semua akun + aset − utang tanpa holding investasi, inventori, dan piutang, serta tanpa lingkup pemilik SELF.

**Dampak:** jawaban AI tentang "kekayaan saya" bisa berbeda dari angka di Dashboard. **Terverifikasi di runtime (S3127):** kekayaan bersih SSOT Rp 333,29 jt vs rumus lama chat Rp 317,73 jt. Kekhawatiran "Majoris dihitung dobel" **tidak terbukti**: aset Majoris sudah bertanda `_migratedToInvestmentId` sehingga dikecualikan dari total aset, dan akun "Saldo tagihan" tidak masuk saldo pribadi.

### F4 — P1 · Risiko hanya berupa jumlah peringatan
`financial-risk-dashboard-api.js` hanya menyaring peringatan dari 3 sumber (DSR, skor kesehatan, insight) plus dana darurat, lalu mengklasifikasi **jumlahnya**. Akibatnya:
- Cicilan kecil tetapi kewajiban titipan Rp 33 jt tanpa jadwal tidak tertangkap.
- Konsentrasi tanah 94% tidak pernah dianggap risiko.
- Defisit 6 bulan beruntun dan penghasilan harian yang naik-turun tidak dibobot.
- Profil "agresif" tidak diuji terhadap kapasitas menanggung risiko.

### F5 — P1 · Kualitas data mengikis keyakinan nasihat
Saldo akun negatif, snapshot yang melompat 10× (`getNetWorthTrend` sudah membuang snapshot ≤ 0 dan menandai `basisCampur`, tetapi lompatan akibat data aset baru dicatat belum dibedakan dari kenaikan riil), dan `tanggalLahir` kosong membuat angka dasar nasihat meragukan. Aplikasi belum punya **ukuran kelengkapan data** yang membuat penasihat berkata jujur: "saya kurang yakin karena X belum diisi".

### F6 — P1 · Belum ramah awam secara sistemik
- Tidak ada glosarium (pencarian "glosarium/istilah" tidak menemukan fitur).
- Pesan risiko memakai istilah teknis ("kontribusi 12% dari bobot maksimal", DSR, SWR, haul, nisab, PTKP).
- Chat memakai gaya santai (baik), tetapi tanpa kerangka jawaban tetap dan **tanpa batas tanggung jawab**. Disclaimer hanya ada di satu tempat (`aset-misc.js:87`, ilustrasi alokasi).

### F7 — P2 · Tujuan jangka panjang kosong, penasihat tidak mendorong
Pensiun nonaktif karena `tanggalLahir` kosong, dana pendidikan 0 padahal ada tanggungan dan 84 transaksi kategori "Anak". Aplikasi tidak mengubah kekosongan ini menjadi langkah "isi ini dulu".

### F8 — P2 · Pendapatan proyek tercampur dengan penghasilan rutin
Proyek wallpanel klien (RAB Rp 7 jt) dan dana klien dapat membuat bulan tertentu tampak surplus besar (Nov). Perlu diuji apakah proyeksi kas dan rata-rata pemasukan memisahkan penghasilan rutin dari pendapatan proyek.

### F9 — P2 · Dua pembangun prompt yang menduplikasi logika
`_sendChatInner` dan `AIWidget.buildSystemPrompt` menyusun konteks masing-masing, dengan rumus inline (rata-rata km/L, PPh 21, kekayaan bersih) yang sudah ada sebagai SSOT di modul lain. Risiko drift seperti F3.

---

## 5. Rancangan sasaran: satu "otak" penasihat

### 5.1 Lapisan data tunggal `AdvisorFacts` (read-only)
Satu pembaca yang mengumpulkan **8 pilar**, dan setiap fakta membawa `{nilai, sumber, tanggal, keyakinan: lengkap|sebagian|kosong}`:

1. Arus kas (rutin vs proyek)
2. Cadangan (dana darurat dalam *bulan pengeluaran*)
3. Utang & kewajiban (termasuk titipan, dengan jadwal bila ada)
4. Aset (likuiditas, konsentrasi per jenis, penyusutan kendaraan)
5. Proteksi (polis, BPJS, jarak ke tanggungan)
6. Tujuan (pendidikan, pensiun, FI)
7. Usaha & properti (shop, sewa kios, renovasi/klien)
8. Kewajiban agama & pajak (zakat, PBB, kendaraan)

`AIContext`, chat, widget, dan dashboard semuanya membaca dari sini. Rumus kekayaan bersih menjadi **satu**.

### 5.2 Register risiko berbobot (menggantikan hitung jumlah peringatan)
Setiap risiko: kemungkinan × dampak → Rendah / Sedang / Tinggi, plus kalimat awam. Gambaran untuk data Anda saat ini (indikatif):

| Risiko | Penilaian awal | Alasan singkat |
|---|---|---|
| Arus kas | **Sedang** | Kurang ≈ Rp 0,31 jt/bln (±7%) |
| Dana darurat | **Tinggi** | ±2,3 bln vs patokan 6 bln (2 tanggungan), 31% dari target |
| Konsentrasi aset | **Tinggi** | ≈93% tanah, sulit dicairkan cepat |
| Proteksi | **Tidak diketahui → anggap Tinggi** | Polis belum tercatat |
| Kestabilan penghasilan | **Tinggi** | Naik-turun ±61% dalam 6 bulan |
| Utang cicilan | **Rendah** | Cicilan riil ≈ Rp 170 rb/bln |
| Utang tanpa jadwal | **Rendah** | 3 utang Rp 777 rb vs dana bisa dipakai Rp 15,2 jt |
| Kualitas data | **Tinggi** | 4 dari 5 isian pokok belum beres |
| Profil investasi vs kemampuan | **Tinggi** | Profil "agresif", kas/cadangan lemah |

### 5.3 Format penjelasan awam (kartu 5 baris)
1. **Artinya apa** — satu kalimat tanpa istilah
2. **Angka Anda** — satu angka + pembandingnya
3. **Kenapa penting** — satu kalimat
4. **Langkah kecil** — 1–2 hal yang bisa dilakukan minggu ini
5. **Batasnya** — "ini perkiraan dari data yang tercatat; untuk keputusan besar konsultasikan ke perencana keuangan berlisensi"

Plus glosarium ketuk-untuk-lihat untuk: DSR, dana darurat, likuiditas, konsentrasi, nisab, haul, SWR/FI, PTKP, NAV/unit reksa dana.

### 5.4 Meter kelengkapan data
"Data Anda 62% lengkap" dengan daftar isian yang paling meningkatkan mutu nasihat (tanggal lahir, polis, tujuan pendidikan, saldo awal akun). Penasihat wajib menyebut tingkat keyakinan.

---

## 6. Peta jalan sesi (pola 1 sesi = 1 target)

| Sesi | Target | Prioritas | Sentuhan utama |
|---|---|---|---|
| A1 ✅ S3126 | Hapus fakta hardcode di prompt; ganti sumber dari data | P0 | `ai-chat.js` |
| A2 ✅ S3126 | Polis, proteksi, dan dana darurat ke chat, laporan AI, dan `AIContext` | P0 | `ai-chat.js`, `ai-core.js`, `cash-projection.js` |
| A3 ✅ S3126–S3127 | Chat & laporan AI memakai `Kekayaan.currentNetWorth()`; rekonsiliasi Majoris/titipan diverifikasi di runtime (tidak dobel) | P0 | `ai-chat.js` |
| A4 ◐ S3127 | Meter kelengkapan data (risiko "kelengkapan data" + persen) sudah. `AdvisorFacts` sebagai lapisan baru **ditunda**: kontrak `AIContext` (A10) dan `riskRegister` sudah menyatukan sumber tanpa file baru | P1 | `financial-risk-dashboard-api.js` |
| A5 ✅ S3127 | Register risiko berbobot (9 risiko) + kartu "Peta Risiko" | P1 | `financial-risk-dashboard-api.js` + presenter |
| A6 ✅ S3126–S3127 | Kerangka jawaban awam + disclaimer di chat/laporan AI, dan kartu penjelasan 5 baris di UI (modal Peta Risiko) | P1 | `ai-chat.js`, presenter |
| A7 ✅ S3127 | Glosarium (10 istilah) di modal Peta Risiko | P1 | presenter |
| A8 ✔ tidak perlu | Proyeksi kas sudah berbasis saldo pribadi dan memisahkan dana klien (`danaKlienTertahan`); terbukti dari data: pemasukan rata-rata Rp 4,41 jt, bukan lonjakan Rp 10,6 jt | P2 | — |
| A9 ✅ S3127 | Risiko "kelengkapan data" menyebut tanggal lahir, polis, dana pendidikan, target dana darurat, saldo minus | P2 | `financial-risk-dashboard-api.js` |
| A10 ✅ S3127 | Tes kontrak: kunci domain `AIContext.snapshot()` dan penjelasan awam per risiko tidak boleh hilang | P2 | `tests/` |

Urutan A1 → A2 → A3 disarankan lebih dulu karena paling berpotensi memberi nasihat keliru.

---

## 7. Batasan audit (yang belum saya buktikan)

- Versi awal audit ini tidak menjalankan aplikasi; S3126–S3127 menjalankan `npm test` penuh dan bundle di VM dengan backup asli (angka di §2 sudah dikoreksi).
- Saya membaca inti jalur penasihat (≈15 file: `ai-core`, `ai-chat`, `unified-summary`, `life-dashboard-summary`, `priority-engine`, `financial-risk-dashboard`, `debt-optimizer`, `polis-proteksi`, dll.), bukan seluruh ±6.600 file.
- Belum diuji: tampilan modal Peta Risiko di perangkat nyata (hanya diuji logika dan markup).
- Penilaian risiko di §5.2 bersifat indikatif untuk memandu prioritas, bukan nasihat keuangan.
