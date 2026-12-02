import type { Contract, Vehicle, VehicleDocument } from "./types";
import { CONTRACT_SOON_DAYS, DOC_SOON_DAYS, daysUntil, expiryLevel, expiryText, levelRank, serviceReminder, taxReminder, type Level } from "./reminder";
import { serviceLabel, taxLabel } from "@/components/status-badges";
import { toISODate } from "./utils";

export type AlertKind = "Servis" | "Pajak" | "Dokumen" | "Kontrak";

export interface Alert {
  id: string;
  vehicleId: string;
  plate: string;
  city: string;
  kind: AlertKind;
  level: Exclude<Level, "ok">;
  label: string;
}

/** Kontrak yang sedang berjalan hari ini untuk sebuah kendaraan. */
export function activeContract(vehicleId: string, contracts: Contract[], today = toISODate(new Date())) {
  return contracts.find((c) => c.vehicleId === vehicleId && c.start <= today && c.end >= today);
}

/** Hanya dokumen dengan masa berlaku terbaru per kendaraan dan jenis yang dianggap berlaku. */
export function latestDocuments(documents: VehicleDocument[]) {
  const m = new Map<string, VehicleDocument>();
  for (const d of documents) {
    const k = d.vehicleId + "|" + d.type;
    const cur = m.get(k);
    if (!cur || d.expiry > cur.expiry) m.set(k, d);
  }
  return m;
}

/** Kontrak terakhir (tanggal berakhir paling akhir) per kendaraan. */
export function latestContracts(contracts: Contract[]) {
  const m = new Map<string, Contract>();
  for (const c of contracts) {
    const cur = m.get(c.vehicleId);
    if (!cur || c.end > cur.end) m.set(c.vehicleId, c);
  }
  return m;
}

export function buildAlerts(vehicles: Vehicle[], documents: VehicleDocument[], contracts: Contract[]): Alert[] {
  const out: Alert[] = [];
  const byId = new Map(vehicles.map((v) => [v.id, v]));
  const base = (v: Vehicle) => ({ vehicleId: v.id, plate: v.plate, city: v.city });

  const live = (v: Vehicle) => v.status !== "Nonaktif" && v.status !== "Hilang";
  for (const v of vehicles) {
    if (!live(v)) continue;
    const s = serviceReminder(v);
    if (!s.noData && s.level !== "ok") out.push({ ...base(v), id: v.id + "-svc", kind: "Servis", level: s.level, label: serviceLabel(s) });
    const t = taxReminder(v);
    if (t.level !== "ok") out.push({ ...base(v), id: v.id + "-tax", kind: "Pajak", level: t.level, label: taxLabel(t) });
  }

  for (const c of latestContracts(contracts).values()) {
    const v = byId.get(c.vehicleId);
    if (!v || v.status !== "Aktif") continue;
    const days = daysUntil(c.end);
    const lv = expiryLevel(days, CONTRACT_SOON_DAYS);
    if (lv !== "ok")
      out.push({
        ...base(v), id: c.id + "-ktr", kind: "Kontrak", level: lv,
        label: days < 0 ? `Berakhir ${Math.abs(days)} hari lalu` : `Berakhir ${days} hari lagi`,
      });
  }

  for (const d of latestDocuments(documents).values()) {
    const v = byId.get(d.vehicleId);
    if (!v || !live(v)) continue;
    const days = daysUntil(d.expiry);
    const lv = expiryLevel(days, DOC_SOON_DAYS);
    if (lv !== "ok") out.push({ ...base(v), id: d.id + "-doc", kind: "Dokumen", level: lv, label: `${d.type}: ${expiryText(days)}` });
  }

  return out.sort((a, b) => levelRank[a.level] - levelRank[b.level]);
}
