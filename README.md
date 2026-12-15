# Monitoring Armada (Next.js + TypeScript + shadcn/ui + Tailwind)

Sistem monitoring kendaraan sewa operasional: servis berkala, pajak dan dokumen, kontrak, insiden, biaya, dan laporan.
Data disimpan di database PostgreSQL dan dipakai bersama oleh semua pengguna. Database mulai kosong; isi lewat menu Kendaraan atau impor dari menu **Data**.

## Menjalankan untuk pengembangan

```bash
# 1. database lokal
docker run -d --name fleet-pg -e POSTGRES_USER=fleet -e POSTGRES_PASSWORD=fleet -e POSTGRES_DB=fleet -p 5432:5432 postgres:16-alpine

# 2. aplikasi
npm install
DATABASE_URL=postgres://fleet:fleet@localhost:5432/fleet npm run dev
```

Buka http://localhost:3000. Skema database (folder `db/migrations`) dipasang otomatis saat aplikasi pertama kali terhubung.
Foto bukti disimpan di folder `.data/evidence` (atau sesuai `EVIDENCE_DIR`).

## Struktur server

- `db/migrations/*.sql`: skema database, dijalankan berurutan dan hanya sekali.
- `src/server/`: koneksi database, login (Cloudflare Access), validasi, dan logika simpan/ubah/hapus.
- `src/app/api/v1/`: endpoint REST yang dipakai halaman web (dan nantinya aplikasi mobile).
- `src/lib/store.tsx`: sisi browser; membaca dan menulis lewat API, dengan fungsi `useFleet()` yang sama seperti sebelumnya.

## Impor dan ekspor data

Menu **Data** menyediakan ekspor, template, dan impor `.xlsx` terpisah untuk kendaraan, riwayat servis, kontrak, dokumen, insiden, dan biaya. Impor menambahkan catatan (tidak menimpa data), memvalidasi semua baris sebelum menyimpan, dan membatalkan seluruh impor jika ada baris yang tidak valid. Untuk data selain kendaraan, kolom **Nomor polisi** harus cocok dengan kendaraan yang sudah ada; impor kendaraan terlebih dahulu bila diperlukan.

## Deploy

Lihat [DEPLOY.md](./DEPLOY.md) untuk Docker, Portainer, dan Cloudflare Tunnel.

## Laporan biaya

- 12 kategori biaya didefinisikan satu kali di `EXPENSE_CATEGORIES` (`src/lib/types.ts`) dan dipakai form, ringkasan, tabel, ekspor, dan cetak.
- `src/lib/cost-report.ts` menghitung ringkasan per kategori, tabel per kendaraan, dan daftar transaksi dari satu daftar transaksi terfilter, jadi totalnya selalu sama.
- Ekspor Excel (`src/lib/xlsx.ts`) menulis berkas .xlsx asli: angka numerik, tanggal sebagai tanggal Excel, 12 kategori sebagai kolom.
- PDF lewat tombol cetak browser (A4 landscape, tabel penuh dengan 12 kolom kategori).

## Aturan pengingat servis

Ada di `src/lib/rules.ts` dan `src/lib/reminder.ts`:

- Project P2B motor: jadwal 1.300 km (Jayapura, Merauke) atau 1.500 km (kota lain) atau 2 bulan; segera servis 2.000 km atau 4 bulan.
- Project P2B mobil: jadwal 7.500 km atau 3 bulan; segera 8.000 km.
- Project MMU: segera di 2.000 km (motor) atau 5.000 km (mobil), jadwal 500 km sebelumnya.
- Unit tanpa tanggal servis terakhir ditandai "Belum ada data servis".
- Pajak, dokumen, dan kontrak: peringatan 30 hari sebelum jatuh tempo (kontrak 60 hari).
