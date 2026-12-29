# SIAB1 (evolusionx3): Project Instructions

SIAB1 adalah platform ujian CBT berbasis browser & Android Native Kiosk untuk sekolah. Stack: FastAPI (Python), Go hot-path (`go/`), PostgreSQL + PgBouncer + Redis, Vanilla JS modular bundles, Android Kotlin (`android-kiosk/`).

## Always read first
- PRD.md
- ARCHITECTURE.md

## Read before you…
- ubah tampilan, warna, tipografi, atau komponen UI: `DESIGN_SYSTEM.md`
- sentuh autentikasi, JWT, SXB/Kiosk guard, atau data pengguna: `SECURITY.md`
- tulis atau ubah kode di stack mana pun: `CODE_STYLE.md`
- ubah tabel, kolom, index, atau migrasi database: `DATA_MODEL.md`
- tambah atau ubah endpoint API / kontrak WebSocket / bridge: `API_SPEC.md`
- tambah tes atau jalankan validasi rilis: `TESTING.md`
- mulai fitur atau perbaikan baru: `ROADMAP.md` (hanya kerjakan item di bawah `Now`)
- ganti pola arsitektur atau teknologi: `DECISIONS.md`
- mulai sesi atau sebelum commit: `CHANGELOG.md`

## Commands
- `python3 -m pytest -q tests` — full backend & contract regression tests
- `python3 -m pytest -q tests/test_native_kiosk_contract.py tests/test_native_lean_exam_modules.py tests/test_frontend_bundle_sync.py tests/test_nginx_static_offload.py` — tes kontrak cepat tanpa DB penuh
- `bash scripts/verify_frontend_bundles.sh` — verifikasi 13 bundle JS aktif sinkron dengan modul sumber
- `node --check static/js/exam-system.js` — cek sintaks bundle JS ujian
- `(cd go && go test ./... && go vet ./... && go build ./cmd/server)` — tes, vet, dan build Go hot-path
- `(cd android-kiosk && ./gradlew :app:compileDebugKotlin :app:lintDebug --no-daemon)` — compile & lint Android Native Kiosk
- `docker compose -f docker-compose.production.yml config --quiet` — validasi konfigurasi Compose produksi
- `python3 scripts/check_security.py` — audit keamanan lokal & dependensi

## Rules
- Rencanakan perubahan maksimal 3 langkah singkat sebelum menulis kode; jangan menebak diam-diam bila spesifikasi ambigu.
- **Jangan edit bundle JS hasil generate langsung** (13 bundle aktif di `scripts/frontend_bundle_registry.csv`); edit modul sumber lalu jalankan `scripts/build_*_bundle.sh` dan `scripts/verify_frontend_bundles.sh`.
- Di FastAPI, wajib pisahkan `get_db_read()` (query baca) dan `get_db_write()` (operasi tulis).
- Di halaman siswa & Android Kiosk, **jangan** menambah `backdrop-filter` / animasi `infinite` atau menaruh I/O disk/kripto di UI thread.
- **Jangan** mengedit `.env*`, mencetak secret/token/private key/IP VPS nyata ke kode atau dokumen.
- **Jangan** menjalankan `docker volume prune` atau perintah yang menghapus volume data ujian.
- Ikuti aturan *Living Docs*: setiap commit tambah 1 baris ke `CHANGELOG.md`; tukar pola tambah entri ke `DECISIONS.md`; item `Now` selesai centang di `ROADMAP.md`.

## Done means
- [ ] Semua tes, lint, dan bundle check yang relevan lulus (`TESTING.md`)
- [ ] Perubahan UI hanya memakai design tokens dari `DESIGN_SYSTEM.md`
- [ ] Satu baris perubahan ditambahkan ke `CHANGELOG.md` sebelum commit
- [ ] Ruang lingkup perubahan tidak melewati daftar `Now` di `ROADMAP.md`
