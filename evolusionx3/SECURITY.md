# SECURITY — SIAB1

> Dokumen baseline arsitektur keamanan terverifikasi dari `app/config.py`, `app/core/`, `app/middleware/`, `app/api/auth.py`, `docker-compose.production.yml`, `docker/nginx.production.conf`, dan `android-kiosk/`.
> **Catatan**: Dokumen ini hanya mencantumkan nama *environment variable*, tidak pernah mencantumkan nilai rahasia/kunci/IP publik aktual.

---

## 1. Autentikasi, Kriptografi & Kebijakan Token

- **Password Hashing**: `bcrypt` via `passlib.context.CryptContext` (`app/core/security.py`).
- **JWT Signing (`app/config.py`)**:
  - Algoritma default: `HS256` dengan durasi akses default `JWT_ACCESS_TOKEN_EXPIRE_MINUTES=120`.
  - **ECDSA (`ES*`) diblokir secara eksplisit** oleh validator `Settings.check_security_keys()` karena risiko timing attack pada dependensi `ecdsa`.
  - **Guard Produksi**: saat `APP_ENV=production`, validator menolak nilai default untuk `SECRET_KEY`, `JWT_SECRET_KEY`, `SEB_DEFAULT_CONFIG_KEY`, `SEB_DEFAULT_BROWSER_EXAM_KEY`, dan `sxb_master_key`.
  - **Refresh Grace Window**: `JWT_REFRESH_GRACE_MINUTES` (default `15`, maks `1440` menit) mengizinkan perpanjangan token pada `/api/auth/refresh` saat sesi ujian masih berjalan.
- **Variabel Rahasia Utama (Env Var Names Only)**:
  - Aplikasi & JWT: `SECRET_KEY`, `JWT_SECRET_KEY`
  - Database: `DB_PASSWORD` / `POSTGRES_PASSWORD`
  - SEB/SXB & Host: `SEB_DEFAULT_CONFIG_KEY`, `SEB_DEFAULT_BROWSER_EXAM_KEY`, `SERVER_HWID`
  - Operasional/Integrasi: `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_IDS`, `METRICS_BEARER_TOKEN`, `GRAFANA_PASSWORD`
  - Android Release Signing (`android-kiosk/app/build.gradle.kts`): `SIAB1_RELEASE_KEYSTORE`, `SIAB1_RELEASE_STORE_PASSWORD`, `SIAB1_RELEASE_KEY_ALIAS`, `SIAB1_RELEASE_KEY_PASSWORD`, `SIAB1_SERVER_URL`.

---

## 2. Kontrol Akses Berbasis Peran (RBAC) & Isolasi

Implementasi di `app/core/roles.py` & `app/core/security.py`:
- **Role Hierarchy**: `developer` > `admin` > `teacher` / `gurupengawas` > `student` / `guruplus`.
- **Proteksi Eskalasi Role (`can_assign_role`, `can_manage_user_account`)**:
  - Hanya `developer` yang boleh menetapkan role `developer` atau `guruplus` dan memodifikasi akun `developer`.
  - `admin` dapat mengelola akun selain `developer`.
- **Isolasi Ujian Developer**: ujian yang dibuat `developer` disembunyikan dari `admin`, `teacher`, dan `gurupengawas` (`is_developer_exam_hidden_for_viewer`).
- **Isolasi Lane Proxy**: Nginx memisahkan upstream untuk `/api/admin/*` (`api_admin`), `/api/teacher/*` & `/api/pengawas/*` (`api_admin2`), dan `/api/student/*` (`api..api8`), sekaligus menyembunyikan `/metrics` dan `/internal/` dari akses eksternal (`404`).

---

## 3. Proteksi Anti-Brute-Force, CAPTCHA & Rate Limiting

### 3.1 Account Lockout (`app/core/account_lockout.py` & `app/api/auth.py`)
- **Primary (Redis)**:
  - `MAX_ATTEMPTS = 5` dalam jendela `ATTEMPT_WINDOW_SECONDS = 300` (5 menit) → penguncian `LOCKOUT_DURATION_MINUTES = 15` (HTTP `423`).
  - Peringatan muncul pada percobaan ke-3 & ke-4; **CAPTCHA wajib** dipicu mulai percobaan ke-3 (`CAPTCHA_THRESHOLD = 3`, verifikasi via `/api/admin/security/captcha/{generate,verify}`).
- **Fallback Lokal In-Memory (`app/api/auth.py`)**: jika Redis bermasalah, tiap worker tetap menjaga limiter lokal (120 req/menit) dan lockout lokal (5 kegagalan/15 menit) keyed by `username:client_ip` agar tidak fail-open pada endpoint login.

### 3.2 Rate Limiting Multi-Layer
- **Lapisan Nginx (`docker/nginx.production.conf`)**: keyed by `$rate_limit_key` (`X-Real-IP` dari SafeLine WAF) dengan burst besar khusus kelas CGNAT (`login_limit` 220r/s burst 2400, `poll_limit` 1600r/s burst 4000, `submit_limit` 1200r/s burst 4000, `monitor_heavy_limit` 8r/s burst 24).
- **Lapisan Middleware Global (`RateLimitMiddleware` di `app/middleware/security.py`)**: 1000 req/menit umum, 300 write/menit, 2000 login/menit (in-memory, identity-aware).
- **Lapisan Endpoint Redis Sliding Window (`app/core/rate_limiter.py`)**:
  - `ANSWER_SUBMIT`: 60 req / 60s per `session_id`
  - `EXAM_SUBMIT`: 10 req / 60s per `user_id`
  - `LOGIN_ATTEMPT`: 120 req / 60s per `username:ip`
  - `API_GENERAL`: 300 req / 60s per `user_id`
  - `SEB_GENERATE`: 10 req / 3600s per `user_id`
  - `JOIN_EXAM`: 10 req / 60s per `user_id` (anti-bruteforce token 6 karakter)
  - *Catatan*: `RateLimiters` bersifat **fail-open** bila Redis tidak tersedia (kecuali login yang memiliki fallback in-memory).

---

## 4. Keamanan Klien Ujian (SXB/APK Kiosk & SEB)

### 4.1 Penegakan Middleware & Validasi Header (`sxb_enforcer.py`, `seb_validation.py`)
- Ketika `ENFORCE_SXB=true` dan `SystemSettings.allow_browser_testing=false`, akses ke `/student/exam*`, `/api/exams/{id}/start`, `/api/exams/submit*`, `/api/exams/auto-save*`, `/api/exams/answer-journal/sync`, dan `/api/sessions/*` mewajibkan:
  - **Jalur Mobile APK (`SXB-Client` / `Exambro`)**: jika `allow_mobile_apps=true`, memvalidasi `X-Build-Token` terhadap profil token di `SystemSettings.minimum_apk_token` **atau** `X-App-Signature` terhadap `SystemSettings.allowed_signatures` disertai `X-App-Timestamp` (toleransi ±3600 detik).
  - **Jalur SEB**: memvalidasi `X-SafeExamBrowser-ConfigKeyHash`, `X-SafeExamBrowser-RequestHash`, serta challenge-response jika `seb_challenge_enabled=true`.
- Seluruh penolakan dan bypass dicatat ke tabel `security_events`.

### 4.2 Keamanan Android Kiosk (`android-kiosk/`)
- **Kiosk Pinning**: `KioskController.kt` menahan fokus layar dan melaporkan keluar-aplikasi ke `/api/exams/log-violation`.
- **Anti-Tampering & Signature**: `ApiClient.kt` menghitung signature aplikasi via `SignatureUtil.kt` dan menyuntikkan header hanya jika URL tujuan lolos `AppConfig.isTrustedUrl(...)`.
- **Penyimpanan Kredensial**: JWT dan config key disimpan menggunakan `EncryptedSharedPreferences` (`AES256_SIV` key, `AES256_GCM` value, MasterKey `AES256_GCM_SPEC`) pada file `siab1_secure` (`Prefs.kt`), dengan catatan fallback ke `SharedPreferences` biasa (`siab1_prefs`) jika inisialisasi keystore gagal pada perangkat tertentu.
- **State Runtime Sesi**: ID sesi dan jurnal jawaban lokal disimpan di `siab1_runtime_state` (`MODE_PRIVATE`, non-terenkripsi) untuk kecepatan tulis saat ujian.

---

## 5. Security Headers, Transport & Mode Proteksi Sistem

- **Transport & Origin Isolation (`docker-compose.production.yml`)**:
  - Nginx hanya bind ke `127.0.0.1:${SIAB1_ORIGIN_PORT:-8080}:80`; SafeLine WAF menjadi satu-satunya ingress publik.
  - `HTTPSRedirectMiddleware` dinonaktifkan agar tidak terjadi redirect loop di belakang Cloudflare/SafeLine Flexible SSL.
- **Security Headers (`SecurityHeadersMiddleware`)**:
  - `X-Frame-Options: DENY`
  - `X-Content-Type-Options: nosniff`
  - `X-XSS-Protection: 1; mode=block`
  - `Strict-Transport-Security: max-age=31536000; includeSubDomains; preload` (saat `X-Forwarded-Proto` / scheme `https`)
  - `Referrer-Policy: strict-origin-when-cross-origin`
  - `Permissions-Policy: geolocation=(), microphone=(), camera=()`
  - `Cross-Origin-Opener-Policy: same-origin-allow-popups`, `Cross-Origin-Resource-Policy: same-site`, `X-Permitted-Cross-Domain-Policies: none`
  - `Content-Security-Policy`: melarang `object-src 'none'`, `frame-ancestors 'none'`, `base-uri 'self'`, `form-action 'self'`; namun masih mengizinkan `'unsafe-inline'` pada `script-src` dan `style-src` untuk kompatibilitas template Jinja2 legacy.
- **Range DoS Mitigation**: `RangeHeaderGuardMiddleware` menghapus header `Range` yang malformed atau multi-range.
- **CSRF (`app/middleware/csrf_protection.py`)**: Double-Submit Cookie middleware tersedia tetapi tidak dipasang di `app/main.py` (autentikasi API mengandalkan `Bearer` token di `localStorage`/native `Prefs`, bukan cookie sesi).
- **Emergency Modes**: `FreezeModeGuardMiddleware` (mengunci semua non-exempt user saat `freeze_mode=true`) dan `DegradeModeGuardMiddleware` (throttling jalur analitik/aktivitas saat beban puncak).

---

## 6. Risiko & Celah Keamanan Baseline untuk Evaluasi

1. **CSP `'unsafe-inline'`**: masih aktif pada `script-src` dan `style-src` di `SecurityHeadersMiddleware`, sehingga perlu nonce/hash atau refactor inline script jika ingin hardening XSS maksimal.
2. **Fallback `siab1_prefs` & `siab1_runtime_state` non-terenkripsi di Android**: jika Android Keystore gagal pada perangkat lama, `Prefs.kt` fallback ke `SharedPreferences` biasa untuk token.
3. **`CSRFMiddleware` tidak terpasang**: aman selama tidak ada autentikasi berbasis cookie, tetapi wajib dipasang jika di masa depan cookie auth diaktifkan.
4. **Kebijakan Hardening Tambahan (Slot Terbuka)**:
   - Kebijakan rotasi `JWT_SECRET_KEY`, `allowed_signatures`, dan penghapusan `'unsafe-inline'` CSP: `[TODO: ditentukan oleh pemilik produk]`
   - Integrasi atau penghapusan `RefreshToken` (`app/models/refresh_token.py`) untuk token revocation penuh: `[TODO: ditentukan oleh pemilik produk]`
