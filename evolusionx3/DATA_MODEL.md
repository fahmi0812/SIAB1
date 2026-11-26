# DATA MODEL — SIAB1

> Dokumen baseline skema data terverifikasi dari `app/models/*.py`, `docker/init.sql`, `app/database.py`, dan `app/migrations/*.sql`.
> Seluruh nama tabel, kolom, relasi, dan *schema drift* yang ditemukan di codebase dicatat apa adanya.

---

## 1. Ringkasan Entitas ORM & Tabel

Codebase mendefinisikan **21 class ORM** (`20` ter-ekspor di `app/models/__init__.py` + `1` `RefreshToken` non-ekspor di `app/models/refresh_token.py`) pada 18 file di `app/models/` ditambah **1 tabel asosiasi** (`question_tags_map`), yang memetakan total **22 tabel** (21 tabel di `docker/init.sql` + 1 tabel `refresh_tokens`).

### 1.1 Kelompok Inti Pengguna & Akses
1. **`users`** (`app/models/user.py` -> `User`)
   - Kolom kunci: `id` (PK), `username` (unique, indexed), `password_hash`, `full_name`, `role` (default `'student'`), `student_class`, `job_title`, `created_at`, `last_login`, `is_active`, `profile_picture`.
   - Check constraint `users_role_check`: `role IN ('developer', 'admin', 'teacher', 'student', 'guruplus', 'gurupengawas')`.
2. **`refresh_tokens`** (`app/models/refresh_token.py` -> `RefreshToken`)
   - Kolom kunci: `id` (PK), `user_id` (FK `users.id`, cascade), `token_hash` (unique), `family_id` (UUID family tracking), `is_revoked`, `created_at`, `expires_at`, `revoked_at`, `user_agent`, `ip_address`.
   - *(Lihat Bagian 4 untuk catatan schema drift terkait tabel ini).*

### 1.2 Kelompok Ujian, Bank Soal & Kurikulum
3. **`subjects`** (`app/models/subject.py` -> `Subject`)
   - Kolom: `id`, `name` (unique), `description`, `creator_id` (FK `users.id`), `created_at`.
4. **`exams`** (`app/models/exam.py` -> `Exam`)
   - Kolom inti: `id`, `title`, `description`, `creator_id` (FK `users.id`), `duration_minutes`, `start_time`, `end_time`, `passing_score` (`Numeric(5,2)`), `max_attempts`, `shuffle_questions`, `shuffle_options`, `show_results`, `allow_review`.
   - Keamanan & akses: `seb_config_key`, `seb_browser_exam_key`, `seb_mobile_protocol_url`, `is_published`, `access_token` (`String(10)`, unique), `allowed_classes` (CSV text), `allowed_students` (CSV text user IDs).
   - Metadata & kontrol: `subject`, `exam_type`, `academic_year`, `show_teacher_name`, `builder_settings` (`JSONB`), `is_globally_paused`, `globally_paused_at`, `globally_paused_by` (FK `users.id`), `is_deleted`, `deleted_at`, `has_ever_had_results`, `created_at`, `updated_at`.
5. **`question_categories`** (`app/models/category.py` -> `QuestionCategory`)
   - Hierarki diri sendiri: `id`, `name`, `description`, `parent_id` (FK `question_categories.id`), `created_at`.
6. **`question_tags`** (`app/models/tag.py` -> `QuestionTag`)
   - Kolom: `id`, `name` (unique), `color`, `created_at`.
7. **`question_tags_map`** (`app/models/tag.py` -> `Table`)
   - Tabel penghubung M:N: `question_id` (PK/FK `questions.id` cascade), `tag_id` (PK/FK `question_tags.id` cascade).
8. **`questions`** (`app/models/question.py` -> `Question`)
   - Kolom: `id`, `exam_id` (FK `exams.id` cascade), `question_text`, `stimulus`, `question_type` (`multiple_choice`, `multiple_choice_complex`, `true_false`, `essay`, `short_answer`), `question_subtype`, `pgk_type` (`checkbox`, `table_validation`), `difficulty_level`, `category_id` (FK `question_categories.id` SET NULL), `question_settings` (`JSONB` — menyimpan `partial_scoring`, `acceptable_answers`, `case_sensitive`, `require_manual_grading`, `statement_answers`, `is_hots_mode`), `points` (`Numeric(5,2)`), `order_index`, `image_url`, `video_url`, `audio_url`, `created_at`.
9. **`question_options`** (`app/models/question.py` -> `QuestionOption`)
   - Kolom: `id`, `question_id` (FK `questions.id` cascade), `option_text`, `is_correct`, `order_index`, `option_group`, `match_pair_id` (legacy).
10. **`exam_templates`** (`app/models/exam_template.py` -> `ExamTemplate`)
    - Kolom: `id`, `name`, `description`, `creator_id` (FK `users.id`), `template_data` (`JSONB`), `is_public`, `created_at`.
11. **`scheduled_publications`** (`app/models/scheduled.py` -> `ScheduledPublication`)
    - Kolom: `id`, `exam_id` (FK `exams.id` cascade), `publish_at`, `unpublish_at`, `status` (`pending`, `published`, `unpublished`, `cancelled`), `created_by` (FK `users.id` SET NULL), `created_at`, `executed_at`, `error_message`.

### 1.3 Kelompok Sesi Ujian, Jawaban & Log Pelaksanaan
12. **`exam_sessions`** (`app/models/session.py` -> `ExamSession`)
    - Kolom: `id`, `user_id` (FK `users.id`), `exam_id` (FK `exams.id`), `start_time`, `end_time`, `status` (`in_progress`, `completed`, `submitted`, `abandoned`), `score` (`Numeric(5,2)`), `ip_address` (`INET`), `user_agent`, `seb_detected`, `is_secure_app_verified`, `violation_count`.
    - Kendali proktor & arsip: `emergency_exit_allowed`, `terminated_by_admin`, `is_paused`, `paused_at`, `total_paused_seconds`, `archived_exam_title`, `archived_exam_subject`, `archived_exam_type`.
    - **Partial Unique Index**: `ix_exam_sessions_active_user_exam_unique` pada `(user_id, exam_id) WHERE status IN ('in_progress', 'active')` mencegah duplikasi sesi aktif per peserta & ujian.
13. **`answers`** (`app/models/session.py` -> `Answer`)
    - Kolom: `id`, `session_id` (FK `exam_sessions.id` cascade), `question_id` (FK `questions.id`), `selected_option_id` (FK `question_options.id`), `selected_option_ids` (`ARRAY(Integer)`), `matching_pairs` (`JSONB`, legacy), `answer_text`, `is_correct` (`NULL` menandakan menunggu penilaian manual), `points_earned` (`Numeric(5,2)`), `answer_metadata` (`JSONB` — menyimpan `statement_answers` untuk tabel B/S, flag ragu-ragu, dsb.), `answered_at`.
    - **Unique Constraint**: `uq_answers_session_question` pada `(session_id, question_id)` untuk menjamin idempotensi `UPSERT`.
14. **`exam_logs`** (`app/models/session.py` -> `ExamLog`)
    - Kolom: `id`, `session_id` (FK `exam_sessions.id` cascade), `event_type` (`String(50)`), `event_data` (`JSONB`), `created_at`.
    - **Partisi Produksi**: dikonversi dari heap ke `PARTITION BY RANGE (created_at)` oleh migrasi `app/migrations/20260312_partition_exam_logs_and_hot_indexes.sql` dengan PK komposit `(id, created_at)` dan partisi bulanan + `exam_logs_default`.

### 1.4 Kelompok Keamanan, Audit, Media, Notifikasi & Konfigurasi
15. **`security_events`** (`app/models/security_event.py` -> `SecurityEvent`)
    - Kolom: `id`, `event_type`, `user_id` (FK `users.id`), `session_id` (FK `exam_sessions.id`), `ip_address`, `user_agent`, `endpoint`, `method`, `app_signature`, `app_version`, `expected_signature`, `extra_data` (JSON text), `severity`, `timestamp`.
16. **`user_activity_logs`** (`app/models/activity_log.py` -> `UserActivityLog`)
    - Kolom: `id`, `user_id` (FK `users.id` SET NULL), `event_type`, `event_data` (`JSONB`), `ip_address`, `created_at`. (Dipruning berkala berdasarkan `ACTIVITY_LOG_RETENTION_DAYS=45` dan `ACTIVITY_LOG_MAX_ROWS=120000`).
17. **`media_files`** (`app/models/media.py` -> `MediaFile`)
    - Kolom: `id`, `filename`, `original_filename`, `file_path`, `file_url`, `file_type`, `mime_type`, `file_size` (`BigInteger`), `width`, `height`, `uploaded_by` (FK `users.id` SET NULL), `tags` (`ARRAY(String)`), `description`, `usage_count`, `last_used_at`, `created_at`, `updated_at`.
18. **`notifications`** (`app/models/notification.py` -> `Notification`)
    - Kolom: `id`, `user_id` (FK `users.id` cascade), `type`, `title`, `message`, `data` (`JSONB`), `is_read`, `read_at`, `created_at`, `action_url`, `priority`.
19. **`apk_builds`** (`app/models/apk_build.py` -> `ApkBuild`)
    - Kolom: `id`, `app_name`, `package_name` (default `'id.siab1.flutter'`), `version`, `icon_path`, `status`, `build_log`, `error_message`, `file_path`, `file_size`, `build_time_seconds`, `created_by` (FK `users.id`), `created_at`, `completed_at`.
20. **`seb_builds`** (`app/models/seb_build.py` -> `SebBuild`)
    - Kolom: `id`, `build_name`, `platform`, `start_url`, `config_data` (`JSONB`), `config_key`, `browser_exam_key`, `admin_password_hash`, `quit_password_hash`, `file_path`, `file_size`, `status`, `error_message`, `created_by` (FK `users.id`), `created_at`, `completed_at`.
21. **`seb_config_templates`** (`app/models/seb_config_template.py` -> `SebConfigTemplate`)
    - Kolom: `id`, `name`, `description`, `config_data` (`JSONB`), `preset_type`, `is_default`, `is_public`, `created_by` (FK `users.id`), `created_at`, `updated_at`.
22. **`system_settings`** (`app/models/system_settings.py` -> `SystemSettings`)
    - Kolom: `id`, `allow_browser_testing`, `allow_mobile_apps`, `maintenance_mode`, `freeze_mode`, `minimum_apk_token`, `allowed_signatures`, `token_validation_bypass`, `app_name`, `timezone`, `updated_at`, `updated_by` (FK `users.id`).

---

## 2. Diagram Relasi Utama (ER Ringkas)

```text
users 1──N exams (creator_id, globally_paused_by)
users 1──N exam_sessions (user_id)
users 1──N user_activity_logs / notifications / security_events / media_files
exams 1──N questions (cascade) 1──N question_options (cascade)
questions M──N question_tags (via question_tags_map)
question_categories (self-ref parent_id) 1──N questions
exams 1──N exam_sessions 1──N answers (unique: session_id + question_id)
                         1──N exam_logs (range partitioned by created_at)
exams 1──N scheduled_publications (cascade)
```

---

## 3. Materialized Views & Struktur Redis

### 3.1 Materialized Views (`app/migrations/create_materialized_views.sql`)
- **`exam_results_summary`**: agregasi per `exam_id` (`total_sessions`, `total_participants`, `avg_score`, `highest_score`, `lowest_score`, `passed_count`) untuk status `'completed'` / `'submitted'`.
- **`class_exam_performance`**: agregasi per `(student_class, exam_id)` untuk performa per kelas.

### 3.2 Kunci Redis Utama (Teramati di Kode)
- `ratelimit:{prefix}:{identifier}` — Sorted set sliding window (`app/core/rate_limiter.py`).
- `lockout:attempts:{username}`, `lockout:locked:{username}`, `lockout:captcha:{username}` — Proteksi brute-force (`app/core/account_lockout.py`).
- `seb:challenge:{...}` — Challenge-response anti-spoofing SEB (`app/config.py`).
- `degrade:throttle:{client_ip}:{path}` — Throttling mode degrade (`app/middleware/degrade_mode_guard.py`).
- `startup_notification_lock`, `alerting_monitor_lock` — Distributed lock worker (`app/main.py`).
- Pub/sub channel & delta stream monitoring (`MONITORING_DELTA_STREAM_*` di `app/config.py`).

---

## 4. Schema Drift & Catatan Migrasi (PENTING)

1. **Tidak ada tool migrasi otomatis (seperti Alembic)**: perubahan skema menggunakan kombinasi `Base.metadata.create_all()` di `app/database.py:init_db()`, DDL bootstrap `docker/init.sql`, dan **6 skrip SQL manual** di `app/migrations/`.
2. **Drift `refresh_tokens`**: class `RefreshToken` ada di `app/models/refresh_token.py`, tetapi **tidak diekspor** di `app/models/__init__.py` dan **tidak ada** di `docker/init.sql`. (Perlu diverifikasi apakah tabel ini dipakai di runtime atau artefak legacy sebelum evolusi).
3. **Drift `system_settings.freeze_mode`**: kolom ada di model ORM (`app/models/system_settings.py:27`) dan ditambal saat runtime oleh `_ensure_system_settings_columns()` (`app/database.py:228-252`), namun **tidak tercantum** di `docker/init.sql`.
4. **Drift `exam_logs` Heap vs Partitioned**: `docker/init.sql` membuat `exam_logs` sebagai tabel heap biasa (`id` PK tunggal), sedangkan produksi memakai versi partisi `PARTITION BY RANGE (created_at)` dengan PK `(id, created_at)` melalui `app/migrations/20260312_partition_exam_logs_and_hot_indexes.sql`.
5. **Drift `users.role` constraint**: diperluas bertahap lewat 3 migrasi SQL (`guruplus`, `developer`, `gurupengawas`) dan disinkronkan ulang saat startup oleh `_ensure_users_role_constraint()` di `app/database.py`.
6. **Drift `apk_builds.package_name`**: default ORM `'id.siab1.flutter'` tidak selaras dengan Android Kiosk aktif `'id.siab1.kiosk'`.

---

## 5. Keputusan Data Evolusi (Slot Terbuka)

- Adopsi Alembic atau tool migrasi formal untuk menyatukan `docker/init.sql` dan `app/migrations/`: `[TODO: ditentukan oleh pemilik produk]`
- Pembersihan kolom/tabel legacy (`matching_pairs`, `match_pair_id`, `refresh_tokens`, `apk_builds`, `seb_builds`): `[TODO: ditentukan oleh pemilik produk]`
