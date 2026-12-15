# Deploy: Docker + PostgreSQL + Portainer + Cloudflare Tunnel

Alur: pengguna → Cloudflare (HTTPS, login Access) → tunnel `cloudflared` → container `app` (port 3000) → container `db` (PostgreSQL).
Tidak ada port yang dibuka di router. Database dan aplikasi tidak bisa dijangkau langsung dari luar.

Isi stack: `db` (PostgreSQL 16), `app` (Next.js), `backup` (cadangan harian), `cloudflared` (tunnel).

## 0. Hal penting sebelum mulai

- **Data kini tersimpan di database server**, dipakai bersama semua pengguna. Database baru selalu **kosong**:
  isi lewat menu Kendaraan atau impor `.xlsx` dari menu **Data**.
- **Data lama di browser tidak ikut pindah.** Bila perlu, ekspor dari versi lama dan impor lewat menu Data.
- **Tanpa login, siapa pun yang membuka alamatnya bisa mengubah data.** Pakai Cloudflare Access (langkah 5),
  lalu ganti `AUTH_MODE=access` (langkah 6) agar nama pengguna tercatat di riwayat aktivitas.
- **Jangan kirim berkas `.env` bersama zip proyek.** Isinya token tunnel dan kata sandi database.

## 1. Uji build di komputer pengembangan

```bash
npm install     # memperbarui package-lock.json setelah ada dependensi baru (pg), commit hasilnya
npm run build
```

Bila gagal di sini, build Docker juga akan gagal. Perbaiki dulu.

## 2. Buat image di server

**A. Lewat terminal server (SSH)**

```bash
docker build -t fleet-monitor:latest .
```

**B. Lewat Portainer**: Images → Build a new image → Name `fleet-monitor:latest` → Upload `fleet-deploy.tar.gz` → Build.

Build butuh internet (unduh dependensi dan font). Dockerfile memakai `npm ci`, dan otomatis beralih ke `npm install`
bila `package-lock.json` belum sinkron.

## 3. Buat tunnel di Cloudflare

1. https://one.dash.cloudflare.com → **Zero Trust** → **Networks** → **Tunnels** (di tampilan terbaru bisa bernama **Connectors**).
2. **Create a tunnel** → **Cloudflared** → beri nama → simpan, lalu salin **token** (teks panjang setelah `--token`).
3. Tab **Public Hostnames** → **Add**: subdomain/domain Anda, Service **HTTP**, URL `app:3000`.

## 4. Jalankan stack di Portainer

1. Stacks → Add stack → Name `fleet-monitor` → **Web editor** → tempel isi `docker-compose.yml`.
2. **Environment variables**, minimal:
   - `POSTGRES_PASSWORD` kata sandi database, huruf dan angka saja.
   - `TUNNEL_TOKEN` dari langkah 3.
   - `BACKUP_DIR` folder cadangan di server (bawaan `/srv/fleet-backups`; buat folder ini dulu: `sudo mkdir -p /srv/fleet-backups`).
3. **Deploy the stack**. Urutan start otomatis: `db` → `app` (memasang skema database) → `cloudflared`.
4. Cek di **Containers**: `fleet-db` dan `fleet-app` berstatus *healthy*. Buka alamat Anda.

Tanpa Portainer: salin `.env.example` menjadi `.env`, isi nilainya, lalu `docker compose up -d`.

## 5. Lindungi dengan Cloudflare Access

1. Zero Trust → **Access** → **Applications** → **Add an application** → **Self-hosted**.
2. Domain: alamat aplikasi Anda. Policy: **Allow**, Include **Emails** (atau **Emails ending in** `@perusahaan.com`).
3. Login memakai kode sekali pakai ke email. Paket gratis cukup sampai 50 pengguna.

## 6. Aktifkan identitas pengguna (opsional tetapi disarankan)

Setelah langkah 5 berjalan, ubah di Environment variables stack:

| Variabel | Isi |
| --- | --- |
| `AUTH_MODE` | `access` |
| `CF_ACCESS_TEAM_DOMAIN` | `namatim.cloudflareaccess.com` (Zero Trust → Settings → Custom pages) |
| `CF_ACCESS_AUD` | "Application Audience (AUD) Tag" dari halaman aplikasi Access |
| `ADMIN_EMAILS` | email admin, pisahkan dengan koma |
| `DEFAULT_ROLE` | `admin` (semua pengguna boleh mengubah data) atau `viewer` (hanya melihat, kecuali yang ada di `ADMIN_EMAILS`) |

Lalu **Update the stack**. Setiap permintaan ke server diverifikasi dengan tanda tangan token Cloudflare, bukan hanya dibaca dari header.
Kolom "Nama Anda" di sidebar diganti dengan akun login, dan riwayat aktivitas memakai nama akun.

## 7. Cadangan dan pemulihan

- Layanan `backup` membuat berkas `fleet-AAAA-BB-HH_JJMM.sql.gz` di `BACKUP_DIR` setiap 24 jam dan menghapus yang lebih tua dari `BACKUP_KEEP_DAYS` (bawaan 14 hari).
- **Salin folder itu juga ke perangkat lain secara berkala.** Satu server adalah satu titik kegagalan.
- **Foto bukti tidak ada di cadangan database.** Foto ada di volume `evidence`. Cadangkan volume itu juga
  (mis. `docker run --rm -v fleet-monitor_evidence:/d -v $PWD:/b alpine tar czf /b/evidence.tgz -C /d .`).
- Memulihkan database (aplikasi dihentikan dulu, dan database harus kosong):

```bash
docker stop fleet-app
docker exec fleet-db psql -U fleet -d postgres -c "DROP DATABASE fleet" -c "CREATE DATABASE fleet"
gunzip -c fleet-AAAA-BB-HH_JJMM.sql.gz | docker exec -i fleet-db psql -U fleet -d fleet
docker start fleet-app
```

## 8. Memperbarui aplikasi

Build ulang image dengan tag yang sama (langkah 2), lalu Portainer → stack → **Update the stack** dengan **Re-pull image and redeploy**.
Perubahan skema (berkas baru di `db/migrations`) dipasang otomatis saat aplikasi start. Berkas migrasi yang sudah dijalankan tidak boleh diubah; tambahkan berkas baru dengan nomor berikutnya.

## 9. Bila ada masalah

| Gejala | Penyebab umum |
| --- | --- |
| Halaman "Data tidak bisa dimuat" | `fleet-app` belum healthy atau tidak bisa menyambung ke database. Lihat log `fleet-app` |
| Stack gagal: `POSTGRES_PASSWORD` kosong | Variabel belum diisi di Portainer |
| `fleet-app` terus restart | `DATABASE_URL` salah. Kata sandi dengan simbol (`@ : / #`) merusak alamat. Pakai huruf dan angka |
| Cloudflare 502 | URL di Public Hostname bukan `app:3000`, atau `app` belum healthy |
| Muncul 401 "Belum login" | `AUTH_MODE=access` tetapi akses tidak lewat Cloudflare Access, atau `CF_ACCESS_AUD` salah |
| Muncul 403 "hanya boleh melihat" | Peran akun `viewer`. Tambahkan emailnya ke `ADMIN_EMAILS` |
| "Nomor polisi sudah terdaftar" | Nopol dijaga unik (tanpa spasi, huruf besar), termasuk saat impor |
| "Masa kontrak bertumpuk" | Dua kontrak satu kendaraan tidak boleh tumpang tindih tanggalnya |
| Build gagal saat `npm run build` | Ada galat TypeScript. Jalankan langkah 1 dan baca pesannya |

Log: Portainer → Containers → pilih container → **Logs**, atau `docker logs fleet-app`.
