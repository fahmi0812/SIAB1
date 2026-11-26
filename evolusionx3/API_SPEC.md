# API SPEC — SIAB1

> Dokumen spesifikasi API baseline terverifikasi langsung dari seluruh router di `app/api/*.py`, `app/main.py`, dan `docker/nginx.production.conf`.

---

## 1. Konvensi Umum, Lane Routing & Autentikasi

- **Base URL & Role Lanes (`docker/nginx.production.conf`)**:
  Semua endpoint backend FastAPI terdaftar di bawah `/api/...` (ditambah `/ws/...`, `/config/init`, `/health`, `/metrics`). Di lapisan Nginx produksi tersedia prefix lane terisolasi yang di-rewrite ke `/api/*`:
  - `/api/student/*` → `fastapi_backend` (peserta ujian)
  - `/api/control/*` → `fastapi_control_backend` (pre-login / kontrol umum)
  - `/api/admin/*` → `fastapi_admin_backend` (khusus `/api/admin/security/*` mempertahankan prefix penuh)
  - `/api/teacher/*` & `/api/pengawas/*` → `fastapi_teacher_backend`
- **Skema Autentikasi**:
  - `Authorization: Bearer <JWT>` (HS256, default `JWT_ACCESS_TOKEN_EXPIRE_MINUTES=120`).
  - **Header Keamanan Klien Android Kiosk (`android-kiosk/.../ApiClient.kt`)**:
    - `User-Agent`: mengandung `SXB-Client` (atau `Exambro`)
    - `X-Build-Token`: token build aplikasi (`AppConfig.buildToken`)
    - `X-App-Signature`: SHA-256 signature sertifikat APK
    - `X-App-Timestamp`: epoch detik UTC (toleransi drift maks ±3600 detik di `app/middleware/sxb_enforcer.py` & `seb_validation.py`)
    - `X-App-Version`, `X-App-Build`
  - **Header SEB Desktop/Mobile**: `X-SafeExamBrowser-ConfigKeyHash`, `X-SafeExamBrowser-RequestHash` (opsional `X-SEB-Challenge-Response` jika challenge aktif).
  - *(Catatan: tidak ada header `X-SXB-*` di codebase).*
- **Format Error Standar**: JSON FastAPI `{"detail": "<pesan>" | {"error": "...", "message": "..."}}` dengan status `400`, `401`, `403`, `404`, `422`, `423` (akun terkunci), `429` (rate limited), `503` (freeze/maintenance/degrade).

---

## 2. Daftar Endpoint per Domain

### 2.1 System, Health & APK Token Publik (`app/main.py`, `app/api/metrics.py`, `app/api/runtime.py`)
| Method | Path | Auth | Keterangan |
| :--- | :--- | :--- | :--- |
| `GET` | `/` | Publik | Redirect `302` ke `/student/` |
| `GET` | `/health` | Publik | Status kesehatan layanan |
| `GET` | `/metrics` | Internal / Bearer opsional | Metrik Prometheus (diblokir di Nginx publik dengan `404`) |
| `POST` | `/api/validate-apk-token` | Publik | Validasi token build APK terhadap `SystemSettings.minimum_apk_token` |
| `GET` | `/api/runtime/policy` | Publik / Auth | Kebijakan runtime adaptif untuk klien APK/mobile |

### 2.2 Autentikasi & Akun (`app/api/auth.py`)
Prefix `/api/auth`:
- `POST /register` — Registrasi akun (jika diizinkan kebijakan)
- `POST /login` & `POST /signin` — Login umum; menerima `{username, password, captcha_id?, captcha_answer?}`, mengembalikan `{access_token, token_type, user}`.
- Role-lane login aliases: `POST /{control|admin|teacher|pengawas|student}/{login|signin}`
- `GET /me` — Profil pengguna dari JWT aktif
- `POST /refresh` — Perpanjangan JWT dalam jendela grace (`JWT_REFRESH_GRACE_MINUTES`, default `15` menit)

### 2.3 Manajemen Pengguna (`app/api/users.py`)
Prefix `/api/users` (Admin/Developer, sebagian read terbatas untuk pengajar):
- `GET ""` / `GET /advanced-search` / `GET /{user_id}` / `GET /student-classes` / `GET /students-by-class`
- `POST ""` / `PUT /{user_id}` / `DELETE /{user_id}`
- `POST /batch-create` / `PATCH /batch-update` / `DELETE /batch-delete`
- `POST /export` / `GET /template/csv` / `POST /bulk-upload`

### 2.4 Manajemen Ujian, Soal, Kategori, Tag & Media
- **Ujian (`app/api/exam_crud.py`, `/api/exams`)**:
  - `GET ""`, `GET /{exam_id}`, `POST ""`, `PUT /{exam_id}`, `DELETE /{exam_id}` (soft-delete)
  - `POST /{exam_id}/publish`, `PATCH /{exam_id}/publish`, `POST /{exam_id}/regenerate-token`
  - `POST /from-template`, `POST /{exam_id}/duplicate`
- **Bank Soal (`app/api/questions.py`, `/api/questions`)**:
  - `POST /{exam_id}`, `GET /{exam_id}/all`, `PUT /{question_id}`, `DELETE /{question_id}`, `POST /search`
  - `GET /categories`, `POST /categories`, `GET /tags`, `POST /tags`
- **Template, Bidang Studi, Penjadwalan, Media**:
  - `/api/templates`: `GET /`, `POST /`, `GET /{template_id}`, `POST /{template_id}/create-exam`, `PUT /{template_id}`, `DELETE /{template_id}`
  - `/api/subjects`: `GET ""`, `POST ""`, `DELETE /{subject_id}`
  - `/api/scheduled`: `POST /exams/{exam_id}/schedule`, `GET /exams/{exam_id}/schedules`, `DELETE /schedules/{schedule_id}`, `GET /schedules/upcoming`, `GET /schedules/stats`
  - `/api/media`: `POST /upload`, `GET /`, `GET /stats/summary`, `GET /{media_id}`, `PATCH /{media_id}`, `DELETE /{media_id}`
  - `/api/upload`: `POST /image`

### 2.5 Pelaksanaan Ujian (Hot Path Siswa)
Semua di bawah prefix `/api/exams` (dilindungi SXB/APK & rate limit khusus pada rute runtime):
- `POST /join` (`app/api/exams.py`) — Bergabung ujian dengan `access_token` 6 karakter (`RateLimiters.JOIN_EXAM`: 10/menit/user).
- `POST /{exam_id}/start` (`app/api/exams.py`) — Memulai atau melanjutkan sesi aktif, mengembalikan daftar soal & status sesi (termasuk dukungan Nginx Go canary).
- `GET /session/{session_id}/offline-package` (`app/api/exam_offline_package.py`) — Mengunduh paket soal & opsi untuk mode offline-resilient.
- `GET /session/{session_id}/status`, `GET /session/{session_id}/remaining-time`, `GET /session/{session_id}/resume` (`app/api/exam_session_runtime.py`).
- `POST /submit-answer` (`app/api/answer_sync.py`) — Simpan jawaban tunggal idempoten (`RateLimiters.ANSWER_SUBMIT`: 60/menit/sesi).
- `POST /auto-save`, `POST /auto-save-batch`, `POST /answer-journal/sync`, `GET /session/{session_id}/answers` (`app/api/exam_answer_sync.py`).
- `POST /submit` (`app/api/final_submit.py`) — Submit akhir ujian & kalkulasi nilai objektif (`RateLimiters.EXAM_SUBMIT`: 10/menit/user).
- `POST /log-violation` (`app/api/violation_events.py`) — Mencatat pelanggaran siswa ke `exam_logs` / antrean asinkron.
- `GET /my-results`, `GET /{exam_id}/sessions/{session_id}/review` (`app/api/exams.py`).

### 2.6 Kendali Proktor, Monitoring, Pause & WebSocket
- **Pause & Kontrol Sesi (`app/api/exam_pause_control.py`, `app/api/exam_admin.py`)**:
  - `POST /api/exams/{exam_id}/pause-all`, `POST /api/exams/{exam_id}/resume-all`, `GET /api/exams/{exam_id}/pause-status` (serta alias `/api/exams/{exam_id}/admin/pause-all` & `resume-all`)
  - `POST /api/exams/sessions/{session_id}/emergency-exit`, `POST /api/exams/sessions/{session_id}/revoke-emergency-exit`, `POST /api/exams/sessions/{session_id}/terminate`, `GET /api/exams/sessions/{session_id}/status`, `POST /api/exams/sessions/{session_id}/force-submit`
- **Monitoring Live & Sistem (`app/api/monitoring.py`, `/api/monitoring`)**:
  - `GET /runtime-policy`, `GET /active-exams`, `GET /violations`, `GET /violations/export`, `GET /violation-types`
  - `GET /exam/{exam_id}/live-stats`, `GET /exam/{exam_id}/sessions`, `GET /exam/{exam_id}/delta`, `GET /exam/{exam_id}/recovery-candidates`
  - `POST /sessions/{session_id}/kick`, `GET /sessions/{session_id}/recovery-status`, `POST /sessions/{session_id}/reset`, `POST /sessions/{session_id}/reopen-override`
  - Sistem Ops (Admin/Developer): `GET /system/ops-summary`, `GET /system/metrics`, `GET /system/runtime-metrics`, `GET /system/health`, `POST /system/warmup`, `POST /system/degrade-mode`, `GET/POST /system/resource-mode`, `GET/POST /system/auto-restart-schedule`, `POST /system/auto-restart-schedule/check`, `GET/POST /system/auto-intelligence`, `POST /system/auto-intelligence/run`, `POST /system/restart-safe`
- **WebSocket (`app/api/websocket.py`)**:
  - `GET /ws/health`
  - `WS /ws/exam/{exam_id}/{user_id}`
  - `WS /ws/monitor/{exam_id}`
  - `WS /ws/admin`

### 2.7 Penilaian, Hasil, Analitik & Ekspor
- **Hasil & Ekspor Ujian (`app/api/exams.py`, `app/api/exam_exports.py`, `/api/exams`)**:
  - `GET /results/all`, `GET /{exam_id}/results`, `DELETE /{exam_id}/results`, `GET /{exam_id}/analytics`, `GET /{exam_id}/preview`, `GET /{exam_id}/participation-summary`, `GET /{exam_id}/participation-summary/export`
  - `GET /{exam_id}/analytics/pdf`, `GET /{exam_id}/results/pdf`, `GET /{exam_id}/sessions/{session_id}/certificate`
- **Penilaian Manual (`app/api/grading.py`, `/api/grading`)**:
  - `GET /pending-essays`, `GET /stats`, `POST /grade-essay`, `POST /batch-grade`, `GET /answer/{answer_id}`
- **Analitik & Statistik (`app/api/analytics.py`, `app/api/stats.py`)**:
  - `/api/stats/dashboard`
  - `/api/analytics`: `GET /dashboard`, `GET /student/{student_id}`, `GET /class`, `GET /class/{class_name}`, `GET /exam/{exam_id}/classes`, `GET /exam/{exam_id}/question-difficulty`, `GET /exam/{exam_id}/assessment`, `GET /exam/{exam_id}/assessment/export`, `GET /exam/{exam_id}/irt-analysis`, `GET /exam-summary-mv/{exam_id}`

### 2.8 Keamanan, Pengaturan, Backup, Notifikasi & SEB/APK Builder
- **Account Security & Analytics (`app/api/account_security.py` & `security_analytics.py`, prefix `/api/admin/security`)**:
  - `GET /locked-accounts`, `POST /unlock/{username}`, `POST /unlock-all`, `GET /stats`, `POST /captcha/generate`, `POST /captcha/verify`
  - `GET /overview`, `GET /failed-logins`, `GET /events`, `GET /analytics/locked-accounts`, `POST /analytics/unlock/{username}`, `GET /attack-patterns`
- **System Settings & Alerts (`app/api/system_settings.py`, `alerts.py`, `activity.py`, `notifications.py`, `telegram_admin.py`, `backup.py`)**:
  - `/api/v1/settings`: `GET /timezone`, `GET /system`, `PUT /system` *(juga terdapat alias/route `/api/system_settings` di Nginx matcher)*
  - `/api/admin/alerts`: `GET /recent`, `GET /rules`, `GET /status`
  - `/api/activity`: `GET /logs`, `DELETE /logs/reset`, `GET /stats`, `GET /event-types`, `GET /my-logs`
  - `/api/notifications`: `GET /`, `GET /unread-count`, `GET /types`, `GET /{notification_id}`, `PATCH /{notification_id}/mark-read`, `PATCH /mark-all-read`, `DELETE /{notification_id}`, `DELETE /clear-all`
  - `/api/v1/telegram`: `POST /broadcast`, `GET /status`
  - `/api/v1/backup`: `POST /export`, `POST /import/preview`, `POST /import`, `DELETE /results/{exam_id}`, `DELETE /results/{exam_id}/{session_id}`
- **SEB & APK (`app/api/sxb.py`, `exam_seb.py`, `seb_autoconfig.py`, `seb_builder.py`, `apk.py`)**:
  - `/config/init` (memerlukan verifikasi `verify_app_signature`)
  - `/api/exams/{default-seb-config.seb, seb-qrcode, {exam_id}/seb-config.seb, {exam_id}/seb-launch-mobile, {exam_id}/seb-qr}`
  - `/api/seb/{download-config, qr-code, config-info, exam/{exam_id}/download-config, exam/{exam_id}/qr-code, debug/url-rules}`
  - `/api/v1/seb-builder/*` (dibatasi `_require_seb_builder_enabled`)
  - `/api/v1/apk/{config, download, info, version, validate-token}` & legacy `/api/v1/apk-builder/{build, status/{build_id}, builds, download/{build_id}}`

---

## 3. Catatan Evolusi API (Slot Terbuka)

- Konsolidasi endpoint duplikat/legacy (`/api/v1/apk-builder/*`, rute admin pause ganda, penamaan versi `/api/v1/*` vs `/api/*`): `[TODO: ditentukan oleh pemilik produk]`
- Kontrak OpenAPI publik/terbatas & kebijakan deprecation header: `[TODO: ditentukan oleh pemilik produk]`
