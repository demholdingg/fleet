import type {
  AuditEntry,
  Contract,
  Expense,
  Incident,
  ServiceRecord,
  Vehicle,
  VehicleDocument,
} from "./types";

export interface DemoData {
  vehicles: Vehicle[];
  services: ServiceRecord[];
  contracts: Contract[];
  documents: VehicleDocument[];
  incidents: Incident[];
  expenses: Expense[];
  audit: AuditEntry[];
}

export const demoData: DemoData = {
  vehicles: [
    {
      id: "demo-v1", plate: "PA 1234 AB", model: "Toyota Avanza", year: 2023,
      city: "Jayapura", project: "Project P2B", category: "Mobil", status: "Aktif",
      odometer: 81240, pic: "ULP Jayapura", vin: "MHKM5FA3J4K000121", engineNo: "2NR123456",
      color: "Putih", lastServiceDate: "2026-09-20", lastServiceKm: 76000,
      intervalKm: 7500, limitKm: 8000, intervalMonths: 3, limitMonths: 0,
      taxDate: "2026-12-18", taxCost: 1850000, installment: 4200000, installmentEnd: "2027-06",
    },
    {
      id: "demo-v2", plate: "PA 2468 CD", model: "Honda BR-V", year: 2024,
      city: "Merauke", project: "Project P2B", category: "Mobil", status: "Servis",
      odometer: 45820, pic: "ULP Merauke", vin: "MRHGH8840RL000246", engineNo: "L15Z246801",
      color: "Hitam", lastServiceDate: "2026-11-08", lastServiceKm: 44800,
      intervalKm: 7500, limitKm: 8000, intervalMonths: 3, limitMonths: 0,
      taxDate: "2027-01-10", taxCost: 2100000,
    },
    {
      id: "demo-v3", plate: "PA 3579 EF", model: "Honda Vario 160", year: 2024,
      city: "Sorong", project: "Project P2B", category: "Motor", status: "Aktif",
      odometer: 18750, pic: "ULP Sorong Kota", vin: "MH1KF0110PK357901", engineNo: "KF013579",
      color: "Merah", lastServiceDate: "2026-10-15", lastServiceKm: 16500,
      intervalKm: 1500, limitKm: 2000, intervalMonths: 2, limitMonths: 4,
      taxDate: "2026-12-28", taxCost: 175000,
    },
    {
      id: "demo-v4", plate: "PA 4680 GH", model: "Yamaha NMAX", year: 2023,
      city: "Timika", project: "Project P2B", category: "Motor", status: "Aktif",
      odometer: 24380, pic: "ULP Timika", vin: "MH3SGZ7165K468001", engineNo: "G3A468002",
      color: "Biru", lastServiceDate: "2026-08-01", lastServiceKm: 21500,
      intervalKm: 1500, limitKm: 2000, intervalMonths: 2, limitMonths: 4,
      taxDate: "2026-10-05", taxCost: 230000,
    },
    {
      id: "demo-v5", plate: "DE 1122 JK", model: "Mitsubishi Pajero Sport", year: 2022,
      city: "Ambon", project: "Project MMU", category: "Mobil", status: "Aktif",
      odometer: 92150, pic: "UP3 Ambon", vin: "MMTJNKB40NC112200", engineNo: "4N151122",
      color: "Silver", lastServiceDate: "2026-11-24", lastServiceKm: 91500,
      intervalKm: 500, limitKm: 5000, intervalMonths: 0, limitMonths: 0,
      taxDate: "2027-03-14", taxCost: 3900000,
    },
    {
      id: "demo-v6", plate: "DE 3344 LM", model: "Toyota Hilux", year: 2023,
      city: "Ternate", project: "Project MMU", category: "Mobil", status: "Aktif",
      odometer: 67830, pic: "UP3 Ternate", vin: "MR0FB3CD6N0334400", engineNo: "2GD334400",
      color: "Putih", lastServiceDate: "2026-09-30", lastServiceKm: 64200,
      intervalKm: 500, limitKm: 5000, intervalMonths: 0, limitMonths: 0,
      taxDate: "2027-02-20", taxCost: 3200000,
    },
    {
      id: "demo-v7", plate: "DE 5566 NP", model: "Honda Beat", year: 2025,
      city: "Saumlaki", project: "Project MMU", category: "Motor", status: "Aktif",
      odometer: 3260, pic: "ULP Saumlaki", vin: "MH1JFZ117SK556601", engineNo: "JFZ556602",
      color: "Hitam", lastServiceDate: "", lastServiceKm: 0,
      intervalKm: 500, limitKm: 2000, intervalMonths: 0, limitMonths: 0,
      taxDate: "2027-05-08", taxCost: 175000,
    },
    {
      id: "demo-v8", plate: "DE 7788 QR", model: "Suzuki Carry", year: 2021,
      city: "Tual", project: "Project MMU", category: "Mobil", status: "Nonaktif",
      odometer: 105500, pic: "ULP Tual", vin: "MHYESA413NK778801", engineNo: "K10B778802",
      color: "Putih", lastServiceDate: "2026-07-12", lastServiceKm: 103200,
      intervalKm: 500, limitKm: 5000, intervalMonths: 0, limitMonths: 0,
      taxDate: "2026-09-22", taxCost: 1450000,
    },
  ],
  services: [
    { id: "demo-s1", vehicleId: "demo-v1", date: "2026-09-20", km: 76000, kind: "Servis rutin", workshop: "Bengkel Jayapura Motor", workshopType: "Rekanan", cost: 1250000, notes: "Ganti oli, filter, dan pengecekan rem." },
    { id: "demo-s2", vehicleId: "demo-v1", date: "2026-11-15", km: 80500, kind: "Perawatan ban", workshop: "Auto 88", workshopType: "Non-rekanan", cost: 3200000, notes: "Rotasi ban dan spooring." },
    { id: "demo-s3", vehicleId: "demo-v2", date: "2026-11-08", km: 44800, kind: "Servis rutin", workshop: "Honda Merauke", workshopType: "Rekanan", cost: 980000, notes: "Servis berkala 45.000 km." },
    { id: "demo-s4", vehicleId: "demo-v3", date: "2026-10-15", km: 16500, kind: "Servis rutin", workshop: "AHASS Sorong", workshopType: "Rekanan", cost: 450000, notes: "Ganti oli mesin dan pengecekan belt." },
    { id: "demo-s5", vehicleId: "demo-v4", date: "2026-08-01", km: 21500, kind: "Ganti spare part", workshop: "Yamaha Timika", workshopType: "Rekanan", cost: 780000, notes: "Ganti kampas rem dan busi." },
    { id: "demo-s6", vehicleId: "demo-v5", date: "2026-11-24", km: 91500, kind: "Servis rutin", workshop: "Mitsubishi Ambon", workshopType: "Rekanan", cost: 2800000, notes: "Servis berkala lengkap." },
    { id: "demo-s7", vehicleId: "demo-v6", date: "2026-09-30", km: 64200, kind: "Maintenance", workshop: "Toyota Ternate", workshopType: "Rekanan", cost: 1650000, notes: "Perawatan pendingin dan rem." },
    { id: "demo-s8", vehicleId: "demo-v8", date: "2026-07-12", km: 103200, kind: "Perbaikan", workshop: "Bengkel Nusantara", workshopType: "Non-rekanan", cost: 2100000, notes: "Perbaikan transmisi sebelum unit dinonaktifkan." },
  ],
  contracts: [
    { id: "demo-c1", vehicleId: "demo-v1", contractNo: "CTR/P2B/JYP/2026-001", client: "ULP Jayapura Kota", start: "2026-01-01", end: "2027-01-01", monthlyRate: 12500000, kmLimit: 30000 },
    { id: "demo-c2", vehicleId: "demo-v2", contractNo: "CTR/P2B/MRK/2026-014", client: "ULP Merauke", start: "2026-03-01", end: "2027-03-01", monthlyRate: 11800000, kmLimit: 30000 },
    { id: "demo-c3", vehicleId: "demo-v3", contractNo: "CTR/P2B/SRG/2026-008", client: "ULP Sorong Kota", start: "2026-06-01", end: "2026-12-31", monthlyRate: 3500000, kmLimit: 15000 },
    { id: "demo-c4", vehicleId: "demo-v5", contractNo: "CTR/MMU/AMB/2026-003", client: "UP3 Ambon", start: "2026-02-01", end: "2027-02-01", monthlyRate: 14500000, kmLimit: 36000 },
    { id: "demo-c5", vehicleId: "demo-v6", contractNo: "CTR/MMU/TRN/2026-011", client: "UP3 Ternate", start: "2026-04-01", end: "2027-04-01", monthlyRate: 15200000, kmLimit: 36000 },
  ],
  documents: [
    { id: "demo-d1", vehicleId: "demo-v1", type: "STNK 5 Tahunan", number: "STNK-PA-1234-AB", holder: "PT Sewa Armada Papua", expiry: "2026-12-18", link: "" },
    { id: "demo-d2", vehicleId: "demo-v1", type: "Asuransi", number: "ASR-2026-4512", holder: "PT Sewa Armada Papua", expiry: "2027-01-31", link: "" },
    { id: "demo-d3", vehicleId: "demo-v2", type: "KIR", number: "KIR-MRK-2468", holder: "UPT Pengujian Merauke", expiry: "2026-12-15", link: "" },
    { id: "demo-d4", vehicleId: "demo-v3", type: "STNK 5 Tahunan", number: "STNK-PA-3579-EF", holder: "PT Sewa Armada Papua", expiry: "2026-12-28", link: "" },
    { id: "demo-d5", vehicleId: "demo-v4", type: "KIR", number: "KIR-TMK-4680", holder: "UPT Pengujian Timika", expiry: "2026-11-30", link: "" },
    { id: "demo-d6", vehicleId: "demo-v5", type: "Asuransi", number: "ASR-2026-8821", holder: "PT Armada Maluku", expiry: "2027-06-10", link: "" },
    { id: "demo-d7", vehicleId: "demo-v6", type: "KIR", number: "KIR-TNT-3344", holder: "UPT Pengujian Ternate", expiry: "2027-01-20", link: "" },
    { id: "demo-d8", vehicleId: "demo-v8", type: "STNK 5 Tahunan", number: "STNK-DE-7788-QR", holder: "PT Armada Maluku", expiry: "2026-09-22", link: "" },
  ],
  incidents: [
    { id: "demo-i1", vehicleId: "demo-v2", date: "2026-11-21", type: "Kerusakan", description: "AC tidak dingin saat operasional.", status: "Diproses", cost: 850000, insuranceClaim: false },
    { id: "demo-i2", vehicleId: "demo-v4", date: "2026-10-05", type: "Kecelakaan", description: "Tergores saat parkir di area ULP.", status: "Selesai", cost: 2100000, insuranceClaim: true, resolvedDate: "2026-10-18" },
    { id: "demo-i3", vehicleId: "demo-v6", date: "2026-12-01", type: "Mogok", description: "Kendaraan mogok akibat aki lemah.", status: "Dilaporkan", cost: 650000, insuranceClaim: false },
  ],
  expenses: [
    { id: "demo-e1", vehicleId: "demo-v1", date: "2026-12-01", category: "BBM/Operasional", km: 80750, amount: 650000, notes: "Pengisian BBM mingguan." },
    { id: "demo-e2", vehicleId: "demo-v1", date: "2026-11-15", category: "Maintenance/Perbaikan", km: 80500, amount: 3200000, notes: "Rotasi ban dan spooring." },
    { id: "demo-e3", vehicleId: "demo-v2", date: "2026-11-28", category: "BBM/Operasional", km: 45200, amount: 540000, notes: "BBM kunjungan lapangan." },
    { id: "demo-e4", vehicleId: "demo-v3", date: "2026-10-15", category: "Servis Rutin", km: 16500, amount: 450000, notes: "Servis berkala." },
    { id: "demo-e5", vehicleId: "demo-v4", date: "2026-10-05", category: "Kecelakaan/Kerusakan", km: 23200, amount: 2100000, notes: "Perbaikan bodi samping." },
    { id: "demo-e6", vehicleId: "demo-v5", date: "2026-12-03", category: "BBM/Operasional", km: 92000, amount: 1200000, notes: "BBM perjalanan dinas." },
    { id: "demo-e7", vehicleId: "demo-v5", date: "2026-11-24", category: "Servis Rutin", km: 91500, amount: 2800000, notes: "Servis berkala." },
    { id: "demo-e8", vehicleId: "demo-v6", date: "2026-12-01", category: "Maintenance/Perbaikan", km: 67600, amount: 650000, notes: "Penggantian aki." },
    { id: "demo-e9", vehicleId: "demo-v7", date: "2026-12-02", category: "BBM/Operasional", km: 3180, amount: 75000, notes: "Pengisian bensin." },
    { id: "demo-e10", vehicleId: "demo-v8", date: "2026-09-22", category: "Pajak/STNK", km: 104800, amount: 1450000, notes: "Pembayaran pajak tahunan." },
  ],
  audit: [
    { id: "demo-a1", at: "2026-12-08T08:15:00.000Z", actor: "Administrator", action: "Inisialisasi data", detail: "Memuat data contoh untuk demonstrasi aplikasi." },
  ],
};
