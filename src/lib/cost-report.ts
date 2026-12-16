import {
  EXPENSE_CATEGORIES, normalizeExpenseCategory, serviceExpenseCategory,
  type Expense, type ExpenseCategory, type ServiceRecord, type Vehicle,
} from "./types";

/** Satu transaksi biaya: catatan biaya, atau biaya yang diisi di menu Servis. */
export interface CostTxn {
  id: string;
  source: "Biaya" | "Servis";
  vehicleId: string;
  date: string;
  category: ExpenseCategory;
  amount: number;
  km: number;
  notes: string;
  evidenceIds?: string[];
}

export interface CostFilter {
  project?: string;
  city?: string;
  /** bulan awal dan akhir, format yyyy-mm (keduanya inklusif) */
  from?: string;
  to?: string;
  query?: string;
  /** batasi ke kendaraan tertentu (mis. hasil filter unit PLN) */
  vehicleIds?: ReadonlySet<string>;
}

export type CategoryTotals = Record<ExpenseCategory, { count: number; total: number }>;

export interface VehicleCost {
  v: Vehicle;
  byCat: CategoryTotals;
  count: number;
  total: number;
  /** null bila periode atau pencarian dibatasi, atau data km tidak cukup */
  perKm: number | null;
}

export interface CategorySummary {
  category: ExpenseCategory;
  count: number;
  total: number;
  /** pecahan 0..1 dari total keseluruhan */
  pct: number;
}

export interface CostReport {
  txns: CostTxn[];
  rows: VehicleCost[];
  summary: CategorySummary[];
  totalCount: number;
  grandTotal: number;
  /** kendaraan pada filter proyek/lokasi yang tidak punya transaksi (0 bila ada filter periode/pencarian) */
  noCost: number;
}

export const emptyTotals = (): CategoryTotals =>
  Object.fromEntries(EXPENSE_CATEGORIES.map((c) => [c, { count: 0, total: 0 }])) as CategoryTotals;

/**
 * Ringkasan per kategori, tabel per kendaraan, dan daftar transaksi dihitung dari SATU daftar transaksi
 * yang sudah terfilter, sehingga total ketiganya selalu sama.
 */
export function buildCostReport(
  vehicles: Vehicle[], services: ServiceRecord[], expenses: Expense[], f: CostFilter = {},
): CostReport {
  const scope = vehicles.filter(
    (v) => (!f.project || v.project === f.project) && (!f.city || v.city === f.city) && (!f.vehicleIds || f.vehicleIds.has(v.id)),
  );
  const byId = new Map(scope.map((v) => [v.id, v]));
  const q = (f.query ?? "").trim().toLowerCase();

  const all: CostTxn[] = [
    ...expenses.map<CostTxn>((e) => ({
      id: e.id, source: "Biaya", vehicleId: e.vehicleId, date: e.date, category: normalizeExpenseCategory(e.category),
      amount: e.amount, km: e.km, notes: e.notes, evidenceIds: e.evidenceIds,
    })),
    ...services.filter((s) => s.cost > 0).map<CostTxn>((s) => {
      const mergedEvidence = [...new Set([
        ...(s.odometerEvidenceIds ?? []),
        ...(s.plateEvidenceIds ?? []),
        ...(s.beforeEvidenceIds ?? []),
        ...(s.afterEvidenceIds ?? []),
        ...(s.evidenceIds ?? []),
      ])];
      return {
        id: s.id, source: "Servis", vehicleId: s.vehicleId, date: s.date, category: serviceExpenseCategory(s.kind),
        amount: s.cost, km: s.km, notes: s.notes, evidenceIds: mergedEvidence,
      };
    }),
  ];

  const txns = all
    .filter((t) => {
      const v = byId.get(t.vehicleId);
      if (!v) return false;
      const m = t.date.slice(0, 7);
      if (f.from && m < f.from) return false;
      if (f.to && m > f.to) return false;
      if (q && ![v.plate, v.model, t.category, t.notes].some((x) => x.toLowerCase().includes(q))) return false;
      return true;
    })
    .sort((a, b) => b.date.localeCompare(a.date));

  const periodLimited = !!(f.from || f.to);
  const perVehicle = new Map<string, VehicleCost>();
  for (const t of txns) {
    let r = perVehicle.get(t.vehicleId);
    if (!r) {
      r = { v: byId.get(t.vehicleId)!, byCat: emptyTotals(), count: 0, total: 0, perKm: null };
      perVehicle.set(t.vehicleId, r);
    }
    r.byCat[t.category].count += 1;
    r.byCat[t.category].total += t.amount;
    r.count += 1;
    r.total += t.amount;
  }

  if (!periodLimited && !q) {
    for (const r of perVehicle.values()) {
      const kms = all.filter((t) => t.vehicleId === r.v.id && t.km > 0).map((t) => t.km);
      const range = kms.length ? r.v.odometer - Math.min(...kms) : 0;
      r.perKm = range > 0 ? r.total / range : null;
    }
  }

  const rows = [...perVehicle.values()].sort((a, b) => b.total - a.total);
  const grandTotal = txns.reduce((s, t) => s + t.amount, 0);
  const summary: CategorySummary[] = EXPENSE_CATEGORIES.map((category) => {
    const sel = txns.filter((t) => t.category === category);
    const total = sel.reduce((s, t) => s + t.amount, 0);
    return { category, count: sel.length, total, pct: grandTotal > 0 ? total / grandTotal : 0 };
  });

  return {
    txns, rows, summary, totalCount: txns.length, grandTotal,
    noCost: periodLimited || q ? 0 : scope.length - rows.length,
  };
}

export function describeFilter(f: CostFilter, extra: string[] = []) {
  const parts = [
    f.project ? `Proyek: ${f.project}` : "",
    f.city ? `Lokasi: ${f.city}` : "",
    f.from || f.to ? `Periode: ${f.from ?? "awal"} s.d. ${f.to ?? "sekarang"}` : "",
    f.query ? `Pencarian: "${f.query}"` : "",
    ...extra,
  ].filter(Boolean);
  return parts.length ? parts.join(" · ") : "Tanpa filter (semua data)";
}
