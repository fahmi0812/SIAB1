# PRD — SIAB1 (Sistem Informasi Asesmen Berintegritas)

> Dokumen baseline berbasis kode sumber terverifikasi (`app/main.py`, `app/models/`, `app/api/`, `app/core/roles.py`, `templates/`, `android-kiosk/`).
> Semua slot keputusan bisnis/redesign yang belum dikunci di kode ditandai dengan `[TODO: ditentukan oleh pemilik produk]`.

---

## 1. Ringkasan Produk & Identitas

- **Nama sistem**: **SIAB1** (*Sistem Informasi Asesmen Berintegritas*) — platform asesmen berbasis komputer (*Computer-Based Test* / CBT) dan mobile kiosk terintegrasi Safe Exam Browser (SEB) serta klien Android native (`id.siab1.kiosk`).
- **Domain produksi terkonfigurasi**: domain produksi sekolah melalui **SafeLine WAF** (`docker/nginx.production.conf`).
- **Arsitektur klien utama**:
  1. **Android Kiosk Native** (`android-kiosk/`, `applicationId = id.siab1.kiosk`, `v2.0.4`, Kotlin + WebView + `SIAB1Bridge`) — mode primer saat `MOBILE_APK_PRIMARY=true` (`app/config.py`).
  2. **Web Portal Siswa** (`/student/*`, `templates/student/*.html`) — login, dashboard ujian, halaman pengerjaan ujian (`/student/exam.html`), dan halaman hasil.
  3. **Web Portal Kontrol (Admin/Guru/Pengawas/Developer)** (`/admin/*`, `templates/admin/*.html`) — manajemen bank soal, publikasi ujian, penilaian esai, monitoring real-time, analitik, keamanan akun, dan manajemen sistem.
  4. **Safe Exam Browser (SEB) Desktop/Mobile Legacy** (`/seb/{exam_id}`, `templates/seb/*.html`) — dikendalikan oleh feature flag `SEB_DESKTOP_LEGACY_ENABLED` dan `SEB_QR_ENABLED` (default `false` di produksi).
- **Target skalabilitas / kapasitas non-fungsional di kode**: dirancang untuk beban puncak kelas bersamaan dengan CGNAT (komentar `docker/nginx.production.conf` menyebut optimasi 500–600 hingga 1000+ concurrent clients pada host 16GB RAM / 16 vCPU).
- **Target SLA / KPI produk & bisnis**: `[TODO: ditentukan oleh pemilik produk]`

---

## 2. Peran Pengguna & Hak Akses (RBAC)

Sumber kebenaran peran ada di `app/core/roles.py` dan constraint DB `users_role_check` (`app/database.py`, `app/migrations/`):

| Role | Scope / Kelompok (`app/core/roles.py`) | Deskripsi & Hak Utama | Portal / Lane Akses |
| :--- | :--- | :--- | :--- |
| `developer` | `ADMIN_SCOPE_ROLES`, `TEACHER_SCOPE_ROLES`, `MONITOR_SCOPE_ROLES` | Akses penuh sistem, dapat membuat akun `developer` & `guruplus`, ujian buatan `developer` tersembunyi dari role non-developer (`is_developer_exam_hidden_for_viewer`), bypass freeze mode (`is_freeze_exempt_identity`). | `/admin/*`, `/api/control/*`, `/api/admin/*` |
| `admin` | `ADMIN_SCOPE_ROLES`, `TEACHER_SCOPE_ROLES`, `MONITOR_SCOPE_ROLES` | Mengelola pengguna (kecuali akun `developer` & penetapan role `developer`/`guruplus`), manajemen semua ujian non-developer, pengaturan sistem, keamanan akun, backup/restore, monitoring sistem & live exam. | `/admin/*`, `/api/admin/*`, `/api/control/*` |
| `teacher` | `TEACHER_SCOPE_ROLES`, `MONITOR_SCOPE_ROLES` | Membuat/mengelola ujian & soal miliknya (scope dibatasi via `is_teacher_scope_restricted`), menjadwalkan publikasi, menilai esai/isian singkat, melihat hasil & analitik ujiannya, memantau sesi ujiannya. | `/admin/*`, `/api/teacher/*`, `/api/control/*` |
| `gurupengawas` | `MONITOR_SCOPE_ROLES` | Pengawas/proktor ujian: memantau sesi aktif, pelanggaran, recovery sesi (`kick`, `reset`, `reopen-override`), pause/resume ujian tanpa hak manajemen bank soal/pengguna penuh. | `/admin/monitoring.html`, `/api/pengawas/*` |
| `student` | `PARTICIPANT_ROLES` | Peserta ujian reguler: login (web atau APK Kiosk), bergabung dengan token 6 karakter, mengerjakan ujian, sinkronisasi jawaban (online/offline journal), submit final, melihat hasil jika diizinkan. | `/student/*`, APK `id.siab1.kiosk`, `/api/student/*` |
| `guruplus` | `PARTICIPANT_ROLES` | Akun peserta uji coba/khusus dengan hak partisipan ujian (dapat login di APK Kiosk `ApiClient.kt:105` karena `role in {"student", "guruplus"}`). | `/student/*`, APK `id.siab1.kiosk`, `/api/student/*` |

---

## 3. Fitur & Kemampuan Saat Ini (Inventarisasi Kode)

### 3.1 Manajemen Ujian, Soal & Penjadwalan
- **CRUD Ujian** (`app/api/exam_crud.py`): buat, ubah, soft-delete (`is_deleted`), duplikasi ujian, buat dari template (`ExamTemplate`), regenerasi token akses 6 karakter (`access_token`), publikasi manual, filter kelas/peserta (`allowed_classes`, `allowed_students`), batas percobaan (`max_attempts`), pengacakan soal & opsi (`shuffle_questions`, `shuffle_options`), dan pengaturan builder (`builder_settings` JSONB).
- **Bank Soal & Tipe Soal** (`app/models/question.py`, `app/api/questions.py`):
  - `multiple_choice` (Pilihan Ganda tunggal)
  - `multiple_choice_complex` (PGK) dengan subtipe `checkbox` (partial scoring opsional) dan `table_validation` (`true_false_table`, penilaian proporsional per pernyataan)
  - `true_false` (Benar/Salah)
  - `short_answer` (Isian singkat — auto-grade berdasarkan `acceptable_answers` + `case_sensitive`, atau `require_manual_grading`)
  - `essay` (Esai — selalu memerlukan penilaian manual, `is_correct=None`, `points_earned=None`)
  - Mendukung `stimulus` (wacana/konteks HOTS), kategori hierarkis (`QuestionCategory`), tag (`QuestionTag`), serta lampiran media (`image_url`, `video_url`, `audio_url`).
- **Template Ujian, Bidang Studi & Pustaka Media** (`app/api/templates.py`, `app/api/subjects.py`, `app/api/media.py`, `app/api/upload.py`).
- **Publikasi Terjadwal** (`app/api/scheduled.py`, Celery Beat): auto-publish dan auto-unpublish ujian berdasarkan waktu (`publish_at`, `unpublish_at`).

### 3.2 Pelaksanaan Ujian (Runtime Siswa & Android Kiosk)
- **Join & Start Sesi** (`app/api/exams.py`): validasi token ujian (`POST /api/exams/join`), pengecekan jadwal aktif, pembatasan kelas/siswa, `max_attempts`, serta pembuatan/resume `ExamSession` (`POST /api/exams/{exam_id}/start`) yang idempoten untuk sesi aktif.
- **Paket Offline & Ketahanan Jaringan** (`app/api/exam_offline_package.py`, `app/api/exam_answer_sync.py`): unduh paket soal offline (`GET /api/exams/session/{session_id}/offline-package`), simpan lokal di Android `Prefs.answerJournal` (`siab1_runtime_state`), auto-save tunggal (`POST /api/exams/auto-save`), batch (`POST /api/exams/auto-save-batch`), dan sinkronisasi jurnal jawaban (`POST /api/exams/answer-journal/sync`).
- **Timer, Pause Global & Status Sesi** (`app/api/exam_session_runtime.py`, `app/api/exam_pause_control.py`): pengecekan sisa waktu server-side (`remaining-time`), dukungan pause per sesi (`is_paused`, `total_paused_seconds`) dan pause global ujian (`is_globally_paused`).
- **Submit & Penilaian Otomatis** (`app/api/final_submit.py`): validasi & kalkulasi skor objektif saat submit akhir, dukungan flush buffer jawaban jika mode antrean aktif.
- **Android Kiosk Mode** (`android-kiosk/`): Lock Task / kiosk pinning (`KioskController.kt`), splash & validasi token build APK (`/api/validate-apk-token`), login native (`LoginActivity.kt`), WebView terproteksi (`ExamActivity.kt`) dengan `Siab1Bridge` (`SIAB1Bridge.post(handlerName, argsJson)`), pelaporan pelanggaran otomatis ke `/api/exams/log-violation`, dan injeksi header keamanan (`X-Build-Token`, `X-App-Signature`, `X-App-Timestamp`, `X-App-Version`, `X-App-Build`, `X-SafeExamBrowser-ConfigKeyHash`).

### 3.3 Pengawasan, Anti-Kecurangan & Kendali Darurat
- **Pelacakan Pelanggaran** (`app/api/violation_events.py`, `app/models/session.py` -> `ExamLog`, `app/models/security_event.py` -> `SecurityEvent`): pencatatan keluar fokus/app switch/tampering secara sinkron atau melalui antrean asinkron (`VIOLATION_ASYNC_ENABLED`).
- **Live Monitoring & Intervensi Proktor** (`app/api/monitoring.py`, `app/api/exam_admin.py`, `app/api/websocket.py`):
  - WebSocket real-time (`/ws/exam/{exam_id}/{user_id}`, `/ws/monitor/{exam_id}`, `/ws/admin`) dan delta stream (`/api/monitoring/exam/{exam_id}/delta`).
  - Aksi kendali: `kick`, `reset`, `reopen-override`, `force-submit`, `terminate`, `emergency-exit` / `revoke-emergency-exit`, `pause-all` / `resume-all`.
- **Proteksi Sistem Operasional** (`app/middleware/freeze_mode_guard.py`, `app/middleware/degrade_mode_guard.py`, `app/api/system_settings.py`):
  - `freeze_mode`: mengunci seluruh aksi terautentikasi non-developer.
  - `degrade_mode` / `EXAM_PEAK_MODE`: membatasi endpoint non-kritis (`/api/analytics`, `/api/activity`) dan menonaktifkan ekspor berat (`HEAVY_EXPORT_ENABLED`) saat gelombang ujian padat.
  - `maintenance_mode`, `allow_browser_testing` (Developer/Testing Mode), `allow_mobile_apps`, `token_validation_bypass`.

### 3.4 Penilaian, Analitik, Ekspor & Operasional
- **Penilaian Manual Esai/Isian** (`app/api/grading.py`): daftar jawaban pending, grading satuan & batch.
- **Analitik & Laporan** (`app/api/analytics.py`, `app/api/exam_exports.py`, `app/api/stats.py`): analitik per siswa, kelas, tingkat kesulitan soal, analisis IRT (`/irt-analysis`), materialized view (`exam_results_summary`, `class_exam_performance`), sertifikat & ekspor PDF/XLSX/CSV.
- **Manajemen Pengguna & Keamanan Akun** (`app/api/users.py`, `app/api/account_security.py`, `app/api/security_analytics.py`): CRUD, batch create/update/delete, impor CSV, unlock akun terkunci, CAPTCHA matematika/gambar, deteksi pola serangan.
- **Backup/Restore & Notifikasi** (`app/api/backup.py`, `app/api/notifications.py`, `app/api/telegram_admin.py`, `app/api/alerts.py`): ekspor/impor paket ujian/hasil JSON, notifikasi in-app, broadcast/alert Telegram opsional, serta health/ops monitoring (`system-monitor.html`, Prometheus `/metrics`).

---

## 4. Alur Pengguna Utama

1. **Alur Peserta (APK Kiosk / Web)**:
   `Splash / Validasi APK Token (/api/validate-apk-token)` → `Login (/api/auth/login)` → `Dashboard Peserta (/student/dashboard.html)` → `Masukkan Token 6 Karakter (/api/exams/join)` → `Mulai / Lanjutkan Sesi (/api/exams/{id}/start)` → `Unduh Paket Offline & Kerjakan Soal (/student/exam.html)` → `Auto-save / Sync Jurnal (/api/exams/auto-save[-batch], /answer-journal/sync)` → `Submit Final (/api/exams/submit)` → `Halaman Hasil (/student/result.html jika show_results=true)`.
2. **Alur Guru / Admin (Pembuatan & Penilaian Ujian)**:
   `Login (/admin/index.html)` → `Buat/Edit Ujian & Bank Soal (/admin/exam-builder.html)` → `Atur Jadwal / Publikasi` → `Pantau Ujian Berlangsung (/admin/monitoring.html)` → `Nilai Esai (/admin/grading.html)` → `Lihat Hasil & Analitik (/admin/results.html, /admin/analytics.html)`.
3. **Alur Pengawas (`gurupengawas`)**:
   `Login (/api/pengawas/auth/login)` → `Monitoring Sesi Aktif (/admin/monitoring.html)` → `Tindak Pelanggaran / Recovery Sesi (kick, reset, pause/resume, reopen-override)`.

---

## 5. Batasan Sistem & Ketidaksesuaian Teramati (Baseline Drift)

- **Inkonsistensi Penamaan Paket APK**: `ApkBuild.package_name` default di ORM/DB adalah `id.siab1.flutter` (`app/models/apk_build.py:16`), sedangkan aplikasi Android aktif menggunakan `id.siab1.kiosk` (`android-kiosk/app/build.gradle.kts:38`).
- **Dualisme Rute Legacy vs Modern**: beberapa endpoint mempertahankan kompatibilitas mundur (mis. `/api/v1/apk-builder/*` di samping `/api/v1/apk/*`, `/api/exams/{id}/admin/pause-all` di samping `/api/exams/{id}/pause-all`, serta dua rute update settings `/api/v1/settings/system` dan `/api/system_settings`).
- **Keputusan Produk Belum Terdefinisi (Slot Evolusi)**:
  - Prioritas roadmap fitur baru & penghapusan fitur legacy (SEB desktop, APK Builder server-side): `[TODO: ditentukan oleh pemilik produk]`
  - Kebijakan retensi data hasil ujian, log pelanggaran, dan sertifikat kelulusan: `[TODO: ditentukan oleh pemilik produk]`
  - Target SLA ketersediaan, RTO/RPO, dan jumlah peserta serentak maksimum untuk iterasi berikutnya: `[TODO: ditentukan oleh pemilik produk]`
