# Monitoring Armada (Next.js + TypeScript + shadcn/ui + Tailwind)

Sistem monitoring kendaraan dan pengingat servis rutin untuk unit sewa kendaraan operasional PLN
di Jayapura, Merauke, Sorong, Timika, Manokwari, Biak, Nabire, dan Wamena.

## Data perusahaan

`public/data/armada.json` dibuat dari 5 file Excel perusahaan (465 unit: 217 Project P2B, 248 Project MMU) dengan
`scripts/convert_excel.py`. Saat aplikasi pertama kali dibuka tanpa data tersimpan, file ini dimuat otomatis (jika tidak ada, aplikasi mulai kosong).
Untuk memuat ulang: menu **Data & impor**. Untuk membuat ulang dari Excel yang diperbarui:

```bash
pip install openpyxl
python3 scripts/convert_excel.py /folder/berisi/xlsx
```

## Menjalankan

```bash
npm install
npm run dev
```

Buka http://localhost:3000. Data tersimpan di localStorage browser.

## Aturan pengingat (src/lib/reminder.ts)

Mengikuti rumus di sheet Master_Data_Service milik perusahaan (lihat `src/lib/rules.ts`):

- Project P2B motor: jadwal servis 1.300 km (Jayapura, Merauke) atau 1.500 km (kota lain) atau 2 bulan; segera servis 2.000 km atau 4 bulan.
- Project P2B mobil: jadwal 7.500 km atau 3 bulan; segera 8.000 km.
- Project MMU: segera di 2.000 km (motor) atau 5.000 km (mobil), jadwal 500 km sebelumnya (asumsi, bisa diubah per unit).
- Unit tanpa tanggal servis terakhir ditandai "Belum ada data servis".
- Pajak/STNK: segera bila <= 30 hari, terlambat bila lewat.

## Fitur

- Dashboard, Kendaraan, Servis (pengingat km/bulan + riwayat)
- Kalender: jadwal servis, pajak, dokumen, dan akhir kontrak per bulan
- Kontrak sewa per kendaraan dan unit PLN, plus daftar armada menganggur
- Dokumen: STNK 5 tahunan, KIR, asuransi, SIM driver dengan pengingat 30 hari
- Insiden: laporan, status penanganan, lama penanganan, klaim asuransi
- Biaya: servis, BBM, ban, sparepart, biaya per km
- Laporan bulanan per kota / unit PLN: unduh CSV (Excel) atau cetak ke PDF
- Riwayat aktivitas (isi "Nama Anda" di sidebar)

Data masih di localStorage browser. Data versi pertama otomatis dipakai ulang, fitur baru mulai kosong.

## Deploy

Lihat [DEPLOY.md](DEPLOY.md) untuk Docker dan Cloudflare Tunnel.

## Langkah berikutnya

- Ganti `src/lib/store.tsx` dengan database (Prisma + PostgreSQL) dan Route Handlers / Server Actions.
- Tambah login dan peran per kota (admin pusat, admin cabang).
- Kirim pengingat otomatis (WhatsApp / email) lewat cron job yang memanggil `serviceReminder()`.
- GPS: isi odometer otomatis dari perangkat GPS (perlu perangkat dan API vendor).
- Tambah komponen shadcn lain dengan `npx shadcn@latest add <komponen>` (components.json sudah disiapkan).
