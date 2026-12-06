KELUARGA W — PATCH KUMULATIF S3184 (STATUS HOLD)
=================================================

BASELINE DAN LAPISAN
- Baseline: app-main (6).zip, package keluarga-w 0.85.10.
- Urutan overlay: baseline -> PATCH-DANA-TITIPAN-MANAGED-FUND-CUMULATIVE-S3131-3179.zip -> kw-renov-modal-akumulasi-S3183.zip -> perubahan S3184.
- Build akhir: s3131-transfer-engine-single-source-3184.
- Versi HTML: ?v=3184. Service worker: kw-cache-v3184.
- Arsip ini hanya berisi file yang berbeda dari baseline: 77 file (28 baru, 49 berubah, 0 dihapus).

RINGKASAN S3184
1. Form tagihan proyek non-klien memakai satu pemilih "Perlakuan dana": Ditalangi / Investasi saya.
2. Detail pembayaran dapat mengubah talangan menjadi investasi dan sebaliknya tanpa menghapus pembayaran atau membuat transaksi baru.
3. Konversi ditolak jika piutang sudah dibayar sebagian/lunas, akun bukan SELF, proyek klien/arsip/batal, rencana modal tidak ada, pemilik offset tidak ada, atau nominal melebihi sisa komitmen.
4. Konversi atomik mencakup transaksi, proyek, tagihan/arsip, utang, dan piutang. Gagal simpan mengembalikan perubahan. Nominal transaksi dan saldo akun tidak berubah.
5. "Samakan porsi laba dengan porsi modal" adalah kontrol sekunder, default mati. Ia hanya mengisi draft setelah pembayaran investasi berhasil disimpan; tidak menyimpan p.bagiHasil otomatis. Penyimpanan tetap melalui tombol Simpan Bagi Hasil.
6. Tombol kartu Modal dan tombol detail memakai fungsi draft yang sama. Form txModal transaksi tertaut proyek tidak diberi jalur investasi baru.
7. Tidak ada migrasi data. Backup asli tidak dimasukkan dan tidak diubah.

BUKTI YANG DIJALANKAN DI SESI INI
- Full test: 11.431 tes, 11.429 lulus, 0 gagal, 2 skip; 32/32 shard, TEST_SHARD_TIMEOUT_MS=280000.
- Regresi Renovasi + S282/S283/S2841/S2848/S2850: 364/364 lulus.
- ESLint seluruh repo: `npx eslint . --quiet` exit 0 (0 error; warning tidak dihitung karena --quiet).
- Build minified: `node scripts/build.js 3184 --require-minify` lulus; kedua bundle lolos node --check.
- `node scripts/sync-docs.js`: 17 dokumen sinkron.
- `python3 scripts/refresh-file-hashes.py --write`: 203 entri, 0 basi, 0 hilang.
- `verify-window-expose.js`: lulus, 91 modul action ter-expose.
- Bundle freshness, version integrity, runtime lifecycle, delete manifest, no-inline-handlers, no-personal-data, docs-sync, service-SOT, dan release-firewall: lulus.
- `verify-release-ready.js`: RELEASE GATE LOLOS.

BELUM DIUJI / MENAHAN RILIS
- Browser E2E S3184, S3180, S3174, dan upgrade service worker tidak dapat membuka server lokal: Chromium mengembalikan ERR_BLOCKED_BY_ADMINISTRATOR sebelum aplikasi dimuat. Karena itu alur 390x844, 390x514, backup-restore-reload, dan pageerror belum diverifikasi di browser.
- Belum ada uji HP Android nyata: keyboard virtual, date picker native, scroll sentuh, dan WebView wrapper untuk pemilih Perlakuan dana, tombol Samakan porsi laba, serta modal Atur Modal.
- Penerimaan browser dan perangkat nyata masih wajib sebelum deploy.

STATUS
RELEASE_HOLD — JANGAN DEPLOY.
Release gate struktural lulus, tetapi itu tidak menggantikan E2E browser dan uji HP Android yang masih terblokir/belum dilakukan.

PETUNJUK PATCH
- Ekstrak isi ZIP ke atas folder aplikasi hasil baseline, pertahankan path relatif.
- Arsip ini bukan full repository dan bukan ZIP siap deploy. Upload seluruh file yang berubah hanya setelah HOLD dicabut melalui verifikasi browser dan perangkat nyata.
- PATCH-FILE-SHA256.txt berisi checksum file patch selain file checksum itu sendiri dan PATCH-MANIFEST.json.
- Backup-keluarga-W-2026-12-04.json tidak disertakan. SHA-256 backup asli: dcdaa7ebb9fb4b68c92e2f312191a7be8b11032273c36acd0790a4f0959d53ab
