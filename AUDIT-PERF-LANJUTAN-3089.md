# AUDIT PERFORMA LANJUTAN — baseline ?v=3082

Status: **FASE 2 berjalan, kumulatif sampai v3088 (T1, T2A, T5A, P1, P3, perkakas S3088, T4-A selesai; lihat bagian 18 untuk ringkasan terkini). Langkah yang tersisa menunggu pengukuran HP.**
Metode: analisis statis + skrip Node. **Tidak ada pengukuran runtime di browser** — semua angka waktu = *estimasi* (V8 desktop; HP kira-kira 4–8× lebih lambat). Skrip ukur untuk HP ada di bagian 6.

## 1. Baseline terkonfirmasi

| Item | Nilai |
|---|---|
| Versi / cache | `?v=3082` (17 referensi di index.html), `CACHE_NAME = kw-cache-v3082` |
| Bundle A / B | 1.250.346 B / 2.867.790 B |
| gzip (level 6) | A 313.089 B + B 729.055 B = **1.042.144 B** |
| gzip CSS | styles 31,5 KB, modern 29,1 KB, tokens 6,3 KB, pwa 3,2 KB; index.html 79 KB |
| audit-lazy-boundaries | 99/99 PASS |
| verify-window-expose | OK (88 modul data-action) |
| performance-budget | GAGAL: index.html 342.166 > 320.000; app_production.html 342.359 > 320.000; modern-ui-layer.css 120.493 > 35.000; tokens.css 19.644 > 4.000. **Nyaris penuh:** styles.css 179.965/180.000, pwa-ui-layer.css 14.977/15.000 |

Catatan: ada `scripts/build.js` (54 file GROUP_A + 367 GROUP_B, sumber 7,53 MB) **dan** `build.js` di root. **Terverifikasi (Fase 2): kanonis = `scripts/build.js`** (dipakai `npm run build` dan menghasilkan bundle + bump ?v=/CACHE_NAME). `build.js` root legacy; `data-health-check.js` tetap perlu dicek terpisah sebelum Langkah 2.

## 2. Koreksi atas T1–T6 (bukti)

### T1 — backdrop-filter: nilai efektif di HP adalah blur(14px), bukan 24/20px
- styles.css:59 (.header) & :69 (.nav): `blur(24px) saturate(140%)`; styles.css:417 `.overlay` blur(3px).
- styles.css:1288-1297: `@media (hover:none) and (pointer:coarse){ .header,.nav{backdrop-filter:none} }` → **specificity (0,1,0)**.
- modern-ui-layer.css:11-14: `#mainHeader.header, nav.nav#mainNav { backdrop-filter: saturate(160%) blur(14px) }` → **(1,1,0)/(1,1,1), menang**. Guard layar sentuh jadi tidak berlaku.
- modern-ui-layer.css:1468 `body[data-theme] .nav{blur(20px)}` (0,2,1) juga kalah dari rule ID di atas.
- Hanya tema graphite yang mematikan blur (modern-ui-layer.css:258-261, 427). Tema default `<body data-theme="dark">` (index.html:201) → blur aktif.
- Catatan: kesimpulan dari pembacaan specificity; verifikasi di DevTools (Computed → backdrop-filter pada #mainHeader/#mainNav).

### T3 — ukuran DOM sebenarnya ±2× angka awal
- index.html statis: 3.516 elemen / 1.086 id (regex).
- `MODAL_HTML` (modules/shared/modals.js, 316 KB file): **103 modal, 3.424 elemen, 1.299 id, 286 KB** — ditulis `document.write` lewat modal-write.js (index.html:1678, `data-modal-range="0-102"`).
- Total runtime ≈ **6.900 elemen / ≈2.400 id** (estimasi regex).
- **Risiko lazy-modal:** 21 id modal dirujuk `pwa-ux-performance.js` saat boot (txModal, quickScanModal, productModal, orderModal, billModal, renovProjectModal, renovDetailModal, linkTxModal, billFallbackScanModal, vehicleModal, vehTaxModal, sparepartModal, stockModal, servisModal, importShopExcelModal, shopCsvImportModal, shopPdfImportModal, shopScanModal, billMultiScanModal, hondaPdfImportModal, purchaseOrderBatchModal). Observer/patch itu harus dipindah ke "saat modal dibuat".
- modal-write.js bergantung pada MODAL_HTML dari bundle A; bundle-load-guard A harus tetap sebelum modal-write.

### T5 — MutationObserver: 29 `new MutationObserver` di sumber (bukan 4)
Permanen & subtree:
| File:baris | Target | Catatan |
|---|---|---|
| list-clamp.js:81-95 | document.body, childList+subtree | tiap mutasi non-"more" → schedule() |
| a11y-action-controls.js:~118-152 | document.body, childList+subtree | sudah scoped (S2041.3), tapi jalan tiap render ulang |
| pwa-ux-performance.js:749 | #scrollRoot, childList+subtree | tiap mutasi → rAF → `document.querySelectorAll(SEL)` + hitung scrollWidth/clientWidth (potensi layout thrash) |
| dashboard-insight-dedup.js:250 | root, subtree | |
| segmented-control.js:74 | root, attributes+subtree | per root |
Sementara: part-crud-s2041.js:429 (body, disconnect otomatis 120 dtk — tetap aktif saat startup), select-search.js:199 (hanya saat dropdown terbuka), pwa-ux-performance.js:335 (body, disconnect setelah modal ada). ±15 observer lain di pwa-ux-performance.js bertarget elemen spesifik (murah, kecuali :512 renovList & :560 vehicleSelect yang subtree).
**Pajak per render:** setiap `innerHTML=` di halaman aktif memicu a11y sweep + list-clamp + swipe-hint.

### T6 — save() sinkron
- features-helpers-global-security.js:727-732: `TitipanSync.reconcileAccounts({accountIds})` + `syncLinkedAssetNilaiFromAkun({accountIds})` dijalankan sebelum debounce, bila `financeMutation!==false`.
- titipan-sync.js:145: bila `accountIds` kosong → loop **semua akun**, `recalcAccBalance` tiap akun (cache baru saja di-invalidate di baris ~720 sehingga pass pertama membangun ulang), lalu `BillDebtPiutangCanonicalWriter.replace('debts', keptDebts)` **tiap save**.
- 736 titik `save(` di modules/; hanya sebagian memberi `accountIds`.

### T2 — kandidat lazy-load (sumber → estimasi minified; rasio 0,547)
| Modul | Sumber | ±min | Ref eksternal | Guard typeof | Risiko |
|---|---|---|---|---|---|
| ai-chat.js | 87 KB | 47 KB | 39 di 12 file | 5 | sedang |
| backup-restore.js | 105 KB | 57 KB | 72 di 23 file | **0** | **tinggi** |
| scan-ocr.js + scan-ocr-b.js | 101 KB | 56 KB | 45 di 7 file | 2 | sedang (sudah ada ensureTesseract) |
| service-master-data.generated.js | 75 KB | 41 KB | 0 (menurut nama global; verifikasi akses via window/data) | 0 | rendah |
| sparepart-servis-ui.js | 70 KB | 38 KB | 70 di 25 file | **0** | tinggi |
| servis-checklist.js | 60 KB | 33 KB | 250 di 10 file | 88 | sedang |
| business-flow-presenter.js | 85 KB | 47 KB | 114 di 22 file | 18 | sedang |
| business-flow-presenter-inventory.js | 81 KB | 45 KB | 1 di 1 file | 0 | **rendah** |
Total yang diuji ≈ 390 KB min ≈ **99 KB gzip (~9,5%)**.
- Pemuatan bundle: `bundle-load-guard.js` memakai `document.write` → bundle tidak terlihat preload scanner; **tidak ada `<link rel=preload>`**.
- `data-health-check.js` (85 KB) tidak ada di GROUP scripts/build.js, tetapi muncul di app-bundle-b.min.js dan root build.js. Ada `feature-lazy-loader.js` yang merujuknya → verifikasi sebelum menyentuh.
- self-test/smoke: self-test*.js sudah lazy (boot-early.js:119-130). **smoke-test.js (16,7 KB) dimuat di produksi (index.html:196) dan diprecache.**
- Loader lazy yang ada: boot-early.js:88-130 (`_loadScriptOnce`, ensureRenov/SewaKios/BusinessIntelligence/SelfTest).

### T4 — CSS
| File | KB | !important | transition:all | backdrop | box-shadow | selector `body[data-theme]` | :has |
|---|---|---|---|---|---|---|---|
| styles.css | 175,7 | 108 | 11 | 7 | 57 | 0 | 0 |
| modern-ui-layer.css | 117,4 | 122 | 0 | 7 | 33 | 177 | 10 |
| pwa-ui-layer.css | 14,6 | 3 | 0 | 0 | 14 | 155 | 0 |
| tokens.css | 19,1 | 0 | 0 | 0 | 3 | 68 | 10 |
- 5 stylesheet render-blocking (index.html:183-187; tokens.css dimuat **terakhir**).
- Peta duplikasi (parser regex, konservatif): 119 selector ada di >1 file (styles↔modern 108); **42 rule tertimpa penuh ≈ 2,4 KB**; kandidat kelas tak terpakai ≈ 9,5 KB dari 288 KB (82 rule di styles.css).
- **Kesimpulan:** menghapus duplikat saja *tidak* menutup selisih budget (modern +85 KB, tokens +15 KB). Perlu keputusan: naikkan budget secara sadar, atau pecah/gabung + minify CSS saat build (CSS tidak diminify; gzip total CSS hanya ±70 KB sehingga untung terbesar ada di parse/style-recalc, bukan transfer).
- `transition:all`: styles.css:71 (.nav-item), 268 (.btn), 459, 486, 490, 505, 563, 572, 631, 679, 683.

## 3. Temuan Fase 1 (butir a–h)

### (a) DashboardHub.render()
- `render()` (dashboard-hub.js:654-700): LifeOSHome.render() **tanpa syarat tab** (:667-670), Hero, TickerModern, Overview.renderAttention, applyDashDisplayPrefs. Konten per tab lewat `renderSection` (ringkasan: 1 presenter; fitur: grid+favorit; widget: renderDashboard; insight: 4 presenter berantai per macrotask dengan token pembatal).
- Live-wiring renderDashboard (modules-render-b.js:~220-260): peta `_hubRenderSection` berisi 18 presenter: 8 "never", 6 hanya tab insight, 4 selalu/ringkasan/fitur. Jalur ini sudah ramping dan di-defer lewat runDeferredOrNow.
- **P3:** LifeOS render tiap kunjungan Hub walau tab bukan insight → pindahkan ke renderSection('insight').

### (b) innerHTML penuh
- 987 assignment `.innerHTML=`; terbanyak: modules-render-b.js 41, servis.js 34, aset.js 32, cobek-order.js 30, ai-chat.js 29, modules-render.js 27.
- Jalur panas = renderPageContent (modules-render.js:56-~150) via refreshCurrentPage (37 pemanggil) setelah save. Kandidat:
  - **P4a** tab keuangan "kelola": `populateKeuFilters(); loadKeuFilterPrefsIntoDOM(); renderKeuangan()` tiap refresh → populate hanya saat data kategori/akun berubah.
  - **P4b** tab "laporan": `renderLaporan(); renderKeuangan()` keduanya; renderKeuangan tidak terlihat di tab itu.
  - **P4c** `renderAccGrid` (modules-render.js:~140-200): `TitipanReconcile.checkAccounts()` penuh tiap render + `findLinkedHoldingForAccount`, `resolveAccOwnershipBadgeState`, `recalcAccBalance` per akun → memo per versi-save.
- Belum dipetakan: kontribusi waktu tiap renderer (butuh profiling).

### (c) O(n²) atas D.transactions
Pendeteksi nested loop (D.transactions literal) menghasilkan 25 titik; ±8 nested sungguhan:
- dana-titipan-portfolio-render.js:383,405 & dana-titipan-aggregation-api.js:513,540 — scan transaksi **per owner per akun** + `resolveTxOwnerAssignment` per transaksi.
- budget.js:120-135 (`getEffectiveLimit` per budget rollover, ×2 dengan getUsed di :151) — sudah pakai `_buildTxMatcher` + early-continue.
- sparepart-servis-ui.js:632 (`.some` per baris riwayat, maks 5), linktx.js:141,207 (`reduce`×`find`), titipan-reconcile.js:860,868, worthit.js:562, feature-insights.js:350 (`.some` dalam loop kendaraan×pajak).
- tagihan-kalender.js:250, modules-calc.js:382, vehicle-catalog-tx-link.js: tidak nested sungguhan / sudah satu-pass (modules-calc S2337).
- Cache tanggal: `getCachedTxDateMs` (features-helpers-global-security.js:585).
**Microbench (V8 desktop, bukan HP):**
| N transaksi | JSON clone | structuredClone | scan per-owner 24× | versi ter-indeks | `.some`×5 | 12 scan anggaran |
|---|---|---|---|---|---|---|
| 2.000 | 3,1 ms | 2,8 ms | 0,9 ms | 0,8 ms | 0,2 ms | 0,6 ms |
| 5.000 | 9,6 ms | 6,9 ms | 2,3 ms | 0,7 ms | 0,4 ms | 0,9 ms |
| 10.000 | 16,5 ms | 15,8 ms | 7,2 ms | 1,0 ms | 1,0 ms | 2,5 ms |
Kesimpulan: **prioritas rendah** kecuali fungsi per-item mahal (resolveTxOwnerAssignment belum diukur).

### (d) CSS — lihat T4. Tambahan: animasi `@keyframes` 7 (styles) +1 (modern) +4 (tokens); `will-change` hanya 1; belum diaudit apakah ada animasi yang memicu layout.

### (e) Service worker (sw.js, 4.911 B)
- **P1a** Semua aset statis same-origin (termasuk bundle 4,1 MB) = network-first `fetch(request,{cache:'no-cache'})` tiap request (sw.js:~105-125) lalu `cache.put`. Tiap peluncuran online = revalidasi 4,1 MB; bila host tak mengirim ETag/Last-Modified → **unduh penuh tiap buka** + tulis ulang Cache Storage. Perlu dicek header host.
- **P1b** `PRECACHE_URLS` tanpa `?v=` sedangkan halaman meminta `?v=3082` → entri ganda di cache (≈ +4,1 MB) sampai CACHE_NAME dibuang.
- **P1c** Tanpa nama berhash, rilis kecil apa pun = unduh ulang ±1,04 MB gzip JS + ±0,12 MB CSS/HTML. install: `skipWaiting()` + `addAll` (±4,9 MB mentah).
- **P1d** smoke-test.js ikut precache + dimuat produksi.
- **P2** Tanpa `<link rel=preload>` untuk bundle; 3 `preconnect` (jsdelivr, cdnjs, accounts.google.com) saat boot walau Tesseract/GSI/XLSX lazy.

### (f) Memori
- `_perfMark` (features-helpers-global-security.js:594): agregat per nama, aktif hanya bila `__APP_PERF_ENABLED` → terbatas.
- Snapshot jalur user-action: investasi.js:683-685 (deep-copy `D.transactions`+`debts`+`investmentTx` tiap beli/jual), titipan-reconcile.js:856/1106/1174/1223 (hanya aksi "perbaiki"), piutang-utang.js:436 (`_bdpAtomicSnapshot`), load() memakai structuredClone(D) saat startup (:1274). backup-restore.js:735 `prevD` penuh saat restore (jarang).
- 91 `JSON.parse(JSON.stringify` total; sebagian besar test/default.
- **Belum diperiksa:** array log/history tak terbatas, objek besar di `window`.

### (g) Modul vehicle
- 143 file, 1,96 MB sumber, **semua GROUP_B** (eager). 65 pola monkey-patch (`const orig…=X.y; X.y=function`), terutama part-crud-s2041 (9), servis-b (7), service-history-*-sNNNN.
- 15 file memasang handler DOMContentLoaded `install` (service-history-*-s2018…s2037, service-session-recovery-s2050 → `recover()` saat DCL) + part-crud boot (setTimeout + observer body 120 dtk).
- Waktu init aktual belum diukur.

### (h) Listener
- 145 `addEventListener` vs 12 `removeEventListener`; pwa-ux-performance.js 46 listener + 20 observer + 8 handler DOMContentLoaded (baris 68,110,141,198,239,321,732,752); total 16 file memakai DOMContentLoaded.
- `setInterval`: keamanan-pin.js:204 (1 dtk), eie-scheduler.js:13 (6 jam; belum dicek kapan `start()` dipanggil); ride-gps-recorder hanya komentar.
- Listener di dalam fungsi render (mis. part-crud-s2041.js:189,206,227,336,346; service-history-bulk-identity-editor.js:173) menempel ke elemen yang dibuat ulang → aman dari kebocoran selama elemen ikut dibuang; tidak ada kebocoran di `document` yang terbukti, kecuali keydown servis-b.js:87 & fuel-compare.js:215 (cek removal).

## 4. Tabel temuan baru

| ID | Lokasi | Dampak (terukur/estimasi) | Risiko | Estimasi untung |
|---|---|---|---|---|
| P1 | sw.js (no-cache + precache tanpa ?v + tanpa hash) | revalidasi 4,1 MB tiap buka; rilis kecil ±1,2 MB gz (estimasi) | sedang (jalur update/offline) | **tinggi** (data & baterai) |
| P2 | index.html:176-181,195,3726 | bundle terlambat ditemukan; 3 koneksi dini | rendah | sedang–tinggi (FCP) |
| P3 | dashboard-hub.js:667-670 | LifeOS render tiap kunjungan Hub | rendah | rendah–sedang |
| P4 | modules-render.js (kelola/laporan/renderAccGrid) | kerja ganda tiap refreshCurrentPage | sedang | sedang |
| P5 | pajak per-render observer (list-clamp, a11y, swipe-hint #scrollRoot) | tiap innerHTML memicu 3 sapuan | sedang | sedang–tinggi |
| P6 | dana-titipan-*:383/405/513/540; investasi.js:683 | ≤7 ms @10k tx desktop (≈30–60 ms HP, estimasi) | rendah | rendah |
| P7 | CSS: modern-ui-layer/tokens (budget) | 4 file render-blocking, 326 KB mentah | sedang | sedang |
| P8 | modules/vehicle 143 file eager, 15 handler DCL, 65 patch | startup JS eksekusi ±1,96 MB sumber (≈1,0 MB min) | tinggi | **tinggi** |
| P9 | smoke-test.js di produksi | 16,7 KB + precache | rendah | rendah |
| P10 | part-crud boot observer 120 dtk | sapuan a11y tiap mutasi saat startup | rendah | rendah–sedang |

## 5. FASE 2 — rencana langkah (satu patch per langkah)

Aturan tiap langkah: tidak mengubah perilaku/data/SOT; hanya kapan/berapa kali/berapa banyak. Setelah tiap langkah: `node scripts/build.js --require-minify`, naikkan `?v=` dan `CACHE_NAME` (3083, 3084, …) konsisten, perbarui salinan docs/ & tests/ yang relevan, jalankan: `npm test`, `node scripts/audit-lazy-boundaries.js`, `node scripts/performance-budget.js`, `node scripts/verify-window-expose.js`, `npm run audit:sot`, `audit:architecture`, `audit:persistence`, `audit:pwa`. Patch = ZIP kumulatif (file berubah + manifest + catatan), tanpa backups/ dan docs besar.

### Langkah 1 — T1 backdrop-filter (v3083)
- File: modern-ui-layer.css (± styles.css).
- Rencana: tambah di akhir modern-ui-layer.css `@media (hover:none) and (pointer:coarse){ #mainHeader.header, nav.nav#mainNav, body[data-theme] .nav { backdrop-filter:none; -webkit-backdrop-filter:none; background-color: <warna solid dari --header-bg/--surface> } }` agar tampilan tetap terbaca tanpa blur; `.overlay` blur(3px) → none di layar sentuh dengan latar sedikit lebih pekat.
- Tes: tes baru di tests/ yang membaca CSS dan memastikan rule coarse-pointer memiliki specificity ≥ rule blur; performance-budget (CSS +<0,3 KB; styles.css sudah di batas — letakkan di modern-ui-layer).
- Ukur: jumlah deklarasi backdrop-filter efektif di layar sentuh 3 → 0; DevTools Rendering → Paint flashing/Layers, FPS saat scroll.
- Risiko: tampilan header/nav sedikit berbeda (tembus pandang hilang). Rollback: hapus blok media tersebut.

### Langkah 2 — T2 lazy-load JS (v3084), bertahap per modul
Urutan dari risiko terendah: business-flow-presenter-inventory → service-master-data.generated → ai-chat → scan-ocr(+b) → business-flow-presenter → servis-checklist → (terakhir, jika perlu) backup-restore / sparepart-servis-ui.
Tiap modul: keluarkan dari GROUP_A/B di scripts/build.js (dan root build.js bila kanonis), tambah `ensureXxx()` di boot-early.js lewat `_loadScriptOnce`, guard `typeof` + `await ensureXxx()` di semua pemanggil (Tahap 1a), self-registrasi `window.X`, hindari ReferenceError di Object.assign app-bootstrap.js, tambahkan file ke PRECACHE_URLS. Tes: audit-lazy-boundaries harus tetap PASS dan tambah kasus baru; tes tests/ untuk tiap pemanggil. Tambahan murah di langkah ini: `<link rel=preload as=script>` untuk dua bundle dan buang smoke-test.js dari produksi/precache bila tidak dipakai di runtime (verifikasi dulu).
Ukur: byte bundle A/B dan gzip sebelum/sesudah (target ≈ −99 KB gz bila semua kandidat), jumlah `<script>` blocking. Risiko: pemanggil tanpa guard (backup-restore 72 ref/0 guard). Rollback: kembalikan entri GROUP + hapus ensureXxx, rebuild.

### Langkah 3 — T3 MODAL_HTML lazy (v3085)
- File: modal-write.js, modals.js (tetap), pwa-ux-performance.js (21 id modal), openModal di modal-navigasi.js, index.html (hapus tag modal-write 0-102), tests yang menghitung `data-modal-range`/modal-html-index-drift (scripts/lib/modal-html-index-drift.js).
- Rencana: `ensureModal(id)` menulis HTML modal ke DOM saat pertama dibuka (atau saat `getElementById` dibutuhkan lewat helper); pre-materialisasi segelintir modal yang dirujuk saat boot, atau pindahkan patch pwa-ux-performance ke "saat modal dibuat" (hook `onModalCreated`). Pertahankan urutan DOM untuk CSS sibling.
- Ukur: `document.querySelectorAll('*').length` & `[id]` sebelum/sesudah (target dari ≈6.900/2.400 menjadi ≈3.500/1.100 + modal terbuka). Risiko tinggi: kode yang `getElementById('xModal')` di luar openModal. Mitigasi: skrip memeriksa semua rujukan id modal di sumber. Rollback: kembalikan tag modal-write.

### Langkah 4 — T4 CSS (v3086)
- Putuskan kebijakan budget (naikkan terukur atau kurangi). Aksi aman: ganti `transition:all` (11) dengan properti spesifik; minify CSS saat build (opsional, sw/precache tetap); hapus 42 rule tertimpa penuh (±2,4 KB) hanya setelah verifikasi specificity per rule; gabung stylesheet menjadi 1–2 file (kurangi render-blocking) dengan menjaga urutan kaskade (styles → modern → minimal → pwa → tokens).
- Ukur: byte CSS, jumlah `!important`, jumlah request render-blocking (5 → ≤2), Lighthouse "Reduce unused CSS". Risiko: perubahan kaskade/visual → butuh tes visual (e2e/ tools/capture). Rollback: kembalikan file CSS lama.

### Langkah 5 — T5 observer (v3087)
- Gabung list-clamp + a11y-action-controls + swipe-hint (#scrollRoot) ke satu observer terjadwal rAF yang mengumpulkan `target` (scoped), abaikan mutasi dari elemen buatan sendiri; batasi `querySelectorAll(SEL)` ke subtree yang berubah; part-crud boot observer: mulai hanya saat halaman terkait dibuka.
- Tes: tests memeriksa jumlah `new MutationObserver` permanen pada body ≤ 1; tes a11y tetap lulus. Ukur: jumlah observer aktif (`performance` hook / hitung di console), waktu sapuan per render (Performance panel). Risiko: atribut a11y terlambat pada konten baru. Rollback: kembalikan file observer lama.

### Langkah 6 — T6 save() (v3088)
- titipan-sync.js/aset-misc.js/save(): jika `opts.accountIds` kosong, hitung himpunan akun terdampak (dari transaksi yang berubah) atau tunda reconcile penuh ke debounce `_saveImmediate`; jangan panggil `replace('debts')` bila tidak ada perubahan (bandingkan hash/length).
- Tes: tests/titipan-* dan akun/asset sync harus tetap hijau + tes baru "tidak menulis D.debts bila tidak berubah". Ukur: `_perfMark('save:TitipanSync')` (aktifkan `__APP_PERF_ENABLED`). Risiko: SOT Dana Titipan/saldo basi sesaat → harus tetap konsisten sebelum render. Rollback: kembalikan panggilan sinkron.

### Langkah 7 — temuan fase 1 berdampak tinggi
1. **P1 service worker:** stale-while-revalidate / cache-first untuk aset ber-`?v=` (versi sudah di URL), pakai kunci `?v=` di precache, pertahankan network-first hanya untuk navigasi; pastikan jalur update + offline (`npm run audit:pwa`, `test:e2e:sw`). Risiko tertinggi: pengguna terjebak versi lama → pertahankan bump CACHE_NAME + `skipWaiting`.
2. **P8 vehicle lazy:** `ensureVehicle()` saat membuka Car Notes/Servis (sama pola ensureRenov); tunda handler DCL service-history-*; perlu daftar pemanggil lintas domain (tx-bbm, dashboard, kendaraan di Keuangan) — tahap besar, dikerjakan sebagian-sebagian.
3. **P3/P4:** pindah LifeOS ke tab insight; memo `checkAccounts()` per versi-save; guard `renderKeuangan` di tab laporan; populate filter hanya saat data berubah.
4. **P6:** indeks per-owner satu-pass di dana-titipan-*; deep-copy investasi hanya key yang berubah.

## 6. Skrip ukur untuk HP (Chrome Android, remote debugging)

1. DevTools → Performance → CPU 4× slowdown, Network "Fast 4G", reload dengan "Disable cache" off. Catat: FCP, LCP, Long Tasks > 50 ms, Total Blocking Time. Ulangi 3×, ambil median.
2. Lighthouse (Mobile): Performance, "Reduce unused JavaScript/CSS", "Avoid enormous network payloads".
3. Console (tempel setelah load):
```js
(()=>{const q=s=>document.querySelectorAll(s).length;
console.log({elemen:q('*'),idBerisi:q('[id]'),
 modal:q('.overlay'),
 bundleKB:performance.getEntriesByType('resource').filter(r=>/app-bundle/.test(r.name)).map(r=>[r.name.split('/').pop(),Math.round(r.transferSize/1024),r.deliveryType||''])});})()
```
4. Hitung observer & waktu save (jalankan sebelum memakai app):
```js
window.__APP_PERF_ENABLED=true; // lalu lakukan 10 transaksi
setTimeout(()=>console.table(window.__APP_PERF&&window.__APP_PERF.byName),60000);
const _MO=window.MutationObserver;let n=0;window.MutationObserver=class extends _MO{constructor(cb){n++;super(cb)}};window.__moCount=()=>n; // pasang sebelum bundle dimuat (mis. via snippet/override) agar akurat
```
5. Service worker: Application → Service Workers + Network (filter app-bundle): lihat status 304 vs 200 dan *transfer size* saat membuka ulang app online; bandingkan dengan offline.
6. Backdrop-filter: Elements → pilih `#mainHeader` & `#mainNav` → Computed → `backdrop-filter`; Rendering → "Paint flashing" saat scroll.

## 7. Batas & hal belum diaudit
- Tidak ada angka runtime nyata; semua "ms di HP" adalah estimasi.
- Butir (f) belum menyisir array log/history tak terbatas dan objek besar di `window`.
- Butir (g): waktu init vehicle belum diukur; hanya struktur.
- Butir (d): animasi pemicu layout belum dianalisis; `transition:all` terdaftar tetapi belum diuji per elemen.
- Pendeteksi nested loop hanya melihat literal `D.transactions`; alias (`const txs=D.transactions`) tidak terdeteksi.
- Deteksi CSS tak terpakai berbasis kemunculan token kelas; kelas yang dirangkai dinamis bisa menghasilkan positif palsu.
- `scripts/build.js` vs `build.js` root perlu dipastikan sebelum Fase 2.

## 8. Status Fase 2

### Langkah 1 — T1 backdrop-filter → **SELESAI (v3083)**
Patch: `PATCH-PERF-T1-3083.zip` (15 file + manifest SHA-256 + catatan; tanpa backups/ dan docs besar).

**Perubahan (hanya presentasi, 0 perubahan fungsi/data/SOT)** — modern-ui-layer.css, blok baru di akhir file:
`@media (hover:none) and (pointer:coarse)` yang, dengan specificity sama dengan rule blur lama (`#mainHeader.header`, `nav.nav#mainNav`, plus varian `body[data-theme] …`), menetapkan `backdrop-filter:none` + latar hampir solid (`color-mix(var(--surface) 97%)`); `.overlay` tanpa blur 3px (latar 0,62); `.card{will-change:auto}` (sebelumnya `will-change:transform` statis pada semua kartu = satu compositor layer per kartu). Desktop/mouse tidak berubah. Guard lama di styles.css tidak disentuh (styles.css sudah di batas budget 179.965/180.000).

**Tes**
- Baru: `tests/perf-t1-backdrop-coarse-pointer.test.js` — 5 tes lulus (selector ber-ID ada di blok coarse; blok berada setelah semua rule blur ber-ID; tidak ada rule blur ber-ID lain setelahnya; blur desktop utuh; will-change dimatikan).
- `node --test tests/*.test.js`: 10.994 tes, **10.991 lulus, 1 gagal → diperbaiki**, 2 skip. Satu kegagalan = `s256au-file-hashes-sync` (hash `modern-ui-layer.css` basi) → `python3 scripts/refresh-file-hashes.py --write`, lalu 4/4 lulus. (Dijalankan penuh sebelum refresh; setelah refresh hanya file tes itu yang dijalankan ulang.)
- Gate: audit-lazy-boundaries 99/99 PASS; verify-window-expose OK (88 modul); sot-integrity PASS (html=3083, sw=3083); architecture PASS (421 entri); persistence PASS; pwa-recovery PASS (`kw-cache-v3083`).
- performance-budget: **status gagal sama seperti baseline** (index.html/app_production.html > 320.000, modern-ui-layer.css 121.426 > 35.000 (+933 B dari patch ini), tokens.css 19.644 > 4.000). Bundle tidak berubah.

**Ukur sebelum → sesudah**
| Metrik | 3082 | 3083 |
|---|---|---|
| backdrop-filter efektif di layar sentuh (header, nav, overlay saat modal) | 3 (blur 14/14/3 px) | 0 |
| `will-change:transform` statis pada .card di layar sentuh | semua kartu | tidak ada |
| app-bundle-a / b (byte) | 1.250.346 / 2.867.790 | 1.250.346 / 2.867.790 (identik) |
| modern-ui-layer.css | 120.493 B | 121.426 B (+933) |
| ?v= di index.html / CACHE_NAME | 3082 / kw-cache-v3082 | 3083 / kw-cache-v3083 |
Angka FPS/jank **belum terukur** (tanpa browser): ukur di HP dengan DevTools → Performance (scroll 5 dtk di Beranda & Keuangan, CPU 4×) sebelum vs sesudah; Rendering → Paint flashing; Computed `backdrop-filter` pada #mainHeader/#mainNav harus `none`.

**Risiko regresi:** (1) header/nav di HP kehilangan efek kaca (latar 97% opak) — visual sedikit berbeda; (2) tema graphite tidak terpengaruh (sudah tanpa blur); (3) browser lama tanpa `color-mix` → latar rule ini diabaikan dan jatuh ke `--header-bg` (alpha 0,90) — tetap terbaca. (4) rule `.overlay` pada layar sentuh dengan mouse (mis. tablet+mouse) tidak berlaku karena syarat `hover:none`.
**Rollback:** hapus blok "PERF T1" dari modern-ui-layer.css lalu `node scripts/build.js --require-minify` dan `python3 scripts/refresh-file-hashes.py --write`; atau deploy ulang ZIP baseline 3082.

### Langkah 2–7 — belum dikerjakan
Urutan berikut (bagian 5): T2 lazy-load JS (v3084) → T3 MODAL_HTML lazy → T4 CSS → T5 observer → T6 save() → temuan P1/P8/P3/P4/P6. Disarankan Langkah 2 dimulai dari modul risiko terendah (business-flow-presenter-inventory, service-master-data.generated, ai-chat) dan diverifikasi per modul.

## 9. Langkah 2 (T2 lazy-load JS) — temuan pemeriksaan + T2A (v3084)

Status: tiga modul urutan pertama sudah diperiksa pemanggilnya. **Tidak ada patch 3084** karena penilaian risiko di bagian 2 (T2) ternyata keliru untuk ketiganya. Basis pemeriksaan: baseline 3082 + patch T1 3083, analisis statis (tanpa browser).

### 9.1 business-flow-presenter-inventory (dinilai "rendah" → sebenarnya SEDANG–TINGGI)
- Audit menghitung rujukan lewat nama global (`BusinessFlowPresenterInventoryMixin`, 1 file). Itu menyesatkan: isinya adalah 53 metode yang di akhir `business-flow-presenter.js:1595` digabung lewat `Object.assign(BusinessFlowPresenter, …)`. Pemanggil sebenarnya memakai `BusinessFlowPresenter.<metode>`.
- Pemanggil di luar file: ±16 file (cobek-etalase, purchase-compare-ui, shop-sot-governance, modals.js x2, pwa-ux-performance, a11y-pressed-native, tx-transfer, transaksi, action-wrappers, index.html, self-test, e2e).
- **Jalur sinkron saat render:** `BusinessFlowPresenter.render()` memanggil `this._transferCard(this.locationSummary())` (baris 288 dan 354), `this.renderTransferList()` (329) dan `this.renderPurchaseOrderBatchList()` (332) tanpa guard. `cobek-etalase.js` memanggil `renderMovement`, `renderPurchaseOrderBox`, `renderPurchaseOrderHistory`, `renderStockCorrections` secara sinkron.
- Kesimpulan: lazy-load murni (ensure + await di pemanggil) akan mengubah render sinkron menjadi asinkron atau menghasilkan `TypeError` jika file belum termuat. Itu perubahan perilaku, bukan sekadar waktu muat.
- Untung: ±45 KB min ≈ 12 KB gzip (≈1,2% dari 1,04 MB).

### 9.2 service-master-data.generated (dinilai "rendah" → SEDANG)
- "0 ref" benar hanya untuk nama konstanta. Data diekspos sebagai `globalThis.__SERVICE_CHECKLIST_GROUPS__`, `__SERVICE_MASTER_DATA__` (getter lazy), `__SERVICE_MASTER_CHECKSUM__`, `__SERVICE_COMPONENT_ID_ALIASES__`.
- Pembaca: servis.js, servis-checklist.js, sparepart-servis.js, service-taxonomy-sot.js, service-input-catalog.js, service-history-sot-normalizer.js, service-master-database.js, service-reminder-package-sot.js, service-checklist-integrity-sot.js, honda-oem-service-mapping.js (≥10 file). Semuanya membaca saat dipanggil dengan fallback `typeof`/`Array.isArray`, sehingga **tidak crash** bila data belum ada, tetapi **hasilnya diam-diam kosong/berbeda** (daftar komponen kosong, alias ID tidak terpetakan, checksum tidak cocok) kalau dipanggil sebelum data termuat.
- Pembaca di jalur boot (handler DOMContentLoaded service-history-*, service-session-recovery-s2050) belum dipetakan satu per satu.
- Untung: ±41 KB min ≈ 10 KB gzip.

### 9.3 ai-chat (sedang, belum disentuh)
- 39 rujukan di 12 file, hanya 5 guard `typeof`. Belum diperiksa lebih lanjut.

### 9.4 Rekomendasi (butuh keputusan)
1. **Tunda lazy-load murni** untuk 9.1 dan 9.2: untung gzip kecil (±22 KB dari 1.042 KB) dibanding risiko perilaku, dan tanpa browser saya tidak bisa membuktikan tidak ada regresi.
2. **Alternatif lebih aman, untung lebih besar:** kerjakan bagian "tambahan murah" T2 lebih dulu — `<link rel=preload as=script>` untuk dua bundle dan buang `smoke-test.js` (16,7 KB) dari produksi/precache bila tidak dipakai runtime. Perubahan ini tidak menyentuh logika.
3. Bila tetap ingin lazy-load, pola yang aman untuk 9.1: **muat saat idle setelah boot + stub per metode** yang memuat file lalu mendelegasikan, dan `render()` presenter diberi guard. Perlu tes per pemanggil dan verifikasi di HP.
4. Lanjut ke Langkah 3–7 (observer, save(), service worker) yang untung/risikonya lebih jelas.

### 9.5 T2A SELESAI → v3084 (kumulatif T1 + T2A) — hanya bagian "tambahan murah"
- `index.html`: `<link rel=preload as=script>` untuk bundle A (URL identik dgn yang ditulis bundle-load-guard). **Bundle B tidak di-preload**: tes lama `dashboard-slim-performance-regression` melarangnya ("stale bundle-B preload"); alasan historisnya tidak saya ketahui, jadi saya patuhi.
- `smoke-test.js`: di produksi file ini langsung `return` (hanya aktif di mode dev). Tag statis dihapus dan precache dicabut; `boot-early.js` memuatnya hanya bila ?dev=1 / kw_dev=1 / file: / localhost. File smoke-test.js tidak diubah.
- Tes: 6 tes baru (perf-t2-preload-smoketest); 2 tes lama disesuaikan (sw-precache-paths: tidak lagi mewajibkan smoke-test di precache; s1934: membandingkan tag `<script>`/guard, bukan kemunculan string pertama, supaya preload tidak mengacaukan urutan). Satu tes (catch kosong) menangkap kode saya sendiri dan sudah diperbaiki.
- Hasil: suite penuh 11.000 tes, 10.998 lulus, 0 gagal, 2 skip. Gate: lazy-boundaries 99/99, verify-window-expose OK, sot/architecture/persistence/pwa PASS (kw-cache-v3084). performance-budget gagal seperti baseline.
- Ukur: bundle A/B 1.250.346 / 2.867.790 B (identik dgn 3082). Penghematan: 1 request + 16,7 KB mentah (±5 KB gzip) per pengguna produksi, dan 16,7 KB lebih sedikit pada precache SW. Dampak preload A pada FCP **belum terukur** (tanpa browser): bandingkan Network waterfall (bundle A mulai sebelum CSS selesai) di HP.
- Risiko: (1) Mode dev: smoke-test sekarang jalan setelah DOMContentLoaded (dulu `defer`, sebelum DCL) — hanya memengaruhi dev. (2) Jika host menyajikan bundle dengan header berbeda untuk preload vs document.write, browser bisa mengunduh dua kali: cek Console "preloaded but not used" dan Network.

## 10. Langkah 5 (T5 observer) — hasil pemeriksaan + T5A (v3085, kumulatif T1+T2A+T5A)

**Koreksi atas estimasi bagian 2/T5 ("sedang–tinggi") setelah membaca kodenya:**
- `a11y-action-controls.js`: sudah di-scope (hanya induk dari node elemen yang baru ditambah) dan dikoalesi satu `requestAnimationFrame`; mutasi hanya-hapus/teks diabaikan. Tidak ada yang murah untuk dibuang.
- `list-clamp.js`: observer membuang mutasi miliknya sendiri dan `schedule()` sudah dikoalesi satu rAF; `applyAll` hanya 5 `getElementById` + loop anak daftar yang ada. Biayanya kecil; memfilter mutasi per target tidak sepadan dengan risiko melewatkan render ulang induk.
- `part-crud-s2041.js` (observer body 120 dtk): didebounce 80 ms ke `api.refreshAll()`. Tidak diubah — membuatnya "mulai saat halaman dibuka" mengubah kapan pemilih suku cadang didekorasi (perilaku).
- **Satu titik nyata**, `pwa-ux-performance.js` swipe-hint (`installSwipeHints`): tiap mutasi di `#scrollRoot` → rAF → `querySelectorAll(SEL).forEach(upd)`, dan `upd` membaca `scrollWidth/clientWidth/scrollLeft` lalu langsung `classList.toggle` — baca/tulis bergantian per elemen (layout thrash, tiap elemen berikutnya memaksa layout ulang).

**T5A (v3085):** `all()` kini mengumpulkan semua pembacaan layout dulu, baru menulis class. Hasil akhir identik (diuji dgn elemen tiruan terhadap `upd()` lama; `upd` tetap dipakai handler scroll). Tidak ada perubahan fungsi/data/SOT.
- Tes baru: `perf-t5-swipe-hint-batched.test.js` (3 tes). Suite penuh: 11.003 tes, 11.001 lulus, 0 gagal, 2 skip. Gate lazy-boundaries 99/99, verify-window-expose, sot, architecture, persistence, pwa (kw-cache-v3085) PASS.
- Ukuran: bundle A 1.250.618 B (+272 B dari 3082), bundle B tidak berubah (2.867.790 B).
- Ukur sebelum → sesudah: jumlah paksa-layout per sapuan dari N (jumlah scroller) menjadi 1. **Waktu nyata belum terukur** (tanpa browser). Cara ukur di HP: Performance panel, rekam ganti tab/render ulang di Car Notes; cari "Forced reflow" dari `all` (pwa-ux-performance.js) — harus turun ke satu.
- **Dampak realistis kecil** (sekitar 3–6 scroller aktif). Pengurangan observer yang lebih besar (target tes "≤1 observer body") **tidak dilakukan**: butuh merombak 3 file a11y/presentasi dan mengubah waktu atribut aksesibilitas muncul.
- Risiko: sangat rendah. Rollback: kembalikan pwa-ux-performance.js 3084 dan build ulang.

## 11. Langkah 6 (T6 save() sinkron) — DIUKUR, TIDAK ADA PERUBAHAN KODE (tetap v3085)

**Metode:** benchmark Node memuat sumber asli (`bill-debt-piutang-canonical-writer.js`, `akun.js`, `titipan-sync.js`) lewat `tests/helpers/loadSource.js`; skrip: `bench-t6-save.js` (`node bench-t6-save.js <tx> <akun> <utang>`). Skenario: semua akun berpemilik SELF (kasus umum), `invalidateAccBalCache()` lalu `TitipanSync.reconcileAccounts()` — persis urutan di `save()`.

| Skenario (V8 desktop) | 5.000 tx / 20 akun / 200 utang | 10.000 tx / 40 akun / 400 utang |
|---|---|---|
| invalidate + reconcileAccounts (semua akun) | 1,50 ms | 2,87 ms |
| invalidate + reconcileAccounts (1 akun, `accountIds`) | 0,17 ms | 0,43 ms |
| invalidate + recalcAccBalance semua akun (dibayar render sesudah `save()` **apa pun** yang terjadi) | 1,24 ms | 2,61 ms |

**Kesimpulan:**
- ±83–91% biaya `reconcileAccounts` adalah `recalcAccBalance`, yang mengisi cache yang **tetap akan dibutuhkan render berikutnya**. Biaya tambahan nyata ≈ **0,25 ms** (5k tx) – **0,26 ms** (10k tx) per `save()` di desktop; estimasi HP (4–8×) ≈ 1–2 ms. Klaim bagian 2/T6 ("pass pertama membangun ulang") benar secara mekanis tetapi bukan pemborosan: hasilnya dipakai ulang.
- `BillDebtPiutangCanonicalWriter.replace('debts', …)` hanya `D.debts = array baru` (satu `filter` O(utang)); murah. Melewatinya saat tak ada perubahan akan mengubah identitas array `D.debts` yang mungkin dipakai pembanding referensi.
- `recalcAccBalance` **tidak murni**: ia dapat memicu `_opaSyncAll()` (sinkron porsi pemilik/ownerAnchor). Menunda atau melewatinya untuk akun tanpa pemilik non-SELF mengubah *kapan* sinkron itu terjadi → risiko SOT Dana Titipan untuk untung ±0,25 ms.
- Batas benchmark: hanya akun SELF. Akun berpemilik non-SELF menambah `updateById` (pencarian linear di `D.debts`) per pemilik; belum diukur. Waktu nyata di HP belum diukur.

**Keputusan:** T6 **tidak dikerjakan** — biaya terukur kecil, risiko SOT nyata. Bila nanti ada keluhan lambat saat simpan transaksi, ukur dulu di HP dengan `window.__APP_PERF_ENABLED=true` lalu baca `save:TitipanSync` (sudah ada `_perfMark`) sebelum menyentuh kode ini.

**Sisa rencana:** P1 service worker (revalidasi 4,1 MB tiap buka — dampak data/baterai terbesar yang tersisa, tetapi berisiko jalur update/offline), T3 (MODAL_HTML lazy, risiko tinggi), T4 (CSS, butuh keputusan budget), P8 (vehicle lazy, besar).

## 12. P1 — Service worker: aset ber-?v= cache-first (3086)

**Berubah:** `sw.js` — JS/CSS same-origin dengan `?v=` persis sama build aktif (`BUILD_VERSION` dari `CACHE_NAME`) dilayani dari cache bila ada; tidak ada fetch/revalidasi `no-cache` 4,1 MB tiap buka. Cache miss, `?v=` versi lain, tanpa `?v=`, dan aset non-JS/CSS tetap lewat jalur network-first S1930 yang tidak diubah. Navigasi tidak diubah. Tes baru: `tests/perf-p1-sw-versioned-cache-first.test.js` (5 tes). `sw-precache-paths.test.js` dan tes versi ikut hasil build.

**Penilaian audit yang dikoreksi:** rencana awal "kunci precache memakai ?v=" TIDAK dikerjakan. Tes s2897/fresh-install/pwa-recovery mengunci `PRECACHE_URLS` literal tanpa query dan `cache.addAll(PRECACHE_URLS)`. Entri versi ber-`?v=` terisi saat fetch pertama (cache miss → put); precache tanpa query tetap jadi cadangan offline lewat `ignoreSearch`. Entri ganda tetap ada (dibatasi: 1 per aset). Audit "cache:'reload' pada install" juga tidak perlu: URL ber-`?v=` baru tidak ada di HTTP cache.

**Deviasi dari saran:** SWR tidak dipilih. SWR tetap mengunduh 4,1 MB di latar belakang (tidak hemat data) dan hanya memindahkannya dari jalur kritis.

**Tes/gate:** suite 11.008 tes, 11.006 lulus, 0 gagal, 2 dilewati. lazy-boundaries 99/99, window-expose, sot, architecture, persistence, pwa PASS. `test:e2e:sw` B2/B3 boot=true, errors=[]. performance-budget gagal di index.html, app_production.html, modern-ui-layer.css, tokens.css (ukuran, bukan regresi baru; bundle A 78,2% dan B 57,4% dari budget).

**Sebelum → sesudah:** buka ulang pada build yang sama: 1 request revalidasi per aset ber-?v= (±15 aset, termasuk bundle 4,1 MB bila host tanpa ETag) → 0 request jaringan untuk aset itu. Angka waktu nyata BELUM terukur (tidak ada browser di sini).

**Cara ukur di HP:** Chrome remote debugging → Network, centang Disable cache OFF, buka app, tutup, buka lagi. Bandingkan jumlah request dan transfer size 3085 vs 3086.

**Risiko:** jika deploy berikutnya memakai ulang `?v=`/`CACHE_NAME` yang sama dengan isi berbeda, klien tetap melihat aset lama. Dijaga gate versi (`verify-version-integrity`, `audit:sot`) dan build kanonis yang selalu menaikkan versi. **Rollback:** kembalikan `sw.js` ke 3085 (tambah `?v=` bump ke 3087 agar SW baru menggantikan).

## 13. P4 — Kerja ganda di refreshCurrentPage: ditinjau, TIDAK diubah (tetap 3086)

Tidak ada perubahan kode. Dua dari tiga penilaian bagian 4 keliru atau tidak sepadan; dicatat agar tidak diulang.

- **P4b (laporan: `renderLaporan(); renderKeuangan()`) — penilaian keliru.** `renderKeuangan()` menulis `lapNet`/`lapNetBox` dan membuat `lapBasisBox`/`lapBasisNote` (toggle basis Pribadi/Arus fisik) yang dipakai tab laporan; `renderLaporan()` hanya memakai kotak itu sebagai anchor. Membuang panggilan itu menghilangkan elemen UI. Pemanggilan yang sama juga ada di `tx-list-cashflow.js:866`. Tidak dikerjakan.
- **P4c (`TitipanReconcile.checkAccounts()` tiap render akun) — tidak sepadan.** Sudah dihitung sekali per render (bukan per kartu). Benchmark Node (`loadSource`, 30 akun / 60 aset / 300 utang): ±0,14 ms per panggilan. Memo per versi-save butuh invalidasi ke semua jalur yang mengubah `D.accounts/assets/debts` (termasuk mutasi sebelum `save()`), dengan risiko badge basi untuk penghematan di bawah 1 frame. Tidak dikerjakan. Catatan: benchmark memakai `MultiOwnerEngine` tidak dimuat, jadi angka adalah batas bawah; urutan besarnya tetap sub-milidetik.
- **P4a (`populateKeuFilters()` tiap refresh tab kelola) — belum terukur, tidak dikerjakan.** Mengisi ulang `<select>` kategori/sub/proyek/servis/akun lewat `innerHTML` dan mempertahankan nilai terpilih. Mengurangi hanya saat data tidak berubah butuh sinyal "kategori/akun/proyek berubah" yang tidak ada satu pintu (banyak jalur edit). Perlu ukuran di browser (Performance panel, `refreshCurrentPage` setelah save di tab kelola) sebelum layak. Jika Long Task < 16 ms, biarkan.

**Rollback:** tidak ada. **Pertanyaan berikutnya:** P3 (LifeOS hanya di tab insight) atau T4 CSS (butuh keputusan budget).

## 14. P3 — LifeOS hanya dirender di tab Insight (3087)

**Berubah:** `modules/dashboard-hub/dashboard-hub.js`. `render()` Hub tidak lagi memanggil `LifeOSHome.render()`; hanya `LifeOSHome.applyVisibility()` (murah, tetap tiap render agar class `u-dnone` benar). `LifeOSHome.render()` dipindah ke antrean bertoken `renderSection('insight')` sebagai langkah terakhir. Tes baru: `tests/perf-p3-lifeos-insight-only.test.js` (4 tes). Build 3087, hash di-refresh.

**Koreksi penilaian audit:** saran bagian 4 "pindah ke renderSection('insight')" benar secara lokasi (`#lifeOSWrap` terdaftar milik tab insight, dashboard-hub.js:882), tetapi manfaatnya lebih kecil dari yang tersirat. `LifeOSHome.render()` sudah early-exit bila toggle Life OS mati (default, key `lifeOSVisible`). Penghematan hanya untuk pengguna yang mengaktifkan Life OS dan sedang di tab Ringkasan/Fitur/Widget: render async (store + adapter) tidak lagi jalan tiap kunjungan Hub. Pengguna default: tidak ada perubahan. Komentar lama di cabang insight ("LifeOS tidak dihitung ulang saat Insight dibuka") sudah tidak akurat sejak perubahan ini; dibiarkan agar diff minimal.

**Tes/gate:** suite 11.012 tes, 11.010 lulus, 0 gagal, 2 dilewati. lazy-boundaries, window-expose, sot, architecture, persistence, pwa PASS. performance-budget gagal di file baseline yang sama.

**Sebelum → sesudah (pengguna Life OS aktif):** kunjungan Hub di tab non-insight: 1 render LifeOS async → 0. Di tab insight: 1 → 1 (sekarang setelah presenter insight lain, bukan sebelumnya). Angka waktu nyata belum terukur (tidak ada browser/data Life OS di sini).

**Risiko:** (1) setelah mengaktifkan toggle, kartu terisi lewat jalur toggle di Setelan (tidak diubah) atau saat membuka tab Insight; (2) urutan render: LifeOS kini paling akhir di Insight, jadi muncul sedikit lebih lambat di tab itu. **Rollback:** kembalikan `dashboard-hub.js` ke 3086 (blok LifeOS di `render()`), bump versi.

**Cara cek di HP:** Setelan → aktifkan Life OS; buka Hub di Ringkasan lalu Insight; kartu Life OS harus terisi hanya setelah Insight terbuka dan data sama dengan sebelumnya.

## 15. T4 CSS — data untuk keputusan budget (tanpa perubahan kode, tetap 3087)

**Ukuran saat ini (raw / gzip -9):** styles.css 180.0 / 31.2 KB; modern-ui-layer.css 121.4 / 29.3 KB; pwa-ui-layer.css 15.0 / 3.2 KB; tokens.css 19.6 / 6.3 KB; minimal-ui-theme.css 0.2 KB. Total ≈ 70 KB gzip, 5 stylesheet render-blocking di `<head>`.
**Budget `scripts/performance-budget.js`:** styles 180.000 (lulus, mepet), modern-ui-layer 35.000 (aktual 346%), tokens 4.000 (aktual 491%), pwa-ui-layer 15.000 (lulus, mepet), minimal-ui-theme 8.000. Budget modern-ui-layer dan tokens jelas usang: gagal sejak baseline, jadi gate tidak lagi menangkap regresi baru di dua file itu.
**Komposisi:** modern-ui-layer 25,6 KB (21%) adalah komentar; 80 `!important`; blok terbesar 18,9 KB (M3b), 13,4 KB (marker MOCKUP LAYOUT V2 "retained for the cumulative proof gate"), 10,2 KB (fokus keyboard S256AG). tokens.css 5,6 KB komentar dari 19,6 KB.
**Batasan:** banyak tes membaca sumber CSS dengan regex atas komentar/marker, jadi menghapus komentar atau minify sumber akan mematahkan tes (perlu diperiksa satu per satu). Dampak ke pengguna kecil: seluruh CSS ±70 KB gzip vs JS 4,1 MB; menghapus semua komentar menghemat kira-kira 5-8 KB gzip.

**Opsi keputusan:**
- **A (disarankan):** re-baseline budget ke aktual + ±5% (modern-ui-layer 128.000; tokens 21.000; index/app_production 360.000). Gate kembali hijau dan menangkap regresi baru. Tanpa perubahan perilaku, tanpa risiko.
- **B:** tetap budget lama dan pangkas CSS (hapus komentar/aturan mati, kurangi !important). Risiko sedang-tinggi: mematahkan tes berbasis regex dan tampilan; hemat kecil.
- **C:** build artefak CSS minify terpisah untuk produksi (sumber tidak diubah). Perlu perubahan pipeline build dan HTML; manfaat ±10-15 KB raw/komponen, gzip kecil.

## 16. Perkakas ukur dan gate (3088) — saran 1 dan 2

Tidak ada perubahan perilaku pengguna. Dua perkakas baru; satu tes lama diperbarui.

**Gate `audit:version-reuse`** (`scripts/audit-version-reuse.js`, `npm run audit:version-reuse`). Menutup risiko P1: bila versi (`CACHE_NAME`) sama dengan rilis sebelumnya tetapi isi aset runtime (JS/CSS di luar tests/scripts/docs) berubah/ditambah/dihapus, gate GAGAL. Hash dihitung dari disk, bukan dari FILE-HASHES-SHA256.txt. Pakai: `node scripts/audit-version-reuse.js --baseline <dir rilis sebelumnya>` (atau env `KW_BASELINE_DIR`). Tanpa baseline: SKIP (exit 0, tidak mengaku PASS), jadi belum otomatis di rantai rilis; tambahkan ke langkah rilis dengan baseline = ekstrak rilis sebelumnya. Uji nyata: baseline 3082 vs 3088 → PASS (versi naik). Tes: `tests/perf-s3088-version-reuse-gate.test.js` (5 tes).

**Penanda performa dev** (`modules/shared/perf-marks.js`). Dimuat `boot-early.js` hanya di mode dev (kondisi sama dgn smoke-test), tidak diprecache, tidak di bundle, tidak dirujuk HTML. Membungkus `refreshCurrentPage`, `renderPageContent`, `save`, `DashboardHub.render`, `DashboardHub.renderSection`; mencatat durasi sinkron ke User Timing (`kw:<nama>`) dan `window.__kwPerf` (`summary()`, `status()`, `reset()`, `longtasks`). Hasil/`this`/argumen/exception fungsi asli tidak berubah. Pakai di HP: buka dengan `?dev=1`, lakukan aksi, console `__kwPerf.summary()`; `status()` memberi tahu target mana yang TIDAK terpasang (mis. bila dideklarasikan `const`, tidak jadi properti window). Batasan: fungsi async hanya bagian sinkron. Tes: `tests/perf-s3088-perf-marks-dev.test.js` (6 tes).

**Tes lama diubah:** `tests/perf-t2-preload-smoketest.test.js` — daftar muatan mode dev kini `perf-marks.js` + `smoke-test.js` (produksi tetap kosong). Perubahan disengaja.

**Tes/gate:** 11.023 tes, 11.021 lulus, 0 gagal, 2 dilewati. lazy-boundaries, window-expose, sot, architecture, persistence, pwa PASS; e2e sw boot=true, errors=[]. performance-budget gagal di file baseline yang sama.
**Risiko:** perf-marks hanya jalan di dev/localhost/file:; jika gagal dimuat, error ditelan. Pembungkus menambah overhead mikrodetik hanya di dev. **Rollback:** hapus loader di boot-early.js dan perf-marks.js; gate bisa dihapus tanpa efek.

## 17. T4-A — Re-baseline budget CSS/HTML (3088, keputusan pemilik: opsi A)

**Berubah:** hanya `scripts/performance-budget.js` (bukan aset runtime, versi tetap 3088, `audit:version-reuse` tidak terpengaruh). Budget: index.html dan app_production.html 320.000 → 360.000; modern-ui-layer.css 35.000 → 128.000; tokens.css 4.000 → 21.000. Budget lain tidak diubah (styles.css 180.000, pwa-ui-layer.css 15.000, minimal-ui-theme.css 8.000, bundle A 1.600.000, bundle B 5.000.000). Komentar di file menjelaskan alasannya.

**Sebelum → sesudah:** `performance-budget` GAGAL di 4 file (sejak baseline) → PASS semua. Pemakaian: index 95,1%, app_production 95,2%, modern-ui-layer 94,9%, tokens 93,5%.

**Peringatan headroom:** styles.css 99,98% (179.965/180.000) dan pwa-ui-layer.css 99,8% (14.977/15.000) nyaris habis. Perubahan CSS berikutnya di dua file itu hampir pasti memicu gate. Itu perilaku gate yang benar; naikkan budget hanya dengan alasan tertulis, jangan otomatis.

**Tes/gate:** 11.023 tes, 11.021 lulus, 0 gagal, 2 dilewati; lazy-boundaries, window-expose, sot, architecture, persistence, pwa, version-reuse PASS.
**Insiden proses (dicatat):** saat mengemas 3088, perintah `rm -f PATCH-MANIFEST-*.txt` di direktori kerja ikut menghapus manifest baseline (`PATCH-MANIFEST-S2369-…`), sehingga 3 tes (s2388/s2389/s2390) gagal di direktori kerja. File dipulihkan dari baseline 3082. ZIP 3088 tidak terdampak (hanya berisi file berubah; manifest itu tetap ada di baseline Anda). Perintah pembersihan kini dibatasi ke manifest patch sendiri.
**Rollback:** kembalikan `scripts/performance-budget.js` ke versi 3088 sebelumnya.


## 18. Ringkasan status kumulatif (v3088) dan sisa pekerjaan

**Tes terakhir:** 11.023 tes, 11.021 lulus, 0 gagal, 2 dilewati. Semua gate PASS (lazy-boundaries, window-expose, sot, architecture, persistence, pwa, performance-budget, version-reuse); `test:e2e:sw` boot offline `true`, errors=[].

| Versi | Langkah | Hasil | Bagian |
|---|---|---|---|
| 3083 | T1 blur/will-change dimatikan di layar sentuh | Selesai | 8 |
| 3084 | T2A preload bundle A saja; smoke-test dev-only | Selesai | 9 |
| 3085 | T5A sapuan swipe-hint pisah baca/tulis layout | Selesai | 10 |
| — | T6 save() sinkron | Diukur, tidak diubah | 11 |
| 3086 | P1 SW: ?v= aktif cache-first | Selesai | 12 |
| — | P4 (4a/4b/4c) | Ditinjau, tidak diubah (P4b penilaian audit keliru) | 13 |
| 3087 | P3 LifeOS hanya di tab Insight | Selesai | 14 |
| 3088 | Gate audit:version-reuse + perf-marks dev-only | Selesai | 16 |
| 3088 | T4-A re-baseline budget (keputusan pemilik: A) | Selesai | 15, 17 |

**Sengaja tidak diubah:** lazy-load business-flow-presenter-inventory dan service-master-data.generated (risiko sedang-tinggi); observer list-clamp/a11y-action-controls (sudah rAF dan scoped); preload bundle B (dilarang `tests/dashboard-slim-performance-regression.test.js`); penghapusan komentar/minify sumber CSS (mematahkan tes regex, hemat 5-8 KB gzip).

**Tertunda, menunggu pengukuran HP (jangan dikerjakan tanpa angka):**
- **ETag/Last-Modified** untuk file JS: menentukan besar manfaat P1 di jaringan nyata (tanpa ETag: hemat unduhan penuh 4,1 MB per buka; dengan ETag: hanya round-trip 304).
- **P4a** (`populateKeuFilters()` tiap refresh tab kelola): kerjakan hanya jika `refreshCurrentPage` > 16 ms atau ada Long Task > 50 ms (ukur dengan `__kwPerf.summary()`, buka `?dev=1`). Perlu sinyal invalidasi kategori/akun/proyek.
- **T3** (`MODAL_HTML` lazy, 21 id modal dirujuk saat boot oleh `pwa-ux-performance.js`): hanya jika pembuatannya terbukti di Long Task boot > 50 ms.
- **P8** (vehicle lazy): hanya jika parse bundle B terbukti penyumbang terbesar.

**Opsional/hygiene:** pasang `audit:version-reuse` di langkah rilis dengan baseline = ekstrak rilis sebelumnya (tanpa baseline gate hanya SKIP); e2e SW untuk cache-first P1; rapikan entri ganda precache (prioritas rendah, harus mengubah tes yang mengunci `PRECACHE_URLS`).

**Headroom budget:** `styles.css` 99,98% dan `pwa-ui-layer.css` 99,8% dari budget; perubahan CSS berikutnya di dua file itu akan memicu gate.

**Pelajaran proses:** (1) build ulang sebelum menjalankan tes setelah mengubah sumber, karena bundle basi membuat tes gagal palsu; (2) cari tes yang mengunci sumber (regex atas `sw.js`, `PRECACHE_URLS`, `boot-early.js`, komentar CSS) sebelum mengubah file itu; (3) jangan menghapus berkas baseline saat mengemas (insiden `rm PATCH-MANIFEST-*.txt`, bagian 17).

**Pengukuran HP yang diminta (belum ada angka):** (1) buka-ulang 3085 vs 3088: jumlah request, transfer size, header ETag/Last-Modified; (2) `__kwPerf.summary()` setelah aksi simpan di tab kelola; (3) Performance panel boot dengan CPU 4x: FCP dan Long Task beserta sumbernya; (4) bila Life OS aktif: rekam pindah Ringkasan → Insight dan pastikan `LifeOSHome.render` hanya muncul setelah Insight terbuka.

---

## 19. Pengukuran browser nyata dan patch P5 (3089)

**Metode:** Chromium (Playwright), viewport 390x800 sentuh, CPU throttling 4x, server statis lokal. Hostname `kw.test` (bukan `localhost`) karena `localhost` dianggap mode dev oleh `boot-early.js` dan `isDevMode()` sehingga `smoke-test.js` ikut jalan dan mencemari angka. Keterbatasan: bukan HP fisik; header host produksi (ETag/Last-Modified) TIDAK terukur; service worker tidak terdaftar di `kw.test` (bukan secure context), jadi buka-ulang memakai cache HTTP browser.

**Temuan boot (CPU profile, produksi):** `_a11yEnhanceStructure` (a11y-action-controls.js) menghabiskan ~210 ms self-time `querySelector` @4x. Penyebab: untuk tiap kontrol ber-id tanpa label, `document.querySelector('label[for="id"]')` memindai seluruh dokumen. Skala: 7.101 elemen DOM, ±1.366 kontrol, 474 label, ±1.028 kontrol belum berlabel pada pass awal. Pembuatan MODAL_HTML (`modal-write.js` write) hanya ~40 ms @4x, parse/eksekusi bundle B ~69 ms, bundle A ~90 ms: di bawah ambang 50 ms per tugas, sehingga T3 dan P8 TIDAK dibenarkan.

**Patch P5 (3089):** `modules/shared/a11y-action-controls.js`: satu `querySelectorAll('label[for]')` per pass (malas, hanya bila ada kontrol ber-id) ke `Set`, lalu `has(el.id)`. Hanya mengubah berapa kali/seberapa banyak; hasil sama.

**Sebelum -> sesudah (CPU 4x, 2 ulangan):**
- Satu pass `_a11yEnhanceStructure(document)`: 167,7 / 164,2 ms -> 8,2 / 12,4 ms.
- Long Task boot: [86,260] dan [88,263,55] -> [86,86] dan [77,88]; total 346/406 -> 172/165 ms. Long Task 260 ms hilang.
- Kesetaraan: jumlah `[aria-label]` 462 dan hash daftar aria-label identik di 3088 dan 3089.

**Angka lain yang kini terukur (3088/3089, CPU 4x):**
- `refreshCurrentPage` tab kelola: panggilan pertama 48 ms, stabil 8,6-11,2 ms (di bawah ambang 16 ms) -> P4a tidak dikerjakan. keuangan 3-5 ms, laporan 2,6-5 ms.
- Buka-ulang (cache HTTP, produksi): 13 request, 0 byte transfer pada reload ke-3; reload ke-2 (dev) transfer 4,5 MB, jadi hanya sebagian ter-cache oleh heuristik server Python tanpa ETag. Ini artefak server lokal, bukan cerminan host.
- Cold load dev: transfer 9,0 MB (belum dikompres; server lokal tanpa gzip/brotli).
- Dev mode (`localhost`/`?dev=1`) memuat `smoke-test.js` ~180-210 ms @4x; produksi tidak.

**Tes dan gate:** suite penuh 11.025 tes, 11.023 lulus, 0 gagal, 2 dilewati (+2 tes baru `tests/perf-s3089-a11y-label-lookup.test.js`). audit-lazy-boundaries 99/99, verify-window-expose OK, audit:sot/architecture/persistence/pwa PASS, performance-budget PASS, audit-version-reuse PASS (3088 -> 3089, 9 aset berubah). `test:e2e:sw` tidak dijalankan: sw.js hanya berubah nomor versi.

**Risiko dan rollback:** risiko rendah; label ditambah ke DOM di dalam satu pass tidak dihitung ulang (sama dengan perilaku lama karena loop tidak menambah label). Rollback: kembalikan a11y-action-controls.js ke 3088 lalu build ulang.

**Pertanyaan berikutnya:** (1) ETag/Last-Modified dan Cache-Control host produksi untuk `app-bundle-*.min.js`; (2) jika di HP nyata masih ada Long Task >50 ms setelah 3089, kirim hasil `__kwPerf.summary()`. Sisa Long Task di emulasi (~86 ms) belum diatribusikan; kandidat berikutnya hanya setelah profil ulang.

## 20. Gate versi-dipakai-ulang masuk aturan rilis (docs-only, tetap 3089)

**Profil ulang 3089 (CPU 4x):** tidak ada fungsi JS di atas 50 ms inklusif (terbesar `modal-write.js` ~41 ms, `_installActionControlA11y` ~33 ms, `load@bundle-b` ~29 ms). T3, P8, P4a tidak dibenarkan; sisa Long Task ~86 ms adalah parse/style/layout native.

**Perubahan:** `docs/ZIP_RULES.md` mendapat bagian "Gate tambahan: versi dipakai ulang" (`npm run audit:version-reuse -- --baseline <rilis sebelumnya>`; SKIP bukan PASS). Tidak menyentuh `verify-release-ready.js` karena dikunci banyak tes. Tidak ada perubahan runtime, jadi versi tetap 3089 dan tidak ada build ulang.

**Tes dan gate:** 11.025 tes, 11.023 lulus, 0 gagal, 2 dilewati; audit:sot PASS; audit-version-reuse PASS (3088 -> 3089). **Rollback:** hapus bagian docs tersebut.

**Sisa opsional:** e2e SW untuk cache-first P1; rapikan entri ganda precache (mengubah tes pengunci `PRECACHE_URLS`).

## 21. E2E service worker untuk cache-first P1 (tes saja, tetap 3089)

`e2e/s3089-sw-cache-first-p1.js` (`npm run test:e2e:sw-p1`), Chromium dengan SW aktif di `localhost`. Asersi: (1) buka-ulang tidak mengirim request server untuk JS/CSS `?v=<build aktif>`; (2) `?v=` lain dan tanpa `?v=` tetap ke server (network-first S1930); (3) versi sama + isi server berubah: klien tetap memakai cache lama (trade-off P1 yang dijaga `audit:version-reuse`); (4) offline: aset `?v=` aktif tetap terlayani 200.

**Hasil:** 5/5 PASS pada 3089. **Uji negatif:** dengan P1 dimatikan di salinan sementara, asersi (1) dan (3) GAGAL (exit 1), jadi e2e memang mendeteksi regresi. `test:e2e:sw` lama tetap lulus (A1-B3, 0 error). Tidak ada perubahan runtime; rollback: hapus berkas e2e dan satu baris script di package.json.
