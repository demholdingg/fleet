# Deploy dengan Docker + Cloudflare Tunnel

Aplikasi berjalan di container `app` (Next.js standalone, port 3000, tidak dibuka ke host).
Container `cloudflared` menghubungkannya ke internet lewat Cloudflare Tunnel, jadi tidak perlu
membuka port atau punya IP publik.

## 1. Buat tunnel di Cloudflare

1. Buka Cloudflare Zero Trust > **Networks > Tunnels > Create a tunnel** > pilih **Cloudflared**.
2. Beri nama (mis. `fleet-monitor`), pada langkah pemasangan salin **token** (string panjang setelah `--token`).
3. Tab **Public Hostname > Add**: isi domain/subdomain Anda (mis. `armada.contoh.com`),
   Service **Type** `HTTP`, **URL** `app:3000`.

## 2. Jalankan

```bash
cp .env.example .env        # isi TUNNEL_TOKEN
docker compose up -d --build
docker compose logs -f cloudflared   # tunggu "Registered tunnel connection"
```

Buka `https://armada.contoh.com`.

## Uji lokal tanpa tunnel

```bash
docker compose -f docker-compose.yml -f docker-compose.local.yml up --build app
# http://localhost:3000
```

## Perbarui aplikasi

```bash
docker compose up -d --build app
```

## Keamanan (penting)

- `public/data/armada.json` berisi data armada perusahaan dan dapat diunduh siapa pun yang membuka situs.
  Lindungi domain dengan **Cloudflare Access** (Zero Trust > Access > Applications > Self-hosted,
  kebijakan mis. email `@perusahaan.com`) sebelum dipublikasikan.
- Data input pengguna disimpan di localStorage browser masing-masing, bukan di server.
- Jangan commit `.env` (sudah ada di `.gitignore`).
