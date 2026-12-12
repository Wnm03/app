# COVERAGE-PER-MODULE.md — test coverage per module family (AUTO-GENERATED, JANGAN EDIT MANUAL)

> Di-generate otomatis oleh `node scripts/generate-coverage-per-module.js` —
> dipanggil juga otomatis di akhir setiap `node build.js` yang sukses. S331,
> tindak lanjut poin #3 (TERAKHIR) dari daftar saran maintainability user
> pasca-audit S324 ("coverage per modul") — lihat komentar header
> `scripts/generate-coverage-per-module.js` untuk metodologi lengkap & batasannya.
>
> **Batasan penting**: ini cakupan STRUKTURAL (berapa file test yang secara
> LANGSUNG me-load minimal 1 file di family itu lewat `loadSource([...])`/
> literal path lain), BUKAN code-coverage ter-instrumentasi (mis. istanbul/c8).
> Family dgn "0 test file" belum tentu 0% teruji sungguhan (bisa saja diuji
> tidak langsung lewat modul lain yang memanggilnya) — anggap sbg sinyal awal
> utk ditinjau, bukan vonis akhir. Kalau file ini kelihatan tidak sinkron,
> jalankan ulang generatornya, JANGAN diedit tangan.

Terakhir digenerate: 2026-12-12T04:55:18.515Z
Total file test (`tests/*.test.js`): 1824 · Total module family: 16

| Module family | File source (.js) | File test yang menyentuh | Status |
|---|---:|---:|---|
| `economic-intelligence` | 20 | 2 |  |
| `modules/self-reward` | 3 | 4 |  |
| `lifeos` | 30 | 5 |  |
| `modules/logistics` | 2 | 9 |  |
| `modules/cross` | 17 | 14 |  |
| `modules/engine` | 1 | 22 |  |
| `modules/ai` | 7 | 38 |  |
| `modules/dashboard-hub` | 8 | 39 |  |
| `modules/home` | 3 | 53 |  |
| `modules/business` | 11 | 67 |  |
| `modules/shop` | 32 | 159 |  |
| `modules/asset` | 27 | 255 |  |
| `root` | 22 | 452 |  |
| `modules/vehicle` | 194 | 455 |  |
| `modules/finance` | 77 | 541 |  |
| `modules/shared` | 60 | 689 |  |
