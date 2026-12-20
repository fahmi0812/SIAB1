# ARCHITECTURE — SIAB1

> Dokumen arsitektur teknis terverifikasi dari `docker-compose.production.yml`, `docker/nginx.production.conf`, `app/main.py`, `app/database.py`, `app/config.py`, `go/`, dan `android-kiosk/`.

---

## 1. Topologi Deployment Produksi

Berdasarkan `docker-compose.production.yml` (dirancang untuk host 16GB RAM / 16 vCPU di belakang **SafeLine WAF**):

```text
[Klien: Android Kiosk / Browser Web / SEB]
                 │ HTTPS
                 ▼
       [SafeLine WAF (Public Ingress)]
                 │ HTTP ke 127.0.0.1:${SIAB1_ORIGIN_PORT:-8080}:80
                 ▼
        [Nginx (nginx:alpine, 4 workers)]
          ├── Static Offload (/static/js/exam-system.js, api.js, auth.js, exam-builder.js, monitoring.js -> no-store)
          ├── /static/* (cache 30d immutable) & /static/uploads/* (1h)
          ├── Data Plane: fastapi_backend (api..api8, 8 kontainer x 2 uvicorn workers)
          ├── Control Plane: fastapi_control_backend (api_admin, api_admin2)
          │     ├── Admin dedicated: fastapi_admin_backend (api_admin) -> /api/admin/*, /api/admin/security/*
          │     └── Teacher/Pengawas dedicated: fastapi_teacher_backend (api_admin2) -> /api/teacher/*, /api/pengawas/*
          └── Canary Plane (opsional, profil `native-lean`): go_server (6 rute hot-path)
                 │
       ┌─────────┴──────────┬──────────────────────┐
       ▼                    ▼                      ▼
[PgBouncer :6432]     [Redis 7 :6379]      [Celery Worker & Beat]
(transaction pool)    (AOF, 1400MB LRU)    (+ opsional go_worker)
       │
       ▼
[PostgreSQL 15 (:5432)] ──(opsional profil `scaling`)──▶ [db_replica]
```

### 1.1 Komponen Layanan (`docker-compose.production.yml`)
- **Application Data Plane (`api` .. `api8`)**: 8 replika kontainer FastAPI/Uvicorn (`--workers 2 --limit-concurrency 220 --backlog 8192`, batas memori 960MB/kontainer).
- **Application Control Plane (`api_admin`, `api_admin2`)**: 2 replika terisolasi (`--workers 1 --limit-concurrency 140`, batas memori 768MB/kontainer) agar lonjakan traffic admin/monitoring/ekspor tidak mengganggu runtime ujian siswa.
- **Native-Lean Go Canary (`go_server`, `go_worker`, profil `native-lean`)**: layanan Go opsional yang dapat diaktifkan via file map Nginx di `runtime_control/nginx.*-canary.conf` (default seluruhnya mengarah ke `fastapi_backend`).
  - 6 rute canary yang didukung Nginx (`docker/nginx.production.conf`):
    1. `POST /api/exams/{id}/start` (`$start_backend`)
    2. `POST /api/exams/join` (`$join_backend`)
    3. `POST /api/exams/submit-answer` (`$answer_backend`)
    4. `POST /api/exams/auto-save` (`$autosave_backend`)
    5. `POST /api/exams/auto-save-batch` (`$batch_backend`)
    6. `POST /api/exams/submit` (`$submit_backend`)
- **Database & Pooler**:
  - `db`: PostgreSQL 15 Alpine (`memory: 3584M`, `shm_size: 1280mb`, `shared_buffers=1024MB`, `work_mem=8MB`, `max_connections=420`).
  - `pgbouncer`: mode `transaction`, `MAX_CLIENT_CONN=5000`, `DEFAULT_POOL_SIZE=260`, `RESERVE_POOL_SIZE=100`, `MAX_DB_CONNECTIONS=360`.
  - `db_replica` (profil `scaling`): Hot-standby PostgreSQL opsional jika `DATABASE_READ_URL` dikonfigurasi.
- **Cache, Pub/Sub & Queue**: `redis` (Redis 7 Alpine, `appendonly yes`, `maxmemory 1400mb`, `allkeys-lru`).
- **Background Workers**: `celery_worker` (`--pool=solo`) dan `celery_beat` untuk tugas terjadwal (`app/tasks/scheduler`).
- **Observabilitas**: `prometheus`, `grafana`, `postgres-exporter`, `redis-exporter`, `nginx-exporter`, `node-exporter` (port Grafana & Prometheus hanya terikat ke `127.0.0.1`).

---

## 2. Arsitektur Reverse Proxy & Isolasi Traffic (`docker/nginx.production.conf`)

- **Real IP Resolution**: membaca `$http_x_real_ip` dari SafeLine WAF (origin hanya listen di `127.0.0.1` sehingga header tidak dapat dipalsukan klien publik).
- **Role-Lane Routing**:
  - `/api/student/*` → `fastapi_backend` (rewrite internal ke `/api/*`)
  - `/api/control/*` → `fastapi_control_backend`
  - `/api/admin/*` → `fastapi_admin_backend` (kecuali `/api/admin/security/*` yang mempertahankan prefix penuh)
  - `/api/teacher/*` & `/api/pengawas/*` → `fastapi_teacher_backend`
- **Proteksi Gateway**:
  - Rate limit zone terpisah: `api_limit` (480r/s), `login_limit` (220r/s), `join_limit` (120r/s), `start_limit` (140r/s), `poll_limit` (1600r/s), `submit_limit` (1200r/s), `admin_api_limit` (260r/s), `monitor_heavy_limit` (8r/s).
  - Pemblokiran scanner path (`wp-admin`, `.env`, `.git`, `phpmyadmin`, dll.) dan endpoint internal (`/metrics`, `/internal/`) langsung di Nginx dengan status `404`.
  - Proxy WebSocket (`/ws/`) dengan timeout panjang (`86400s`).

---

## 3. Siklus Hidup Aplikasi & Urutan Middleware (`app/main.py`)

### 3.1 Lifespan Startup & Shutdown
Saat FastAPI startup (`lifespan` di `app/main.py`):
1. Memuat seluruh model di `app/models` dan menjalankan `init_db()` (`Base.metadata.create_all`, patch kolom `system_settings.freeze_mode`, dan sinkronisasi constraint `users_role_check`).
2. Menjalankan `seed_default_presets()` untuk preset SEB.
3. Inisialisasi koneksi Redis (`init_redis()`).
4. Opsional: mengirim notifikasi startup Telegram dengan distributed lock Redis `startup_notification_lock`.
5. Memulai background loop:
   - `violation_event_drain_loop` (jika `VIOLATION_ASYNC_ENABLED=true`).
   - `answer_runtime_buffer_drain_loop` (jika `ANSWER_QUEUE_ENABLED=true` dan `ANSWER_WRITE_MODE` bernilai `queue`/`hybrid`).
   - `alerting_system.start_monitoring()` dengan single-instance lock Redis `alerting_monitor_lock`.

### 3.2 Urutan Middleware Stack
Di Starlette/FastAPI, middleware yang ditambahkan **terakhir** mengeksekusi **paling awal** pada request masuk (`app/main.py:245-306`). Urutan eksekusi dari luar ke dalam (incoming request → router):
1. `StartAdmissionBindMiddleware` (`app/middleware/start_admission_bind.py`) — mengikat konteks admission pada jalur start ujian sebelum pengisian cache lain.
2. `PerformanceMonitoringMiddleware` (`app/middleware/performance_monitoring.py`) — mencatat metrik latensi/performa request.
3. `LoggingMiddleware` (`app/middleware/logging_middleware.py`) — centralized request/response logging.
4. `SXBEnforcerMiddleware` (`app/middleware/sxb_enforcer.py`) — menegakkan User-Agent SXB/SEB dan verifikasi signature/timestamp untuk path ujian siswa jika `ENFORCE_SXB=true` dan `allow_browser_testing=false`.
5. `DegradeModeGuardMiddleware` (`app/middleware/degrade_mode_guard.py`) — men-throttle endpoint non-kritis (`GET /api/analytics*`, `GET /api/activity*`) ketika `degrade_mode` aktif.
6. `RateLimitMiddleware` (`app/middleware/security.py`) — rate limiter in-memory per proses (aktif jika `DISABLE_RATE_LIMIT != true`).
7. `FreezeModeGuardMiddleware` (`app/middleware/freeze_mode_guard.py`) — memblokir seluruh aksi terautentikasi non-developer saat `freeze_mode=true`.
8. `SecurityHeadersMiddleware` (`app/middleware/security.py`) — menyuntikkan header keamanan (`X-Frame-Options`, `CSP`, `HSTS`, `X-SIAB-Replica`, dll.).
9. `RangeHeaderGuardMiddleware` (`app/middleware/security.py`) — memblokir/membersihkan header `Range` multi-byte atau malformed.
10. `CORSMiddleware` (`fastapi.middleware.cors`) — manajemen origin CORS.

*(Catatan: `HTTPSRedirectMiddleware` sengaja dinonaktifkan di `app/main.py:264` karena terminasi TLS ditangani oleh Cloudflare/SafeLine di depan origin HTTP port 80; `CSRFMiddleware` tersedia di `app/middleware/csrf_protection.py` tetapi tidak diregistrasikan pada `app/main.py` karena API memakai stateless Bearer JWT).*

---

## 4. Akses Database Read/Write & PgBouncer (`app/database.py`)

- **Pemisahan Engine**:
  - `engine_write` / `get_db_write` (alias legacy `get_db`) terhubung ke `DATABASE_URL`.
  - `engine_read` / `get_db_read` terhubung ke `DATABASE_READ_URL` jika tersedia dan berbeda; jika tidak, memakai ulang pool `engine_write` agar tidak menggandakan koneksi.
- **Kompatibilitas PgBouncer Transaction Pooling**:
  - Ketika URL mengandung `pgbouncer`, `build_connect_args()` menonaktifkan `statement_cache_size=0` dan `prepared_statement_cache_size=0` serta mengacak `prepared_statement_name_func` dengan UUID.
  - Jika `DB_USE_NULL_POOL_WITH_PGBOUNCER=true` (default di `docker-compose.production.yml`), SQLAlchemy memakai `NullPool` dan menyerahkan pooling penuh ke PgBouncer.

---

## 5. Jalur Panas Jawaban & Ketahanan Mode Runtime

- **Mode Tulis Jawaban (`ANSWER_WRITE_MODE`)**:
  - `direct` (default produksi): langsung `UPSERT` ke PostgreSQL (`answers`) dengan unique constraint `(session_id, question_id)`.
  - `queue` / `hybrid` (dengan `ANSWER_QUEUE_ENABLED=true`): menulis ke runtime buffer Redis lalu di-drain secara batch oleh `answer_runtime_buffer_drain_loop` dan/atau di-flush saat submit (`ANSWER_QUEUE_FLUSH_ON_SUBMIT`).
- **Arsitektur Frontend Web & Android Kiosk**:
  - **Web**: 27 template Jinja2 (`templates/`) dan 28 bundle JS yang dibangun dari modul-modul kecil via skrip `scripts/build_*_bundle.sh` dan diverifikasi melalui `scripts/frontend_bundle_registry.csv` (`verify_frontend_bundles.sh`). Pada alur pengerjaan ujian (`static/js/exam/autosave.js`), `AnswerSyncWorker` menyinkronkan jawaban periodik setiap **30s** (+ *initial jitter* acak) dan `AnswerJournalWorker` mengirim jurnal jawaban setiap **45s** (+ *initial jitter* acak) ke `/api/exams/answer-journal/sync`.
  - **Android Kiosk (`android-kiosk/`)**: Aplikasi `id.siab1.kiosk` (`v2.0.4`, `versionCode 5`), single-task launcher/kiosk (`minSdk 26`, `targetSdk 34`, Kotlin + OkHttp), menyimpan token autentikasi di `EncryptedSharedPreferences` (`siab1_secure`) dan state sesi/jurnal jawaban ujian di `siab1_runtime_state`, serta menjembatani WebView JS ke native melalui `SIAB1Bridge`.

---

## 6. Keputusan Arsitektur Evolusi (Slot Terbuka)

- Strategi migrasi penuh dari FastAPI ke Go (`native-lean`) atau konsolidasi ke satu runtime: `[TODO: ditentukan oleh pemilik produk]`
- Pemisahan fisik read-replica PostgreSQL permanen untuk analitik & laporan: `[TODO: ditentukan oleh pemilik produk]`
- Perubahan arsitektur frontend (tetap Jinja2 + modular JS vs SPA/SSR framework baru): `[TODO: ditentukan oleh pemilik produk]`
