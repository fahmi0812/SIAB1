# Panduan Pengujian: SIAB1 (evolusionx3)

Dokumen ini menjadi rujukan tunggal perintah tes, cakupan suite, alur E2E kritis, data uji, dan syarat selesai (*done checklist*) untuk pengembangan SIAB1.

## 1. Peta & Jumlah Suite Tes Saat Ini

Berdasarkan inventarisasi repositori saat ini:

- **Python (`tests/`): 105 file tes** (`tests/test_*.py`), mencakup:
  - *Exam Lifecycle, Hot-Path, Sync & Grading* (~29 file): `test_exam_start_*`, `test_answer_*`, `test_final_submit_service.py`, `test_submit_hotpath_guard.py`, `test_exam_timer_semantics.py`, `test_grading_developer_scope.py`, dll.
  - *Go Native & Canary* (8 file): `test_go_join_native.py`, `test_go_start_native.py`, `test_go_answer_native.py`, `test_go_start_parity_fixture.py`, `test_go_*_canary_routing.py`, `test_go_exam_write_proxy.py`, `test_canary_api8_isolation.py`.
  - *Kiosk, APK, SEB & Flutter* (11 file): `test_native_kiosk_contract.py`, `test_apk_profiles.py`, `test_apk_builder_*`, `test_apk_cleartext_policy.py`, `test_apk_runtime_mount_guard.py`, `test_apk_ui_runtime_policy_source.py`, `test_seb_legacy_ui.py`, `test_flutter_image_preview_static.py`, dll.
  - *Security, Auth, SXB & Violation* (16 file): `test_check_security_script.py`, `test_jwt_algorithm_guard.py`, `test_bcrypt_passlib_compat.py`, `test_developer_account_guard.py`, `test_gurupengawas_authorization.py`, `test_sxb_answer_write_protection.py`, `test_violation_*`, `test_secure_admin_bootstrap.py`, dll.
  - *Operational Hardening, Infra, Backup & Restart* (24 file): `test_p0_operational_hardening.py`, `test_vps_capacity_preflight_readonly.py`, `test_backup_automation.py`, `test_restore_safety.py`, `test_auto_restart.py`, `test_restart_safe_guards.py`, `test_nginx_static_offload.py`, `test_post_exam_audit_readonly.py`, dll.
  - *Frontend Bundle Sync & UI* (7 file): `test_frontend_bundle_sync.py`, `test_frontend_user_rendering_security.py`, `test_native_lean_exam_modules.py`, `test_admin_ui_simplification.py`, `test_student_image_zoom_modal.py`, `test_monitoring_modal_actions.py`, `test_monitoring_auto_intelligence_ui.py`.
  - *Analytics, Export & Reporting* (10 file): `test_analytics_*`, `test_exam_analytics.py`, `test_assessment_*`, `test_export_teacher_exam_archive.py`, `test_ops_summary.py`, `test_violations_dashboard_exports.py`, dll.
- **Go Hot-Path (`go/internal/...`):** unit test native di `go/internal/exam/*_test.go` beserta fixture paritas `go/internal/exam/testdata/fastapi_start_parity.json`.
- **Android Kiosk (`android-kiosk/`):** kompilasi Kotlin dan Android Lint (`:app:compileDebugKotlin`, `:app:lintDebug`).

## 2. Perintah Tes & Validasi Aktual

Semua perintah di bawah diverifikasi dari `.github/workflows/production-hardening.yml` dan `scripts/`. Repo belum memiliki `pyproject.toml`, `ruff.toml`, `.eslintrc*`, atau `Makefile`.

### Backend Python
- **Full regression suite:**
  ```bash
  python3 -m pytest -q tests
  ```
- **Kontrak cepat (tanpa dependensi DB penuh):**
  ```bash
  python3 -m pytest -q tests/test_native_kiosk_contract.py tests/test_native_lean_exam_modules.py tests/test_frontend_bundle_sync.py tests/test_nginx_static_offload.py
  ```
- **Security & operational hardening:**
  ```bash
  python3 -m pytest -q tests/test_check_security_script.py tests/test_p0_operational_hardening.py tests/test_vps_capacity_preflight_readonly.py
  ```

### Frontend JS & Bundle Sync
- **Verifikasi 28 bundle sinkron dengan modul sumber:**
  ```bash
  bash scripts/verify_frontend_bundles.sh
  ```
- **Cek sintaks JS halaman ujian:**
  ```bash
  node --check static/js/exam-system.js
  ```

### Go Hot-Path
- **Unit test, vet, dan build server Go:**
  ```bash
  (cd go && go test ./... && go vet ./... && go build ./cmd/server)
  ```

### Android Native Kiosk
- **Compile Kotlin & Android Lint:**
  ```bash
  (cd android-kiosk && ./gradlew :app:compileDebugKotlin :app:lintDebug --no-daemon)
  ```

### Infrastruktur, Shell & Python Syntax
- **Validasi konfigurasi Docker Compose produksi:**
  ```bash
  docker compose -f docker-compose.production.yml config --quiet
  ```
- **Cek sintaks shell & lint shell:**
  ```bash
  bash -n scripts/*.sh
  shellcheck -S error bin/backup-comprehensive.sh bin/health-monitor.sh bin/restore.sh docker/docker-entrypoint.sh scripts/vps_capacity_snapshot_readonly.sh
  ```
- **Cek kompilasi sintaks Python:**
  ```bash
  python3 -m py_compile scripts/vps_capacity_preflight_readonly.py
  ```

### Audit Keamanan & Release Gate
- **Pemeriksaan keamanan & dependensi:**
  ```bash
  python3 scripts/check_security.py
  python3 -m pip_audit --requirement requirements.txt
  gitleaks git --redact --no-banner --config .gitleaks.toml .
  ```
- **Release gate penuh & smoke HTTP kritis:**
  ```bash
  bash scripts/verify_release_gate.sh
  bash scripts/verify_critical_http_paths.sh
  ```
  *(Catatan: set `SKIP_HTTP=1` saat menjalankan `verify_release_gate.sh` tanpa server HTTP lokal aktif).*

## 3. Empat Alur E2E Kritis Sebelum Rilis

Belum ada test runner browser otomatis (Playwright/Cypress) di repo; keempat alur ini wajib diuji manual/terpandu sebelum rilis produksi:

1. **Login Siswa (Web & Android Kiosk):**
   - Uji sanitasi spasi pada input username (terutama dari *auto-space* keyboard Android).
   - Uji skenario *rate-limit* / *lockout* dan CAPTCHA saat gagal login berulang.
2. **Alur Ujian Siswa & Pemulihan Jaringan:**
   - Masuk dengan **Token 6 karakter** → klik *Start Ujian*.
   - Jawab kelima tipe soal (`PG`, `PGK`, `Benar/Salah (true_false)`, `Isian`, `Esai`) serta buka modal stimulus & zoom gambar.
   - Simulasikan **offline 15 detik** → kembali online → pastikan WebSocket terhubung ulang dan *autosave* (`AnswerSyncWorker` / `AnswerJournalWorker`) menyinkronkan jawaban tanpa kehilangan data.
   - Klik *Submit* → pastikan sesi tertutup dan data/cache WebView dibersihkan (*purge*).
3. **Alur Guru (`exam-builder` → `monitoring` → `grading`):**
   - Buat/edit soal di `exam-builder` → *Publish* ujian.
   - Pantau peserta aktif di `monitoring` (uji *pause/resume* ujian dan *session recovery*).
   - Lakukan *grading* (auto + manual essay) dan ekspor hasil nilai.
4. **Alur Admin & Proteksi Kiosk/SXB:**
   - Atur `system_settings` (termasuk dual-profile APK `stable` & `new_update` serta pengaturan mode developer).
   - Verifikasi permintaan non-login atau tanpa header SXB/Kiosk yang valid ke rute terproteksi ditolak dengan status `403`.

## 4. Test Data & Fixture

- **Seed skema awal:** `docker/init.sql` (mendefinisikan tabel inti serta seed awal untuk `subjects`, `system_settings`, dan `seb_config_templates`).
- **Sinkronisasi akun uji/sekolah:** skrip manajemen di `scripts/` (mis. `scripts/seed_subjects.py`, `scripts/init_seb_presets.py`, `scripts/sync_school_users.py`, `scripts/bootstrap_admin.py`).
- **Fixture Go parity:** `go/internal/exam/testdata/fastapi_start_parity.json` untuk memastikan respons `/start` Go identik dengan FastAPI.
- **Jangan** menjalankan skrip beban atau generator data sintetis (`scripts/prod_concurrent_exam_load.py`, `scripts/load_test_answer_sync.py`) terhadap database produksi saat jam ujian.

## 5. Bug-Fix Loop

Setiap perbaikan bug wajib mengikuti urutan berikut:
1. **Reproduksi dengan tes gagal (*failing test*):** tambahkan atau jalankan unit/contract test di `tests/` (atau `go/internal/...`) yang membuktikan bug muncul sebelum diperbaiki.
2. **Perbaiki akar masalah:** lakukan perubahan minimal pada sumber kode (`app/`, `go/`, `static/js/<fitur>/modules/`, atau `android-kiosk/`).
3. **Jalankan suite terkait + bundle check:** jalankan `pytest` pada suite terdampak, `go test`/`go vet` (jika menyentuh Go), `./gradlew :app:compileDebugKotlin :app:lintDebug` (jika menyentuh APK), dan `bash scripts/verify_frontend_bundles.sh` (jika menyentuh JS).
4. **Catat di `CHANGELOG.md`:** tambahkan 1 baris ringkas di bawah `Fixed` sebelum commit.

## 6. Done Checklist

Sebuah tiket/perubahan dianggap selesai hanya jika semua butir berikut terpenuhi:
- [ ] Semua tes terkait di `tests/` (dan `go test ./...` jika menyentuh Go) lulus tanpa `.skip` baru yang menyembunyikan kegagalan.
- [ ] Jika mengubah modul JS, skrip `build_*_bundle.sh` telah dijalankan dan `bash scripts/verify_frontend_bundles.sh` + `node --check` lulus.
- [ ] Jika menyentuh Android Kiosk, `./gradlew :app:compileDebugKotlin :app:lintDebug --no-daemon` lulus.
- [ ] Perubahan UI memakai design tokens dari `DESIGN_SYSTEM.md` (tanpa nilai warna/jarak *hard-coded* baru yang menyimpang).
- [ ] `python3 scripts/check_security.py` bersih dan tidak ada secret yang tertulis di kode/dokumen.
- [ ] Satu baris ringkas sudah ditambahkan ke `CHANGELOG.md` (dan `ROADMAP.md` dicentang jika item `Now` selesai).
