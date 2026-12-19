# S3443 + S3444 — baris langkah alat + tombol Stop (build 3557) — KANDIDAT LENGKAP
Akumulatif: S3435 + S3436 + S3437 + S3438(+b) + S3439 + S3440 + S3443 + S3444 di atas `app-main_4`. ZIP ini hanya berisi file yang berbeda dari `app-main_4`.

## Yang berubah
| File | Perubahan |
|---|---|
| `modules/ai/ai-tool-loop.js` | `onStep` + `signal` (Stop); `_race` ikut dilepas saat abort; `_rows()` ringkas jumlah baris |
| `modules/ai/ai-chat-steps-ui.js` (BARU, GROUP_B 357→358) | baris langkah, tombol Kirim↔Stop, `showStopped`, `toggleAIStep`; saklar `aiSteps` |
| `modules/ai/ai-agent-providers.js`, `ai-chat.js` | meneruskan `signal`/`onStep`; Stop di `sendChat`; `ai-chat.js` 1503→1501 baris |
| `index.html`, `app_production.html`, `modules/shared/profil-pengaturan.js` | saklar `sAISteps` (default mati) |
| `minimal-ui-theme.css` | kelas `.ai-steps/.ai-step*`, `.chat-send.is-stop` (+0,8 KB; anggaran 8 KB) |
| `scripts/build.js` | modul baru masuk daftar bundle B |
| build | bundle A/B, `sw.js` kw-cache-v3557, `docs/` disinkronkan, FILE-MAP, COVERAGE, FILE-HASHES, CHANGELOG |
| tes/e2e | `tests/s3443-s3444-langkah-stop.test.js` (10), pin `s2252`/`s2391` 358, `e2e/s3443-s3444-langkah-stop-browser.js` (16) |

## Gerbang (dijalankan)
- Suite penuh (setelah build akhir): 12.238 tes, 12.234 lulus, 0 gagal, 4 skip. Sebelum merapikan: 5 gagal (3 pin hitungan/hash, 2 pin ukuran `ai-chat.js`) — semuanya diselesaikan, bukan dilonggarkan.
- Tes baru: 10/10 di kode baru; 9/10 gagal di kode S3440 (hanya kasus "tanpa callback" yang sama).
- E2E Chromium (backup 14 Des, jaringan AI dimock): 16/16, termasuk Stop < 3 dtk saat panggilan menggantung 8 dtk, respons terlambat tidak muncul, Enter tidak menghentikan.
- eslint pada file berubah: 0 error. verify-window-expose OK. verify-source-size --strict: hanya peringatan lama. `verify-release-ready.js`: LOLOS.

## Yang BELUM terverifikasi
- Perilaku abort fetch sungguhan di Safari/Chrome HP dan API asli (Claude/Gemini/OpenAI/Groq/OpenRouter): hanya mock.
- Jalur fallback prompt penuh (`callAIProviderOnce`) tidak punya sinyal batal: Stop melepas UI seketika, tetapi permintaan jaringannya berjalan sampai selesai di latar dan hasilnya dibuang.
- Streaming (S3449) dan S3445 (stabilisasi Rilis 1) belum dikerjakan.

## Uji di HP
Nyalakan "Baris langkah & tombol Stop" (AI Asisten). Tanya sesuatu yang memakai alat (mis. tagihan): baris langkah muncul dan bisa diketuk. Kirim pertanyaan lalu ketuk ■: harus muncul "Dihentikan", tanpa kartu aksi baru, dan Kirim aktif lagi.
