import { EXPENSE_CATEGORIES, type Contract, type Expense, type Incident, type ServiceRecord, type Vehicle } from "./types";
import { buildCostReport, emptyTotals, type CostFilter, type CostReport, type VehicleCost } from "./cost-report";
import type { Cell, Sheet } from "./xlsx";

export interface ExtraColumn {
  header: string;
  width?: number;
  value: (r: VehicleCost) => Cell;
  total?: Cell;
}

const rp = (v: number, bold = false): Cell => ({ v, fmt: "rp", bold });
const int = (v: number, bold = false): Cell => ({ v, fmt: "int", bold });
const b = (v: string): Cell => ({ v, bold: true });

/**
 * Lembar Excel untuk laporan biaya: Ringkasan per kategori, Per kendaraan (12 kategori sebagai kolom),
 * dan Transaksi. Semua angka bertipe numerik. `rows` boleh diganti (mis. laporan bulanan yang
 * ikut menampilkan kendaraan tanpa biaya).
 */
export function costSheets(
  report: CostReport,
  opts: { title: string; filterText: string; today: string; rows?: VehicleCost[]; extra?: ExtraColumn[] },
): Sheet[] {
  const rows = opts.rows ?? report.rows;
  const extra = opts.extra ?? [];
  const byId = new Map(rows.map((r) => [r.v.id, r.v]));

  const summary: Sheet = {
    name: "Ringkasan",
    headerRow: 4,
    widths: [26, 18, 20, 14],
    rows: [
      [b(opts.title)],
      [opts.filterText],
      [`Dibuat: ${opts.today}`],
      [],
      ["Kategori", "Jumlah transaksi", "Total (Rp)", "% dari total"],
      ...report.summary.map((s) => [s.category, int(s.count), rp(s.total), { v: s.pct, fmt: "pct" } as Cell]),
      [b("Total"), int(report.totalCount, true), rp(report.grandTotal, true), { v: report.grandTotal > 0 ? 1 : 0, fmt: "pct", bold: true }],
    ],
  };

  const catTotal = (c: (typeof EXPENSE_CATEGORIES)[number]) => rows.reduce((s, r) => s + r.byCat[c].total, 0);
  const perVehicle: Sheet = {
    name: "Per kendaraan",
    headerRow: 0,
    widths: [14, 30, 14, 14, ...extra.map((e) => e.width ?? 16), ...EXPENSE_CATEGORIES.map(() => 18), 18, 12, 14],
    rows: [
      [
        "Nomor polisi", "Kendaraan", "Lokasi", "Proyek", ...extra.map((e) => e.header),
        ...EXPENSE_CATEGORIES.map((c) => `${c} (Rp)`), "Total (Rp)", "Jumlah transaksi", "Biaya per km (Rp)",
      ],
      ...rows.map((r): Cell[] => [
        r.v.plate, r.v.model, r.v.city, r.v.project, ...extra.map((e) => e.value(r)),
        ...EXPENSE_CATEGORIES.map((c) => rp(r.byCat[c].total)), rp(r.total), int(r.count),
        r.perKm === null ? null : rp(Math.round(r.perKm)),
      ]),
      [
        b("Total"), "", "", "", ...extra.map((e) => e.total ?? ""),
        ...EXPENSE_CATEGORIES.map((c) => rp(catTotal(c), true)),
        rp(rows.reduce((s, r) => s + r.total, 0), true), int(rows.reduce((s, r) => s + r.count, 0), true), null,
      ],
    ],
  };

  const txn: Sheet = {
    name: "Transaksi",
    headerRow: 0,
    widths: [12, 14, 30, 14, 24, 10, 14, 18, 50],
    rows: [
      ["Tanggal", "Nomor polisi", "Kendaraan", "Lokasi", "Kategori", "Sumber", "Odometer (km)", "Jumlah (Rp)", "Catatan"],
      ...report.txns.map((t): Cell[] => {
        const v = byId.get(t.vehicleId);
        return [
          { v: t.date, fmt: "date" }, v?.plate ?? "-", v?.model ?? "-", v?.city ?? "-", t.category, t.source,
          t.km > 0 ? int(t.km) : null, rp(t.amount), t.notes,
        ];
      }),
      [b("Total"), "", "", "", "", "", null, rp(report.txns.reduce((s, t) => s + t.amount, 0), true), ""],
    ],
  };

  return [summary, perVehicle, txn];
}

export interface VehicleReportExportOpts {
  vehicle: Vehicle;
  report: CostReport;
  services: ServiceRecord[];
  incidents: Incident[];
  contracts: Contract[];
  filterText: string;
  today: string;
}

/**
 * Lembar Excel laporan lengkap untuk satu kendaraan:
 * Ringkasan (identitas + 12 kategori), Transaksi (Biaya & Servis), Riwayat Servis, dan Insiden.
 * Semua angka bertipe numerik.
 */
export function vehicleReportSheets(opts: VehicleReportExportOpts): Sheet[] {
  const { vehicle: v, report, services, incidents, contracts, filterText, today } = opts;
  const row = report.rows[0];
  const activeOrLatestContract = [...contracts].sort((a, b) => b.end.localeCompare(a.end))[0];

  const summary: Sheet = {
    name: "Ringkasan",
    headerRow: 9,
    widths: [28, 22, 22, 16],
    rows: [
      [b(`Laporan Kendaraan: ${v.plate} - ${v.model}`)],
      [filterText],
      [`Dibuat: ${today}`],
      [],
      ["Nomor polisi", v.plate, "Lokasi", `${v.city} (${v.project})`],
      ["Model / Tahun", `${v.model} (${v.year})`, "Unit PLN", activeOrLatestContract?.client ?? v.pic],
      ["Status", v.status, "Odometer (km)", int(v.odometer)],
      ["Tarif sewa/bln (Rp)", activeOrLatestContract ? rp(activeOrLatestContract.monthlyRate) : null, "Biaya per km (Rp)", row?.perKm !== null && row?.perKm !== undefined ? rp(Math.round(row.perKm)) : null],
      [],
      ["Kategori", "Jumlah transaksi", "Total (Rp)", "% dari total"],
      ...report.summary.map((s) => [s.category, int(s.count), rp(s.total), { v: s.pct, fmt: "pct" } as Cell]),
      [b("Total"), int(report.totalCount, true), rp(report.grandTotal, true), { v: report.grandTotal > 0 ? 1 : 0, fmt: "pct", bold: true }],
    ],
  };

  const txn: Sheet = {
    name: "Transaksi biaya",
    headerRow: 0,
    widths: [12, 24, 10, 14, 18, 50],
    rows: [
      ["Tanggal", "Kategori", "Sumber", "Odometer (km)", "Jumlah (Rp)", "Catatan"],
      ...report.txns.map((t): Cell[] => [
        { v: t.date, fmt: "date" }, t.category, t.source,
        t.km > 0 ? int(t.km) : null, rp(t.amount), t.notes,
      ]),
      [b("Total"), "", "", null, rp(report.grandTotal, true), ""],
    ],
  };

  const svcSheet: Sheet = {
    name: "Riwayat servis",
    headerRow: 0,
    widths: [12, 22, 14, 24, 14, 18, 45],
    rows: [
      ["Tanggal", "Jenis servis", "Odometer (km)", "Bengkel", "Tipe bengkel", "Biaya (Rp)", "Catatan"],
      ...services.map((s): Cell[] => [
        { v: s.date, fmt: "date" }, s.kind ?? "Servis Rutin",
        s.km > 0 ? int(s.km) : null, s.workshop, s.workshopType ?? "", rp(s.cost), s.notes,
      ]),
      [b("Total"), "", null, "", "", rp(services.reduce((acc, s) => acc + s.cost, 0), true), ""],
    ],
  };

  const incSheet: Sheet = {
    name: "Insiden & kontrak",
    headerRow: 0,
    widths: [14, 18, 14, 20, 14, 14, 42],
    rows: [
      ["Tanggal", "Jenis insiden", "Status", "Estimasi biaya (Rp)", "Klaim asuransi", "Selesai", "Uraian"],
      ...incidents.map((i): Cell[] => [
        { v: i.date, fmt: "date" }, i.type, i.status, rp(i.cost),
        i.insuranceClaim ? "Ya" : "Tidak", i.resolvedDate ? { v: i.resolvedDate, fmt: "date" } : "", i.description,
      ]),
      [b("Total insiden"), "", "", rp(incidents.reduce((acc, i) => acc + i.cost, 0), true), "", "", ""],
      [],
      [b("Kontrak"), b("No. kontrak"), b("Unit PLN"), b("Mulai"), b("Berakhir"), b("Tarif/bln (Rp)"), b("Batas km/bln")],
      ...contracts.map((c): Cell[] => [
        v.plate, c.contractNo, c.client,
        { v: c.start, fmt: "date" }, { v: c.end, fmt: "date" }, rp(c.monthlyRate), c.kmLimit > 0 ? int(c.kmLimit) : null,
      ]),
    ],
  };

  return [summary, txn, svcSheet, incSheet];
}

/**
 * Ekspor satu workbook berisi rekap semua kendaraan + satu sheet laporan untuk masing-masing kendaraan.
 */
export function allVehiclesReportSheets(
  vehicles: Vehicle[],
  services: ServiceRecord[],
  expenses: Expense[],
  contracts: Contract[],
  opts: { filter?: CostFilter; filterText: string; today: string },
): Sheet[] {
  const f = opts.filter ?? {};
  const scopedVehicles = vehicles
    .filter((v) => (!f.project || v.project === f.project) && (!f.city || v.city === f.city) && (!f.vehicleIds || f.vehicleIds.has(v.id)))
    .sort((a, b) => a.plate.localeCompare(b.plate));

  const overall = buildCostReport(scopedVehicles, services, expenses, f);
  const byVehicle = new Map(overall.rows.map((r) => [r.v.id, r]));
  const allRows: VehicleCost[] = scopedVehicles.map(
    (v) => byVehicle.get(v.id) ?? { v, byCat: emptyTotals(), count: 0, total: 0, perKm: null },
  );

  const [summarySheet, perVehicleSheet] = costSheets(overall, {
    title: "Laporan Masing-Masing Kendaraan",
    filterText: opts.filterText,
    today: opts.today,
    rows: allRows,
  });

  const perUnitSheets: Sheet[] = scopedVehicles.map((v) => {
    const r = buildCostReport([v], services, expenses, { from: f.from, to: f.to });
    const latestContract = contracts.filter((c) => c.vehicleId === v.id).sort((a, b) => b.end.localeCompare(a.end))[0];
    const row = r.rows[0];
    return {
      name: v.plate,
      headerRow: 7,
      widths: [26, 18, 20, 14, 18, 42],
      rows: [
        [b(`${v.plate} - ${v.model}`)],
        [`${v.city} (${v.project}) · Unit PLN: ${latestContract?.client ?? v.pic} · ${opts.filterText}`],
        [`Odometer (km):`, int(v.odometer), "Tarif sewa/bln (Rp):", latestContract ? rp(latestContract.monthlyRate) : null, "Biaya/km (Rp):", row?.perKm !== null && row?.perKm !== undefined ? rp(Math.round(row.perKm)) : null],
        [`Dibuat: ${opts.today}`],
        [],
        [b("Ringkasan 12 kategori")],
        [],
        ["Kategori", "Jumlah transaksi", "Total (Rp)", "% dari total"],
        ...r.summary.map((s) => [s.category, int(s.count), rp(s.total), { v: s.pct, fmt: "pct" } as Cell]),
        [b("Total"), int(r.totalCount, true), rp(r.grandTotal, true), { v: r.grandTotal > 0 ? 1 : 0, fmt: "pct", bold: true }],
        [],
        [b("Rincian transaksi")],
        [b("Tanggal"), b("Kategori"), b("Sumber"), b("Odometer (km)"), b("Jumlah (Rp)"), b("Catatan")],
        ...r.txns.map((t): Cell[] => [
          { v: t.date, fmt: "date" }, t.category, t.source,
          t.km > 0 ? int(t.km) : null, rp(t.amount), t.notes,
        ]),
        [b("Total transaksi"), "", "", null, rp(r.grandTotal, true), ""],
      ],
    };
  });

  return [summarySheet, perVehicleSheet, ...perUnitSheets];
}
