# Deployment SIAB1

Kontrak production saat ini menggunakan `siab.man1rokanhulu.cloud` dengan SafeLine CE sebagai WAF dan terminator TLS. Cloudflare tetap menjadi authoritative DNS, tetapi record SIAB1 memakai mode DNS-only.

## Topologi

```text
Internet -> SafeLine :80/:443 -> 127.0.0.1:8080 -> Nginx SIAB1 -> API
```

- SafeLine dan SIAB1 berjalan pada VPS yang sama.
- SafeLine adalah satu-satunya ingress HTTP/HTTPS publik.
- Origin SIAB1 harus tetap bind ke loopback.
- Dashboard SafeLine harus tetap bind ke loopback dan diakses melalui SSH tunnel.
- Pangolin tidak diperlukan selama origin SIAB1 berada pada VPS ini.

## Prasyarat

- Docker Engine dan Docker Compose plugin.
- DNS `siab.man1rokanhulu.cloud` mengarah ke VPS setelah origin siap.
- Sertifikat publik yang valid dikelola pada SafeLine.
- File `.env` production berada di luar version control.
- Backup dan rollback plan telah diuji sebelum data production dimigrasikan.
- Host memiliki firewall aktif dan swap untuk emergency memory pressure.

## Identitas Runtime

- SafeLine directory: `/opt/safeline`
- SIAB1 directory: `/opt/siab1`
- SafeLine release: `9.4.0`
- SafeLine management: `127.0.0.1:9443`
- SIAB1 origin: `127.0.0.1:8080`
- Compose project SIAB1: `siab1`
- Database SIAB1: `siab1`

## Akses dan Konektivitas VPS

### 1. Parameter Host dan Kredensial SSH

| Parameter | Nilai | Keterangan |
|---|---|---|
| **IP Publik VPS** | `103.127.98.49` | IP publik host VPS produksi |
| **Domain Publik** | `siab.man1rokanhulu.cloud` | Mengarah ke IP VPS via Cloudflare DNS-only |
| **User SSH** | `root` (atau `ubuntu`) | Akun administratif VPS |
| **Port SSH** | `22` | Port SSH standar |
| **Hostname Host** | `Siab12026` | Hostname resmi VPS produksi |

Koneksi langsung dari terminal workstation:
```bash
ssh root@103.127.98.49
```

Rekomendasi konfigurasi SSH client workstation (`~/.ssh/config`):
```sshconfig
Host siab1
    HostName 103.127.98.49
    User root
    Port 22
    ServerAliveInterval 60
    ServerAliveCountMax 3
```
Setelah disimpan di `~/.ssh/config`, koneksi ke VPS cukup dengan:
```bash
ssh siab1
```

### 2. Akses Layanan Internal via SSH Tunneling

Layanan manajemen dan monitoring hanya bind ke loopback (`127.0.0.1`) pada VPS untuk keamanan. Akses melalui browser workstation menggunakan SSH tunnel:

| Layanan | Port VPS (Loopback) | Perintah SSH Tunnel | URL Akses Lokal |
|---|---|---|---|
| **SafeLine WAF Mgt** | `127.0.0.1:9443` | `ssh -N -L 9443:127.0.0.1:9443 root@103.127.98.49` | `https://127.0.0.1:9443` |
| **Grafana Dashboard** | `127.0.0.1:3000` | `ssh -N -L 3000:127.0.0.1:3000 root@103.127.98.49` | `http://127.0.0.1:3000` |
| **Prometheus Metrics**| `127.0.0.1:9090` | `ssh -N -L 9090:127.0.0.1:9090 root@103.127.98.49` | `http://127.0.0.1:9090` |
| **Origin Nginx Direct**| `127.0.0.1:8080`| `ssh -N -L 8080:127.0.0.1:8080 root@103.127.98.49` | `http://127.0.0.1:8080/health` |

*Peringatan keamanan:* Jangan pernah membuka port 9443, 3000, 9090, atau 8080 ke internet publik melalui firewall VPS.

### 3. Peta Direktori Produksi di VPS

- `/opt/siab1`: Direktori root aplikasi SIAB1 (`docker-compose.production.yml`, static assets, templates, scripts).
- `/opt/safeline`: Direktori SafeLine CE WAF (`docker-compose.yml`, resources, dan config WAF).
- `/opt/siab1/recovery_sistem/`: Direktori penyimpanan otomatis backup database (`backup_*.tar.gz` dan checksum `.sha256`).
- `/opt/siab1/releases/`: Manifest rilis dan metadata verifikasi deployment (`STUDENT_HOTPATH_STABLE`, metadata rilis).
- `/opt/siab1/runtime_control/`: File konfigurasi canary routing Nginx per rute siswa.

### 4. Perintah Operasional Esensial di VPS

Jalankan perintah ini di dalam shell VPS (`ssh root@103.127.98.49`):

- **Periksa status container**:
  ```bash
  docker ps --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}'
  ```
- **Masuk ke CLI Database PostgreSQL**:
  ```bash
  docker exec -it siab1-db-1 psql -U examuser -d siab1
  ```
- **Masuk ke Redis CLI**:
  ```bash
  docker exec -it siab1-redis-1 redis-cli
  ```
- **Cek log container waktu nyata (live log)**:
  ```bash
  docker compose -p siab1 -f /opt/siab1/docker-compose.production.yml logs -f --tail=100 [service]
  # Contoh:
  docker logs -f --tail=100 siab1-nginx-1
  docker logs -f --tail=100 siab1-go_server-1
  docker logs -f --tail=100 siab1-api_admin-1
  ```
- **Uji Health Check Endpoint**:
  ```bash
  # Uji origin langsung di host:
  curl -I -H "Host: siab.man1rokanhulu.cloud" http://127.0.0.1:8080/health

  # Uji publik via SafeLine WAF:
  curl -I https://siab.man1rokanhulu.cloud/health
  ```

## Konfigurasi SIAB1

Salin `.env.example` menjadi `.env` pada host dan isi melalui prosedur secret management. Jangan commit hasilnya.

Nilai minimum mencakup:

```env
APP_ENV=production
DEBUG=false
FORCE_HTTPS=true
DOMAIN=siab.man1rokanhulu.cloud
PROTOCOL=https
CORS_ORIGINS=https://siab.man1rokanhulu.cloud
DATABASE_URL=postgresql+asyncpg://examuser:<password>@pgbouncer:6432/siab1
POSTGRES_DB=siab1
DB_PASSWORD=<secret>
SECRET_KEY=<secret>
JWT_SECRET_KEY=<secret>
SEB_DEFAULT_CONFIG_KEY=<secret>
SEB_DEFAULT_BROWSER_EXAM_KEY=<secret>
```

TLS tidak dikonfigurasi pada Nginx SIAB1. SafeLine meneruskan `Host`, `X-Real-IP`, `X-Forwarded-For`, `X-Forwarded-Host`, dan `X-Forwarded-Proto` yang telah dinormalisasi.

## Konfigurasi SafeLine

Template Compose yang telah dipin tersedia di `infrastructure/safeline/`. File `.env` SafeLine hanya dibuat pada VPS dengan permission `0600`.

Konfigurasi aplikasi melalui dashboard:

| Field | Value |
|---|---|
| Domain | `siab.man1rokanhulu.cloud` |
| Upstream | `http://127.0.0.1:8080` |
| Public ports | `80`, `443` |
| WebSocket | Enabled |
| Upload limit | At least `100 MB` |
| Upstream timeout | At least `300 seconds` |
| Certificate | Public Let's Encrypt certificate |

Mulai dengan protection mode yang seimbang. Jangan aktifkan JavaScript challenge pada API atau kiosk. Hindari rate limit agresif per-IP karena banyak peserta dapat berbagi satu NAT sekolah.

Dashboard diakses dari workstation melalui tunnel:

```bash
ssh -N -L 9443:127.0.0.1:9443 siab1
```

Kemudian buka `https://127.0.0.1:9443`. Jangan membuka TCP `9443` pada firewall.

## DNS Cloudflare

Nameserver registrar tetap `bonnie.ns.cloudflare.com` dan `curt.ns.cloudflare.com`. Jangan mengubah nameserver di DomaiNesia.

Setelah pengujian origin lulus, buat record berikut di Cloudflare:

| Type | Name | Target | Proxy status | TTL |
|---|---|---|---|---|
| `A` | `siab` | IP VPS SIAB1 | DNS only | Auto |

Jangan mengubah record root, `www`, MX, atau TXT saat cutover SIAB1. Mode DNS-only mengekspos IP VPS dan tidak memberikan proxy/DDoS protection Cloudflare.

## Validasi Sebelum Start

```bash
python scripts/check_security.py
pytest -q
SKIP_HTTP=1 bash scripts/verify_release_gate.sh
docker compose -p siab1 -f docker-compose.production.yml config --quiet
SAFELINE_DIR=/opt/safeline POSTGRES_PASSWORD=not-a-production-secret \
  SUBNET_PREFIX=192.168.236 docker compose \
  -f infrastructure/safeline/docker-compose.yml config --quiet
```

## Start SIAB1

```bash
sudo bash scripts/prepare_runtime_dirs.sh /opt/siab1
docker compose -p siab1 -f docker-compose.production.yml up -d
docker compose -p siab1 -f docker-compose.production.yml ps
curl --fail --header 'Host: siab.man1rokanhulu.cloud' http://127.0.0.1:8080/health
```

Fresh database tidak membuat akun privileged bawaan. Bootstrap admin pertama dengan
password satu kali dari terminal operator, lalu hapus variabelnya dari sesi shell:

```bash
read -rsp 'Initial admin password: ' SIAB1_BOOTSTRAP_ADMIN_PASSWORD
export SIAB1_BOOTSTRAP_ADMIN_PASSWORD
docker compose -p siab1 -f docker-compose.production.yml run --rm \
  -e SIAB1_BOOTSTRAP_ADMIN_PASSWORD api python scripts/bootstrap_admin.py
unset SIAB1_BOOTSTRAP_ADMIN_PASSWORD
```

Periksa health, login admin, login peserta, SXB rejection/acceptance, autosave, final submit, WebSocket, upload, dan export sebelum membuka trafik umum.

## Client Release

Native Android release membutuhkan:

```bash
export SIAB1_SERVER_URL=https://siab.man1rokanhulu.cloud/
export SIAB1_RELEASE_KEYSTORE=/secure/path/release.jks
export SIAB1_RELEASE_STORE_PASSWORD=<secret>
export SIAB1_RELEASE_KEY_ALIAS=<alias>
export SIAB1_RELEASE_KEY_PASSWORD=<secret>
bash tools/build_native_kiosk_apk.sh
```

Jangan merilis client yang masih menunjuk `siab1.invalid`.

## Backup dan Rollback

Gunakan script di `bin/` untuk backup dan restore SIAB1. Backup SafeLine mencakup `/opt/safeline/.env`, database SafeLine, dan resource directory. Validasi hasil backup sebelum perubahan. Jangan pernah menjalankan `docker compose down -v` pada data production tanpa approval eksplisit dan backup terverifikasi.

Pasang backup harian pukul 01:30 WIB dan restore drill non-destruktif mingguan:

```bash
sudo bash scripts/install_backup_systemd.sh /opt/siab1
sudo systemctl start siab1-backup.service
sudo systemctl start siab1-restore-drill.service
sudo systemctl status siab1-backup.timer siab1-restore-drill.timer
```

Setiap archive `recovery_sistem/backup_*.tar.gz` memiliki sidecar SHA-256. Restore drill
memvalidasi checksum dan memulihkan database ke database sementara, lalu menghapus database
sementara tersebut tanpa mengganti database `siab1`.

Karena deployment VPS berbasis file, buat bukti release setelah sinkronisasi file:

```bash
sudo OUTPUT_DIR=/opt/siab1/releases \
  bash scripts/generate_release_manifest.sh <git-commit>
```

Metadata mencatat release ID dan checksum manifest. Manifest hanya mencakup source/config runtime;
certificate, upload, dan artifact build dinamis dikecualikan.
