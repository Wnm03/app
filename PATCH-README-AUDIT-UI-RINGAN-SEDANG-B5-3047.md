# PATCH AUDIT-UI-BROWSER 2026-12-01 — tahap ringan (build 3034 -> 3047 (kumulatif: ringan + sedang + B5 + V7/V8/#9))
Timpa ke app-main (path sama). Isi hanya file yang berubah; upload SEMUA file ini (bukan cuma HTML).

Dikerjakan: B1 (null skor armada), B2 (keyboard kasir/tile), B4 (toast aria-live), P1.1/V2 (angka tile), P1.2 (3 kontras yang pasti),
P2.3 (area sentuh), P3.6 (teks terpotong + placeholder). Detail di CHANGELOG.md.

Sengaja ditunda (berat / perlu keputusan): V1 font self-host, #7 paginasi Servis/Etalase, Q3 performa Insight, B4 heading/landmark,
B5 validasi per-field, V3-V6/V9 desain ulang, kontras cn-tab/card-setting-btn/kmL-badge (perlu cek visual per tema).
Dinilai bukan bug: #5 dialog sistem (aria-labelledby sudah ada), B3 (fokus-kembali sudah ada di _focusTrapDeactivate; audit memicu lewat openModal() tanpa elemen pemicu).

Tahap sedang (ditambahkan): landmark main, heading halaman, aria-label otomatis untuk kontrol tanpa nama (item B4 + poin 4),
kontras badge light, chip layar sempit. Belum: B5 validasi per-field, #9 lebar kontrol Laporan desktop, V1 font, V3-V6/V9, performa Insight.
Paginasi Servis ternyata sudah ada (50/halaman).

B5 (validasi per-field): toast validasi -> aria-invalid + fokus field berlabel cocok; gaya merah di modern-ui-layer.css. Sisa: #9 Laporan desktop, V1 font, V3-V6/V9, performa Insight.

Tambahan: V7 (status kosong), V8 (Decision->Keputusan, Business Health Score->Skor Kesehatan Bisnis), #9 (max-width filter Laporan desktop).
Sisa: V1 font (butuh berkas woff2), V3-V6/V9, performa Insight (Q3), V10.

Q3: render tab Insight dipecah per presenter (yield) di dashboard-hub.js. Widget/DOM 15k node belum.

Q3b: kartu tab Widget dipecah per macrotask (hanya jalur hubLive:false) di modules-render-b.js. Sisa Q3: render malas halaman tersembunyi (15k node), CLS Kelola — butuh profiling di perangkat nyata.

V5 ringan: tombol Transfer tidak yatim (<=600px), tombol sekunder Kelola lebih ringan. Sisa: V1 (font), V3, V4, V5 sisanya, V6, V9, Q3 sisa.

V3 sebagian: kartu insight kosong disembunyikan (feature-insights.js).

V3 contoh Pajak: penafian jadi details, label ganda disembunyikan (#page-pajak).

V3 perluasan: label ganda Shop/Mobil/Uang/Aset disembunyikan (CSS).

V3 Shop: tile statistik & modal stok hanya tampil di tab relevan (CSS).
