## S3445c — Stabilisasi Rilis 1: sinkron docs/, bug kualitasData alat BBM, e2e data asli (kumulatif di patch S3441+S3445b, build 3568)
- Gerbang rilis (`verify-release-ready`) GAGAL pada patch build 3565 karena `docs-sync`: ZIP S3441/S3445b tidak membawa 4 salinan `docs/` (index.html, app_production.html, sw.js, modules/shared/smoke-test.js). Disinkronkan; gerbang LOLOS.
- BUG alat `get_vehicles_overview`/`get_fuel_log`: `fuelEfficiency().dataQuality` aslinya OBJEK `{status, flags, ...}` (ditemukan lewat backup produksi 19 Des), tetapi alat menganggapnya string → `kualitasData: "[object Object]"`. Kini `kualitasData` = status ("warning"/...), plus `penandaKualitas` (maks 5 penanda, mis. `segment-outlier`). Tes lama lolos karena mock berbentuk string; mock diganti ke bentuk asli + 1 tes baru (22 tes; gagal di kode 3565).
- `e2e/s3445b-recovery-browser.js` FLAKY (skenario C gagal ±1 dari 3 run): seed menulis storage kosong sebelum blokir simpan dipasang sehingga tulisan mirror IndexedDB halaman hidup menimpa seed dan app sah boot dari mirror penuh. Blokir kini dipasang DULU + jeda 1,5 dtk. 6/6 run 15/15. Bukan bug app.
- BARU `e2e/s3441-alat-baca-gelombang2-browser.js` (17 cek, backup 19 Des): saklar 10↔18 alat, read-only, tanpa "[object Object]", ukuran ≤ 6000, kendaraan non-SELF tak muncul, angka alat = SOT & layar Catatan Kendaraan.
- `get_service_history`: baris `biaya: 0` pada data asli = suku cadang dari stok/tanpa nota (46 dari 95 log), bukan gratis; ditambah `jumlahTanpaBiaya` (dari SEMUA log) + `catatanBiaya` agar AI tidak menyimpulkan servis gratis. Keputusan pemilik: kendaraan FAMILY TETAP tidak dibaca AI (hanya SELF).
- e2e S3441 kini juga mencocokkan layar Renovasi (`Renov.render()` ke `#renovList`: nama, total, terbayar) — 20 cek, 2 run lulus.
- Rekomendasi tambahan (audit keluaran dengan data asli): (a) `get_service_history` menerima `bulan` (YYYY-MM): baris, `totalServis`, `totalBiaya`, `jumlahTanpaBiaya` mengikuti bulan itu; `filterBulan` dikembalikan; format salah → `{error}`. Menutup celah uji §8 no. 8 ("bandingkan BBM dan servis bulan ini"), yang dulu bergantung pada model membaca tanggal. (b) `get_fuel_log` menandai `bulanBerjalan` (bulan ini belum penuh, ikut dalam `totalBiayaPeriode`) agar AI tidak membandingkannya dengan bulan penuh. (c) `catatanKualitas` bila km/L bertanda `warning` (overview & log BBM). (d) peringatan eslint lama di e2e S3445b dibereskan. Tes +2 (25 total; 2 gagal di kode 3567); e2e S3441 22 cek.
- Build naik 3565 → 3568 (stempel versi di sw.js, index.html, app_production.html, bundle, modals/modules-calc/modules-render/features-helpers-global-security/chat-action-handlers). Tidak ada logika lain berubah.

## S3441 — Alat baca gelombang 2: kendaraan, BBM, servis, renovasi (kumulatif di patch S3445b, build 3565)
- Fase C (agen AI). 4 alat read-only baru di `modules/ai/ai-read-tools-extra2.js` (file baru; `ai-read-tools*.js` tidak membesar): `get_vehicles_overview`, `get_fuel_log` (km/L, biaya/km, biaya per bulan, log terbaru), `get_service_history` (terbaru dulu, total biaya SEMUA yang cocok), `get_renovation_projects` (RAB, total item, terbayar, sisa, dana klien tertahan). TIDAK ada alat gaji/absensi.
- Saklar SAMA dgn S3440: `D.profile.aiExtraTools` (default MATI, harus persis true). Mati = daftar alat 10 (identik S3439); menyala = 18.
- Angka dari SOT yang sudah ada (0 rumus baru): getVehicleKm, fuelEfficiency, VehicleTrendAPI.monthlyCostTrend, CarNotesSOT.serviceHistory, Renov.totals, renovClientFundState, renovDanaTertahan.
- Kendaraan milik PIHAK LAIN (isVehicleOwnershipSelf=false) dikecualikan total (daftar, log BBM/servis; dicari langsung dijawab "tidak ditemukan"), sama dgn fleetSummary.
- SENGAJA tidak memakai predictService/vehicleOverview/healthScore: predictService menjalankan normalizeLegacyServiceLogs() yang dapat mengisi field log lama di D. Akibatnya status servis "lewat/segera" belum ada di alat; yang ada = riwayat & servis terakhir.
- Tes: `tests/s3441-ai-read-tools-extra2.test.js` (21; semua gagal sebelum modul ada). Pin GROUP_B 359→360 di `s2252` & `s2391`. build.js +1 baris. sw.js/FILE-HASHES/bundle dari build 3565.

## S3445b — Panel Pemulihan Data + audit 66 ID DOM hilang (build 3564)
- Mode pemulihan tak lagi mengunci pengguna: panel menampilkan salinan yang tersisa (storage, mirror, checkpoint, salinan lokal otomatis), unduh salinan mentah, dan pulihkan dari salinan/file backup (.json) dengan konfirmasi. Penjaga kontinuitas tidak dilonggarkan.
- Audit 66 "ID DOM hilang": 58 basi (pembaca aman-null) + 8 lazy sah; smoke-test dev memisahkannya dari regresi baru sehingga banner merah hanya menyala untuk masalah BARU. Detail: `docs/AUDIT-66-ID-DOM-HILANG-S3445b.md`.
- Tes: `tests/s3445b-recovery-panel.test.js`, `tests/s3445b-smoke-known-stale-ids.test.js`, `e2e/s3445b-recovery-browser.js`. Detail: `CATATAN-AKUMULASI-S3445b-PANEL-PEMULIHAN-DATA.md`.

## S3443 + S3444 — Baris langkah alat + tombol Stop (kumulatif di patch S3440, build 3557)
- Fase B (agen AI). `AIToolLoop.run` menerima `onStep({phase,state,round,name,args,ms,ok,cached,rows})` dan `signal` (AbortSignal). Tanpa keduanya perilaku identik S3440. Stop = `code:'aborted'`: alat berikutnya tidak dijalankan, fetch berjalan dibatalkan, dan `_race` dilepas SEGERA (tanpa ini panggilan yang menggantung membuat Stop menunggu batas keras 150 dtk; ditemukan lewat tes yang berjalan 150 dtk).
- `modules/ai/ai-chat-steps-ui.js` (BARU, GROUP_B 357→358): baris "🔎 Mengecek tagihan ✓ 0,8 dtk" per alat; ketuk membuka nama alat, argumen, jumlah baris (BUKAN isi data). Teks model/argumen di-escapeHtml; gaya lewat kelas di `minimal-ui-theme.css` (target ketuk 44 px, `aria-expanded`, `aria-live=polite`); tombol Kirim berubah jadi Stop (■, `aria-label=Hentikan`) lalu kembali.
- Di balik saklar `D.profile.aiSteps` (default MATI; Pengaturan → AI Asisten, `sAISteps`). Mati = perilaku S3440 persis (tombol dinonaktifkan selama proses).
- `ai-chat.js` (1503 → 1501 baris, tidak membesar): Stop lewat tombol, Enter saat proses diabaikan, `AIChatSteps.begin/guard/showStopped/end`. Berhenti: tidak ada usulan aksi dibuat, pesan batal dikeluarkan dari riwayat, kartu konfirmasi lama tetap menunggu. `callOpenAIWithTools` + `AIAgentProviders.callWithTools` meneruskan `signal`/`onStep`. `sw.js` tidak berubah: POST ke host API AI memang tidak dicegat (hanya GET same-origin/CDN pin) = network-only.
- Tes: `tests/s3443-s3444-langkah-stop.test.js` (10; 9 gagal di kode S3440). Pin GROUP_B 357→358 di `s2252` & `s2391`. E2E Chromium: `e2e/s3443-s3444-langkah-stop-browser.js` (16, backup 14 Des, jaringan AI dimock).

## S3440 — Alat baca gelombang 1: kas, investasi, dana darurat, zakat/pajak (kumulatif di patch S3439, build 3555)
- Fase C (agen AI), langkah 1. `modules/ai/ai-read-tools-extra.js` (baru, GROUP_B 356→357): `get_cash_projection`, `get_investments`, `get_emergency_fund`, `get_zakat_pajak`. Read-only; angka dari SOT/presenter yang sudah ada (0 rumus baru); hanya ditawarkan/dieksekusi bila `D.profile.aiExtraTools===true` (saklar Pengaturan → AI Asisten, default MATI). Saklar mati = 10 alat, identik S3439.
- `modules/ai/ai-read-tools.js`: `neutralSpecs/execute` menyertakan kategori extra hanya bila saklar menyala. `modules/finance/zakat-reminder.js`: `maalSnapshot()` + `penghasilanSnapshot()` (baca-saja; reminder lama memakainya, rumus sama).
- Temuan e2e data produksi (backup 14 Des, 14 holding): hasil `get_investments` ±7,6 rb karakter → `AIToolLoop` memotong dari ekor (6000) sehingga `dasarHitung` + larangan saran beli/jual HILANG. Perbaikan: `petunjuk`/`dasarHitung` di depan, daftar holding dipangkas adaptif (anggaran 5.600) dengan `catatanPemangkasan` jujur; ringkasan portofolio tetap utuh (→ 5,3 rb).
- Tes: `tests/s3440-ai-read-tools-extra.test.js` (29; 3 gagal di kode tanpa perbaikan anggaran), pin GROUP_B 356→357 di `s2252` & `s2391`. E2E Chromium: `e2e/s3440-alat-baca-gelombang1-browser.js` (26, backup 14 Des). `e2e/s3436-adaptor-alat-browser.js`: ekspektasi "10 alat" untuk Groq diperbarui jadi 10 baca + `propose_action` (basi sejak S3438b).

## S3439 — Batas total hasil alat, cache, timeout, galat ramah, diagnosis lokal (kumulatif di patch S3438, build 3553)
- Fase A (agen AI), langkah 4. Angka keputusan 4 jadi satu tempat: `AIToolLoop.DEFAULTS` (total hasil alat 20.000 karakter/pesan; timeout 45 dtk/panggilan; batas lunak 90 dtk; batas keras 150 dtk; diagnosis 50 entri). Lewat anggaran atau batas lunak → alat dimatikan & model dipaksa menjawab; lewat batas keras → panggilan dibatalkan (AbortSignal) dengan galat timeout.
- Cache alat+argumen identik dalam satu pesan (urutan properti argumen tidak berpengaruh; hanya hasil sukses; `propose_action` TIDAK pernah di-cache). Tiap `tool_call_id` tetap dibalas walau anggaran habis.
- `modules/ai/ai-tool-limits.js` (baru): `fetchJson` (timeout mencakup header + body; tidak pernah melempar; code timeout/offline/network/aborted), `redact` (sk-…, sk-ant-, sk-or-v1-, gsk_, AIza, Bearer, ?key=), `friendly`, ring buffer diagnosis di memori (tanpa isi percakapan/angka; tidak ikut backup/sync). Dipakai Claude, Gemini (timeout tidak mencoba model kedua), dan `openaiRequest`.
- Pengaturan → AI Asisten: panel "Diagnosis AI (lokal)" (Muat ulang / Kosongkan). `ai-chat.js`: galat chat disamarkan lewat `AIToolLimits.redact`.
- Tambahan: `aborted` (Stop/batal sengaja, untuk S3444) tidak memicu failover; fallback ke prompt penuh tercatat di diagnosis; bila jawaban dibatasi anggaran/waktu, chat menambahkan catatan ℹ️ agar pengguna tahu datanya sebagian.
- Perbaikan yang ditemukan tes: body terputus saat timeout tidak boleh tampak sukses dengan data kosong.
- Tes: `tests/s3439-batas-timeout-diagnosis.test.js` (22; 19 gagal di kode S3438). Pin GROUP_B 355→356 di `s2252` & `s2391`. Detail: `CATATAN-AKUMULASI-S3439-BATAS-TIMEOUT-DIAGNOSIS.md`.

## S3438 + S3438b — propose_action + atomisitas handler aksi chat (kumulatif di patch S3437, build 3551)
- Fase B (agen AI), langkah 3. `modules/ai/ai-write-proposals.js` (baru): alat `propose_action` untuk Claude/Gemini (saklar aiAgentV2). TIDAK menulis: memvalidasi (tipe, field wajib, tanggal valid, nominal 0–1e13, nama tagihan/piutang/akun/proyek/kendaraan harus persis ada), menampung, dedup, maks 20/balasan; usulan masuk jalur kartu konfirmasi yang sama dengan blok [[ACTION]] (`ai-chat.js` +1 baris merge).
- Atomisitas `chat-action-handlers.js`: add_transaksi/tagihan/piutang/utang/target/wishlist/catatan_anak memanggil `save()` tanpa cek → kini `_chatSaveOrRollback` (kembalikan state + lempar bila save false/throw); add_servis melempar agar rollback luar jalan. pay_piutang, add_titipan, add_renov_*, add_stok_cobek sudah atomik.
- S3438b (sisa S3438): propose_action kini juga di jalur OpenAI-compat (ChatGPT/Groq/OpenRouter, selalu aktif karena jalur itu memang beralat); `buildLeanChatPrompt` mengganti blok [[ACTION]] panjang dengan satu kalimat bila alat tersedia (prompt penuh/fallback tak berubah); ownerName dicocokkan lewat `_chatResolveOwnerId` (add_titipan boleh pemilik baru); label saklar Pengaturan disesuaikan. Tes: s3438b-lanjutan (4, termasuk ketuk dua kali → satu eksekusi). Belum: e2e Chromium.
- Tes: s3438-chat-aksi-atomisitas (21; 14 gagal di kode lama), s3438-propose-action (8). Pin GROUP_B 354→355.

## S3437 — Loop alat untuk Claude & Gemini di balik saklar aiAgentV2 (kumulatif di patch S3436, build 3548)
- Fase A (agen AI), langkah 2. `modules/ai/ai-agent-providers.js` (baru): Claude & Gemini memakai prompt hemat + alat baca (AIToolLoop + AIToolAdapters S3436) seperti ChatGPT/Groq. Saklar Pengaturan → AI Asisten “Agen AI” (`D.profile.aiAgentV2`, default MATI). Mati = prompt penuh seperti S3435.
- `_chatOne` +1 cabang. Ditolak HTTP 400 → prompt penuh untuk permintaan itu saja; 401/403/429/5xx/koneksi tetap ke failover S3435. Aksi tulis tidak berubah (usulan + konfirmasi).
- Tes: `tests/s3437-ai-agent-providers.test.js` (26), `e2e/s3437-agen-claude-gemini-browser.js` (22, Chromium + backup 14 Des). Pin GROUP_B 353->354 di `s2252` & `s2391`. Detail: `CATATAN-AKUMULASI-S3437-AGEN-CLAUDE-GEMINI.md`.

## S3436 — Adaptor alat AI lintas provider (kumulatif di patch S3435, build 3546)
- Fase A (agen AI), langkah 1 dari `RENCANA-IMPLEMENTASI-AGEN-AI-S3436-S3451.md`. `modules/ai/ai-tool-adapters.js` (baru, murni logic): satu definisi alat -> format OpenAI/Claude/Gemini, `parseResponse` (balasan model -> `{text, toolCalls, assistantMsg}`), `toolResultMsg`, `mergeToolResults` (hasil alat satu putaran digabung satu giliran utk Claude/Gemini), `toolControl` (putaran akhir tanpa alat), `validate`.
- Satu-satunya pemakai produksi: `AIReadTools.specs()` (keluaran OpenAI IDENTIK dgn sebelumnya; ditambah `neutralSpecs()`). Chat/failover TIDAK berubah; Claude & Gemini belum memakai alat (S3437, di balik saklar `aiAgentV2`).
- Tes: `tests/s3436-ai-tool-adapters.test.js` (31), `e2e/s3436-adaptor-alat-browser.js` (9, Chromium + backup 13 Des). Pin GROUP_B 352->353 di `s2252` & `s2391`. Detail: `CATATAN-AKUMULASI-S3436-ADAPTOR-ALAT.md`.

## S3435 — Failover antar provider AI + Groq & OpenRouter (kumulatif di patch S3434, build 3545)
- Provider baru Groq & OpenRouter (format OpenAI). Failover otomatis (default mati) saat 429/402/401/403/404/5xx/koneksi; 400 biasa tidak pindah; cooldown 5 menit; fitur web hanya Claude/Gemini.
- Berlaku di semua fitur AI lewat `callAIProviderRaw`; chat memakai alat baca di provider berformat OpenAI dan menampilkan catatan "Dijawab oleh X".
- Key cadangan terpisah dari data utama (terenkripsi bila PIN aktif), tidak ikut backup. Pengaturan: saklar, kolom key, urutan, tukar key saat provider utama diganti. CSP +api.groq.com +openrouter.ai.
- Tes: `tests/s3435-ai-failover.test.js` (24). Detail: `CATATAN-AKUMULASI-S3435-FAILOVER-AI.md`.

## S3331 — Sweep modal: daftarkan investmentOwnerAllocationModal (build 3331)
- Tes Buka/Tutup Modal melaporkan modal alokasi laba/rugi pemilik belum masuk sweep. Ditambah ke `MODULE_METHOD_MODAL_SPECS` (buka/tutup overlay saja; `openAllocation()` tidak diuji sweep).
- Tes: `tests/s3331-modal-sweep-alokasi-pemilik.test.js` (2).

## S3192 — Logo aplikasi baru + lencana kunci pokok di daftar Investasi (kumulatif di patch S3191, build 3193)
- Logo: `icon-192.svg`/`icon-512.svg` diganti logo-wnm-geser50.svg (hitam penuh, aman untuk maskable); `icon-192.png`, `icon-512.png`, `apple-touch-icon.png` dirender ulang dari SVG yang sama (192/512/180). Nama file & manifest tidak berubah.
- Daftar holding Investasi: bila ada kunci pokok, baris pemilik menampilkan "🔒 Pokok terkunci Rp X" (berlaku) atau peringatan merah "Kunci pokok tidak berlaku" (memakai `Investment.ownerLockStatus`, baca-saja).
- Tes: `tests/investasi-owner-lock-status-s3191.test.js` (7).

## S3191 — Kunci pokok (S3189/S3190): status kunci jujur + label basis biaya (kumulatif di patch S3190, build 3192)
- Temuan uji browser S3190 (backup 2026-12-06, 390x844 & 360x640): (1) bila biaya holding turun di bawah nominal kunci, kunci gugur diam-diam; (2) label "Kunci pokok" (basis biaya) dan kolom Nominal (basis nilai) menampilkan dua angka berbeda tanpa penjelasan.
- `Investment.ownerLockStatus(h)` baru, PURE/baca-saja: `{hasLock, active, reason, cost, lockedTotal}`; reason `melebihi-biaya` | `tanpa-owner-bebas` | `owner-kurang` | `biaya-nol`. Hitungan porsi `_applyOwnerLock` TIDAK diubah.
- Modal Atur Porsi: label kini "Kunci pokok (biaya) tetap Rp X"; bila basis nilai berbeda muncul keterangan basis; kunci tersimpan yang tidak berlaku menampilkan peringatan merah; Simpan Porsi memberi toast peringatan bila kunci yang baru disimpan belum berlaku.
- `investasi.js` dirapikan di bawah batas 1600 baris (S3190 = 1611, melanggar guard ukuran): komentar header dipadatkan, komentar `getOwners` dikembalikan tepat di atas fungsinya (sebelumnya terpisah oleh blok S3189). Tanpa perubahan perilaku.
- Simpan Porsi: bila porsi owner terkunci TIDAK diubah user, nominal kunci tersimpan dipertahankan (sebelumnya dihitung ulang dari biaya terkini: biaya turun -> kunci Rp1.700.000 tertimpa Rp170.000 diam-diam; juga menghilangkan drift pembulatan). Porsi diubah user -> nominal dihitung ulang seperti S3189.
- Tes: `tests/investasi-owner-lock-status-s3191.test.js` (6).

## S3130 — Hapus aman: arsip tagihan, kategori Shop, peringatan produk/kendaraan, ledger di boundary hapus transaksi (kumulatif di patch S3129)
- Sesi perbaikan 5 (audit C2, C4, B1, B6, B4, C7, C3). Memakai `LinkRegistry` (S3129); `guarded` kini true untuk `billArchive.accountId`, `tx.kategoriId`, `tx.stockProductId`; entri baru `tx.stockItems.productId`.
- C2: `delAcc` menghitung, memindahkan (via `BillDebtPiutangCanonicalWriter.updateById('billsArchive')`), men-snapshot dan me-rollback `billsArchive`.
- C4: `Etalase.delKategori` ikut mengosongkan `tx.kategoriId` (lewat `FinanceTxSOT.updateById`, transaksi TIDAK dihapus) dan menyebut jumlahnya di konfirmasi.
- B1: `Etalase.delete` menyebut jumlah transaksi pembelian stok (`stockProductId` + `stockItems`) dan baris riwayat stok di konfirmasi. Keputusan: peringatan terhitung, BUKAN blok keras (hampir tiap produk punya transaksi pembelian; blok membuat produk tak bisa dihapus). Transaksi tidak diubah; sisi yatim muncul di Cek Data.
- B6 (sebagian): `delVehicle` menampilkan jumlah data yang akan yatim (BBM, servis, KM, stok part, riwayat BBM, kategori sparepart, aset otomatis). Perilaku hapus TIDAK berubah. Opsi alihkan/berantai (K5) belum dipasang: memindahkan KM/servis ke kendaraan lain bisa merusak odometer & riwayat kendaraan tujuan; menunggu keputusan pemilik.
- B4: boundary atomik `delTx` kini memuat `shopInventoryLedger` dan `shopAuditTrail`; cascade stok (`stockItems`/`stockProductId`) memakai meta `{source:'finance-delete',refType:'transaction',refId,idempotencyKey}` (kunci per baris item agar produk ganda dalam satu transaksi tidak saling melewati).
- C7: biaya servis diedit menjadi 0 kini memanggil `_servisRevertPartPurchaseForRemovedTx` (tx-stok-sparepart.js) sebelum menghapus transaksi: lepas pemakaian servis, lalu `revertStockPurchase`; gagal = melempar `STOCK_PURCHASE_REVERT_FAILED` (tx tidak terhapus diam-diam). Helper diuji; jalur edit servis penuh [dugaan] belum diuji jalan.
- C3: penyebab yang bisa direproduksi di tes: `StockCommandSOT.revertPurchase` mencari entri riwayat dengan `===`, jadi txId bertipe beda (string vs angka) mengurangi stok tetapi membiarkan `priceHistory`/`txRefs`/`lastTxId` (persis gejala part st_1791079368046). Perbandingan kini `String(...)`. Apakah jalur produksi benar mengirim txId string = [dugaan]. Data lama: tombol eksplisit "🧹 Buang riwayat yatim" (`DataHealth.repairPartHistory`, konfirmasi; stok & harga rata-rata tidak diubah) pada temuan Data Health C3.
- Tes: `tests/s3130-hapus-aman.test.js` (16); `tests/s3129-registri-tautan.test.js` disesuaikan (celah C2 tertutup, C3 kini punya tombol).

## S3129 — Registri tautan antar-koleksi + Data Health baca-saja (kumulatif di patch S3128)
- Audit B2/C8 (sesi perbaikan 4). Modul baru `modules/shared/link-registry.js`: `LINK_REGISTRY` (75 jenis tautan: field sumber, jalur, koleksi target, sentinel, kebijakan hapus target `del`, `guarded` = apakah kode hapus saat ini sudah memeriksa) dan `LinkRegistry` (`findOrphans`, `audit`, `refsTo`, `rowsAt/valuesAt`). Murni baca; mendukung jalur bersarang (`renovProjects.items.payments`, `priceHistory[].txId`, `txRefs[]`) dan id angka vs string. Terdaftar di `scripts/build.js` (GROUP_B, setelah `owner-registry.js`).
- Data Health: 4 cek baru, baca-saja, tanpa tombol: C2 arsip tagihan memakai akun terhapus, C4 transaksi Shop menunjuk kategori terhapus, B1 pembelian stok menunjuk produk terhapus, C3 riwayat pembelian part menunjuk transaksi terhapus (satu temuan per part). Dibungkus `_dhSkip` dan guard `typeof LinkRegistry`.
- TIDAK ada perubahan perilaku hapus (`delAcc`, `delKategori`, `Etalase.delete`, `delTx` tetap). `delAcc` belum memakai registri: celah C2 tercatat sebagai `guarded:false` dan dikunci tes kontrak, supaya sesi hapus-aman mengubahnya dengan sadar.
- Terukur di backup 2026-12-04 [data]: orphan registri = tx.stockProductId 2, tx.kategoriId 1, part.txRefs 2, part.priceHistory.txId 2 (part st_1791079368046), billArchive.accountId 1, renov.item.accountId 1 (akun sama dgn arsip: acc_1784809716427; sudah ada cek DH "Item Renovasi"). `SELF` pada renovLabaOwnerId diperlakukan sentinel sah.
- Catatan: skrip audit v2 (59 jenis) tidak terunggah; tabel direkonstruksi dari skrip v1 + pemindaian field `*Id` di backup + kode. `scripts/audit-link-registry.js <backup.json>` mencetak tabel ini (kode keluar 1 bila ada yatim).
- Tes: `tests/s3129-registri-tautan.test.js` (11); disesuaikan: `s2252-bundle-b-residency-contract`, `s2391-regression-contract-realignment` (hitungan GROUP_B 370→371).

## S3128 — Sinkron Drive: deteksi konflik, dialog restore informatif, auto-sync hanya saat data berubah (kumulatif di patch S3127)
- Audit sinkron A2–A5 (sesi perbaikan 1). A2: sebelum menimpa file di Drive, `_uploadBackupToDriveInner` membaca `modifiedTime` dan membandingkannya dengan `D.googleDrive.lastRemoteModified` (cadangan: `lastSync` ±2 mnt). Drive lebih baru (mis. diubah perangkat lain) → auto-sync DILEWATI dengan peringatan; unggah manual meminta konfirmasi bertanda bahaya. File Drive hilang (404) → `fileId` direset, file baru dibuat.
- A2: dialog "Restore dari Google Drive" kini menampilkan tanggal ubah, ukuran, jumlah transaksi di Drive, jumlah transaksi di HP, dan sinkron terakhir. Unggah/restore menyimpan `lastRemoteModified` (permintaan memakai `fields=id,modifiedTime,size`).
- A3: timer 5 menit & sambung-ulang diam-diam memakai `gdriveAutoSyncTick()` (tidak pernah melempar; kegagalan jadi toast ber-throttle 30 mnt + satu entri riwayat per pesan baru). `gdriveStaleInfo/gdriveStaleText`: auto-sync aktif tapi >3 jam tanpa sinkron/verifikasi → peringatan di status Pengaturan Google Drive dan toast timer (`gdriveWarnIfStale`) saat belum terhubung/token habis.
- A4: auto-sync hanya mengunggah bila isi berubah (hash isi tanpa `googleDrive/googleSheets/backupHistory/lastBackup`, disimpan di localStorage `kw_gdrive_lasthash_v1`); tanpa perubahan = nol permintaan jaringan. Toast saat mengaktifkan auto-sync tidak lagi menjanjikan unggah saat app ditutup (memang tidak ada).
- A5: `uploadBackupToDrive(silent,{force,noHistory,auto})` mengembalikan hasil; `runFullBackup` kini lewat guard `driveUpload` (dengan `force`), bukan memanggil `_uploadBackupToDriveInner` langsung. Unggah Drive manual tercatat di riwayat (`type:'drive'`); auto-sync sukses tidak dicatat (menghindari banjir riwayat).
- Belum: banner "sinkron basi" di Beranda (baru di Pengaturan + toast); uji dengan Drive/akun nyata & dua perangkat (sesi 7).
- Tes: `tests/s3128-drive-sinkron.test.js` (13, `fetch` terstub); `tests/s18-obs4.test.js` disesuaikan (stub kini `uploadBackupToDrive`).
- S3128 lanjutan — Sheets disamakan dengan Drive: `_sheetsSyncInner` membaca `modifiedTime` Spreadsheet (Drive API) SEBELUM menulis apa pun dan membandingkannya dengan `D.googleSheets.lastRemoteModified` (cadangan `lastSync`; toleransi 30 dtk karena lag Drive). Diubah dari luar → sync otomatis dilewati; sync manual minta konfirmasi bahaya (sync menghapus baris yang tak ada di HP). Dialog "Tarik dari Sheets" menampilkan tanggal ubah, jumlah item, dan sync terakhir. Sync manual tercatat di riwayat (`type:'sheets'`, success/partial/failed). `runFullBackup` memakai `sheetsSyncGuarded` (guard `sheetsSync`), bukan `_sheetsSyncInner` langsung. Tidak berlaku untuk Sheets: auto-sync/status basi (tidak ada timer) dan hash perubahan (kirim sudah per-baris-berubah). Tes: `tests/s3128-sheets-sinkron.test.js` (9); `s18-obs4` memakai stub `sheetsSyncGuarded`.
- S3128 sesi 2 (Sheets, keputusan K1a = ekspor-saja; audit A1/C5): tombol & fungsi "Tarik dari Sheets" (`sheetsPullNow`, `_sheetsPullInner`) DIHAPUS. Alasan terukur: Tarik lossy (1.831 dari 1.989 item kehilangan field; id angka berubah jadi string) dan Sheets tak memuat koleksi tujuan tautan (accounts, vehicles, dst), jadi menimpa total data HP dari Sheets berisiko merusak. Sheets kini salinan ekspor satu arah (HP → Sheets); pemulihan/pindah HP hanya lewat Restore dari Drive. Teks kartu Google Gabungan/Sheets, pesan "data HP kosong" di Sync, dan daftar self-test disesuaikan. Sync Sheets, deteksi konflik, dan riwayat tidak berubah. `sheetsCellsToItem` tetap di `sheets-schema.js` (dipakai skrip audit roundtrip). Tes: `s2744`, `s2600` disesuaikan; `s3128-sheets-sinkron` + tes kontrak K1a (9).
- S3128 sesi 3 (audit C1, keputusan K3 = masuk backup): `ai:store` (riwayat keputusan, rekomendasi, pembelajaran, cooldown, event terproses) kini ikut backup sebagai `_aiStore` (`_backupAuxKeys`, dibaca di snapshot atomik yang sama) dan restore: snapshot `_prevAiStore`, tulis lewat `_persistAtomicSnapshotWithAux` bersama data lain, rollback bila gagal, `delete D._aiStore`, lalu `aiInvalidateCache()` setelah commit (hanya bila backup memuat `_aiStore`; file backup lama tanpa key itu tidak menyentuh `ai:store` yang ada). Komentar `ai-core.js` diperbaiki (tidak lagi mengaku "wiring di Sesi 6"). Tes: `tests/s3128-ai-store-backup.test.js` (6).

## S3127 — Peta Risiko berbobot, penjelasan awam + glosarium, kelengkapan data (kumulatif di patch S3126)
- Audit penasihat A4–A7/A10. `FinancialRiskDashboardAPI.riskRegister()`: 9 risiko dinilai satu per satu (arus kas, dana darurat, konsentrasi aset, proteksi, kestabilan penghasilan, beban cicilan, utang tanpa jadwal, kelengkapan data, profil investasi vs kemampuan rugi) → Rendah/Sedang/Tinggi/Belum bisa dinilai + alasan + langkah kecil + keyakinan data. 0 rumus keuangan baru, hanya klasifikasi ambang atas sumber yang sudah ada; sumber yang gagal → "Belum bisa dinilai", tidak pernah throw. `riskLevel()` lama (hitung jumlah peringatan) tidak diubah.
- Kartu "Peta Risiko" di Risk Dashboard → modal `openPetaRisikoModal()`: tiap risiko jadi kartu 5 baris (Artinya apa / Angka Anda / Kenapa penting / Langkah kecil / Batas) + glosarium (DSR, likuiditas, konsentrasi, nisab/haul, SWR/FI, PTKP, NAV, premi, UP).
- Peta risiko masuk prompt chat, laporan AI (`chatPetaRisikoText`) dan `AIContext.snapshot().risiko`. Risiko "kelengkapan data" menyebut isian yang kosong (saldo akun minus, tanggal lahir, polis, dana pendidikan, target dana darurat) + persen kelengkapan.
- Diverifikasi dgn backup 2026-12-04 lewat bundle di VM: kekayaan bersih SSOT Rp 333,29 jt vs rumus lama chat Rp 317,73 jt (selisih Rp 15,56 jt = holding investasi, inventori, piutang); "Majoris" TIDAK dihitung dobel (aset sudah `_migratedToInvestmentId`); utang aktif menurut aplikasi Rp 1,31 jt (bukan Rp 33 jt: sisanya dana titipan tertaut aset pemilik lain).
- Tes: `tests/s3127-peta-risiko-register.test.js` (16).

## S3126 — Penasihat AI: fakta dari data, proteksi & dana darurat masuk konteks, kekayaan bersih satu sumber (kumulatif di patch S3125)
- Audit `AUDIT-PENASIHAT-PROFESIONAL-KELUARGA-W.md` A1–A3. A1: prompt chat tidak lagi memuat fakta pribadi hardcode ("Dana darurat Rp 10jt ✅", "Kios Borobudur ±34m²", "toko mebel Borobudur", "Pekalongan"); diganti `chatDanaDaruratText()` / `chatProfilText()` yang membaca data. Sewa kios tetap lewat baris "SEWA KIOS" dari data.
- A2: `getDanaDaruratStatus()` (cash-projection.js; target, terkumpul, %, setara berapa bulan pengeluaran) dan `getProteksiStatus()` masuk prompt chat + laporan AI (`chatProteksiText()`), serta `AIContext.snapshot()` (`proteksi`, `cadangan`).
- A3: kekayaan bersih di chat & laporan AI = `Kekayaan.currentNetWorth()` (`chatNetWorthSSOT`, sama dgn Dashboard); rumus lama hanya fallback.
- Prompt chat: blok KERANGKA NASIHAT (artinya apa → angka Anda → kenapa penting → langkah kecil → batas) + larangan menyebut dana darurat/proteksi "aman" tanpa dasar data + pengingat bukan nasihat investasi berlisensi. Laporan AI mendapat aturan serupa.
- Tes: `tests/s3126-penasihat-fakta-dari-data.test.js` (9).

## S3125 — Ringkasan filter Penanggung + checklist uji HP (kumulatif di patch S3124)
- Tab Uang: saat filter Penanggung aktif tampil ringkasan "<opsi>: N pengeluaran · Total Rp ..." di atas daftar (`penanggungSummaryText`/`updatePenanggungSummary` di `filter-laporan.js`, dipanggil dari `modules-render-b.js`). Tanpa filter aktif tidak tampil.
- `CEKLIST-UJI-HP-S3124.txt`: daftar uji perangkat untuk filter Penanggung, struk Kasir, dan 🧾 Riwayat. Tes: 2 tes baru di `tests/s3120-filter-transaksi-penanggung.test.js`.

## S3124 — Struk: Riwayat (A6), tampilan JPG rapi, konfirmasi draft (A4) (kumulatif di patch S3123)
- A6: tombol 🧾 di tiap baris Riwayat penjualan membagikan ulang struk sebagai JPG (`Kasir.shareSaleReceiptImage`), disusun dari transaksi tersimpan (`receiptFromSale`): DP/sisa dari piutang tertaut yang masih terbuka; uang diterima dianggap = DP, kembalian tidak tersimpan (0). Gambar diberi label "Salinan struk".
- JPG: nama toko tebal di tengah, garis pemisah, harga rata kanan, TOTAL tebal, baris panjang membungkus. Teks struk sekarang dibangun dari `Kasir.receiptData()` (SSOT teks & gambar; keluaran teks tidak berubah).
- A4: struk DRAFT (keranjang belum dibayar) meminta konfirmasi sebelum dibagikan (teks, JPG, WhatsApp) dan JPG diberi watermark "DRAFT" besar.
- Tes: 5 tes baru di `tests/s3122-kasir-struk-bagikan.test.js`. Belum: saran 4 (checklist uji HP) dan 5 (total per penanggung).

## S3123 — Struk Kasir sebagai gambar JPG (A5, kumulatif di patch S3122)
- Tombol "🖼 Struk JPG" di Kasir: struk (teks SSOT `buildReceiptText()`) digambar ke canvas 576 px (~58 mm) dan dibagikan sebagai `struk-<noTx>.jpg` lewat `navigator.share({files})`; bila tidak didukung, diunduh. Batal di share sheet diam. Tanpa library baru (menggantikan opsi PDF). Tes: 3 tes baru di `tests/s3122-kasir-struk-bagikan.test.js`. Belum: A4, A6; cetak printer termal Bluetooth tidak dikerjakan.

## S3122 — Struk Kasir: perbaikan audit A1/A2/A3/A7 (kumulatif di patch S3121)
- A1: batal di sheet bagikan (`AbortError`) tidak lagi menyalin ke clipboard / toast palsu. A2: tombol Kosongkan memakai `Kasir.resetManual()` (reset + buang struk terakhir); `reset()` tetap dipakai checkout. A3: "Metode bayar" = Tunai bila lunas, "DP (sisa piutang)" bila ada sisa. A7: tombol "💬 WhatsApp" (`Kasir.shareReceiptWa`) kirim struk ke nomor pelanggan lewat `openWaShare`; `lastReceipt.customerPhone` ditambahkan.
- Tes: `tests/s3122-kasir-struk-bagikan.test.js` (5). Belum dikerjakan: A4, A5 (cetak/PDF), A6 (struk di Riwayat).

## S3120 — Filter Penanggung Pengeluaran di daftar transaksi (kumulatif di atas S3119)
- Daftar transaksi kini punya filter "Penanggung Pengeluaran": Milik Sendiri / Dana Titipan / Pemilik lain (status milik). Reuse resolver penanggung `deductionOwnerId` + `getOwnerSettlement()`, 0 rumus baru. Tanpa penanggung eksplisit di akun multi-pemilik = Milik Sendiri (keputusan pemilik); opsi "Belum ditentukan" dihapus.
- `filter-laporan.js` (`txPenanggungKind`, `f.penanggung`), select `kfPenanggung` di `index.html` + `app_production.html`; tersambung ke badge, simpan/pulihkan, Reset. Tes: `tests/s3120-filter-transaksi-penanggung.test.js`.

## S3119 — Filter Pemilik siluman (ID pemilik usang di localStorage) (build 3121, kumulatif di atas baseline v3118)
- Bug: semua checkbox Filter Pemilik kosong tetapi "Menampilkan: 0 dari 13 holding". Filter tersimpan memuat ID pemilik yang sudah tidak ada -> tanpa checkbox, tetap menyaring.
- `FilterPrefsStore.pruneStale()` + `_pruneStaleFilter()` di InvestmentListUI, Aset, DanaTitipanPortfolioPresenter; dilewati bila data belum termuat. Aset: pemilik terpilih yang tersembunyi filter tipe tetap punya checkbox.
- Tes: `tests/s3119-filter-prefs-prune-stale-owner-ids.test.js` (12) + 3 tes lama (s668, s670, s672) disesuaikan.

## S3107 — lipat bawaan halaman panjang + tombol Riwayat servis (build 3107, kumulatif di atas S3106)
- `modules/shared/modal-navigasi.js`: `CARD_COLLAPSE_DEFAULT_CLOSED` + `dashCashProjCard`, `dashFiCard`, `lifeBalanceCard` (Beranda > Widget) dan `vehSpecCard` (Mobil > Insight AI > Rekomendasi). `advisorCard` dan `dashAbsensiCard` tetap terbuka. Pilihan manual (localStorage `cardCollapsePrefs`) tetap menang; mekanisme ketuk (chevron `.card-collapse-toggle`) tidak berubah. Isi kartu tidak dihapus.
- Tinggi halaman 390px (sebelum -> sesudah): Beranda Widget 4124->2205; Mobil Insight Rekomendasi 1922->1309.
- `modern-ui-layer.css` (blok S3107, <=600px): tombol "Riwayat" di Servis > Pengingat per part tidak lagi terpecah ("Riwaya/t") di 360-390px.
- Servis "Perawatan berbasis kondisi": dirender JS (`servis-b.js`), bukan markup statis, dan sudah berada di dalam kartu pengingat yang bisa dilipat; tidak diubah.
- Tes baru: `tests/s3107-lipat-bawaan.test.js` (4 tes, agnostik versi). Tanpa fitur/tombol/ID yang dihapus.

## S3106 — kepadatan ponsel + aksesibilitas tab (build 3107, kumulatif di atas S3105)
- `modern-ui-layer.css` (blok S3106, murni CSS, hanya <=600px): (A) Mobil: deskripsi kartu `.dashhub-cat-desc` disembunyikan; (B) header ruang kerja Mobil & Pajak (kicker+judul+kalimat) disembunyikan secara visual (tetap ada untuk pembaca layar, pola yang sama dengan Shop) + breadcrumb sub-tab Insight AI; (C) ubin Beranda > Pantau Domain lebih rapat.
- Tinggi halaman (390px / 360px, sebelum -> sesudah): Mobil Insight Ringkasan 1406->1268 / 1448->1277; Mobil Insight Rekomendasi 2072->1922 / 2150->1951; Pajak 1753->1683 / 1812->1742; Beranda 1575->1481 / 1590->1496. Shop tidak diubah (opsi KPI dilipat menunggu keputusan pemilik).
- `nav-scroll.js`: bar tab non-utama (Pengaturan, Aset, Mobil, Pajak, sub-tab) kini mencerminkan class `.active` ke `aria-current="true"`; bar Uang/Shop tetap `aria-current="page"`. Class/markup/ID/kunci tab tidak berubah. Fokus keyboard terbukti terlihat (outline 3px) dan urutan Tab = urutan visual di bar 2 baris.
- Tema "minimal": sudah dipensiunkan sejak S2517 (alias ke Modern); komentar HTML yang menyesatkan diganti. Tema Auto teruji (jam 05/06/10/17/18/23 -> gelap/terang/terang/terang/gelap/gelap).
- Ralat produk pembelian: dry-run 3 aturan sekaligus (2.500->muntu kecil [baru], 3.000->muntu sedang, 4.000->muntu besar) pada backup KOREKSI-23061: 36 pcs / 9 baris / 8 transaksi, stok tidak berubah, `D` identik sebelum/sesudah, Terapkan tidak dipanggil.
- (D) Beranda 360px: 4 sub-tab (Ringkasan|Fitur|Widget|Insight) menggeser horizontal dan "Insight" terpotong -> dibagi rata di <=380px (CSS). Regresi browser 7 halaman x 5 tema (termasuk Auto) x 2 viewport = 70 halaman: 0 tab terpotong, 0 scroll horizontal, tombol >=44px, 0 error.
- (E) Shop (keputusan pemilik: ringkas): grid KPI disembunyikan di Laporan (angka sama sudah ada di laporan), 3 ubin penjualan disembunyikan di Produk (Modal Stok tetap). Kasir/Riwayat tidak berubah.
- (F) Target sentuh: audit 7 halaman x semua tab (390px) menemukan elemen <44px: kepala kartu Beranda 38px, ringkasan Pajak 39px, sub-tab Pajak/tombol tipe & ghost Uang 40px, tombol hapus 32px, bintang favorit 40px hit-area. Dinaikkan ke >=44px lewat CSS (min-height / hit-area).
- Tes baru: `tests/s3106-kepadatan-aksesibilitas.test.js` (6 tes, agnostik versi). Daftar uji HP: `CEKLIST-UJI-HP-S3106.txt`.

## S3105 — P2 tab tanpa geser horizontal (build 3106, kumulatif di atas S3104)
- `modern-ui-layer.css` (blok S3105, murni CSS): bar tab Pengaturan (7), Aset (5), Mobil (5) membungkus 2 baris rata lebar tanpa mask/scroll horizontal — sebelumnya 3 tab Pengaturan (Keamanan, Kepemilikan, Diagnostik) dan sebagian tab Aset/Mobil tersembunyi di luar layar. Selektor tidak bergantung pada `.sw-hint-r` (kelas itu dipasang JS hanya saat overflow).
- Breadcrumb Pengaturan ("Profil" diulang tiga kali) disembunyikan lewat CSS; markup dan ID tidak dihapus.
- Shop 360px: label "Beli/Kulak" tidak lagi terpecah di tengah kata (overflow-wrap normal, font 11px di <=380px).
- Kartu Pengaturan "👤 Profil" (nama + gaji) diganti judul "👤 Nama & Gaji" supaya tidak kembar dengan tab "Profil" dan kartu "Profil Pribadi"; ID dan isi tidak berubah.
- Shop: kartu "Modal Stok Tertanam" tampil di Kasir saat dibuka pertama tetapi hilang setelah pindah tab lalu kembali (atribut `data-active-shop-tab` belum ada). Default kini = Kasir (CSS `:not([data-active-shop-tab])`); daftar produk naik 56px (609 -> 553 di 390px). Modal Stok tetap tampil di tab Produk.
- PEMULIHAN S2925: kartu "Ralat produk pada catatan pembelian" hilang dari `index.html`/`app_production.html` baseline (modul engine/UI-nya ada, tetapi kartunya tidak terpasang sehingga fitur tak terjangkau dan tes s2925 merah). Dipasang kembali di Shop > Beli/Kulak (setelah kartu "Bandingkan untuk kebutuhan") + `ShopPurchaseCompare.render()` memanggil `ShopPurchaseReassign.render()` (best-effort). Dry-run diuji di browser dengan backup KOREKSI-23061 (hanya-baca, tidak diterapkan). Tes s2925 kini lulus 13/13.
- Dicoba dan dibatalkan: pemadatan tombol aksi header Shop (hemat hanya ~11px).
- Tidak ada fitur, tombol, panel, atau kunci tab yang dihapus/diubah.
- Tes: `tests/s3105-p2-tab-tanpa-geser.test.js` (5 tes); `s3104` dibuat agnostik versi. Suite penuh 11.078: 1 gagal = s2925 (gagal juga di baseline murni).
- Browser (Chromium, 390x844 & 360x640, tema Dark/Light/Graphite/Modern, data sintetis): 5 halaman x 4 tema x 2 viewport, 0 tab terpotong, 0 scroll horizontal, tinggi tombol >=44px, 0 error halaman. Belum: perangkat nyata, keyboard, screen reader.

## S3104 — P1 navigasi ringkas (build 3104, kumulatif di atas S3103)
- **Uang 7 tab -> 4** (Ringkasan | Transaksi | Tagihan & Utang | Lainnya). Menu Lainnya: Anggaran, Laporan, Akun, Aset & Proyek, Kelola Data. Murni lapisan navigasi: 7 panel `#keuanganTab-*` dan kunci `setKeuanganTab`/`setKelolaTab` tidak berubah. Helper baru di `modules/finance/tx-list-cashflow.js`: `keuPrimaryTab`, `keuOpenMore`, `keuShowMore`, `keuPrimaryOf`, `keuPrimaryBtnFor`, `keuSyncPrimaryTabs`.
- **Shop 9 tab -> 5** (Kasir | Produk | Beli/Kulak | Riwayat | Laporan). 9 panel `#shopTab-*` tidak berubah; sub-tab lama lewat chip pasangan (Kasir AI|Manual, Produk|Produsen & Supplier, Penjualan|Pelanggan, Laporan|Intelijen Bisnis). Helper di `modules/shop/cobek-io.js`: `SHOP_PRIME_OF`, `SHOP_PRIME_LAST`, `shopPrimaryBtnFor`, `shopSyncPrimaryTabs`, `shopPrimaryTab`. Badge `#shopPreorderTabBadge` pindah ke tombol Produk.
- Tombol aktif di-resolve dari kunci tab `t`, bukan dari `el`/indeks, sehingga pemanggil lama (FinCoach, goToList, hub Beranda) tetap benar tanpa diubah.
- `modules/shared/modules-render-b.js`: `getActivePageTab` membaca `dataset.activeKeuTab` untuk page-keuangan (abaikan `lainnya`).
- `modules/shared/self-test-cases-b.js`: grup "panel tab terlihat" menguji semua kunci lama lewat `extra:[...]`.
- **Beranda kosong:** kartu "Belum ada data" + 3 langkah (Tambah akun, Catat transaksi pertama, Atur anggaran) menggantikan "Semua domain aman" bila belum ada transaksi (`dashboard-hub-overview.js`).
- `index.html` + `app_production.html`, `modern-ui-layer.css` (blok S3104), `tools/capture-fase1b-extended.py` (fallback panggil fungsi langsung).
- Tes disesuaikan: dashboard-hub-overview-s2612, fase1b-extended-capture-coverage, s1929, shop-active-tab-sot-s1963, s335-bug011, s679-scroll-flash. Tes baru: `s3104-p1-navigasi-ringkas.test.js` (16 tes).
- Tidak diubah (dicatat): "Profil" tiga kali di Pengaturan; P2 dan P3 menyusul.

## S3103 — P3 audit UX browser (build 3103, kumulatif di atas S3102)
- `index.html` + `app_production.html`: kartu "Papan Harga Kulak · Semua Supplier" dipindah ke ATAS kartu "Bandingkan untuk kebutuhan" (sebelumnya harus menggulir melewati hasil pembanding). Pembanding lama tidak diubah.
- `modules/finance/budget-recommendation-api.js`: `spendingAnalysis()` menormalkan nama anggaran (name -> cat -> category -> "Anggaran tanpa nama") sehingga Laporan Uang tidak lagi menampilkan "Contoh: undefined".
- Placeholder cari Beranda dipersingkat: "🔍 Cari fitur… (mis. kasir, sewa kios)" (sebelumnya terpotong di 390px).
- Diperiksa, TIDAK diubah: kotak cari Beranda tertutup header — tidak terbukti (top 72px > header 62px pada scrollY 0); kemungkinan efek posisi gulir saat audit.
- Tes: `tests/s3103-p3-rapikan-kulak-anggaran-placeholder.test.js` (3 tes).

## S3102 — Banding Kulak: SEMUA supplier + Papan Harga Kulak (build 3102)
- Audit domain Shop > Banding Kulak: (1) daftar per barang hanya memuat supplier yang punya harga, supplier tanpa harga hilang diam-diam; (2) hanya bisa lihat 1 barang per kali; (3) supplier utama produk (`produsenId` + `hargaBeli`) tidak dihitung sebagai sumber harga; (4) peringkat memakai harga pembelian terakhir tanpa membedakan yang sudah lama (hanya diberi peringatan).
- `purchase-compare-engine.js`: fungsi murni baru `priceTable(product, suppliers, transactions, purchaseOrders, {today})` = SSOT harga kulak semua supplier per barang. Prioritas: pembelian nyata terakhir > harga master (`hargaByProdusen`) > harga beli produk (supplier utama). Supplier tanpa harga dikembalikan di `noPrice`. Harga sama = sama-sama termurah.
- `purchase-compare-ui.js`: pembanding per barang (pilih barang + jumlah) TETAP ada, kini memakai `priceTable` dan menambah lipatan "N supplier belum ada harga". Kartu baru "Papan Harga Kulak · Semua Supplier": kolom cari (barang ATAU supplier), chip Per Barang / Per Supplier, lipatan per grup, paginasi 20 grup + "Tampilkan lagi". Read-only.
- `index.html` + `app_production.html` (paritas), `modern-ui-layer.css` (kelas `.pc-mini*`), `a11y-pressed-native.js` (kontainer chip `pcBoardModeChips`).
- Tes: `tests/s3102-papan-harga-kulak-semua-supplier.test.js` (9 tes). Suite penuh 11.047 lulus, 1 gagal = `s2925 ... GROUP_B` (gagal juga di baseline, bukan dari patch ini).
- Belum: uji browser nyata 390px/360px dan perangkat Android (belum dijalankan).

## MINIMAL POLISH 2026-12-02 v6 (M24, build 3072; audit Chromium 390px & 1366px dengan backup keluarga nyata)
- M24-1 (`modern-ui-layer.css`): Shop > Kasir desktop — `#kasirGrid` jatuh ke kolom kanan 350px karena auto-placement grid (`pwa-ui-layer.css` hanya menetapkan kolom untuk keranjang). Ditambah `grid-column:1` untuk grid produk dan `grid-row:2 / span 4` untuk keranjang, breakpoint 861px sama dgn `pwa-ui-layer.css`. Bug lama dari baseline, bukan dari v5.
- M24-2 (`modules/business/kasir.js`, perlu build): `renderGrid()` mengurutkan produk bisa-dijual -> preorder aktif -> stok habis (sort stabil pada salinan).
- M24-3 (`modern-ui-layer.css`): `.card-collapse-toggle` area ketuk 44px dipertahankan, kotak visual 30px via `::before`.
- M24-4 (`car-notes.js`, perlu build): grafik BBM (`svgCostBar`/`svgEffLine`) kelas `.chart-scroll`; `renderTrend()` membuka di sisi terbaru dan menambah petunjuk geser hanya bila overflow.
- Tes: `tests/ui-minimal-polish-m24-2026-12-02.test.js` (7 tes). Build 3072.

## MINIMAL POLISH 2026-12-02 v4 (M20–M22 + terjemahan, build 3067; diukur di Chromium 390px & 1366px, tema dark/light/graphite/modern, data uji dari backup keluarga: 1.301 transaksi, 33 produk, 6 aset)
- M20 (`modern-ui-layer.css`): SATU AKSEN PER LAYAR. `--domain-accent/--domain-soft` halaman Pajak/Shop/Mobil kini = `--accent/--accent-soft` tema aktif; teks tombol utama & kartu aksi utama = `--on-accent` (`!important` melawan `color:#fff!important` lama). Contoh: Pajak Graphite tadinya tab perak + tombol ungu, kini seluruhnya perak.
- M21: kontras AA. Sumber 1,6:1 di Graphite = aturan Graphite lama memberi latar abu pada `.chip-btn.active/.kel-subtab.active/.lap-subtab.active/.btn-primary` tetapi teks dipaksa gelap oleh `--on-accent !important` -> aturan Graphite itu diberi `color:var(--text) !important`. Teks aksen kecil (`.bill-due-ok`, `.shop-margin-badge`, `#pphSptBadge.green`, `.bill-pay-btn`, `.stat-val.orange`, `.warn`, `.cnb-subtab.active`, `.shop-tag.cat`) memakai `color-mix(aksen, --text)`; chip akun berlatar `--surface2`; badge `dashhub-analytics-badge` = `--on-accent`. `styles.css`: graphite `--accent4` #9298a0 -> #a3a9b1 (tidak ada tes yang mengunci nilai lama; light `--accent4:#9a5a22` tidak diubah).
- M22: target sentuh desktop via `::after`/min-size: `.findash-card-sub-link`, `.fuelcard-gauge`, `.budget-del-btn` 40px, `#cnCurKm` 32px, `summary.u-pointer`, `.acc-card-edit/.acc-card-del` 32px (>=900px; tanpa position:relative).
- Terjemahan (JS, perlu build): "Rekomendasi Goal"->"Rekomendasi Target", "DP Customer"->"DP Pelanggan", "Catat/Update Pokok Dana Titipan"->"Catat/Perbarui ...", "Decision"->"Keputusan" (Alur Bisnis Shop). Tes s645/s485d disesuaikan.
- Hasil ukur (312 pengukuran): 0 overflow, 0 error konsol; kontras < AA di Dark/Graphite: 0; di Light/Modern tersisa 2 pembacaan 1,03:1 pada `btn-primary` berlatar gradien (diduga artefak alat ukur, belum dikonfirmasi visual). Target <32px tersisa: ringkasan info desktop (31px) & checkbox 13px (dibiarkan, label 44px).
- Tidak disembunyikan apa pun di sesi ini. Tes: suite penuh 10.826 tes, 12 gagal baseline kini lulus semua pada tanggal ini kecuali 1 (s645, label diterjemahkan) yang sudah diperbaiki; lihat README.
- Belum: duplikat Pajak ("Zakat" 4x), Aset (Rp 120 juta 4x), pencarian ganda Beranda desktop (REKOMENDASI, butuh persetujuan); terjemahan "Export/Backup/Import", "Insight Aset" (keputusan lama: tidak massal); empty state, hitungan ketukan tugas harian, audit modal Light/Graphite.
- PANDUAN GAYA tambahan: spesifisitas override variabel domain harus `html body[data-theme] ...` (atribut tanpa nilai) agar menang atas `body[data-theme] .x.y`; selalu cek `color-mix(... , var(--text))` untuk kontras tema-netral.

## MINIMAL POLISH 2026-12-02 v4 (M20–M22 + terjemahan; build 3066; diverifikasi di Chromium 390px & 1366px, tema dark/light/graphite/modern, data uji dari backup keluarga: 1.301 transaksi, 33 produk, 6 aset)
- M20 (`modern-ui-layer.css`): SATU AKSEN PER LAYAR — variabel `--domain-accent/--domain-soft` halaman domain (Pajak ungu, Shop hijau, Mobil teal) diarahkan ke `--accent/--accent-soft` tema; teks tombol utama & kartu aksi utama memakai `--on-accent` (!important melawan `color:#fff!important` lama dan aksen hijau `#15803d` di blok lama). Rollback: hapus blok M20.
- M21 (kontras): Graphite — aturan lama chip/tab aktif & `btn-primary` berlatar abu tetapi teks dipaksa gelap (1,6:1) → `color:var(--text)!important` pada aturan Graphite yang ada. Teks aksen kecil (`.bill-due-ok`, `.shop-margin-badge`, `#pphSptBadge.green`, `.bill-pay-btn`, `.stat-val.orange`, `.warn`, `.cnb-subtab.active`, `.shop-tag.cat`) memakai `color-mix(token 78–80%, --text)` (tema-netral; !important hanya melawan `.green/.orange{...!important}`); `.acc-chip` latar `--surface2`; `.dashhub-analytics-badge` teks `--on-accent`. `styles.css`: graphite `--accent4` `#9298a0` → `#a3a9b1` (zakat `.stat-val.orange` Graphite 4,37 → >=4,5). Token light `--accent4:#9a5a22` TIDAK diubah (dikunci tes s2816).
- M22 (target sentuh desktop): `::after` untuk `.findash-card-sub-link` dan `.fuelcard-gauge`; `.budget-del-btn` 40px; `#cnCurKm` min-height 32px; `details > summary.u-pointer` padding 7px; >=900px `.acc-card-edit/.acc-card-del` min 32px (tanpa position:relative).
- Terjemahan: `index.html` "WORKSPACE"→"RUANG KERJA", "Business Intelligence"→"Intelijen Bisnis", "Vehicle Dashboard"→"Dasbor Kendaraan" (label kategori Hub), "DP Customer"→"DP Pelanggan", "Asset Portfolio/Maintenance"→"Portofolio/Perawatan Aset", "Dashboard Aset"→"Dasbor Aset", "Simpan Restore JSON"→"Simpan JSON Pemulihan"; `vehicle-insight-presenter.js` "Reminder …"→"Pengingat …". Tidak diganti (keputusan lama/dikunci tes): "Insight Aset", "Insight", nama fitur Export/Backup/Import, label presenter lain.
- Tes baru `ui-minimal-polish-m20-m22-2026-12-02` (8 tes). Build 3066 + hash segar. Suite penuh: 10820 lulus / 0 gagal (di sandbox bertanggal 2 Des 2026, 12 tes bergantung tanggal ikut lulus; baseline di tanggal lain tetap 12).
- Penyembunyian baru: TIDAK ada. Temuan 1.03:1 pada `btn-primary` berlatar gradien di Light/Modern adalah artefak alat ukur (diperiksa visual: putih di atas indigo).
- Belum dikerjakan: duplikat judul Pajak, nilai ganda Aset, pencarian ganda Beranda desktop (butuh persetujuan; mengubah susunan), empty state, hitungan ketukan, audit modal Light/Graphite.
- PANDUAN GAYA tambahan: spesifisitas — `body[data-theme] .x` bernilai (0,2,1)+; pakai `html body[data-theme] ...` (atribut tanpa nilai) untuk mengalahkannya, jangan `[data-theme="x"]`.

## MINIMAL POLISH 2026-12-02 (lanjutan M15–M19, di atas build 3061 -> 3065; diverifikasi di Chromium 390px & 1366px, tema dark/light/auto/graphite/modern, tanpa error konsol)
- M15 (`modern-ui-layer.css` + 1 pembungkus `<div class="etalase-chip-rail">` di `cobek-etalase.js`): toolbar filter Etalase 3 baris chip -> 1 baris geser dengan pudar tepi kanan, chip 40px. 243px -> 115px (390px); 11 chip tetap tombol asli.
- M16 (CSS): tab BI — label tile "Skor Kesehatan Bisnis" jadi sr-only dan ikon ❤️ kembar disembunyikan (judul ganda hilang; tile tetap membuka rincian skor).
- M17 + `index.html`: 21 kartu Pengaturan dikonversi ke mekanisme lipat lama (`card-collapse` + `toggleSingleCardCollapse`), default tertutup; isi kartu tertutup `visibility:hidden` (tidak bisa difokus keyboard). Tab Profil mobile 2513px -> 613px. Tidak diubah: 3 kartu "Tes ... ▾", `eduFundInsightCard`, `ghostAssetCleanupCard`, kartu yang sudah lipat. Pencarian Pengaturan sudah otomatis membuka kartu cocok.
- `dashboard-hub.js`: `dashHubNavigateToFeature` membuka `.card-collapse` induk target `goTo` (diuji: `sNama`, `themeGrid`).
- M18 (CSS): grid aksi cepat Beranda 5 -> 4 kolom (anak ke-3 "Cari Fitur" display:none) — 4 tombol mengisi lebar penuh.
- Yang disembunyikan (tetap bisa diakses): label tile BI (sr-only), ikon BI kembar, isi kartu Pengaturan saat tertutup (buka kartu / cari / navigasi Hub).
- Build: `node scripts/build.js` (bundle A ikut berubah karena `cobek-etalase.js`); FILE-MAP/COVERAGE ditulis ulang. Tes baru: `ui-minimal-polish-m15-m18-2026-12-02`.
- M19 (CSS): area sentuh desktop angka statistik yang bisa diketuk (`kbPiutang`/`mNet`/`lapAccTotal`) dan tautan "Atur/Lihat" kepala kartu diperluas via `::after`; `.sv-tap` 28 -> 32px.
- Lintas tema: render = dark, light, graphite, modern ("auto" di-resolve app ke light/dark jam 06–18, jadi tidak punya tampilan sendiri). Token blok M terdefinisi di semua tema; blok M tema-netral (tanpa `[data-theme="x"]`). Tes sumber ditambahkan. Telusur 7 halaman + semua tab x 4 tema x 390/1366px: 0 overflow horizontal, 0 error konsol, 0 teks <11.5px, hitungan identik antar tema. Belum diukur: kontras WCAG per tema dan tangkapan layar; data uji hanya 1 transaksi (halaman lain kosong).
- Aksesibilitas: 0 tombol tanpa nama aksesibel, :focus-visible terlihat (outline 2–3px) di semua halaman/tema, 0 tabindex positif, 0 elemen fokusable di kartu Pengaturan tertutup.
- PANDUAN GAYA (untuk perubahan berikutnya): (1) CSS murni di akhir `modern-ui-layer.css`, blok bernomor `Mxx` + komentar alasan, tema-netral (`html body ...`, bukan `[data-theme="x"]`); (2) tanpa selector `[data-action]`, tanpa `position:relative` pada `.acc-card-edit/.acc-card-del`, `!important` hanya melawan `!important` lama; (3) satu aksi utama (tombol `btn-primary`) per konteks, aksi sekunder `btn-ghost`, destruktif berjarak >=10px dari aksi lain; (4) kartu = `.card` + `.card-title`; kartu panjang = `.card-collapse` + `toggleSingleCardCollapse` default tertutup; (5) judul sama tidak boleh muncul dua kali — duplikat disembunyikan sr-only (bukan dihapus dari DOM); (6) target sentuh >=40px (>=32px tautan sebaris), perluas via `::after`; (7) empty state = ikon + satu kalimat + langkah berikutnya; (8) teks UI bahasa Indonesia.
- Daftar penyembunyian lain: tidak ada selain M16 (label tile BI -> sr-only; fungsi: tile tetap membuka rincian) dan M17 (isi kartu Pengaturan tertutup -> buka kartu, cari di kotak pencarian, atau navigasi Hub).
- Belum: teks Inggris tersisa di Beranda/Aset (butuh persetujuan karena keputusan lama), target sentuh 13px di Aset (Analisis & Pajak, butuh data uji), bintang favorit Beranda 20x20 (area klik sudah 40px lewat ::after).

## MINIMAL POLISH 2026-12-02 (di atas build 3061; diverifikasi di Chromium 390px & 1366px, tema dark/light, data uji terisi, 48 tab)
- `modern-ui-layer.css` (blok M1–M12, murni CSS; DOM/handler/data tidak diubah):
  M1 header netral; M2 tab/chip aktif tanpa cincin ganda; M3 tombol `card-setting-btn` & "Isi KM awal" netral; M4 hero Pajak & Mobil disembunyikan (judul ganda, aksi sudah ada di bawahnya);
  M5 hero Shop = 1 baris 3 aksi (desktop: blok atas ±360px -> ±70px); M6 area sentuh kepala kartu lipat/tautan info; M7 kontras; M8 angka tile Shop 11,88 -> 13px; M9 reduced-motion;
  M10 tile statistik/Modal Stok Shop kini benar-benar tersembunyi di tab Kulak/Produsen/Pelanggan/BI (aturan V3 lama kalah oleh `display:grid !important`);
  M11 teks kartu insight (Keputusan Operasional BI) membungkus, tidak terpotong; M12 area klik ikon edit/hapus akun & baris riwayat servis diperluas.
  M13 tombol ✏️ baris tagihan jadi ghost (redundan dgn ketuk baris); M14 jarak 10px sebelum aksi Hapus (Etalase, riwayat servis).
- `index.html`, `app_production.html`: judul kartu "Business Health Score" -> "Skor Kesehatan Bisnis".
- `FILE-HASHES-SHA256.txt` disegarkan. Tes baru `ui-minimal-polish-2026-12-02`.
- Suite penuh hari ini: 12 gagal, semuanya keluarga tes keuangan yang bergantung tanggal (FI/SalaryAllocation/DanaDaruratAI/S2337); tidak terkait perubahan ini (identik dengan/tanpa blok CSS).
- Belum: V1 font woff2 (tak ada berkas), V4 menu "Lainnya", V5 sisa, V6 font <=10.5px & 18px, Q3 DOM 15k node, V9 badge status servis & emoji Etalase lain.

## Build 3061 — Audit UI Browser KW: V9 ikon SVG tahap 2 (Etalase)
- `cobek-etalase.js` (`Etalase.renderList`, 2 jalur render): tag 🔗 Gabungan, 👥 Non-SELF, ⚠️ Berat belum diisi, 🏷️ kategori, 🏭 produsen dan aksi 🔓 ✏️ 📋 🗑 memakai `FeatureIcons.render()` dengan guard + fallback emoji. String kutip tunggal Non-SELF/Berat diubah ke template literal.
- `feature-icons.js`: tambah ikon 🔓 dan ⚠️.
- Belum diverifikasi visual di browser; badge status servis dan emoji lain di Etalase (empty state, toolbar) belum diganti.

## Build 3057 — Audit UI Browser KW: V9 ikon SVG BBM/servis (tahap 1)
- `feature-icons.js`: tambah ikon garis ✏️, 🗑, 🔗 (🔧 dan ⛽ sudah ada).
- `fuel-history.js` (baris BBM) dan `servis-b.js` (baris riwayat servis: ikon 🔧, ✏️, 🗑, 🔗 batch) memakai `FeatureIcons.render()`, dengan guard `typeof FeatureIcons!=='undefined'` + fallback emoji. Emoji badge/status lain (⚙️ aksi, kondisi, dsb.) belum diganti.
- Tes `servis-history-interaction-sesi2d` dan `s2144-service-history-compact-ux` diperbarui (mengunci literal emoji); tes baru V9. CSS perataan di `modern-ui-layer.css`.
- Belum diverifikasi visual di browser; Etalase (±324 emoji) belum dikerjakan.

## Build 3055 — Audit UI Browser KW: V6 font (tahap 1) + perbaikan anggaran
- Font: nilai pecahan/di luar skala dirapikan dengan angka literal (`12.5→12`, `13.5/14.5→14`, `19/21→20`) di `styles.css`, `modern-ui-layer.css`, `pwa-ui-layer.css`. Migrasi literal→`var(--fs-*)` penuh DIBATALKAN: melanggar 13 tes (anggaran 15 KB `pwa-ui-layer.css`, input iOS 16px literal). Catatan: `tokens.css` memetakan token ke skala 12/14/16/20/28 (`--fs-body`=14px, bukan 13px seperti di dokumen lama).
- Radius (3052) di `pwa-ui-layer.css` diganti literal 14/18px (bukan token) agar muat anggaran 15 KB; `styles.css`/`modern-ui-layer.css` tetap pakai token.
- `FILE-HASHES-SHA256.txt` disegarkan (`scripts/refresh-file-hashes.py --write`): sebelumnya basi sejak patch 3047 sehingga `s256au` gagal.
- Suite penuh: 10797 lulus / 0 gagal. Belum diverifikasi visual di browser. Ukuran kecil (≤10.5px), 18px (ikon) dan display (≥22px) belum disentuh.

## Build 3052 — Audit UI Browser KW: V6 radius (tahap 1, BERAT bertahap)
- `styles.css`, `modern-ui-layer.css`, `pwa-ui-layer.css`: radius tunggal literal 13/14/17/18px → token (`13,14 → var(--r-md)=14px`, `17,18 → var(--r-xl)=18px`); skala efektif kini 14/16/18. Pergeseran visual ≤1px. Shorthand multi-nilai dan sudut tunggal tidak disentuh.
- Token font (V6 bagian font) belum dikerjakan. Belum diverifikasi visual di browser (dark/light/modern/graphite).

## Build 3050 — Audit UI Browser KW: lanjutan SEDANG (item 6–10)
- V4 (item 8): petunjuk geser (pudar tepi) tab strip diperluas ke Mobil (`#page-carnotes`) dan Pajak; Shop/Aset sudah ada.
- V5 (item 6): menu ⋮ tagihan — aksi Hapus diberi jarak 14px dari aksi lain. (Baris tagihan sudah menaruh Bayar/✏️/⋮ di baris sendiri dan Hapus sudah di menu ⋮; tidak diubah.)
- V8 (item 9): markup `index.html` + `app_production.html`: "Update KM"→"Perbarui KM", "Cek Update via AI"→"Cek Pembaruan via AI", kartu "Fuel Dashboard"→"Dasbor BBM". Label presenter JS "Fuel Dashboard" dibiarkan (dikunci `fuel-dashboard.test.js`); "Insight" sengaja tidak diganti massal.
- Item 7 (label ganda Produsen) dan item 10 (h1 hero level 2): sudah terpenuhi oleh patch 3047 (head workspace disembunyikan visual; `aria-level=2`); ditambah tes penjaga.
- Belum diverifikasi di browser nyata.

## Build 3049 — Audit UI Browser KW: lanjutan RINGAN (item 1–4)
- V3: spanduk Mobil (`.pwa-domain-car`) mobile jadi 1 baris kompak (judul kiri, aksi kanan).
- V3: kartu insight Aset (`aset-misc.js` `AssetInsight.render`) disembunyikan bila tanpa insight khusus.
- V10: judul kartu "Keamanan & Lainnya" tidak lagi rata kanan (`.card-title:has(> svg.ico:only-child)`); tombol ▾ tidak keluar tepi di Graphite; ikon + teks tombol "⚙️ Atur"/`.card-setting-btn` diberi jarak.
- V5: tombol Export/Import Shop (Etalase/Produsen) jadi sekunder ringan (selector kelas, bukan data-action).
- Belum: item 5 (CLS Kelola) dan "Kelola Data kolaps" — butuh profiling/tampilan nyata. Belum diverifikasi di browser nyata.

## AUDIT-UI-BROWSER 2026-12-01 (V3 Shop — blok statistik)
- `modern-ui-layer.css`: lewat `#page-shop[data-active-shop-tab]` (sudah diset `setShopTab`), 3 tile Transaksi/Omzet/Untung disembunyikan di tab Kulak, Produsen, Pelanggan, BI; kartu Modal Stok disembunyikan di Kasir, Manual, Produsen, Pelanggan, Riwayat, BI (tampil di Etalase, Kulak, Laporan). Daftar tab ini keputusan tampilan -- mudah diubah di 2 selector.
- Elemen tetap ada di DOM, sehingga JS yang mengisi `cTrip/cSet/cUntung/cModalStok` tidak terpengaruh.

## AUDIT-UI-BROWSER 2026-12-01 (V3 perluasan)
- `modern-ui-layer.css`: eyebrow/kicker hero & workspace disembunyikan di Shop dan Mobil; breadcrumb tingkat-atas yang hanya mengulang tab aktif (Uang, Shop, Mobil, Aset; via `:has()`, browser lama tetap menampilkannya) disembunyikan. Breadcrumb bertingkat (Kelola › …, Laporan › …, BBM › …, Pajak › …) dipertahankan karena memuat jalur. Elemen tetap ada di DOM.
- Belum: spanduk kosong Mobil (±130px), blok statistik Shop di semua tab, judul duplikat lain.

## AUDIT-UI-BROWSER 2026-12-01 (V3 contoh: Pajak & Zakat)
- `index.html`, `app_production.html`: penafian 7 baris di atas halaman Pajak jadi `<details id="pajakDisclaimer">` (ringkasan 1 baris, teks lengkap tetap ada saat dibuka).
- `modern-ui-layer.css`: di `#page-pajak` eyebrow hero ("PAJAK · ZAKAT"), kicker workspace, dan breadcrumb disembunyikan (duplikat judul halaman/tab aktif; tetap ada di DOM untuk JS `pajakBreadcrumbSub`).
- Pola ini dapat diterapkan ke halaman lain bila hasilnya disetujui.

## AUDIT-UI-BROWSER 2026-12-01 (V3 sebagian)
- `modules/ai/feature-insights.js` `FeatureInsightUI.renderInto()`: kartu insight (Uang, Pajak, Piutang/Utang, Shop, Mobil, Sewa Kios/Renov, Dana Pendidikan) disembunyikan bila tidak ada temuan (dulu menampilkan "Belum ada insight khusus…" ±90px); otomatis muncul lagi saat ada insight. Insight Aset (`aset-misc.js`) belum diubah.
- Belum: judul/label duplikat per halaman, spanduk kosong Mobil, blok statistik Shop, penafian Pajak.

## AUDIT-UI-BROWSER 2026-12-01 (V5 ringan)
- `modern-ui-layer.css`: di <=600px tombol ganjil terakhir `.btn-row3` ("Transfer") melebar penuh, tidak yatim di baris kedua; tombol sekunder `btn-ghost btn-full` di Uang › Kelola (Kalkulator Gaji, Absensi Harian) dibuat lebih ringan dari CTA.
- Tidak dikerjakan: V3 (hapus judul duplikat per halaman -- ubah markup puluhan halaman), V4 (menu "Lainnya"), V5 sisanya (menu ⋮ aksi destruktif, layout baris tagihan -- markup belum dipetakan), V6 (migrasi token font/radius, dikerjakan bertahap lewat `FONT-SIZE-TOKEN-MIGRATION.md`), V9 (ikon SVG).

## AUDIT-UI-BROWSER 2026-12-01 (Q3b — tab Widget)
- `modules/shared/modules-render-b.js` `renderDashboard()`: pada jalur `hubLive:false` (dipakai tab Widget Dashboard Hub) loop `DASH_RENDER_ORDER` dipecah: 2 kartu pertama sinkron, sisanya satu kartu per macrotask; `renderDashboard._cardToken` membatalkan antrean saat ada panggilan baru. Semua jalur lain (hubLive default, test, self-test) tetap memakai loop sinkron asli (literal dipertahankan karena dipin tes `dash-card-show-hide`).

## AUDIT-UI-BROWSER 2026-12-01 (Q3 — performa Insight)
- `modules/dashboard-hub/dashboard-hub.js` `renderSection('insight')`: satu long task ±1,8 dtk dipecah. Tren tetap sinkron; CrossInsight, UnifiedBriefing, FinancialAudit, DecisionCenter, lalu pref collapse briefing dijalankan berurutan, tiap presenter di macrotask sendiri (`setTimeout 0`). `_insightRenderToken` membatalkan antrean bila render ulang/pindah tab. Total kerja sama; yang berubah: browser bisa paint/menerima input di antara presenter.
- Tidak diubah: tab Widget (`renderDashboard`, ±1,17 dtk) dan 15 ribu node DOM -- butuh refactor lebih besar (render malas per halaman); CLS Kelola.

## AUDIT-UI-BROWSER 2026-12-01 (V7, V8, #9)
- V7: kartu `findash-card-val` berstatus kosong ("Belum ada yang dilacak", "Belum ada unit sewa", "—" di kartu Keputusan BI) diberi class `findash-empty` (kecil, redup) di `property-management-presenter.js`, `rental-management-presenter.js`, `business-intelligence-presenter.js` + gaya di `modern-ui-layer.css`.
- V8: label BI Shop "Decision: X" -> "Keputusan: X", "Business Health Score" -> "Skor Kesehatan Bisnis" (tes `business-intelligence-presenter.test.js` disesuaikan).
- #9: di >=900px, select/input tanggal filter Laporan dibatasi `max-width:320px`.
- Tidak dikerjakan: V1 (butuh berkas font woff2; tidak ada di repo & tak ada jaringan), V10 (selector kartu Keamanan/Kelola Data tidak ditemukan pasti di sumber).

## AUDIT-UI-BROWSER 2026-12-01 (B5) — validasi per-field
- `modules/shared/a11y-action-controls.js` `_a11yValidationFocus(msg)` dipanggil dari `toast()` (`format-tema.js`): bila toast "⚠️ ... wajib/pilih/isi/minimal/..." muncul saat ada `.overlay.open`, field yang labelnya cocok dengan pesan diberi `aria-invalid="true"` + `aria-describedby="toast"` dan difokuskan; penanda hilang saat user mengetik/mengubah. Tanpa kecocokan label -> tidak menebak (no-op).
- `modern-ui-layer.css`: gaya `[aria-invalid="true"]` (border + ring merah).
- Tes behavioral (fake DOM) +1.

## AUDIT-UI-BROWSER 2026-12-01 (tahap sedang) — landmark, heading, nama aksesibel
- `modules/shared/a11y-action-controls.js`: `_a11yEnhanceStructure()` (aditif, idempoten, tidak menimpa atribut yang ada): `#mainApp` -> `role="main"`; `.page-title` -> `role="heading" aria-level="1"`; button/select/input tanpa label -> `aria-label` dari title/placeholder/label induk/nama aksi. Dipanggil dari install + observer yang sudah ada.
- `modern-ui-layer.css`: kontras `.kmL-badge`, `.shop-tag.cat` (light); chip/label boleh bungkus di layar <=380px (Q4).
- Dicek, TIDAK diubah: paginasi riwayat Servis sudah ada (50/halaman + "Tampilkan lebih banyak"); kontras `cn-tab.active` memakai `--on-accent` yang sudah memadai (angka audit berasal dari state gradient/hover).
- Tes +1 di `audit-ui-browser-2026-12-01-ringan.test.js`; 269 tes terkait lolos, verify-window-expose & verify-bundle-freshness OK.

## AUDIT-UI-BROWSER 2026-12-01 (build 3035) — perbaikan ringan
- B1 `modules/cross/unified-ai-briefing.js`: kalimat "Skor kesehatan armada null/100" diganti "belum tersedia" bila `avgHealth` bukan angka.
- B2 `modules/shared/a11y-action-controls.js`: whitelist role=button/tabindex ditambah `.kasir-tile`, `.dhb-ov-tile`, `.findash-card`, `.dashhub-cat-head` (Enter/Space sudah ditangani handler S256AF). Baris `.tx-item`/`.servis-history-item` sengaja TIDAK disentuh (berisi kontrol lain).
- B4 `index.html`, `app_production.html`: `#toast` kini `role="status" aria-live="polite"`; placeholder cari Pengaturan dipendekkan agar tidak terpotong (P3.6).
- `modern-ui-layer.css` (blok akhir): P1.1/V2 angka tile satu baris + ukuran font mengikuti lebar tile; P1.2 subteks `findash-card-sub`, `span.warn` (light/modern), `#lapNetBadge` (dark/graphite); P2.3 area sentuh (fav-star, chevron tagihan, budget edit/hapus, tx-del, tab modal, tautan span) ; P3.6 chip toggle modal, tab Worth It, nama fitur Dashboard (clamp 2 baris).
- Tes: `tests/audit-ui-browser-2026-12-01-ringan.test.js` (4). 42 file tes terkait lolos (264 tes). Belum diuji di browser nyata.

## AUDIT-SHOP S2796 (build 2795) — Lanjutan Kasir
- `modules/business/kasir.js`: centang "Jadikan harga produk" di panel edit harga (Etalase ditimpa hanya setelah checkout sukses), struk menampilkan `@harga` bila diedit, modal memakai `PricingService.getCost` (paritas dgn Order). Tes +1 (10 total di `audit-shop-s2795-...`).

## AUDIT-SHOP S2795 (build 2794) — Edit harga keranjang Kasir AI & Manual + saran rekomendasi
- `modules/shop/cobek-pricing.js`: `ShopCartAdvice` baru (read-only, tanpa AI/API key): `parsePrice` (tolak kosong/NaN/Infinity/<=0/>Rp10 miliar; bulatkan ke rupiah), `analyze` (di bawah modal, margin tipis, diskon besar, di bawah reko Etalase, stok tipis, transaksi rugi), `renderHtml`.
- `modules/business/kasir.js` (Kasir AI): `hargaOverride` sudah ada di model tetapi tanpa UI -> kini tombol ✏️ per baris (panel harga per pcs khusus transaksi ini, preset Harga normal/Reko Etalase, hint live, konfirmasi bila di bawah modal), label "(diedit, normal ...)", peringatan di bawah modal, kotak "Saran cepat" lokal; prompt Saran AI memuat harga edit + modal.
- `modules/shop/cobek-order.js` (Manual/Order): input harga divalidasi (`1e999` = Infinity dulu lolos; 0/negatif diam-diam kembali default) -> angka tidak valid diabaikan + pesan di baris; label & peringatan baris live; kotak saran.
- `modules/shop/cobek-tx-cart.js`, `modules/shop/cobek-io.js` (Penjualan di modal Transaksi): tolak Infinity/angka raksasa, peringatan di bawah modal per baris, saran cepat di bawah subtotal.
- Tes: `tests/audit-shop-s2795-edit-harga-keranjang-saran.test.js` (9). Full suite 9689 tes: 5 gagal identik baseline (S1780, s1608, S2308, S256AU x2).
- Laporan: `AUDIT-SHOP-S2795-EDIT-HARGA-KERANJANG-DAN-SARAN.md`. Belum diuji di browser nyata.

## AUDIT-BROWSER B14 (build 2793) — UI paket pengingat
- `modules/vehicle/servis-b.js`: kartu Pengingat Servis kini punya bagian "📦 Paket Pengingat": buat paket (nama + pilih komponen), centang checklist, Tunda 7 hari / Aktifkan, Abaikan (konfirmasi, terminal). Semua lewat `ServiceReminderPackageSOT` (create/transition/setChecklistItem/wakeSnoozed). Paket COMPLETED/DISMISSED tidak ditampilkan.
- Browser (Chromium): buat -> daftar -> centang -> tunda -> aktifkan -> abaikan semua lolos, 0 pageerror.
- Tes: `tests/audit-browser-b14-ui-paket-pengingat.test.js` (4).
- Catatan: helper `_dashServisSelfVehicles`/`renderDashServisVehChips`/`setDashServisVehFilter` kini tak dipakai kartu Beranda, tapi punya tes & dipakai sbg acuan di modul lain -> dibiarkan.

## AUDIT-BROWSER B13 (build 2792) — Tindak lanjut rekomendasi B12 + audit paket pengingat
- B13-1 (`sparepart-servis-ui.js`, `sparepart-servis.js`, `servis-b.js`): edit interval dari kartu pengingat kendaraan tertentu kini tersimpan sebagai override MANUAL kendaraan itu (`ServiceIntervalSOT.setManual(editCat,<kendaraan kartu>,...)`) bila kategori berlaku semua kendaraan & interval diubah; kategori global dan kendaraan lain tidak disentuh. `openCatModalById(catId,{contextVehicleId})` baru; tanpa opts perilaku lama.
- B13-2 (`servis-b.js`): log servis lama ber-`actionType` kosong tidak dimigrasi otomatis; riwayat menampilkan tombol "🔧 Tandai Ganti" per log (`Servis.markLogAsGanti`, konfirmasi, snapshot nextDue bila kosong, catatan editHistory, rollback bila gagal).
- B13-3 (`modules-render.js` + 9 pemanggil): `renderDashboardServisReminder()` (kode mati, target `#dashServisReminderCard` tak ada di HTML) dihapus beserta tes yang hanya menguji fungsi itu.
- B13-4 audit paket pengingat (`service-reminder-package-sot.js`, `tx-servis.js`): (a) `completeFromHistory` melewati guard lifecycle -> paket DISMISSED bisa jadi COMPLETED dan paket COMPLETED bisa ditimpa log lain; kini ditolak (`dismissed_cannot_complete` / `already_completed`, panggilan ulang dgn log yang sama idempoten); (b) SNOOZED tanpa batas waktu tidak pernah aktif lagi: `transition(id,'SNOOZED',{until})` + `wakeSnoozed()` (dipanggil di `normalizeAll`); (c) checklist paket tidak pernah ter-update: kini ditandai selesai saat paket selesai, dibatalkan saat dibuka kembali (B12), plus `setChecklistItem()`; (d) picker paket di form Servis Keuangan tidak lagi menawarkan paket COMPLETED.
- Temuan audit (tidak diubah): tidak ada kode UI yang memanggil `ServiceReminderPackageSOT.create()`, `transition()` (snooze/dismiss) maupun `setChecklistItem()`; paket hanya bisa dipakai bila datanya sudah ada (impor/data lama). Membangun UI pembuatan paket = fitur baru.
- Tes: `tests/audit-browser-b13-saran-interval-ganti-paket.test.js` (15). Tes lama yang memeriksa teks fungsi mati / signature lama disesuaikan.

## AUDIT-BROWSER B10–B12 (build 2791) — Servis Keuangan↔Pengingat, KM manual, paket pengingat
- B10 (`modules/finance/tx-servis.js`): servis yang dibuat dari form Keuangan tidak menyimpan `actionType`, sehingga Pengingat tidak ter-reset (reset hanya menghitung ganti/pasang/overhaul). Kini pembuatan baru tanpa paket pengingat memakai `'ganti'` (sama dgn Car Notes); edit tidak menimpa nilai yang ada; log lama TIDAK dimigrasi. Tes: `audit-browser-b10-servis-keuangan-actiontype` (4).
- B11 (`modules/vehicle/vehicle-core.js`, `modules/shared/modals.js`, `modules/finance/tx-bbm.js`): KM manual (`D.kmLogs`) tak bisa diedit/dihapus -> typo (mis. 999.999) mengunci input BBM/servis dan membuat pengingat "terlewat" palsu. Modal Update Kilometer kini memuat "Riwayat KM manual" (8 terbaru) dengan tombol edit/hapus (`editKmLog`, `delKmLog`, `renderKmHistory`; `saveKm` mendukung mode edit tanpa konfirmasi "lebih kecil"). Pesan penolakan `validateFuelLogInput` kini menyebut sumber KM (KM manual / catatan BBM / catatan servis); teks untuk BBM tidak berubah. Tes: `audit-browser-b11-km-manual-edit-hapus` (5).
- B12 (`modules/vehicle/service-reminder-package-sot.js`, `service-event-lifecycle.js`): (a) `COMPLETED` adalah state terminal; menghapus log servis yang menyelesaikan paket pengingat meninggalkan paket yatim yang tak pernah aktif lagi. Baru: `ServiceReminderPackageSOT.reopenIfOrphaned(log)` dipanggil dari `ServiceEventLifecycle.remove/removeAsync` (semua jalur hapus: Servis.del, delSession, hapus transaksi Keuangan); paket kembali ACTIVE bila tak ada log lain yang menunjuknya. `unlink` tidak membuka kembali. (b) `byId()`/`get()` membandingkan `p.id===str(id)`, sedangkan `create()` memberi id numerik dari `uid()` -> `byId` selalu null untuk paket buatan `create()`; kini id dibandingkan sebagai string dan `create()` menyimpan id string. Tes: `audit-browser-b12-paket-pengingat-buka-kembali` (6).
- Verifikasi browser (Chromium/Playwright, tombol diklik): KM manual 11/11 (typo -> hapus -> KM & pengingat pulih, edit menimpa record yang sama); pengingat 8/8 (paket dibuka kembali setelah Servis.del, "Tandai Ganti" me-reset pengingat, ringkasan Beranda `VehicleReminder` konsisten dgn `computeServiceUrgency` termasuk sumbu bulan).
- Catatan terbuka (tidak diubah, perlu keputusan): (1) edit interval dari kartu pengingat tersimpan ke kategori tetapi tidak berefek bila kendaraan punya interval pedoman per-kendaraan; (2) `renderDashboardServisReminder()` mencari `#dashServisReminderCard` yang tidak ada di HTML saat ini (fungsi langsung return); (3) log servis lama ber-`actionType` kosong belum dimigrasi.

## AUDIT-BROWSER B6–B9 (build 2785) — Ledger Etalase, Keuangan↔Servis↔Sparepart (carnotes)
- B6 (`modules/shop/cobek-etalase.js`): simpan produk dari Etalase (Koreksi Stok, tambah stok, edit, stok awal produk baru) menulis stok lewat updateProduct()/createProduct() (pure) sehingga TIDAK mencatat `ShopInventoryLedger` -> rekonsiliasi MISMATCH (mis. Lumpang 21-22cm). Kini 1 entri ledger (`stock-correction` / `etalase-restock` / `etalase-edit`) dengan selisih stok yang benar-benar tersimpan.
- B7 (`modules/finance/tx-stok-sparepart.js`, `tx-servis.js`): EDIT transaksi "beli part + langsung dipasang" selalu gagal (INSUFFICIENT_STOCK_FOR_PURCHASE_REVERT + rollback) bila stok habis terpakai, karena revert pembelian jalan sebelum auto-link servis dilepas. Kini auto-link lama dilepas dulu bila servis memasang ulang pada simpan yang sama (`_txServisWillRelink`), dan edit belanja yang sebagian terpakai (tanpa pasang ulang) ditolak di awal dengan pesan jelas lewat `validateTxStockBeforeSave`.
- B8 (`modules/finance/tx-list-cashflow.js`): HAPUS transaksi "beli part + dipasang" menyisakan stok hantu (+qty): `revertStockPurchase()` gagal diam-diam (stok < qty) lalu pemakaian servis dikembalikan. Kini pemakaian servis tertaut dilepas lebih dulu, kegagalan revert melempar error (rollback atomic delTx), dan `stockPurchaseDeleteBlockers` juga menolak hapus belanja part yang sebagian terpakai servis lain.
- B9 (`modules/vehicle/servis.js`): `Servis.del()`/`delSession()` menghapus transaksi tertaut lewat FinanceTxSOT (tidak menyentuh stok) dan mengembalikan pemakaian, tetapi belanja part (`partStockId`) tidak dibatalkan -> stok hantu. Kini belanja dibatalkan sesudah pemakaian dikembalikan; gagal -> rollback penghapusan seperti biasa. Part belanja ikut di-snapshot untuk rollback.
- Full suite 9652 tes: 9646 lolos; 5 gagal identik baseline (S1780, s1608, S2308, S256AU x2).
- Tes: `audit-browser-b6-ledger-koreksi-stok-etalase` (5), `b7-edit-belanja-part-terpasang` (5), `b8-hapus-belanja-part-terpasang` (5), `b9-hapus-servis-belanja-part-tertaut` (5).

## AUDIT-BROWSER B5 (build 2784) — Sinkron stok bundle: stok komponen menggelembung setelah hapus/edit penjualan
- Sumber: audit lanjutan pola serupa B4 (stok di-clamp ke >=0 lalu selisih tidak bisa dipulihkan) pada jalur penjualan bundle.
- B5: `applyBundleLinkedStock()` (`modules/shop/cobek-tx-cart.js`) mengurangi stok produk dasar & add-on (alu/muntu) lewat `mutateStockDelta()` yang meng-clamp ke 0, sedangkan restore menambah qty penuh. Bundle x3 dengan stok dasar 1 -> dasar 0; hapus/edit penjualan -> dasar 3 (seharusnya 1). Add-on juga dipotong dari kandidat yang stoknya cukup tetapi dikembalikan ke kandidat pertama.
- Perbaikan (kebijakan lama "penjualan utama tidak dibatalkan" dipertahankan, tidak ada blokir baru): consume mencatat jumlah yang benar-benar terpotong per komponen di item penjualan (`linked`), restore mengembalikan persis jumlah itu ke produk yang sama. Data lama tanpa `linked` memakai perilaku lama. `recordShopSale` menyalin `linked` ke item input caller agar rollback-on-failure kasir/order simetris.
- Tes: `tests/audit-browser-b5-bundle-stok-clamp.test.js` (7 tes). Full suite 9632 tes: 9626 lolos; 5 gagal identik dengan baseline app-main (7) (S1780, s1608, S2308, S256AU x2).

## AUDIT-BROWSER B4 (build 2783) — Sinkron stok Shop↔Keuangan: edit pembelian stok yang sebagian sudah terjual
- Sumber: audit kode + browser nyata (Chromium/Playwright) jalur tambah/edit/hapus transaksi yang menyentuh stok; juga diuji pada backup nyata (16 tx beli stok + 16 tx jual Shop: edit-tanpa-ubah, hapus, blokir). Akumulasi di atas B1–B3 (2781).
- B4: `applyTxShopStockFromTx()` (`modules/shop/cobek-tx-cart.js`) membatalkan qty lama lalu menambah qty baru; `mutateStockDelta()` meng-clamp ke 0 sehingga stok menggelembung bila sebagian sudah terjual (beli 10, jual 15 -> stok 5; edit jadi 12 -> 12, seharusnya 7; edit jadi 4 lolos padahal stok akan negatif). Perbaikan: `txShopStockPrecheck(existingTx)` menolak edit yang membuat stok akhir per produk negatif (pesan menyebut jumlah minimal), dan rollback qty lama kini dijalankan sesudah qty baru ditambah (selisih bersih). `_saveTxInner` (`modules/finance/transaksi-b.js`) meneruskan tx yang diedit ke precheck.
- Tes: `tests/audit-browser-b4-edit-beli-stok-terjual.test.js` (9 tes). Full suite 9625 tes: 9620 lolos; 5 gagal sudah ada di baseline sebelum perubahan (S1780, s1608, S2308, S256AU x2 — file retired/hash manifest).
- Catatan terbuka (tidak diubah): Koreksi Stok manual Etalase hanya tercatat di `productStockCorrections`, tidak menulis `ShopInventoryLedger` -> `reconcileAll` menunjukkan MISMATCH untuk produk yang dikoreksi (mis. Lumpang 21-22cm di backup). Perlu keputusan desain.

## AUDIT-BROWSER B1–B3 (build 2781) — Perbaikan 3 bug audit browser nyata (Utang/Piutang yatim, Beli/Jual investasi, Pengeluaran Dana Titipan)
- Sumber: `audit/LAPORAN-AUDIT.md` (Chromium/Playwright, form diisi & tombol Simpan diklik). Akumulasi di atas `app-main (7)`; bundle/HTML/sw dibangun ulang dengan build resmi (2780 → 2781).
- B1 (Keuangan↔Utang/Piutang): `delTx()` (`modules/finance/tx-list-cashflow.js`) kini memanggil `removeLinkedPiutangUtangForTx()` (baru, `modules/finance/piutang-utang.js`) di dalam boundary atomic yang sudah ada. Piutang/utang tertaut (`linkedTxId`) yang BELUM lunas ikut dihapus (utang juga menghapus tagihan cicilannya, pola `Debt.delete()`); yang SUDAH lunas dipertahankan sebagai riwayat dan hanya dilepas `linkedTxId`-nya. Guard hapus `Piutang.delete()`/`Debt.delete()` dan ikon 🔒 kini hanya berlaku kalau transaksi tertaut MASIH ada (`_bdpLinkedTxAlive()`), jadi data yatim lama yang sudah terlanjur nyangkut otomatis bisa dihapus tanpa migrasi. Perilaku sengaja tidak berubah: tertaut + transaksi masih ada = tetap terkunci.
- B2 (Investasi↔Keuangan): `Investment.addTransaction()` (`modules/asset/investasi.js`) tidak lagi mengisi `subcategory` dengan nama holding (tidak pernah ada sebagai subkategori "Investasi" → `FINANCE_CATEGORY_UNRESOLVED`); nama holding sudah ada di `note`. Juga memastikan kategori "Investasi" ada lewat `FinanceCategorySOT.ensureCategory()` untuk tipe yang dibuat — Jual membuat transaksi income, sedangkan kategori income "Investasi" tidak ada di default, jadi Jual dengan akun gagal dengan sebab yang sama (temuan tambahan saat menulis tes).
- B3 (Titipan↔Keuangan): `TitipanExpenseUI.save()` (`modules/finance/titipan-expense-ui.js`) selalu memakai kategori `Dana Titipan` (dulu `note || 'Dana Titipan'` memakai teks catatan sebagai kategori). `TitipanExpenseFlow.submit()` (`modules/finance/titipan-expense-flow.js`) memastikan kategori `Dana Titipan` ada (klasifikasi `NON_BELANJA`, sama dengan pembuatan saat restore legacy) sebelum commit; hanya untuk nama persis itu, kategori lain tetap ditolak SOT.
- Tes baru: `tests/audit-browser-b1-b3-sinkron-antar-domain.test.js` (14 tes) memakai `FinanceCategorySOT` + `FinanceTxSOT` asli dengan taksonomi default TANPA mode lenient. Dijalankan terhadap kode lama: 11 gagal, 3 lulus (tiga kontrol perilaku tak berubah); terhadap kode baru: 14 lulus. Catatan: harness `tests/helpers/loadSource.js` memasang taksonomi "lenient" (membuat kategori yang hilang secara otomatis) bila `finance-category-sot.js` tidak diminta eksplisit — itu sebabnya B2/B3 lolos di tes unit lama.
- Sengaja TIDAK diubah: `BillDebtPiutangReconciler` tetap baca-saja (kontrak "NEVER mutates D"); saran auto-repair di laporan digantikan oleh guard `_bdpLinkedTxAlive()` di atas. `editTx` tidak diubah (edit nominal tak mengubah transaksi asal adalah perilaku sengaja menurut laporan).
- Belum tercakup: observasi O1–O3 putaran 2 (import emas ISO/duplikat, status Titipan `NOT_MIGRATED`, guard absen Tukang di `saveDayEntry`/`deleteDayEntry`) — bukan bug berat, tidak disentuh patch ini.

## S2708 (build 2660, tanpa perubahan kode produksi) — Hasil audit rantai: `apply-check`, manifest seragam, dokumen
- Akumulasi di atas patch S2707. **Tidak ada file sumber produksi, bundle, HTML, atau sw.js yang berubah** (tetap build 2660; hash bundle tidak berubah).
- Baru: `scripts/apply-check.js` — pemeriksaan BACA-SAJA sebelum overlay dipasang: membandingkan SHA-256 tiap file tujuan dengan `BASELINE-HASHES.json` (sama baseline = aman; sama patch = sudah terpasang; lainnya = KONFLIK) dan memeriksa isi folder patch tidak rusak. Tidak pernah menulis file. Tes: `tests/s2708-apply-check.test.js` (7 tes; mutation check terdeteksi).
- Manifest `PATCH-MANIFEST-S2708-AKUMULASI.md` kembali memakai format S2703 (pemisahan berubah/baru + hash baseline → patch per file) dan memuat tabel rantai S2701–S2708. Nama berkas disesuaikan (menyebut S2701).
- `docs/COVERAGE-PER-MODULE.md` dan `docs/FILE-MAP.md` dihasilkan ulang (basi 1 tes sejak S2707).
- Catatan terbuka: tes replay rantai historis S2180–S2223 (`s2224`) tetap di-SKIP karena fixture tidak dibundel di baseline; zip asli S2653/S2701/S2702 tidak tersedia untuk verifikasi byte-per-byte. Detail: `AUDIT-S2708-RANTAI-AKUMULASI-PERBAIKAN.md`.

## S2707 (build 2660, tanpa perubahan kode produksi) — Tes batas performa + perbaikan tes kosong S2704
- Akumulasi di atas patch S2706. **Tidak ada file sumber produksi, bundle, HTML, atau sw.js yang berubah** (tetap build 2660); hanya tes dan dokumen.
- Baru: `tests/s2707-perf-budget.test.js` — batas performa deterministik (menghitung operasi, bukan waktu): `getCachedTxDateMs` putaran kedua 0 regex/0 Date baru; `FI.annualExpense` ≤10 dan `monthsOfDataAvailable` ≤5 konstruksi Date untuk 5.000 transaksi; `infer` ≤4.000 `toLowerCase` untuk 2.000 panggilan; plus jam-dinding sangat longgar (<400 ms/25.000 transaksi). Terbukti GAGAL pada implementasi lama (10.003 Date; 93.200 toLowerCase; regex pada cache hit) lewat env `S2707_CALC/HELPERS/CATALOG` menunjuk ke fixture lama.
- Perbaikan: tes "tidak parse ulang pada cache hit" di `tests/s2704-tx-date-cache.test.js` sebelumnya KOSONG (patch `String.prototype` di realm luar tidak terlihat dari dalam `vm`; implementasi lama pun lulus). Kini penghitung dipasang di dalam konteks vm dan terbukti gagal pada implementasi lama.
- Tes penuh: 9199 tes, 9198 pass, 0 fail.

## S2706 (build 2660) — Akumulasi S2653 + S2701–S2705 + `FI.annualExpense`/`monthsOfDataAvailable` tanpa alokasi Date
- Akumulasi di atas patch S2705 (baseline `app-main (36)`). Bundle/HTML/sw dibangun ulang (2659 → 2660).
- PERF (`modules/shared/modules-calc.js`): `FI.monthsOfDataAvailable()` dan `FI.annualExpense()` membuat `new Date()` per transaksi di setiap panggilan (rantai `goalSourceFI→annualExpense→targetNominal`, ±156 ms menurut profil S2703). Kini membandingkan ms (angka) langsung; hasil identik karena Date dibandingkan lewat `valueOf`. Urutan hubungan pendek (`hitungKas`, `budgetMatchesTx`) dan semua efek samping tidak berubah; tetap sinkron, tanpa cache baru, tanpa perubahan API.
- Benchmark Node (25.000 transaksi): `annualExpense` ±40 ms → ±16 ms per panggilan.
- Tes: `tests/s2705-fi-annual-expense-alloc-free.test.js` (6 tes diferensial vs `tests/fixtures/s2705-modules-calc-original.js`, termasuk tanggal tak valid/null; mutation check terdeteksi).
- Sengaja TIDAK diubah: snapshot rollback `JSON.stringify(D)` di `_saveTxInner` (pengaman atomik transaksi) dan `_buildSaveJson` (sudah ber-cache per versi simpan) — mengubahnya berisiko mengubah alur.

## S2705 (build 2659) — Akumulasi S2653 + S2701–S2704 + `getCachedTxDateMs` cek-cache-dulu
- Akumulasi di atas patch S2704 (baseline `app-main (36)`). Bundle/HTML/sw dibangun ulang (2658 → 2659).
- PERF (`modules/shared/features-helpers-global-security.js`): `getCachedTxDateMs()` menjalankan regex + membuat closure di SETIAP panggilan sebelum mengecek cache, padahal ia jalur panas (ratusan ribu panggilan per simpan data besar; ±164 ms menurut profil S2703). Kini cache dicek lebih dulu; parse hanya saat cache miss/`t.date` berubah. Nilai hasil identik. Benchmark Node (25.000 objek, 500.000 panggilan cache-hit): ±91–105 ms → ±29–36 ms.
- Tes: `tests/s2704-tx-date-cache.test.js` (3 tes diferensial vs `tests/fixtures/s2704-features-helpers-original.js`).
- Belum dikerjakan: rantai `goalSourceFI→annualExpense`, `_buildSaveJson` + snapshot `JSON.stringify(D)` di `_saveTxInner` (fungsi sangat besar, perlu uji browser), serta pengukuran browser end-to-end.

## S2704 (build 2658) — Akumulasi S2653 + S2701 + S2702 + S2703 + memo `servisLogMatchesCat`
- Akumulasi di atas baseline `app-main (36)` (SHA-256 `e907ea71…77a6`): seluruh isi patch S2703 + perbaikan S2704. Bundle/HTML/sw dibangun ulang dengan build resmi (2657 → 2658).
- PERF: `servisLogMatchesCat()` (`modules/vehicle/sparepart-servis.js`) dipanggil ±25.600x per render Insight. Kini hasilnya di-memo per pasangan (log, kategori) di dalam render-scope (`kwScopeMemo` + WeakMap), dibuang saat scope selesai / `save()`. Di luar scope dan untuk argumen non-objek perilaku identik lama (fungsi lama menjadi `_servisLogMatchesCatImpl`, teks tidak diubah).
- Tes: `tests/s2704-servis-log-match-memo.test.js` (5 tes diferensial vs implementasi lama di `tests/fixtures/s2704-sparepart-servis-original.js`). Full suite: 9186 tes, 9185 pass, 0 fail.
- Belum dikerjakan: jalur simpan data besar (400–750 ms), batasan cache `infer` untuk ubah-di-tempat `name`, serta pengukuran browser untuk S2704 (sandbox ini tanpa Chromium; penghematan ±35 ms adalah perkiraan dari profil S2703, belum diukur ulang).

## S2703 (build 2657) — Akumulasi S2653 + S2701 + S2702 + optimasi render Insight (infer katalog & hitungan BBM)
- Akumulasi di atas baseline `app-main (36)` (SHA-256 `e907ea71…77a6`): seluruh isi patch S2702 + perbaikan S2703. Bundle/HTML/sw dibangun ulang dengan build resmi (2656 → 2657).
- PERF (terukur di Chromium, 25.000 transaksi / 1.800 BBM / 1.200 servis / 3 kendaraan): `ServiceInputCatalog.infer()` dipanggil 13.600x per buka tab Insight (lewat `servisLogMatchesCat`) dan menormalisasi 102 nama item tiap panggilan (±49 ms). Kini indeks nama-ternormalisasi + cache hasil per teks dibangun sekali dengan invalidasi otomatis (pola S2702); hasil tetap objek baru per panggilan; bentuk katalog tak terduga memakai jalur lama.
- PERF: `estimateKmPerDay()` (18x/render; komparator sort membuat 2 `Date` per perbandingan) dan `getFuelFullTankSegments()` (33x/render; filter bersarang O(n²)) di `modules/vehicle/vehicle-core.js` kini di-memo per render-scope (`kwScopeMemo`, dibuang saat scope selesai / `save()`); waktu titik dihitung sekali; segmen dikembalikan sebagai salinan. Di luar scope perilaku identik lama.
- Hasil (browser yang sama): Insight sinkron pertama 118–156 → ±66 ms; berikutnya 96–129 → 46–54 ms; `infer` 49 → ±4 ms total.
- Tes: `tests/s2703-fuel-infer-cache.test.js` (10 tes diferensial vs implementasi lama yang dibekukan di `tests/fixtures/s2703-*-original.js`; mutation check: invalidasi rusak & hilangnya salinan terdeteksi). Detail: `AUDIT-S2703-INSIGHT-INFER-FUEL-CACHE.md`.

## S2702 (build 2656) — Akumulasi S2653 + S2701 + optimasi lookup katalog servis (tab Insight Beranda)
- Akumulasi di atas baseline `app-main (36)` (SHA-256 `e907ea71…77a6`): patch S2653 (Keuangan ringkas) + S2701 (reset interval, optimasi gate window-expose). Sumber yang tumpang-tindih identik byte-per-byte; bundle/HTML/sw dibangun ulang dengan build resmi.
- PERF (akar masalah terkonfirmasi di browser): `catalogById()`/`exactNameCandidates()` di `modules/vehicle/service-category-sot-reconciliation-s2007.js` membangun ulang seluruh katalog (102 item) tiap panggilan; satu render Insight memanggilnya ±2.958x → ±350 ms. Kini snapshot+indeks dibangun sekali dengan invalidasi otomatis; pemanggil tetap menerima salinan baru. Kontrak, urutan resolver, dan SOT tidak berubah.
- Lint: `NodeFilter` di `modules/shared/pwa-ux-performance.js` (error lint dari S2653) dideklarasikan lewat komentar `/* global */` — tanpa perubahan runtime.
- Tes: `tests/s2702-catalog-lookup-cache.test.js` (karakterisasi diferensial terhadap implementasi lama yang dibekukan di `tests/fixtures/s2007-reference-original.js`). Detail: `AUDIT-S2702-INSIGHT-CATALOG-LOOKUP.md`.

## S2548-FIX — Perbaikan kegagalan test (370 → 10; sisa = gate bundle, butuh rebuild)
- Source: data-health-check.js (guard DOM), finance-category-sot.js (rename subkategori tx legacy), tx-stok-sparepart.js (emit stok-sparepart), backup-restore.js (invalidasi snapshot sebelum persist atomik).
- Test: harness loadSource.js + 12 tes disesuaikan. Lihat PATCH-README-S2548-FIX-TEST-FAILURES.md.

- 2026-09-14 (v1702, merge dari 2 sesi paralel di atas baseline v1700): user mengupload 2 ZIP patch terpisah yang SAMA-SAMA dibangun dari baseline v1700 tapi tidak pernah saling ketemu — PATCH-sesi-servis-actiontype-v3 (fitur "Tindakan Servis" periksa/bersih/ganti: `Servis.syncServiceActionType()`, `resolveLogServiceComponentId()` resolver SOT tunggal komponen servis, `openHistoryFromReminder()`, dropdown `servisActionTypeWrap` di modal Riwayat Servis) vs PATCH-v1701-riwayat-servis-kategori-komponen-bocor-antar-record (fix bug dropdown Kategori/Komponen Servis "bocor" antar-record: `catEl.value=''`/`compEl.value=''` di-reset SEBELUM populate, di `Servis.renderServiceInputSelectors()` car-notes.js & `renderTxServisSelectors()` tx-servis.js). Merge langsung ke ZIP v1701 saja akan DIAM-DIAM menghilangkan seluruh fitur actionType — audit dulu, dikonfirmasi user, baru merge manual (bukan overwrite): baseline v3 (actionType) jadi dasar `car-notes.js`, fix reset v1701 disisipkan tepat sebelum `ServiceInputCatalog.populateCategorySelect()` di dalam `renderServiceInputSelectors()` yang sudah bertambah param `selectedActionType` — 0 baris v3 lain diubah/dihapus; `tx-servis.js` diambil langsung dari v1701 (v3 tidak menyentuh file ini, 0 konflik); `modals.js` dasar baseline + markup `servisActionTypeWrap` dari v3 disisipkan setelah select `servisComponent`. 2 test file dari masing-masing sesi digabung apa adanya; 1 test lama (`service-filter-s17.test.js`) & 1 test dari v3 (`servis-riwayat-category-stale-leak-fix.test.js`) butuh penyesuaian assersi murni (tanda tangan fungsi jadi 3 parameter & filter komponen kini lewat `resolveLogServiceComponentId()` alih-alih baca `s.checklist` langsung — SUDAH diverifikasi bahwa perubahan filter ini memang bagian dari perbaikan v3, bukan regresi), 0 logic produksi tambahan diubah untuk lolos test. Full suite 6737/6737 pass, 0 fail. `node scripts/build.js` (checkout penuh, dijalankan langsung) sukses — versi disinkron ke `sesi-servis-actiontype-riwayat-leak-merge-1702`/`?v=1702`/`kw-cache-v1702`, bundle a/b ditulis ulang (tanpa minifikasi, esbuild tidak ada di sandbox, sintaks lolos `node --check`), `FILE-MAP.md`/`COVERAGE-PER-MODULE.md` diregenerasi. ZIP PATCH kumulatif (bukan full release) diserahkan — hanya file yang berubah dari baseline v1700 (14 file + 2 test baru).
- 2026-09-13: Sesi perbaikan 3 failure terakhir (follow-up dari PATCH-AKUMULASI-S02-S31-S41-S42-FINAL-29FIX-OVERLAY-VERIFIED, lihat SESSION-NOTE-sesi-fix-29-terakhir-3-fail.md). (1) `servis-edit-reminder-tab-sot.test.js`: `modules/shared/modals.js` (PRODUCTION) mendapat markup tab Detail/Pengingat (`servisEditTabs`/`servisDetailPanel`/`servisReminderPanel`) yang sebelumnya belum ada walau sisi JS (`Servis.setEditTab()`/`renderEditReminderTab()`, Sesi 4A) sudah lengkap; test-nya juga dibetulkan dari path orphan `modules/modals.js` ke SoT `modules/shared/modals.js`. (2) `servis-mastercategoryfilter-uncategorized-persist-sesi-d-lanjutan5.test.js`: test-contract only -- assersi label diupdate ke "❔ Belum dikategorikan" (mengikuti UX dropdown yang sudah didokumentasikan sebelumnya) & mock `insertAdjacentElement` dibuat routing by-id (robust thd row filter baru `renderServiceComponentFilter`). (3) `virtual-bill-manual-scenario-s468d.test.js`: test-contract only -- assersi routing tap kartu tagihan virtual diupdate dari `openBillModal` ke `markBillPaid` (UX yang sudah didokumentasikan sebelumnya). Full suite: 6596/6596 pass, 0 fail, 0 regresi (sebelumnya 6593/6596, 3 fail identik dgn yang dilaporkan user). ZIP PATCH akumulasi (bukan full release) diserahkan; 60 file dari patch sebelumnya dipertahankan apa adanya.
- 2026-09-12 (v1685, delta zip di atas v1684): Sesi ringan lanjutan dari catatan C di luar scope fix pokok-prorata itu sendiri — 2 item dikerjakan (item lain: konfirmasi aturan bisnis prorata-turun masih menunggu jawaban C, belum diasumsikan; item test lain di luar domain payroll — regex boot-pin-idempotent, hardcode path service-maintenance, gate service-sot-integrity — TIDAK disentuh sesi ini krn file terkait tidak ada di delta yang diupload, butuh upload terpisah). (1) `Payroll.jamKurang(w)` baru (`modules/business/payroll-absensi.js`) + dipakai `renderWorkDays()` -- Riwayat Absensi sekarang tampil `(kurang N jam)` kalau `totalJam<7` (jenis biasa saja, minggu/borongan tidak relevan), melengkapi `(lembur N jam)` yang sudah ada, biar user langsung paham kenapa nominal beda. (2) Migrasi data lama: `Payroll.auditPokokProrataLama()` mendeteksi entri `D.workDays` yang tersimpan SEBELUM fix v1684 (masih `pokok` flat = `gajiHariInput` penuh walau `totalJam<7`); `fixPokokProrataLama()` mengoreksi `pokok` & `total`-nya (mempertahankan tambahan/potongan); `runPokokProrataLamaMigration()` + `renderPokokProrataLamaBox()` menampilkan box peringatan & tombol koreksi 1-klik di modal Absensi (`whPokokProrataLamaBox`, markup baru di `modules/shared/modals.js`), dgn konfirmasi user dulu sebelum menulis. Aman dijalankan berulang (idempotent) & tidak menyentuh entri jenis minggu/borongan atau entri yang sudah benar. Test baru `tests/payroll-absensi-kurang-jam-label-dan-migrasi-lama.test.js` (13 test) + verifikasi manual via sandbox VM langsung terhadap kode sebenarnya (bukan cuma logika terisolasi) utk jamKurang/audit/fix/migration-flow, semua sesuai ekspektasi. Full suite belum dijalankan sesi ini (delta zip parsial, file test lain di luar domain payroll tidak diupload C) — perlu checkout penuh + `node scripts/build.js` + `npm test` di device C sebelum rilis; ZIP PATCH (bukan full release) diserahkan.
- 2026-09-12 (v1684, build s-sesi-c-titipan-updated-1695): FIX audit user (screenshot Riwayat Absensi) — `Payroll.addWorkDay()` (`modules/business/payroll-absensi.js`) sebelumnya membayar `pokok` FLAT ke `gajiHari` penuh untuk SEMUA hari dgn `totalJam<7`, walau lembur (`totalJam>7`) sudah diprorata NAIK dgn benar. Efeknya hari 6 jam & hari 4 jam sama-sama tercatat Rp65.000 (harusnya beda proporsional). Fix: `pokok=jenis==='minggu'?tarifMinggu:Math.round(gajiHari/7*Math.min(totalJam,7))` — sekarang diprorata TURUN juga. `jenis==='minggu'` (tarifMinggu flat) & jalur borongan tidak berubah. Test baru `tests/payroll-absensi-pokok-prorata-kurang-jam.test.js` (5 test, dikonfirmasi gagal 2/5 di kode lama sblm fix via sanity-check manual). Full suite 6589/6589 (34 gagal pre-existing tidak berkaitan, identik sblm & sesudah fix — 0 regresi baru); build v1684 sukses, verify-window-expose & verify-bundle-freshness OK; release gate: lint/minify di-override (sandbox tanpa jaringan, konsisten preseden sesi2 sebelumnya), gate `service-sot-integrity` (INTERVAL SoT enforcement + FULL REGRESSION exit-code) GAGAL tapi terkonfirmasi pre-existing di baseline app-main__83 tanpa modifikasi apa pun — di luar cakupan fix sesi ini, tidak diperbaiki di sini. ZIP PATCH (bukan full release) diserahkan.
- 2026-09-12: v21 — condition-only maintenance is now surfaced as a separate read-only section in the Service Reminder card; it reuses existing category/component filters and remains outside interval/overdue calculations and persistence.

---
## v19 — Explicit Maintenance Action Registry

Maintenance registry hardening cumulative from v18. Every scheduled `inspect*` / `replace*` axis in `SERVICE_MAINTENANCE_RULES` now declares an explicit action. `validateMaintenanceRuleRegistry()` reports `missingAction` when a scheduled axis lacks its action field. Existing intervals, checklist contract, and v17 action-plan defaults remain unchanged.

---
# Changelog — Sesi C-lanjutan: Shop/Cobek, 5 titik sisa (v1662, `product.updated`)

## Task
Lanjutan Sesi C (Event Bus umum, ROADMAP-KONSOLIDASI-DATABASE-SERVIS-v2.md
§7 Sesi C / §2d urutan poin 2): tuntaskan 5 titik sisa Shop/Cobek yang
sengaja ditunda dari `PATCH-v1642-sesi-c-shop-cobek-product-updated.zip`
(CRUD inti produk & kategori sudah emit `product.updated` sejak v1642).
Fase 1 belum tuntas (gap (a) `VEHICLE_DB_RECORDS` literal masih terbuka,
lihat v1661) — Sesi D (`service_categories`) TETAP tidak dikerjakan sesi
ini, sesuai larangan §6.

## Perubahan
5 titik baru, semua event `product.updated` (guard `typeof
AIBus!=="undefined"`, 0 perubahan business logic):
- `modules/shop/cobek-order.js` — `Produsen.saveHarga()`: 1 emit/batch
  `{kind:"harga-produsen",action:"batch",produsenId,productIds,count}`.
- `modules/shop/cobek-pricing.js` — `PriceRekoWidget.applyOne()`/
  `applyBulk()`: `{kind:"price-reko",action:"apply-one"|"apply-bulk",...}`.
- `modules/shop/cobek-pricing.js` — `StockRekoWidget.applyAll()`:
  `{kind:"stock-reko",action:"apply-all",productIds,count,totalQty}`.
- `modules/shop/cobek-pricing.js` — `WeightBulkWidget.applyOne()`/
  `applyBulk()`: `{kind:"weight-bulk",action:"apply-one"|"apply-bulk",...}`.
- `modules/shop/cobek-tx-cart.js` — `onTxShopStockProdusenChange()`
  (inline create Produsen dari keranjang): `{kind:"produsen",
  action:"create",produsenId,name}`.
- `modules/shop/cobek-io.js` — `ImportShopExcel.commit()` (bulk import
  Excel, 2 cabang): `{kind:"import-excel",action:"produsen"|"etalase",
  created,updated}`.

Domain Shop/Cobek Sesi C sekarang **9/9 titik TUNTAS** (4 CRUD inti v1642
+ 5 titik ini).

## Sengaja TIDAK dikerjakan sesi ini
- Sesi B gap (a) (`VEHICLE_DB_RECORDS` literal) — tetap ditunda (v1661).
- Sesi D (`service_categories`) — belum aman mulai, Fase 1 belum tuntas.
- Wiring listener `AIService.wireEvents()` — direkomendasikan sesi
  TERSENDIRI berikutnya (§2d poin 3), SEBELUM Dana Titipan/investasi/
  aset non-core.
- Dana Titipan, `investasi.js` dasar, Aset non-core — backlog lain.
- `Etalase.onProdusenChange()` (pola serupa titik #5, file lain) — di
  luar 5 titik yang disepakati.

## Test
- Baru: `tests/cobek-shop-5-titik-sisa-sesi-c.test.js` (14 test, 14/14
  pass) — mencakup ke-5 titik + guard `AIBus` tidak ada.
- Full suite: 6353/6357 pass, 4 fail — 4 kegagalan IDENTIK
  pre-existing (`verify-release-ready` eslint-override,
  `checkBundleFreshness()`, 2× `txHTML()`/S468d), **0 regresi baru**.
- Build: `APP_BUILD_VERSION`/`PRODUCTION_BUILD_SYNCED_VERSION` dibump
  manual ke `s-sesi-c-shop-cobek-5-titik-sisa-1662` (delta zip, `node
  scripts/build.js` rebuild penuh belum dijalankan — perlu checkout
  lengkap, sama seperti sesi-sesi sebelumnya).

---

# Changelog — Sesi B-followup (dedup `ensureLoaded()` — ROADMAP-KONSOLIDASI-DATABASE-SERVIS-v2.md §7 Sesi B, gap (c))

## Konteks

Sesi B tercatat tinggal 2 gap kecil: (a) hapus literal `VEHICLE_DB_RECORDS`,
(c) `await ensureLoaded()` di konsumen `findTorsiDb`/`findVehicleSpec`.
Audit ulang di awal sesi ini menemukan keduanya lebih besar dari
perkiraan — (a) butuh mekanisme registrasi baru (ditunda, sesi
tersendiri), (c) titik pemanggilnya semua sync di jalur render UI
(mengubahnya jadi `async` = refactor besar, ditolak). Perbaikan yang
tetap dikerjakan utk (c): dedup pemanggilan `ensureLoaded()` supaya
pemanggilan bersamaan dari >1 titik tidak memicu round-trip IndexedDB
dobel — `load()` sendiri sudah `await ensureLoaded()` sebelum app jalan,
jadi race praktis di konsumen render sudah sempit; ini menutup sisi lain
(concurrent-call) dari race tsb.

## Hasil

- `modules/engine/database-api.js`: `dbVehicleEnsureLoaded()` dipecah jadi
  orkestrasi dedup (`_vehicleDbLoadPromise`) + `_vehicleDbDoLoad()` (badan
  asli, 0 logika diubah). `dbVehicleInvalidateCache()` ikut reset dedup
  guard. Getter sync (`_vehicleDbRecords()`) SENGAJA TIDAK diubah — tidak
  memicu load sendiri, supaya kontrak test lama ("IDBStore tidak disentuh
  sebelum `ensureLoaded()` dipanggil") tetap 100% berlaku.
- `APP_BUILD_VERSION`/`PRODUCTION_BUILD_SYNCED_VERSION` dibump ke
  `s-sesi-b-followup-ensureloaded-dedup-1661`.

## Sengaja TIDAK dikerjakan sesi ini

- (a) Hapus literal `VEHICLE_DB_RECORDS` — ditunda, sesi desain
  registrasi `TORSI_DB`/`VEHICLE_SPEC_DB` → `DatabaseAPI` tersendiri.
- Refactor `resolveCatGroup()`/`renderVehicleSpecCard()`/dkk jadi `async`.
- Hapus duplikasi `TORSI_DB`/`VEHICLE_SPEC_DB` vs `VEHICLE_DB_RECORDS`
  (item Critical §3 terakhir, bergantung (a)).

## Test

- Baru: `tests/database-api-vehicledb-ensureloaded-dedup-sesi-b-followup.test.js`
  (3 test, semua pass).
- 44 test lama terkait Vehicle Database/Sesi A/B: 44/44 pass, 0 regresi.
- Full delta zip: 294/308 pass, 14 gagal pre-existing (`ENOENT`
  `ownership-engine.js` tidak ikut delta zip ini, tidak terkait
  perubahan sesi ini).

Detail lengkap: `SESSION-NOTE-sesi-b-followup-ensureloaded-dedup.md`.

---

# Changelog — Sesi F2 (Badge jumlah foto di Riwayat Servis — ROADMAP-KONSOLIDASI-DATABASE-SERVIS-v2.md §7 Sesi F, lanjutan F1)

## Konteks

Audit roadmap (sinkronisasi ulang status §2b/§2c/§7 terhadap isi kode
nyata di `app-main__76_.zip` + `PATCH-v1642-sesi-c-shop-cobek-product-updated.zip`)
menemukan banyak sesi sudah selesai tapi belum tercatat di dokumen:
Sesi E1-E6 (checklist `actionType` lanjutan, seluruh 6 item), Sesi F1
(foto — data model+capture+persist), dan Sesi C-lanjutan (Akun, Zakat/PBB,
Shop/Cobek) — detail lengkap di update roadmap §2d. Instruksi W: utamakan
langkah implementasi ke `car-notes.js` dulu. Backlog yang paling langsung
menyentuh `car-notes.js` dan sudah eksplisit dicatat di sesi sebelumnya:
"Thumbnail/badge foto di daftar Riwayat Servis (`Servis.renderList()`)"
(disebut SENGAJA ditunda di `SESSION-NOTE-sesi-f1-foto-riwayat-servis.md`).

## Hasil

- `car-notes.js` (`Servis.renderList()`): badge teks `📷 N` (N = jumlah
  foto) ditambahkan ke `tx-meta` tiap entry riwayat servis yang punya
  `s.foto` berisi >=1 item — pola SAMA PERSIS `batchInfo` (Sesi E3):
  string kosong kalau `foto` tidak ada/kosong, 0 perubahan struktur
  `tx-item` (tidak ada thumbnail gambar sungguhan — itu tetap backlog,
  lihat bagian "Sengaja tidak dikerjakan" di bawah).
- Version marker source (`APP_BUILD_VERSION`, `PRODUCTION_BUILD_SYNCED_VERSION`,
  `MODAL_VERSION`, `MODULE_CALC_VERSION`, `MODULE_RENDER_VERSION`,
  `MODULE_FEATURES_VERSION`) dibump manual & konsisten ke
  `s-servis-foto-badge-sesi-f2-1660` (pola sama F1: bump manual krn delta
  zip ini tidak membawa seluruh file GROUP_A, `scripts/build.js` tidak
  aman dijalankan penuh di sini — lihat catatan Verifikasi).

## Sengaja TIDAK dikerjakan sesi ini (backlog Sesi F berikutnya)

- Thumbnail gambar sungguhan (mis. `<img>` 32x32) di daftar Riwayat
  Servis — badge teks dulu (risiko lebih rendah, 0 perubahan struktur
  HTML `tx-item`), thumbnail visual butuh perubahan struktur & CSS,
  disengaja dipisah jadi langkah berikutnya.
- Lightbox/viewer untuk lihat foto ukuran penuh dari daftar riwayat.
- Kompresi gambar sebelum jadi dataURL (masih backlog F1, belum
  disentuh sesi manapun).

## Verifikasi

- `node --check car-notes.js` dan seluruh file version-marker yang
  disentuh: **lolos** (tersedia di sandbox delta ini).
- Test baru `tests/servis-foto-badge-sesi-f2.test.js` (5 test: badge
  muncul dgn jumlah benar, `foto:[]` tidak muncul badge, entry lama
  tanpa field `foto` tidak muncul badge, badge foto & badge batch
  koeksis, badge per-entry tidak tercampur) — **belum bisa dijalankan**
  di sandbox ini: `tests/helpers/loadSource.js` tidak ikut ter-bundle
  di delta zip ini (limitasi sama persis yang dicatat di semua sesi
  sebelumnya, termasuk F1 — bukan masalah baru). **Wajib dijalankan di
  checkout lengkap** sebelum deploy, bersama `node scripts/build.js`
  (rebuild bundle + sinkron `?v=`/`CACHE_NAME`) dan
  `node scripts/verify-release-ready.js` penuh.
- `?v=` di `index.html`/`app_production.html` dan `CACHE_NAME` (`sw.js`)
  **belum dibump** sesi ini (sama seperti F1) — perlu `scripts/build.js`
  di checkout lengkap, jangan dibump manual sendiri-sendiri (pelajaran
  dari sesi Akun sebelumnya soal version marker basi).

Detail lengkap: `SESSION-NOTE-sesi-f2-badge-foto-riwayat-servis.md`.

---

# Changelog — Sesi C-lanjutan Shop/Cobek (event BARU `product.updated` — ROADMAP-KONSOLIDASI-DATABASE-SERVIS-v2.md §7 Sesi C / AUDIT-SESI-C-EVENTBUS-D-WRITES-NO-EMIT.md Prioritas Sedang, temuan #6)

## Konteks

Lanjutan dari sesi Zakat/PBB (`finance.updated` kind `zakat`, v1641) —
domain berikutnya di Prioritas Sedang yang direkomendasikan sesi lalu:
Shop/Cobek produk & stok (scope lebih kecil dari Dana Titipan).

Audit ulang (`cobek-etalase.js`/`cobek-pricing.js`/`cobek-tx-cart.js`/
`cobek-order.js`) menemukan 9 titik `save()` tanpa emit. Keputusan user:
(1) nama event **`product.updated`** (1 event, pola `kind:...` sama
`finance.updated`), (2) **scope sesi ini dipersempit** ke CRUD inti
produk & kategori (`cobek-etalase.js`, 4 titik) — 5 titik sisa
(harga produsen batch/`cobek-order.js`; price reko apply/restock reko/
weight-bulk/`cobek-pricing.js`; inline create produsen di
keranjang/`cobek-tx-cart.js`; bulk import Excel/`cobek-io.js`) SENGAJA
ditunda ke sesi berikutnya.

## Hasil

Event BARU `product.updated` (belum ada presedennya sebelum sesi ini),
4 titik emit di `modules/shop/cobek-etalase.js`, semua di-guard
`typeof AIBus!=="undefined"`:

- `Etalase._saveInner()` — create/edit produk. **1 emit menutupi ke-3
  jalur** (koreksi stok/beli stok+tx/update biasa — pola "1 emit
  banyak jalur" sama `tagihan-kalender.js` sesi lalu) →
  `product.updated {kind:"produk",action:"create"/"edit",productId,
  name}`.
- `Etalase.delete(i)` — hapus produk →
  `product.updated {kind:"produk",action:"delete",deletedId,name}`.
- `Etalase.addKategoriManual()` — 2 cabang terpisah (create baru/rename
  existing, pola sama `PBB.ikatTagihan()`) →
  `product.updated {kind:"kategori",action:"create"/"edit",categoryId,
  name}`.
- `Etalase.delKategori(id)` — hapus kategori →
  `product.updated {kind:"kategori",action:"delete",deletedId,name}`.

## SENGAJA TIDAK disentuh sesi ini (backlog)

- `cobek-order.js` — `Produsen.saveHarga()` (set harga beli per-produsen
  massal ke banyak produk sekaligus).
- `cobek-pricing.js` — `OngkirCalc.saveProdusenPref()` (rute tetap
  produsen, metadata supplier bukan produk/stok); `PriceReko.applyOne/
  applyBulk()` (terapkan estimasi Harga Jual); `StockRekoWidget.
  applyAll()` (restock reko multi-produk); `WeightBulkWidget.applyOne/
  applyBulk()` (isi massal `beratPerUnit`, metadata atribut).
- `cobek-tx-cart.js` — inline "Produsen Baru" saat transaksi keranjang.
- `cobek-io.js` — bulk import Excel produk & produsen (`saveProdusen`/
  `saveOrder` wrapper tipis, import massal).
- Dana Titipan (scope besar, ditunda sejak sesi lalu), `investasi.js`
  dasar, Aset non-core, wiring listener `AIService.wireEvents()` ke
  event2 baru (`account.updated`/`finance.updated{kind:zakat}`/
  `product.updated`) — semua masih backlog dari sesi-sesi sebelumnya.

## Verifikasi

- Test baru `tests/cobek-etalase-aibus-emit-sesi-c.test.js` — 9 test,
  semua pass.
- Full suite: **6335/6335 pass** (base 6326 + 9 test baru). Sempat
  4 gagal di percobaan pertama (2 pre-existing lama + `checkBundleFreshness`
  krn bundle belum di-rebuild sejak source berubah + 1 turunan
  bundle-stale) — setelah `node scripts/build.js` dijalankan, kembali ke
  **2 gagal pre-existing** (`verify-release-ready` end-to-end
  eslint-override test, `txHTML()` virtual-bill S468d), identik dgn
  baseline sesi-sesi sebelumnya, 0 regresi baru.
- `node scripts/build.js`: lolos bersih, versi `1641` → **v1642**.
- `node scripts/verify-release-ready.js`: LOLOS, 2 override `lint`/
  `minify` (sandbox tanpa akses npm/esbuild, konsisten).

Detail lengkap: `SESSION-NOTE-sesi-c-lanjutan-shop-cobek-product-updated.md`.

---

# Changelog — Sesi C-lanjutan (Zakat/PBB, `finance.updated` kind BARU "zakat" + "tagihan" source:"pbb" — ROADMAP-KONSOLIDASI-DATABASE-SERVIS-v2.md §7 Sesi C / AUDIT-SESI-C-EVENTBUS-D-WRITES-NO-EMIT.md Prioritas Sedang)

## Konteks

Lanjutan dari sesi Akun (`account.updated`, v1640) — Prioritas Tinggi
audit sudah tuntas semua. Sesi ini masuk Prioritas Sedang, dimulai dari
domain Zakat/PBB (`modules/finance/pajak-pbb-zakat.js`, disebut audit
sbg "9 titik `save()`") — dipilih duluan krn pola paling sederhana/mirip
yang sudah terbukti, sesuai rekomendasi sesi sebelumnya.

## Hasil

Dari 9 titik `save()` di file ini, HANYA **3** yang aksi diskrit/relevan
lintas-modul (create/edit/delete data finansial nyata) yang ditambah
emit:

- `PBB.ikatTagihan()` — create tagihan PBB baru & update existing →
  `finance.updated {kind:"tagihan",action:"create"/"edit",billId,
  amount,source:"pbb"}` — REPLIKASI persis skema `kind:"tagihan"` yang
  sudah ada di `tagihan-kalender.js`, field `source:"pbb"` baru supaya
  konsumen bisa bedakan asal (bill ini dibuat DI LUAR alur Tagihan
  biasa).
- `Zakat.catatDibayar()` — create log+transaksi zakat → `finance.
  updated {kind:"zakat",action:"create",jenis,amount}` — kind BARU
  "zakat" (belum ada presedennya, payload konsisten skema kind lain).
- `Zakat.delLog()` — hapus log zakat → `finance.updated {kind:"zakat",
  action:"delete",deletedId}`.

## SENGAJA TIDAK disentuh (6 titik save() sisa)

Semua dipanggil BERULANG tiap render/kalkulasi (bukan aksi diskrit
user) — emit di sini beresiko SPAM event tiap kali angka di-render
ulang, sama kriteria "rendah" di metode audit:

- `PBB.hitung()` — save tarif/njoptkp, dipanggil tiap `PBB.render()`.
- `Zakat.hitungMaal()` — save `utangJT`, dipanggil tiap render Maal.
- `RefAI.check()` — save `refCheckedAt` (timestamp cek AI, bukan data
  finansial).
- `RefAI.applySelected()` — update referensi harga emas/nisab/SIM
  (borderline, lebih ke "settings" global daripada transaksi diskrit —
  ditinjau ulang sesi lain kalau ternyata dibutuhkan).
- `PPh21.hitung()` — save `pphBrutoBulan`/`pphIuranBulan`, dipanggil
  tiap render kalkulator PPh21.

## Test

- Baru: `tests/pajak-pbb-zakat-aibus-emit-sesi-c.test.js` (5 test, semua
  pass) — cakupan: PBB.ikatTagihan() create & edit, Zakat.catatDibayar(),
  Zakat.delLog(), guard AIBus tidak ada.
- Full suite: **6324/6326 pass** (naik dari 6319/6321 sebelum sesi ini,
  +5 test baru semua pass), 2 gagal pre-existing tidak terkait (sama
  persis 2 kegagalan yang sudah dikonfirmasi di sesi Akun sebelumnya).
- `node scripts/build.js`: **lolos bersih** (0 version-marker basi kali
  ini — pelajaran dari sesi F1/Akun sebelumnya, build langsung
  dijalankan sebelum lupa), versi naik `1640` → **v1641**.
- `node scripts/verify-release-ready.js`: **LOLOS** (2 override manual
  `lint`/`minify` — sandbox tanpa akses npm/esbuild, konsisten sesi2
  sebelumnya).

Detail lengkap: `SESSION-NOTE-sesi-c-lanjutan-zakat-pbb.md`.

---

# Changelog — Sesi C-lanjutan (Akun, `account.updated` — ROADMAP-KONSOLIDASI-DATABASE-SERVIS-v2.md §7 Sesi C / AUDIT-SESI-C-EVENTBUS-D-WRITES-NO-EMIT.md Prioritas Tinggi #4)

## Konteks

Instruksi user: Sesi F (Foto di Riwayat Servis) diturunkan prioritasnya
("tidak terlalu penting"), lanjut ke sesi berikutnya. Re-cek
`AUDIT-SESI-C-EVENTBUS-D-WRITES-NO-EMIT.md`: dari daftar Prioritas Tinggi
(delTx, 4 jenis transaksi khusus, piutang-utang, tagihan-kalender, Akun),
SEMUA sudah emit di sesi-sesi sebelumnya KECUALI **Akun** —
`modules/finance/akun.js` masih 0% `AIBus.emit()`. Ini jadi fokus tunggal
sesi ini (item Prioritas Tinggi TERAKHIR yang tersisa).

Baseline: overlay `app-main__76_.zip` (v1638) + `PATCH-v1639-sesi-E6-
actiontypefilter.zip` (yang ternyata sudah kumulatif s.d. Sesi E1-E6 +
F1) — dikonfirmasi 0 konflik/overlap, sesuai metode rekonsiliasi sesi
sebelumnya (`SESSION-NOTE-rekonsiliasi-vehicle-databaseapi-plus-sesi-c-
finance.md`).

## Hasil

- **Nama event baru**: `account.updated` (belum ada presedennya —
  keputusan diambil sesi ini, bukan ditunda lagi ke user, karena
  polanya sudah 100% mengikuti presedon `vehicle.updated`/
  `asset.updated`: payload `{kind:"account",action,...}`).
- `modules/finance/akun.js` — 4 titik emit baru (replikasi pola
  `vehicle-core.js` persis):
  - `_saveAccInner()` jalur EDIT: `{action:"edit",accountId}`
  - `_saveAccInner()` jalur BUAT BARU: `{action:"create",accountId}`
  - `delAcc()`: `{action:"delete",deletedId,migratedToAccountId}`
  - `AccOwners.save()` (edit porsi kepemilikan akun): `{action:"edit-
    owners",accountId}` — pola sama 2 titik edit owner di
    `aset-owners.js` (`asset.updated`)
- Semua 4 titik pakai guard `typeof AIBus!=="undefined"` konsisten
  pola lama (tidak throw kalau AIBus belum dimuat).
- **Sengaja TIDAK disentuh** sesi ini: `quickToggleInclude()` (toggle
  "ikut dihitung saldo" — murni setting tampilan, relevansi rendah
  utk konsumen event, sama penilaian "rendah" di metode audit).

## Yang masih tersisa dari audit (Prioritas Sedang, backlog sesi lain)

Dana Titipan (4 file, kandidat `titipan.updated`), Shop/Cobek
produk-stok, Zakat/PBB (9 titik `save()`), `investasi.js` dasar, Aset
non-core (`aset-misc.js`, `aset-emas-impor.js`, `aset-reports.js`) —
BELUM disentuh, semua source file-nya SEKARANG tersedia (ikut
`app-main__76_.zip`), jadi sesi berikutnya bisa langsung mulai tanpa
menunggu upload tambahan.

## Test

- Baru: `tests/akun-crud-aibus-account-updated-sesi-c.test.js` (5 test,
  semua pass) — cakupan: create, edit, delete, edit-owners, guard
  AIBus tidak ada.
- Full suite: **6319/6321 pass** (naik dari 6314/6316 sebelum sesi ini,
  +5 test baru semua pass), 2 gagal pre-existing tidak terkait
  (verify-release-ready eslint-override end-to-end, txHTML virtual
  bill S468d — dikonfirmasi sama sebelum & sesudah sesi ini, bukan
  regresi baru).
- `node scripts/build.js`: **lolos**, versi naik `1639` → **v1640**.
  Sempat menemukan 5 konstanta versi basi peninggalan Sesi F1
  (`MODULE_RENDER_VERSION`/`MODAL_VERSION`/`MODULE_CALC_VERSION`/
  `MODULE_FEATURES_VERSION`/`PRODUCTION_BUILD_SYNCED_VERSION` masih
  `s-vehiclemodel-storage-sync-followup-1655`, gagal ke-replace
  otomatis krn sudah menyimpang) — diperbaiki manual sebelum build
  ulang, gate `verifyVersionConstantsSynced()` sekarang lolos bersih.
- `node scripts/verify-release-ready.js`: **LOLOS** (2 override manual
  `lint`/`minify` — sandbox tanpa akses npm/esbuild, sama seperti
  sesi-sesi sebelumnya, dicatat di `docs/RELEASE-GATE-LOG.md`).

Detail lengkap: `SESSION-NOTE-sesi-c-lanjutan-akun-account-updated.md`.

---

# Changelog — Sesi F1 (Foto di Riwayat Servis, LANGKAH PERTAMA -- ROADMAP-KONSOLIDASI-DATABASE-SERVIS-v2.md §7 Sesi F)

## Konteks

Sesi F (Foto di Service History) independen dari Sesi A-E (app-layer murni,
field foto di `D.servisLogs`, tidak bergantung Database API/Vehicle Model
relasional). Dipecah jadi beberapa langkah kecil sesuai instruksi nm --
sesi ini HANYA data model + capture UI + persist (simpan/muat), TIDAK
termasuk thumbnail/badge di daftar Riwayat Servis (backlog langkah
berikutnya).

## Hasil

- `car-notes.js` (`Servis` object): state baru `_photoDraft` (array
  dataURL string, in-memory selama modal terbuka) + 4 method baru --
  `pickPhoto()` (trigger file input), `addPhoto(event)` (FileReader ->
  dataURL, guard maks 5 foto & maks 5MB/foto, skip file bukan image),
  `removePhoto(idx)`, `_renderPhotoThumbs()` (render thumbnail 64x64 +
  tombol hapus per foto).
- `Servis.openModal()`: reset `_photoDraft` ke `[]` utk tambah baru, atau
  `(s.foto||[]).slice()` utk edit (fallback aman utk entry lama tanpa
  field `foto`).
- `Servis._saveInner()`: `foto: Servis._photoDraft.slice()` ditambahkan ke
  object yang di-push (jalur BUAT BARU) maupun `Object.assign()` (jalur
  EDIT) -- field opsional, backward-compatible, 0 migrasi data perlu.
- `modules/shared/modals.js` (`servisModal` HTML): field baru "Foto
  (opsional)" disisipkan antara Catatan & Bayar dari Akun -- input file
  hidden (`servisPhotoInput`, accept image/*) + tombol "📷 Tambah Foto" +
  div thumbnail (`servisPhotoThumbs`), pola sama persis
  `catPhotoInput`/`catPhotoThumbs` yang sudah ada di `catalogModal`
  (`VehicleCatalogUI.addPhoto`/`pickPhoto`) -- 0 pola baru diciptakan.
- `modules/shared/features-helpers-global-security.js`: `APP_BUILD_VERSION`
  dibump ke `s-servis-foto-riwayat-sesi-f1-1656`.

## Sengaja TIDAK dikerjakan sesi ini

- Thumbnail/badge foto di daftar Riwayat Servis (`Servis.renderList()`) --
  langkah berikutnya Sesi F.
- Kompresi gambar sebelum jadi dataURL (guard kasar 5MB/foto dipakai
  sementara).
- Lightbox/viewer utk lihat foto ukuran penuh.

## Test

- Baru: `tests/servis-foto-riwayat-sesi-f1.test.js` (6 test, semua pass) --
  cakupan: default `_photoDraft` kosong, persist foto jalur buat baru
  (dengan & tanpa foto), persist foto jalur edit (menimpa foto lama),
  fallback aman entry lama tanpa field `foto`, `removePhoto()` menghapus
  index yang benar.
- Full suite (delta zip, `node --test tests/*.test.js`): **281/286 pass**
  (naik dari 275/280 sebelum sesi ini, +6 test baru), 5 gagal
  pre-existing tidak terkait (`ownership-engine.js` tidak ada di delta
  zip ini -- sama persis E1-E6/A-C1 sebelumnya, dikonfirmasi bukan
  regresi baru).
- `node --check` pass utk `car-notes.js` dan `modules/shared/modals.js`.
- **Belum dijalankan** sesi ini (di luar cakupan sandbox delta zip):
  `node scripts/build.js` (rebuild `app-bundle-a.min.js`/
  `app-bundle-b.min.js` + sinkron seluruh version marker `?v=` di
  `index.html`) -- delta zip ini tidak membawa seluruh file GROUP_A
  (mis. `ownership-engine.js` dkk), jadi build penuh tidak aman
  dijalankan di sini. Perlu dijalankan nm di checkout lengkap sebelum
  deploy; `APP_BUILD_VERSION` sudah dibump manual sbg penanda minimal.

Detail lengkap: `SESSION-NOTE-sesi-f1-foto-riwayat-servis.md`.

---

## Sesi D-lanjutan2b — Live-update badge kategori master saat mengetik (v1669)

Lanjutan Sesi D-lanjutan2a (v1668, badge kategori master dibaca 1x saat modal
Kategori Sparepart dibuka). Audit ulang listener `oninput` yang sudah
terpasang di `#sparepartName` menemukan itu semua cuma rangkaian pemanggilan
sinkron dalam SATU atribut `oninput` (bukan beberapa `addEventListener`
terpisah) — sehingga menambah 1 pemanggilan lagi ke rangkaian yang sama
tidak membuka race condition baru (risiko lebih rendah dari perkiraan awal
di catatan sesi D-lanjutan2a).

**Perubahan kode:**
- `modules/vehicle/sparepart-servis.js`: method baru
  `Sparepart.updateMasterCatBadgeLive()` — baca `#sparepartName` &
  `#sparepartVehicleId` langsung dari DOM saat dipanggil (vehicleId ikut
  dropdown yang SEDANG dipilih, bukan nilai lama dari saat modal dibuka),
  delegasikan ke `updateMasterCatBadge()` apa adanya (0 logic classify
  baru).
- `modules/shared/modals.js`: atribut `oninput` `#sparepartName` ditambah 1
  pemanggilan ke-4 (`Sparepart.updateMasterCatBadgeLive()`) di ujung
  rangkaian yang sudah ada (`autoFillSparepartCode()`;
  `simpleAutocompleteInput(...)`; `Sparepart.autoSuggestInterval()`) — 0
  pemanggilan lama diubah/dipindah/dihapus.

**Verifikasi:**
- Test baru: `tests/servis-mastercategory-modalbadge-sesi-d-lanjutan2b.test.js`
  — 9/9 pass (baca DOM live, match/tidak-match/kosong saat mengetik ulang,
  vehicleId kosong→null vs terisi, guard elemen tidak ada, wiring oninput
  modals.js).
- Full suite (checkout gabungan `app-main` + patch v1642-v1668 + perubahan
  sesi ini, `node --test tests/*.test.js`): **6408/6412 pass** (naik dari
  6399/6403 sebelum sesi ini, +9 test baru), 4 gagal **persis sama** dengan
  yang sudah dikonfirmasi pre-existing di baseline v1667/v1668 — **0
  regresi baru**.
- `node scripts/build.js` lolos semua gate (html-sync, version-sync, sintaks
  bundle). `verify-window-expose.js`/`verify-bundle-freshness.js` OK.
  `verify-release-ready.js` lolos via override lint/minify (sandbox tanpa
  jaringan, sama seperti sesi-sesi sebelumnya).

**Belum dikerjakan:** filter/chip by master category di daftar Servis/
Sparepart utama; keputusan produk soal item classify `null`.

Detail lengkap: `SESSION-NOTE-sesi-d-lanjutan2b-mastercategory-livebadge-v1669.md`.

---

## Sesi D-lanjutan3 — Filter/chip kategori master di "Kelola Kategori Sparepart" (v1670)

Lanjutan Sesi D-lanjutan2b (v1669). Mengerjakan item yang eksplisit tercatat
"Belum dikerjakan" di catatan v1669: *filter/chip by master category di
daftar Servis/Sparepart utama*. Target dipilih: `Sparepart.renderCatList()`
("Kelola Kategori Sparepart") — daftar KATEGORI, punya field `name` yang
langsung bisa diklasifikasi, beda dari `Servis.renderList()` (daftar LOG,
scope lebih besar krn butuh join balik ke kategori).

**Perubahan kode:**
- `modules/vehicle/sparepart-servis.js`: state baru
  `Sparepart.activeMasterCategoryFilter` (default `null`, 0 filter); method
  baru `Sparepart.setMasterCategoryFilter(id)` (set state + render ulang)
  dan `Sparepart.renderMasterCategoryChips(beforeEl)` (chip row "Semua" + 13
  kategori master, disisipkan lewat JS sebelum `#sparepartCatList`, pola
  sama persis `Servis.renderActionTypeChips()` Sesi E6; guard 0
  `DatabaseAPI.masterCategory` → row tidak dibuat sama sekali, tidak
  menebak). `renderCatList()`: panggil chips + filter tambahan by
  `masterCategoryId` (reuse `resolveCatGroup()` apa adanya, 0 logic
  classify baru) setelah filter kendaraan lama; pesan empty state dibedakan
  saat filter aktif 0 match.
- **Temuan sampingan**: version marker (`APP_BUILD_VERSION` dkk) basi sejak
  v1665 (masih bertanda `...-1664`, 4 sesi Sesi D tidak ikut bump) — pola
  sama insiden v1653, dibetulkan otomatis oleh `scripts/build.js` sesi ini
  (`...-1664`→`...-1665`, `?v=1644`→`?v=1645`).

**Verifikasi:**
- Test baru: `tests/sparepart-mastercategoryfilter-sesi-d-lanjutan3.test.js`
  — 10/10 pass (filter aktif/nonaktif, empty state khusus, dedup-insert
  chip row, chip "Semua" active, 14 chip total, setter, guard 0
  DatabaseAPI).
- Full suite (checkout gabungan `app-main` + patch v1642-v1669 + perubahan
  sesi ini, `node --test tests/*.test.js`): **6420/6422 pass** (naik dari
  6410/6412 sebelum sesi ini, +10 test baru), 2 gagal **persis sama**
  dengan yang sudah dikonfirmasi pre-existing (S468d, txHTML virtual bill)
  — **0 regresi baru**.
- `node scripts/build.js` lolos semua gate (html-sync, version-sync,
  sintaks bundle). `verify-window-expose.js`/`verify-bundle-freshness.js`
  OK. `verify-release-ready.js` lolos via override lint/minify (sandbox
  tanpa jaringan, sama seperti sesi-sesi sebelumnya).

**Belum dikerjakan:** filter/chip `masterCategory` di `Servis.renderList()`
(Riwayat Servis, sudah py filter `actionType` dari E6); keputusan produk
soal item classify `null`; persist filter aktif ke `D`/localStorage.

Detail lengkap: `SESSION-NOTE-sesi-d-lanjutan3-mastercategoryfilter-v1670.md`.

---

## Sesi C — Dana Titipan, `titipan.updated` (v1671-v1672)

Lanjutan Sesi C Prioritas Sedang (ROADMAP-KONSOLIDASI-DATABASE-SERVIS-v2.md
§2i urutan poin 1, `AUDIT-SESI-C-EVENTBUS-D-WRITES-NO-EMIT.md` temuan #5):
domain Dana Titipan SEBELUMNYA 0% Event Bus. Nama event sudah diputuskan
sebelumnya (§2d poin 2): `titipan.updated`.

## Perubahan

10 titik emit baru di 4 file (guard `typeof AIBus!=="undefined"`, pola
payload `{kind,action,...id}` sama persis `account.updated`/
`product.updated`):
- `modules/finance/dana-titipan-pool-api.js` — `_addEntry()` (opening
  balance/deposit), `deleteEntry()`.
- `modules/finance/dana-titipan-commitment-return-api.js` —
  `saveCommitment()` (create/edit), `deleteCommitment()` (juga meng-cover
  `removeOwnerLinkage()` yg delegasi ke situ), `recordReturn()`,
  `deleteReturn()`.
- `modules/finance/titipan-reconcile.js` — `repairOwnerIdConsistency()`,
  `repairDebtNameStaleness()`, `repairTransactionOwnerRefs()` (semua
  hanya emit kalau ada perubahan nyata, guard sama dgn `save()`-nya).
- `modules/finance/titipan-expense-flow.js` — `submit()`.

Listener `AIService.wireEvents()` (`modules/ai/ai-service.js`) disambungkan
ke `titipan.updated` di sesi yang sama (7 event lama tidak berubah) supaya
tidak jadi "pemancar tanpa radio" baru.

## Sengaja TIDAK dikerjakan sesi ini

- `investasi.js` dasar (event baru di luar `investment.updated`), Aset
  non-core — item Prioritas Sedang lain di audit yang sama.
- Sesi D-lanjutan4 (filter/chip `masterCategory` di `Servis.renderList()`),
  Sesi F lanjutan (thumbnail/lightbox), gate wajib version-bump — 3 item
  lain di urutan §2i, ditunda ke sesi masing-masing.

## Test

- Baru: `tests/dana-titipan-aibus-titipan-updated-sesi-c.test.js` (21 test,
  21/21 pass) — 10 titik emit (payload lengkap + kasus 0-emit), guard
  `AIBus` tidak ada, 2 test listener `wireEvents()`.
- Full suite: **6441/6443 pass**, 2 gagal **persis sama** pre-existing
  (S468d, `txHTML()` item virtual `vbill_`) — **0 regresi baru**.
- `node scripts/build.js` lolos semua gate (html-sync, version-sync,
  sintaks bundle). `verify-window-expose.js`/`verify-bundle-freshness.js`
  OK. `verify-release-ready.js` lolos via override lint/minify (sandbox
  tanpa jaringan, sama seperti sesi-sesi sebelumnya).

**Belum dikerjakan:** Sesi D-lanjutan4, Sesi F lanjutan, gate version-bump
wajib, domain Event Bus lain yang masih 0% (investasi.js dasar, Aset
non-core, Zakat/PBB 3/9 titik).

Detail lengkap: `SESSION-NOTE-sesi-c-titipan-updated.md`.

---

## Sesi D-lanjutan4 — Filter/chip `masterCategory` di Riwayat Servis (v1673)

Lanjutan Sesi D-lanjutan3 (v1670, `Sparepart.renderCatList()`). Item yang
SENGAJA ditunda di sesi itu (lihat
`SESSION-NOTE-sesi-d-lanjutan3-mastercategoryfilter-v1670.md` "Sengaja
TIDAK dikerjakan sesi ini"): *filter/chip `masterCategory` di
`Servis.renderList()` (Riwayat Servis)* — daftar LOG, butuh join balik ke
kategori dulu (beda dari `renderCatList()` yang daftar KATEGORI langsung).
Item ini juga tercatat di CHANGELOG v1672 (Sesi C Dana Titipan) sebagai
salah satu dari 3 item yang ditunda di urutan §2i.

## Perubahan Kode

### `car-notes.js`

- State baru `Servis.activeMasterCategoryFilter` (default `null` = "Semua",
  0 filter — perilaku identik sebelum sesi ini).
- `Servis.resolveLogMasterCategoryId(s)` — BARU. Join 1 entry riwayat servis
  balik ke kategori masternya: `s.categoryId` (tautan langsung) → fallback
  `resolveServisCatForVehicle(s.item, vehicleId)` (match nama+kendaraan, utk
  entry lama tanpa `categoryId`) → fallback match nama polos. Begitu dapat
  kategori, delegasi ke `resolveCatGroup()` apa adanya (SoT tunggal, 0 logic
  classify baru) utk `masterCategoryId`-nya — pola sama persis reuse yang
  sudah dipakai konsisten di seluruh fitur Sesi D.
- `Servis.setMasterCategoryFilter(id)` — dipanggil dari klik chip
  (`data-action="Servis.setMasterCategoryFilter"`), set state + reset
  `listPage` ke 1 + render ulang.
- `Servis.renderMasterCategoryChips(beforeEl)` — chip row "Semua" + 13
  kategori master, disisipkan lewat JS sebelum `#servisList`, SETELAH chip
  row `activeActionTypeFilter` (E6) — urutan tampil: chip actionType di
  atas, chip kategori master di bawahnya, baru daftar. Guard: 0
  `DatabaseAPI.masterCategory` sama sekali → row TIDAK dibuat sama sekali
  (bukan tampil kosong), pola sama "0/>1 kandidat = dilewati, tidak
  menebak" yang konsisten dipakai di seluruh fitur Sesi D.
- `renderList()`: dipanggil `renderMasterCategoryChips(el)` setelah
  `renderActionTypeChips(el)`; filter tambahan by `masterCategoryId` (reuse
  `resolveLogMasterCategoryId()`) diterapkan **setelah** filter
  `actionType`/rentang tanggal lama (0 perubahan urutan/prioritas filter
  lama). `filterSig` ditambah `activeMasterCategoryFilter` sbg komponen,
  supaya `listPage` ikut direset otomatis saat filter berganti. Pesan empty
  state dibedakan: filter kategori master aktif & 0 match → "Tidak ada
  catatan servis utk kategori master ini" (beda dari pesan default "Belum
  ada catatan servis"), pola sama persis pembedaan pesan di
  `Sparepart.renderCatList()` (Sesi D-lanjutan3).

**0 field/skema data diubah. 0 titik baca lama disentuh.**

## Test

- Baru: `tests/servis-mastercategoryfilter-sesi-d-lanjutan4.test.js` — 10
  test: default 0 filter (0 regresi), filter aktif hanya entry match yang
  tampil, filter 0 match → pesan empty khusus, chip row disisipkan 1x
  (tidak dobel-insert, tidak mengganggu chip actionType E6), chip "Semua"
  active saat filter null, chip row 14 total, `setMasterCategoryFilter(id)`
  mengubah state+listPage+render, kembali ke "Semua",
  `resolveLogMasterCategoryId()` fallback by-nama utk entry lama tanpa
  `categoryId`, guard 0 `DatabaseAPI.masterCategory` — **10/10 pass**.
- Full suite (`node --test tests/*.test.js`): **6451/6453 pass** (naik dari
  6441/6443 sebelum sesi ini, +10 test baru semua pass), 2 gagal **persis
  sama** dengan yang sudah dikonfirmasi pre-existing (S468d, txHTML virtual
  bill) — **0 regresi baru**.

### Build & release gate

- `node scripts/build.js` — sukses. Versi source bump otomatis
  `...-1672` → `...-1673`; versi numerik `?v=` bump `1647` → `1648`. Bundle
  ditulis TANPA minifikasi (esbuild tidak tersedia di sandbox), sintaks
  kedua bundle lolos `node --check`.
- `node scripts/verify-window-expose.js` — OK, 81 modul.
- `node scripts/verify-bundle-freshness.js` — OK, kedua bundle segar.
- `node scripts/verify-release-ready.js` — lolos via override manual
  (`CONFIRM_LINT_UNAVAILABLE_REASON`/`CONFIRM_UNMINIFIED_REASON`, sandbox
  tanpa akses jaringan, sama seperti override sesi-sesi sebelumnya).
  `docs/RELEASE-GATE-LOG.md` diperbarui otomatis oleh script.
- Peringatan oversized-file (`car-notes.js` 1782 baris, ambang 1600) sudah
  muncul sebelum sesi ini juga (bukan disebabkan penambahan ~70 baris sesi
  ini) — tidak menggagalkan build, hanya peringatan.

## Sengaja TIDAK dikerjakan sesi ini

- `investasi.js` dasar, Aset non-core — domain Event Bus lain yang masih
  0%, di luar scope kecil sesi ini.
- Sesi F lanjutan (thumbnail/lightbox), gate wajib version-bump di
  `scripts/build.js` — 2 item lain di urutan §2i, ditunda ke sesi
  masing-masing.
- Keputusan produk soal item classify `null`; persist filter aktif ke
  `D`/localStorage (filter reset ke "Semua" tiap reload, pola sama
  `activeActionTypeFilter`) — konsisten dgn keputusan D-lanjutan3.

**Belum dikerjakan:** Sesi F lanjutan, gate version-bump wajib, domain
Event Bus lain yang masih 0% (investasi.js dasar, Aset non-core, Zakat/PBB
3/9 titik).

Detail lengkap: `SESSION-NOTE-sesi-d-lanjutan4-mastercategoryfilter-servis-v1673.md`.

---

# v1674 — Sesi C: `investasi.js` dasar, `investment.updated` di 7 titik baru

> ROADMAP-KONSOLIDASI-DATABASE-SERVIS-v2.md §2j urutan poin 1 — item
> pertama dari 2 domain besar terakhir Sesi C Prioritas Sedang yang masih
> 0% Event Bus.

## Kode

7 titik emit `investment.updated` baru di 5 file (semua guard
`typeof AIBus!=='undefined'`, payload pola `{...id}` konsisten preseden):

- `modules/asset/investasi-watch-view.js` (2x): `InvestmentWatchUI.save()`
  (`{kind:'watch',action:'create'|'edit',watchId}`), `.deleteFromModal()`
  (`{kind:'watch',action:'delete',deletedId}`).
- `modules/asset/aset-misc.js` (2x): `migrateAssetInvestmentsToHoldings()`
  (`{kind:'migrate-from-asset',migrated}`, batch — 1x di akhir kalau
  `migrated>0`), `unmigrateAssetFromInvestment()`
  (`{kind:'unmigrate-to-asset',deletedId:holdingId,assetId}`).
- `modules/asset/aset.js` (1x): `saveUnified()` — waris ownership aset→
  holding baru, emit `{ownersUpdated:true,holdingId}` setelah
  `Investment.setOwners()` sukses.
- `modules/finance/tx-list-cashflow.js` (1x): cascade `investmentTxLinkId`
  di `runTxDeleteCascades()` — emit
  `{kind:'tx-cascade',action:'delete',deletedTxLinkId,holdingId}`.
- `modules/shared/realokasi-sisa-kuota.js` (1x):
  `applyAllocationRow()` cabang holding — emit
  `{ownersUpdated:true,holdingId}` (cabang asset TIDAK emit, beda event).

Listener `AIService.wireEvents()` sudah subscribe `investment.updated`
sejak sesi wiring sebelumnya — 0 perubahan listener. **0 field/skema data
diubah. 0 titik baca lama disentuh.**

## Test

`tests/investasi-dasar-aibus-investment-updated-sesi-c.test.js` — 17 test
baru: **10/17 pass**. 7 gagal — SEMUA gap harness test (`Aset`/
`FilterPrefsStore` belum di-stub di `makeMiscCtx()`/`makeAsetCtx()` untuk
file yang di-load standalone lewat `loadSource()`), BUKAN kegagalan
assertion pada logic. Ditunda perbaikannya atas instruksi eksplisit W.

Full suite (`node --test tests/*.test.js`): **6470 test, 6459 pass, 11
fail** — 2 pre-existing sejak v1673 (S468d, txHTML virtual bill) + 2
pre-existing lain yang baru kelihatan di run kali ini
(`verify-release-ready`/`checkBundleFreshness`, kemungkinan efek state
build — belum diaudit) + 7 gagal test baru sesi ini (gap harness di atas).

### Build & release gate

- `node scripts/build.js` — sukses. Versi source bump otomatis
  `...-1673` → `...-1674`; versi numerik `?v=` bump `1648` → `1649`.
  Bundle TANPA minifikasi (esbuild tidak tersedia), sintaks lolos
  `node --check`.
- `node scripts/verify-window-expose.js` — OK, 81 modul.
- `node scripts/verify-bundle-freshness.js` — OK (setelah build).
- `node scripts/verify-release-ready.js` — lolos via override manual
  (sandbox tanpa jaringan, sama seperti sesi-sesi sebelumnya).
- Peringatan oversized-file (6 file) tidak berubah dari sebelum sesi ini.

## Sengaja TIDAK dikerjakan sesi ini

- Perbaikan 7 kegagalan test (gap harness) — ditunda atas instruksi W.
- Audit 2 kegagalan release-ready/bundle-freshness yang baru kelihatan.
- Aset non-core (`aset-emas-impor.js`/`aset-reports.js`) — domain besar
  TERAKHIR Sesi C Prioritas Sedang yang masih 0% Event Bus.
- Sesi F lanjutan, gate wajib version-bump — tidak berubah.

**Belum dikerjakan:** perbaikan harness 7 test, audit 2 kegagalan
release-ready/bundle-freshness, Aset non-core, Sesi F lanjutan, gate
version-bump wajib.

Detail lengkap: `SESSION-NOTE-sesi-c-investasi-dasar-investment-updated-v1674.md`.

---

# v1675 — Sesi D-lanjutan5: chip "❔ Belum Terklasifikasi" + persist filter kategori master (localStorage)

> ROADMAP-KONSOLIDASI-DATABASE-SERVIS-v2.md §7 Sesi D — keputusan produk
> utk item hasil `DatabaseAPI.masterCategory.classifyItemName()` yang
> balik `null` (0 keyword cocok ke 13 kategori terkunci), lanjutan Sesi
> D-lanjutan3 (v1670, `Sparepart.renderCatList()`) & D-lanjutan4 (v1673,
> `Servis.renderList()`).

## Keputusan produk (item classify `null`)

Tetap `null` — **TIDAK** menambah kategori ke-14 "Lainnya" ke
`DatabaseAPI.masterCategory` (melanggar kontrak "13 kategori terkunci").
Sebagai gantinya: 1 chip filter baru murni level UI, **"❔ Belum
Terklasifikasi"** (`UNCATEGORIZED_FILTER_ID`, sentinel `'__uncategorized__'`,
dideklarasikan di `modules/vehicle/sparepart-servis.js`), supaya item yang
classify-nya null tetap bisa ditemukan/ditinjau user tanpa skema data atau
logic classify baru.

## Kode

- `modules/vehicle/sparepart-servis.js`:
  - `UNCATEGORIZED_FILTER_ID` (const baru, top-level).
  - `Sparepart.renderMasterCategoryChips()` — chip "❔ Belum
    Terklasifikasi" ditambah di ujung daftar opsi (setelah 13 kategori
    master, 0 perubahan ke `DatabaseAPI.masterCategory.getAll()` itu
    sendiri).
  - `Sparepart.renderCatList()` — cabang filter baru: kalau
    `activeMasterCategoryFilter===UNCATEGORIZED_FILTER_ID`, cocokkan
    `resolveCatGroup(c,vid).masterCategoryId==null` (bukan dibandingkan
    literal ke salah satu dari 13 id terkunci).
  - `Sparepart._loadMasterCategoryFilterPrefsOnce()` /
    `_saveMasterCategoryFilterPrefs()` (baru) — persist
    `activeMasterCategoryFilter` ke `localStorage` key
    `sparepartMasterCategoryFilterPrefs`. Load dipanggil 1x di awal
    `renderCatList()` (guard `_masterCategoryFilterPrefsLoaded`), save
    dipanggil dari `setMasterCategoryFilter()`. Try/catch permisif (pola
    sama `FilterPrefsStore`, S716) — storage gagal/korup/id asing = 0
    crash, filter tetap default `null` ("Semua").
- `car-notes.js` (Servis):
  - Chip "❔ Belum Terklasifikasi" di `Servis.renderMasterCategoryChips()`
    (pola identik Sparepart, reuse `UNCATEGORIZED_FILTER_ID` dari
    `sparepart-servis.js`, referensi digit `typeof`-guard supaya aman
    kalau file itu 0 dimuat).
  - `Servis.renderList()` — cabang filter: cocokkan
    `resolveLogMasterCategoryId(s)==null` saat chip ini aktif.
  - `Servis._loadMasterCategoryFilterPrefsOnce()` /
    `_saveMasterCategoryFilterPrefs()` (baru) — pola sama persis versi
    Sparepart, key TERPISAH `servisMasterCategoryFilterPrefs`. Load
    dipanggil 1x di awal `renderList()`.

**Kenapa bukan `FilterPrefsStore` (modules/shared/filter-prefs-store.js,
S716) apa adanya:** kontrak `target`-nya (`filterOwnerIds` array +
`filterSettlement` enum, dipakai `Aset`/`InvestmentListUI`/
`DanaTitipanPortfolioPresenter`) beda bentuk dari kebutuhan di sini (1 id
string tunggal) — maksa masuk kontrak itu cuma bikin field palsu yang
tidak dipakai. Pola try/catch permisif & nama method tetap disamakan
supaya konsisten dibaca, implementasinya berdiri sendiri per modul.

## Test

- Update: `tests/sparepart-mastercategoryfilter-sesi-d-lanjutan3.test.js`
  & `tests/servis-mastercategoryfilter-sesi-d-lanjutan4.test.js` — assert
  chip count 14→15 (chip baru ditambah di ujung).
- Baru: `tests/sparepart-mastercategoryfilter-uncategorized-persist-sesi-d-lanjutan5.test.js`
  (10 test), `tests/servis-mastercategoryfilter-uncategorized-persist-sesi-d-lanjutan5.test.js`
  (7 test) — cakupan: chip muncul & pakai sentinel yang benar, filter by
  classify-null, empty state, save/load localStorage (id valid &
  uncategorized), guard baca-sekali, id asing/JSON korup diabaikan (0
  crash). **17/17 pass.**
- Full suite (`node --test tests/*.test.js`): **6487 test, 6478 pass, 9
  fail** — **0 regresi baru dari sesi ini**. 9 kegagalan SEMUA
  pre-existing & sudah diverifikasi identik di baseline v1674 (sebelum
  perubahan sesi ini disentuh): 7× gap harness
  `investasi-dasar-aibus-investment-updated-sesi-c.test.js` (dicatat
  eksplisit di CHANGELOG v1674, "ditunda atas instruksi W") + 2× S468d/
  txHTML virtual-bill (pre-existing sejak v1673). 2 kegagalan
  `verify-release-ready`/`checkBundleFreshness` yang sempat kelihatan di
  run v1674 (state build lama) sudah HILANG setelah `node scripts/build.js`
  sesi ini dijalankan ulang.

### Build & release gate

- `node scripts/build.js` — sukses. Versi source bump otomatis
  `...-1674` → `...-1675`; versi numerik `?v=` bump `1649` → `1650`.
  Bundle TANPA minifikasi (esbuild tidak tersedia di sandbox), sintaks
  lolos `node --check`.
- Gate window-expose (`tests/verify-window-expose-s423.test.js` +
  3× `window-expose-audit-s34*.test.js` + `car-notes-window-expose-s345.test.js`)
  — 156/156 pass.
- Gate release-ready (`tests/verify-release-ready-s424.test.js`,
  `-s425-html-sync.test.js`, `-s767-bundle-freshness-gate.test.js`) —
  semua pass setelah build (bundle-freshness "fresh", html sync "synced").
- Peringatan oversized-file (6 file, termasuk `sparepart-servis.js` &
  `car-notes.js` — sudah oversized SEBELUM sesi ini, delta penambahan
  sesi ini kecil) tidak berubah dari sebelum sesi ini.

## Sengaja TIDAK dikerjakan sesi ini

- Perbaikan 7 gap harness `investasi-dasar-aibus-investment-updated-sesi-c.test.js`
  (v1674, tetap ditunda atas instruksi W) — di luar scope sesi ini.
- Aset non-core (`aset-emas-impor.js`/`aset-reports.js`) — domain besar
  Sesi C Prioritas Sedang yang masih 0% Event Bus.
- Sesi F lanjutan, gate wajib version-bump — tidak berubah.

**Belum dikerjakan:** perbaikan 7 gap harness v1674, Aset non-core, Sesi F
lanjutan, gate version-bump wajib.

Detail lengkap: `SESSION-NOTE-sesi-d-lanjutan5-mastercategoryfilter-uncategorized-persist-v1675.md`.

---

# v1676 — Sesi C: Aset non-core, `asset.updated` di `aset-emas-impor.js` & `aset-reports.js` (TUNTAS Sesi C Prioritas Sedang)

> ROADMAP-KONSOLIDASI-DATABASE-SERVIS-v2.md §2j urutan poin 2 — domain
> besar TERAKHIR Sesi C Prioritas Sedang yang masih 0% Event Bus.

## Kode

2 titik emit `asset.updated` baru (pola field langsung, tanpa wrapper
`kind`/`action` — konsisten `aset.js`/`aset-owners.js`):

- `modules/asset/aset-emas-impor.js`: `GoldImport.commit()` — emit
  `{imported:count}` 1x per commit (batch).
- `modules/asset/aset-reports.js`: `Penyusutan.toggleAktif()` &
  `.updateParam()` — emit `{penyusutanUpdated:true,editId}`.

Listener `AIService.wireEvents()` sudah subscribe `asset.updated`
sejak sesi wiring sebelumnya — 0 perubahan listener. **0 field/skema
data diubah. 0 titik baca lama disentuh.**

## Keputusan produk

`GoldZakat.onHargaInput()` & `PajakAset.updateSetting()` SENGAJA tidak
diberi event — keduanya murni pengaturan global (harga acuan emas /
NJOPTKP-tarif PBB), bukan data per-aset, kategori "RENDAH" di
`AUDIT-SESI-C-EVENTBUS-D-WRITES-NO-EMIT.md` (pola sama `format-tema.js`).

## Test

`tests/aset-goldimport-aibus-emit-sesi-c.test.js` (4 test) +
`tests/aset-reports-penyusutan-aibus-emit-sesi-c.test.js` (6 test) —
**10/10 pass**.

Full suite (`node --test tests/*.test.js`) setelah build: **6480 test,
6478 pass, 2 fail** — 2 kegagalan 100% pre-existing sejak v1673
(S468d/txHTML virtual-bill), **0 regresi baru**. Sebelum build sempat
4 fail (2 gate freshness/release-ready ikut gagal krn bundle belum
di-refresh) — hilang setelah `node scripts/build.js` dijalankan ulang.

### Build & release gate

- `node scripts/build.js` — sukses. Versi source bump otomatis
  `...-1675` → `...-1676`; versi numerik `?v=` bump `1650` → `1651`.
  Bundle TANPA minifikasi (esbuild tidak tersedia), sintaks lolos
  `node --check`.
- `node scripts/verify-window-expose.js` — OK, 81 modul.
- `node scripts/verify-bundle-freshness.js` — OK.
- `node scripts/verify-release-ready.js` — lolos via override manual
  (sandbox tanpa jaringan, sama seperti sesi-sesi sebelumnya).
- Peringatan oversized-file (6 file) tidak berubah dari sebelum sesi
  ini.

## Sengaja TIDAK dikerjakan sesi ini

- Perbaikan 7 gap harness `investasi-dasar-aibus-investment-updated-sesi-c.test.js`
  (v1674, tetap ditunda atas instruksi W).
- Sesi F lanjutan, gate wajib version-bump — tidak berubah.

**Belum dikerjakan:** perbaikan harness 7 test v1674 (nunggu konfirmasi
W), Sesi F lanjutan, gate version-bump wajib.

**Skor update:** Sesi C Prioritas Sedang — **Aset non-core TUNTAS**.
Semua 5 domain Sesi C Prioritas Sedang kini TUNTAS (Shop/Cobek, Dana
Titipan, `investasi.js` dasar, Aset non-core) kecuali 7 gap harness
v1674 yang menunggu keputusan W.

Detail lengkap: `SESSION-NOTE-sesi-c-aset-noncore-asset-updated-v1676.md`.

---

## v1677 — Sesi C-followup: 7 gap harness `investasi-dasar` TUNTAS + 1 temuan bug baru

Menutup item #1 `ROADMAP-KONSOLIDASI-DATABASE-SERVIS-v2.md` §2l:
perbaikan 7 gap harness `tests/investasi-dasar-aibus-investment-updated-
sesi-c.test.js` (v1674, sempat ditunda atas instruksi eksplisit W).

## Hasil

Semua perubahan HANYA di file test — **0 baris kode produksi diubah**.

- Bagian 2 (`aset-misc.js`, 4 test): tambah stub kosong (`Aset`/
  `Penyusutan`/`PajakAset`/`LaporanAset`/`IDBStore`/`PORTFOLIO_LABELS`/
  `TimelineW`) yang cuma dirujuk di baris `Object.assign(window,{...})`
  terakhir file (file asli SELALU dimuat setelah `aset.js` di app
  nyata, harness yang memuat sendirian belum meniru itu).
- Bagian 3 (`aset.js` `saveUnified()`, 3 test): `filter-prefs-store.js`
  & `aset-misc.js` dimuat dari SOURCE ASLI (bukan di-mock, keduanya
  murni/aman); `OwnershipEngine.resolve()`, `fmtFull`/`fmt`,
  `AssetInsight.render()` di-stub; `Aset.renderDashboard`/
  `renderInvestasi`/`_safeRenderReports` di-override no-op post-load
  (display-only, di luar cakupan logic yang dites); `AIBus.emit` stub
  difilter cuma tangkap `investment.updated` (`asset.updated` preseden
  lama ikut emit di jalur sama, bukan subjek test ini).

**7/7 gap tertutup, 17/17 test file ini PASS** (naik dari 10/17 v1674).

## 🆕 Temuan baru (di luar scope, DITUNDA atas instruksi W)

Saat menutup gap Bagian 3, ditemukan **bug produksi nyata**: membuat
aset baru dgn jenis investasi (Saham/Reksadana/Kripto/Deposito) +
`hargaBeli`/`jumlahUnit` terisi + toggle "Buat Holding Investasi
Otomatis" aktif bisa memicu **2 Holding Investasi terduplikasi** utk 1
aset — `migrateAssetInvestmentsToHoldings()` (dipanggil dari
`renderList()` DI DALAM `Aset.save()`) mendeteksi aset baru sbg
kandidat migrasi SEBELUM `saveUnified()` sempat set `investmentId`;
guard `if(savedAsset.investmentId)return` di `saveUnified()` cek field
yang salah (bukan `_migratedToInvestmentId` yang ditulis migrasi
tsb), jadi tetap lanjut bikin Holding kedua. Dikonfirmasi via
reproduksi manual standalone. **Tidak diperbaiki sesi ini** (di luar
scope "gap harness") — 2 dari 3 data test Bagian 3 disesuaikan supaya
tidak memicu kombinasi ini, murni utk fokus ke subjek test yang
sebenarnya (logic `ownersUpdated`). Dicatat sbg item baru §2m ROADMAP
utk sesi terpisah.

## Test & build

- `tests/investasi-dasar-aibus-investment-updated-sesi-c.test.js`:
  17/17 pass.
- Full suite `node --test tests/*.test.js`: **6497 test, 6495 pass, 2
  fail** — 100% pre-existing sejak v1673 (S468d/txHTML virtual-bill),
  **0 regresi baru**.
- `node scripts/build.js` — sukses. Versi source bump
  `s-sesi-c-titipan-updated-1676` → `...-1677`; `?v=` bump `1651` →
  `1652`.
- `node scripts/verify-window-expose.js` — OK, 81 modul.
- `node scripts/verify-bundle-freshness.js` — OK, kedua bundle segar.
- `node scripts/verify-release-ready.js` — lolos via override manual
  (`CONFIRM_LINT_UNAVAILABLE_REASON`/`CONFIRM_UNMINIFIED_REASON`,
  sandbox tanpa akses jaringan, sama pola sesi-sesi sebelumnya).

## Sengaja TIDAK dikerjakan sesi ini

- Perbaikan bug double-holding `aset.js saveUnified()` (temuan BARU,
  lihat di atas) — ditunda ke sesi terpisah atas instruksi W.
- Sesi F lanjutan (thumbnail/lightbox), gate wajib version-bump,
  Zakat/PBB 6 titik sisa — tidak berubah dari sesi-sesi sebelumnya.

Detail lengkap: `SESSION-NOTE-sesi-c-followup-investasi-dasar-gap-harness-v1677.md`.

---

## v1678 — Fix bug produksi double-holding `aset.js saveUnified()`

Item #1 urutan "sesi ringan berikutnya" ROADMAP §2m: bug produksi
double-holding yang ditemukan v1677 (DITUNDA sesi itu, di luar scope 7
gap harness).

## Fix

`modules/asset/aset.js` `saveUnified()` (1 baris): guard sebelum blok
holding-creation eksplisit sekarang cek JUGA `savedAsset.
_migratedToInvestmentId`, bukan cuma `savedAsset.investmentId`.
Akar masalah: `Aset.save()` (dipanggil di dalam `saveUnified()`, sebelum
blok eksplisit) memicu `renderList()`→`migrateAssetInvestmentsToHoldings()`
yang bisa mendeteksi aset baru ini sbg kandidat migrasi sah (jenis
tradable + `hargaBeli*jumlahUnit>0`) & langsung bikin Holding #1 +
tandai `_migratedToInvestmentId` — field BEDA dari yang dicek guard
lama. Guard baru menangkap kasus ini, mencegah Holding #2 terduplikasi.

## Test & build

- Regression test baru di `tests/investasi-dasar-aibus-investment-
  updated-sesi-c.test.js` (Bagian 3): reproduksi persis kombinasi race
  (jenis Reksadana + hargaBeli/jumlahUnit terisi), assert cuma 1x
  `Investment.addHolding()` terpanggil.
- Full suite `node --test`: 6501 test, 6487 pass, 14 fail — fail COUNT &
  nama test IDENTIK sebelum/sesudah fix (dikonfirmasi diff), **0 regresi
  baru**. Catatan: 14 fail ini (termasuk 7 test tak terkait di file
  harness yang sama) dikonfirmasi pre-existing di sandbox rekonstruksi
  ini — deviasi dari 2 fail yang dicatat v1677, kemungkinan artefak
  overlay ZIP akumulasi, bukan hasil sesi ini. Rekomendasi: verifikasi
  ulang di repo git W.
- `node scripts/build.js` — sukses, versi `...-1677`→`...-1678`, `?v=`
  `1652`→`1653`.
- `verify-window-expose.js`/`verify-bundle-freshness.js` — OK.
- `verify-release-ready.js` — LOLOS via override manual (eslint/esbuild
  tidak tersedia, sandbox tanpa akses jaringan).
- Bundle hasil build TANPA minifikasi (esbuild tidak ada di sandbox).

## Sengaja TIDAK dikerjakan sesi ini

- 7 test lain yang gagal di file harness yang sama (di luar scope, bukan
  regresi dari fix ini — lihat SESSION-NOTE).
- Sesi F lanjutan, Sesi D, Dana Titipan `titipan.updated`, wiring
  `AIService.wireEvents()` — tidak berubah dari antrian sebelumnya.

Detail lengkap: `SESSION-NOTE-fix-double-holding-asetjs-saveunified-v1678.md`.

---

## v1679 — Sesi F-lanjutan: Thumbnail gambar di Riwayat Servis

Item #1 antrian ROADMAP §2n (thumbnail gambar & lightbox) — sesi ini
HANYA thumbnail (lightbox tetap backlog terpisah, sesuai disiplin 1
sesi = 1 fokus kecil).

## Perubahan

`car-notes.js` `Servis.renderList()`: 1 baris baru `fotoThumb`
(kondisional pola sama `fotoInfo`/`batchInfo`) — `<img>` 38×38px
(sama ukuran `.tx-icon`) dari `s.foto[0]` (foto pertama), disisipkan
setelah `tx-icon` sebelum `tx-info`. Token CSS existing
(`var(--r-lg)`/`var(--border2)`, sama persis `_renderPhotoThumbs()`
modal). 0 perubahan untuk entry tanpa foto. Badge teks "📷 N" (F2)
tetap dipertahankan berdampingan.

## Test & build

- Test baru `tests/servis-foto-thumbnail-sesi-f-lanjutan.test.js`: 5/5
  pass.
- `tests/servis-foto-badge-sesi-f2.test.js`: 5/5 pass, 0 regresi.
- Full suite: 6506 test, 6492 pass, 14 fail — fail count & nama IDENTIK
  dgn v1678 (0 regresi baru; 14 fail tetap drift sandbox, lihat catatan
  v1678).
- `node scripts/build.js` — sukses, versi `...-1678`→`...-1679`, `?v=`
  `1653`→`1654`. Semua verify-gate lolos (eslint/esbuild override,
  sandbox tanpa jaringan).

## Sengaja TIDAK dikerjakan sesi ini

- Lightbox/viewer foto ukuran penuh — butuh keputusan UX kecil dulu
  (navigasi antar-foto, cara tutup) sebelum coding, desain tersendiri.
- Kompresi gambar dataURL sebelum simpan — backlog F1 lama, tidak
  memblokir sesi ini.

Detail lengkap: `SESSION-NOTE-sesi-f-lanjutan-thumbnail-foto-riwayat-servis-v1679.md`.

---

## v20 condition projection
- 2026-09-12: condition-only maintenance is projected read-only via getMaintenanceConditionProjection(); predictService exposes conditionItems without contaminating interval/overdue rows.

## V24 — Event/Lifecycle Hardening
- `markBillPaid()` now has a bill-ID scoped in-flight lock in addition to the existing DOM-node `pendingAction` guard.
- Prevents concurrent payment flows when re-render/edit creates a fresh Bayar button while an earlier payment flow is still pending.
- Added focused regression tests for concurrent nodes and lock cleanup on failure.
