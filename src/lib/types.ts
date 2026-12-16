// Lokasi operasional: 8 kota Project P2B (Papua) dan 9 lokasi Project MMU (Maluku)
export const P2B_CITIES = ["Jayapura", "Merauke", "Sorong", "Timika", "Manokwari", "Biak", "Nabire", "Wamena"] as const;
export const MMU_CITIES = ["Ambon", "Masohi", "Ternate", "Sofifi", "Tobelo", "Tual", "Saumlaki", "Dobo", "Moa"] as const;
export const CITIES = [...P2B_CITIES, ...MMU_CITIES] as const;
export type City = (typeof CITIES)[number];

export const PROJECTS = ["Project P2B", "Project MMU"] as const;
export type Project = (typeof PROJECTS)[number];
export const projectOf = (city: string): Project =>
  (MMU_CITIES as readonly string[]).includes(city) ? "Project MMU" : "Project P2B";

export const CATEGORIES = ["Mobil", "Motor"] as const;
export type Category = (typeof CATEGORIES)[number];

export const STATUSES = ["Aktif", "Servis", "Nonaktif", "Hilang"] as const;
export type VehicleStatus = (typeof STATUSES)[number];

export interface Vehicle {
  id: string;
  plate: string;
  model: string;
  year: number;
  city: City;
  project: Project;
  category: Category;
  status: VehicleStatus;
  odometer: number;
  pic: string;               // unit PLN pengguna (Ket ULP)
  vin?: string;              // no rangka
  engineNo?: string;         // no mesin
  color?: string;
  lastServiceDate: string;   // "" = belum ada data servis
  lastServiceKm: number;
  intervalKm: number;        // "Jadwal servis": km sejak servis terakhir
  limitKm: number;           // "Segera servis": km sejak servis terakhir
  intervalMonths: number;    // jadwal servis berdasarkan bulan, 0 = tidak dipakai
  limitMonths: number;       // batas segera berdasarkan bulan, 0 = tidak dipakai
  taxDate: string;
  taxCost?: number;
  installment?: number;      // angsuran per bulan
  installmentEnd?: string;   // yyyy-mm
  evidenceIds?: string[];
}

export interface OdometerLog {
  id: string;
  vehicleId: string;
  date: string;
  km: number;
  notes?: string;
  evidenceIds?: string[];
}

export const WORKSHOP_TYPES = ["Rekanan", "Non-rekanan"] as const;
export type WorkshopType = (typeof WORKSHOP_TYPES)[number];

export interface ServiceRecord {
  id: string;
  vehicleId: string;
  date: string;
  km: number;
  kind?: string;
  workshop: string;
  workshopType?: WorkshopType;
  cost: number;
  notes: string;
  odometerEvidenceIds?: string[];
  plateEvidenceIds?: string[];
  beforeEvidenceIds?: string[];
  afterEvidenceIds?: string[];
  evidenceIds?: string[];
}

export interface Contract {
  id: string;
  vehicleId: string;
  contractNo: string;
  client: string;
  start: string;
  end: string;
  monthlyRate: number;
  kmLimit: number;           // 0 = tidak dibatasi / belum dicatat
}

export const DOC_TYPES = ["STNK Tahunan", "STNK 5 Tahunan", "KIR", "Asuransi", "SIM Driver", "Lainnya"] as const;
export type DocType = (typeof DOC_TYPES)[number];

export interface VehicleDocument {
  id: string;
  vehicleId: string;
  type: DocType;
  number: string;
  holder: string;
  expiry: string;
  link: string;
  evidenceIds?: string[];
}

export const INCIDENT_TYPES = ["Kecelakaan", "Mogok", "Kerusakan", "Kehilangan"] as const;
export type IncidentType = (typeof INCIDENT_TYPES)[number];
export const INCIDENT_STATUSES = ["Dilaporkan", "Diproses", "Selesai"] as const;
export type IncidentStatus = (typeof INCIDENT_STATUSES)[number];

export interface Incident {
  id: string;
  vehicleId: string;
  date: string;
  type: IncidentType;
  description: string;
  status: IncidentStatus;
  cost: number;
  insuranceClaim: boolean;
  resolvedDate?: string;
  evidenceIds?: string[];
}

// Kategori biaya: satu-satunya sumber untuk form, laporan, ringkasan, dan ekspor
export const EXPENSE_CATEGORIES = [
  "Servis Rutin", "Maintenance/Perbaikan", "Spare Part", "Kecelakaan/Kerusakan", "Pajak/STNK", "Kir",
  "Perizinan", "Administrasi", "Asuransi", "Mobil Pengganti", "BBM/Operasional", "Lain-lain",
] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];
export const DEFAULT_EXPENSE_CATEGORY: ExpenseCategory = "BBM/Operasional";

const catKey = (s: string) => s.toLowerCase().replace(/\s*\/\s*/g, "/").replace(/\s+/g, " ").trim();
const CAT_BY_KEY = new Map<string, ExpenseCategory>(EXPENSE_CATEGORIES.map((c) => [catKey(c), c]));
const CAT_ALIAS: Record<string, ExpenseCategory> = {
  "service rutin": "Servis Rutin", sparepart: "Spare Part", ban: "Spare Part", bbm: "BBM/Operasional",
};

/** Samakan label lama (mis. "BBM / Operasional") ke label baku. Label tak dikenal masuk "Lain-lain". */
export function normalizeExpenseCategory(raw: string | null | undefined): ExpenseCategory {
  const k = catKey(raw ?? "");
  return CAT_BY_KEY.get(k) ?? CAT_ALIAS[k] ?? "Lain-lain";
}

/** Kategori untuk biaya yang dicatat lewat menu Servis, berdasarkan jenis servisnya. */
export function serviceExpenseCategory(kind: string | undefined): ExpenseCategory {
  const k = (kind ?? "").toLowerCase();
  if (!k || /rutin|ruitn/.test(k)) return "Servis Rutin";
  if (/part/.test(k)) return "Spare Part";
  return "Maintenance/Perbaikan";
}

export interface Expense {
  id: string;
  vehicleId: string;
  date: string;
  category: ExpenseCategory;
  km: number;
  amount: number;
  notes: string;
  evidenceIds?: string[];
}

export interface AuditEntry {
  id: string;
  at: string;
  actor: string;
  action: string;
  detail: string;
}

