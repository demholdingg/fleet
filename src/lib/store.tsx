"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import type {
  AuditEntry, Contract, Expense, Incident, IncidentStatus, QualityReport, ServiceRecord, Vehicle, VehicleDocument,
} from "./types";
import { toISODate } from "./utils";

const KEY = "fleet-monitor-v3"; // v3: data perusahaan (proyek P2B/MMU, aturan servis per kategori)
const ACTOR_KEY = "fleet-monitor-actor";

interface Data {
  vehicles: Vehicle[];
  services: ServiceRecord[];
  contracts: Contract[];
  documents: VehicleDocument[];
  incidents: Incident[];
  expenses: Expense[];
  audit: AuditEntry[];
  quality: QualityReport | null;
}

/** Muat data perusahaan hasil konversi Excel (public/data/armada.json). */
async function fetchCompany(): Promise<Partial<Data>> {
  const res = await fetch("/data/armada.json", { cache: "no-store" });
  if (!res.ok) throw new Error("armada.json tidak ditemukan");
  const j = await res.json();
  const vid = (plate: string) => "v" + plate.replace(/\s/g, "");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const link = (arr: any[], prefix: string) =>
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    arr.map(({ plate, ...rest }, i) => ({ ...rest, id: `${prefix}${i}`, vehicleId: vid(plate) }));
  return {
    vehicles: j.vehicles, services: link(j.services, "s"), contracts: link(j.contracts, "c"),
    documents: link(j.documents, "d"), expenses: link(j.expenses, "e"),
    incidents: link(j.incidents, "i").map((i) => ({ ...i, status: "Dilaporkan" })),
    audit: [], quality: j.quality,
  } as Partial<Data>;
}

interface Store extends Data {
  ready: boolean;
  actor: string;
  setActor: (name: string) => void;
  addVehicle: (v: Omit<Vehicle, "id">) => void;
  updateVehicle: (id: string, v: Omit<Vehicle, "id">) => void;
  deleteVehicle: (id: string) => void;
  updateOdometer: (id: string, km: number) => void;
  addService: (s: Omit<ServiceRecord, "id">) => void;
  updateService: (id: string, s: Omit<ServiceRecord, "id">) => void;
  deleteService: (id: string) => void;
  addContract: (c: Omit<Contract, "id">) => void;
  updateContract: (id: string, c: Omit<Contract, "id">) => void;
  deleteContract: (id: string) => void;
  addDocument: (d: Omit<VehicleDocument, "id">) => void;
  updateDocument: (id: string, d: Omit<VehicleDocument, "id">) => void;
  deleteDocument: (id: string) => void;
  addIncident: (i: Omit<Incident, "id" | "status" | "resolvedDate">) => void;
  updateIncidentStatus: (id: string, status: IncidentStatus) => void;
  deleteIncident: (id: string) => void;
  addExpense: (e: Omit<Expense, "id">) => void;
  updateExpense: (id: string, e: Omit<Expense, "id">) => void;
  deleteExpense: (id: string) => void;
  clearAll: () => void;
  importCompany: () => Promise<void>;
}

const Ctx = createContext<Store | null>(null);
const uid = () => Math.random().toString(36).slice(2, 10);

function syncVehicleLatestService(v: Vehicle, list: ServiceRecord[]): Vehicle {
  const own = list.filter((s) => s.vehicleId === v.id && s.date).sort((a, b) => a.date.localeCompare(b.date) || a.km - b.km);
  const latest = own.at(-1);
  if (!latest) return { ...v, lastServiceDate: "", lastServiceKm: 0 };
  return {
    ...v,
    lastServiceDate: latest.date,
    lastServiceKm: latest.km,
    odometer: Math.max(v.odometer, latest.km),
  };
}

export function FleetProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [actor, setActorState] = useState("");
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [services, setServices] = useState<ServiceRecord[]>([]);
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [documents, setDocuments] = useState<VehicleDocument[]>([]);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [audit, setAudit] = useState<AuditEntry[]>([]);
  const [quality, setQuality] = useState<QualityReport | null>(null);

  const apply = useCallback((p: Partial<Data>) => {
    setVehicles(p.vehicles ?? []);
    setServices(p.services ?? []);
    setContracts(p.contracts ?? []);
    setDocuments(p.documents ?? []);
    setIncidents(p.incidents ?? []);
    setExpenses(p.expenses ?? []);
    setAudit(p.audit ?? []);
    setQuality(p.quality ?? null);
  }, []);

  const clearAll = useCallback(() => {
    apply({});
  }, [apply]);

  useEffect(() => {
    (async () => {
      try {
        setActorState(localStorage.getItem(ACTOR_KEY) ?? "");
        const raw = localStorage.getItem(KEY);
        if (raw) apply(JSON.parse(raw));
        else {
          try { apply(await fetchCompany()); } catch { apply({}); }
        }
      } catch {
        apply({});
      }
      setReady(true);
    })();
  }, [apply]);

  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(KEY, JSON.stringify({ vehicles, services, contracts, documents, incidents, expenses, audit, quality }));
    } catch {}
  }, [vehicles, services, contracts, documents, incidents, expenses, audit, quality, ready]);

  const setActor = (name: string) => {
    setActorState(name);
    try { localStorage.setItem(ACTOR_KEY, name); } catch {}
  };

  const plateOf = (id: string) => vehicles.find((v) => v.id === id)?.plate ?? "-";
  const log = (action: string, detail: string) =>
    setAudit((p) =>
      [{ id: uid(), at: new Date().toISOString(), actor: actor.trim() || "Tanpa nama", action, detail }, ...p].slice(0, 300),
    );

  const importCompany = async () => {
    apply(await fetchCompany());
  };

  const addVehicle: Store["addVehicle"] = (v) => {
    setVehicles((p) => [{ ...v, id: uid() }, ...p]);
    log("Tambah kendaraan", `${v.plate} · ${v.model} (${v.city})`);
  };

  const updateVehicle: Store["updateVehicle"] = (id, v) => {
    setVehicles((p) => p.map((cur) => (cur.id === id ? { ...cur, ...v, id } : cur)));
    log("Ubah kendaraan", `${v.plate} · ${v.model} (${v.city})`);
  };

  const deleteVehicle: Store["deleteVehicle"] = (id) => {
    const plate = plateOf(id);
    setVehicles((p) => p.filter((v) => v.id !== id));
    setServices((p) => p.filter((s) => s.vehicleId !== id));
    setContracts((p) => p.filter((c) => c.vehicleId !== id));
    setDocuments((p) => p.filter((d) => d.vehicleId !== id));
    setIncidents((p) => p.filter((i) => i.vehicleId !== id));
    setExpenses((p) => p.filter((e) => e.vehicleId !== id));
    log("Hapus kendaraan", plate);
  };

  const updateOdometer: Store["updateOdometer"] = (id, km) => {
    log("Update odometer", `${plateOf(id)}: ${vehicles.find((v) => v.id === id)?.odometer ?? 0} → ${km} km`);
    setVehicles((p) => p.map((v) => (v.id === id ? { ...v, odometer: km } : v)));
  };

  const addService: Store["addService"] = (s) => {
    setServices((p) => [{ ...s, id: uid() }, ...p]);
    setVehicles((p) =>
      p.map((v) =>
        v.id === s.vehicleId
          ? { ...v, lastServiceDate: s.date, lastServiceKm: s.km, odometer: Math.max(v.odometer, s.km), status: "Aktif" }
          : v,
      ),
    );
    log("Catat servis", `${plateOf(s.vehicleId)} di ${s.workshop}, ${s.km} km`);
  };

  const updateService: Store["updateService"] = (id, s) => {
    const next = services.map((cur) => (cur.id === id ? { ...s, id } : cur));
    setServices(next);
    setVehicles((p) => p.map((v) => (v.id === s.vehicleId ? syncVehicleLatestService(v, next) : v)));
    log("Ubah servis", `${plateOf(s.vehicleId)} · ${s.date}, ${s.km} km`);
  };

  const deleteService: Store["deleteService"] = (id) => {
    const target = services.find((s) => s.id === id);
    if (!target) return;
    const next = services.filter((s) => s.id !== id);
    setServices(next);
    setVehicles((p) => p.map((v) => (v.id === target.vehicleId ? syncVehicleLatestService(v, next) : v)));
    log("Hapus servis", `${plateOf(target.vehicleId)} · ${target.date}`);
  };

  const addContract: Store["addContract"] = (c) => {
    setContracts((p) => [{ ...c, id: uid() }, ...p]);
    log("Tambah kontrak", `${plateOf(c.vehicleId)} · ${c.contractNo} · ${c.client}`);
  };

  const updateContract: Store["updateContract"] = (id, c) => {
    setContracts((p) => p.map((cur) => (cur.id === id ? { ...c, id } : cur)));
    log("Ubah kontrak", `${plateOf(c.vehicleId)} · ${c.contractNo}`);
  };

  const deleteContract: Store["deleteContract"] = (id) => {
    const target = contracts.find((c) => c.id === id);
    setContracts((p) => p.filter((c) => c.id !== id));
    if (target) log("Hapus kontrak", `${plateOf(target.vehicleId)} · ${target.contractNo}`);
  };

  const addDocument: Store["addDocument"] = (d) => {
    setDocuments((p) => [{ ...d, id: uid() }, ...p]);
    log("Tambah dokumen", `${plateOf(d.vehicleId)} · ${d.type} berlaku s.d. ${d.expiry}`);
  };

  const updateDocument: Store["updateDocument"] = (id, d) => {
    setDocuments((p) => p.map((cur) => (cur.id === id ? { ...d, id } : cur)));
    log("Ubah dokumen", `${plateOf(d.vehicleId)} · ${d.type} berlaku s.d. ${d.expiry}`);
  };

  const deleteDocument: Store["deleteDocument"] = (id) => {
    const target = documents.find((d) => d.id === id);
    setDocuments((p) => p.filter((d) => d.id !== id));
    if (target) log("Hapus dokumen", `${plateOf(target.vehicleId)} · ${target.type}`);
  };

  const addIncident: Store["addIncident"] = (i) => {
    setIncidents((p) => [{ ...i, id: uid(), status: "Dilaporkan" }, ...p]);
    log("Lapor insiden", `${plateOf(i.vehicleId)} · ${i.type}: ${i.description}`);
  };

  const updateIncidentStatus: Store["updateIncidentStatus"] = (id, status) => {
    const inc = incidents.find((i) => i.id === id);
    setIncidents((p) =>
      p.map((i) =>
        i.id === id ? { ...i, status, resolvedDate: status === "Selesai" ? toISODate(new Date()) : undefined } : i,
      ),
    );
    if (inc) log("Ubah status insiden", `${plateOf(inc.vehicleId)} · ${inc.type}: ${inc.status} → ${status}`);
  };

  const deleteIncident: Store["deleteIncident"] = (id) => {
    const target = incidents.find((i) => i.id === id);
    setIncidents((p) => p.filter((i) => i.id !== id));
    if (target) log("Hapus insiden", `${plateOf(target.vehicleId)} · ${target.type}`);
  };

  const addExpense: Store["addExpense"] = (e) => {
    setExpenses((p) => [{ ...e, id: uid() }, ...p]);
    log("Catat biaya", `${plateOf(e.vehicleId)} · ${e.category} Rp${e.amount.toLocaleString("id-ID")}`);
  };

  const updateExpense: Store["updateExpense"] = (id, e) => {
    setExpenses((p) => p.map((cur) => (cur.id === id ? { ...e, id } : cur)));
    log("Ubah biaya", `${plateOf(e.vehicleId)} · ${e.category} Rp${e.amount.toLocaleString("id-ID")}`);
  };

  const deleteExpense: Store["deleteExpense"] = (id) => {
    const target = expenses.find((e) => e.id === id);
    setExpenses((p) => p.filter((e) => e.id !== id));
    if (target) log("Hapus biaya", `${plateOf(target.vehicleId)} · ${target.category}`);
  };

  return (
    <Ctx.Provider
      value={{
        ready, actor, setActor, vehicles, services, contracts, documents, incidents, expenses, audit, quality,
        importCompany, addVehicle, updateVehicle, deleteVehicle, updateOdometer,
        addService, updateService, deleteService, addContract, updateContract, deleteContract,
        addDocument, updateDocument, deleteDocument, addIncident, updateIncidentStatus, deleteIncident,
        addExpense, updateExpense, deleteExpense, clearAll,
      }}
    >
      {children}
    </Ctx.Provider>
  );
}

export function useFleet() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useFleet harus dipakai di dalam FleetProvider");
  return c;
}
