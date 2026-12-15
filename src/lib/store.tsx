"use client";

import {
  createContext, useCallback, useContext, useEffect, useRef, useState, type Dispatch, type ReactNode, type SetStateAction,
} from "react";
import { toast } from "sonner";
import type {
  AuditEntry, Contract, Expense, Incident, IncidentStatus, OdometerLog, ServiceRecord, Vehicle, VehicleDocument,
} from "./types";
import { toISODate } from "./utils";

const ACTOR_KEY = "fleet-monitor-actor";
const REFRESH_MS = 60_000;

interface Data {
  vehicles: Vehicle[];
  services: ServiceRecord[];
  contracts: Contract[];
  documents: VehicleDocument[];
  incidents: Incident[];
  expenses: Expense[];
  odometerLogs: OdometerLog[];
  audit: AuditEntry[];
}

export type ImportedData = Partial<{
  vehicles: Omit<Vehicle, "id">[];
  services: Omit<ServiceRecord, "id">[];
  contracts: Omit<Contract, "id">[];
  documents: Omit<VehicleDocument, "id">[];
  incidents: Omit<Incident, "id">[];
  expenses: Omit<Expense, "id">[];
}>;

export interface CurrentUser { email: string; name: string; role: "admin" | "viewer" }

interface Store extends Data {
  ready: boolean;
  loadError: string | null;
  reload: () => Promise<void>;
  user: CurrentUser | null;
  actor: string;
  setActor: (name: string) => void;
  addVehicle: (v: Omit<Vehicle, "id">) => Promise<boolean>;
  updateVehicle: (id: string, v: Omit<Vehicle, "id">) => Promise<boolean>;
  deleteVehicle: (id: string) => Promise<boolean>;
  updateOdometer: (id: string, km: number, opts?: { evidenceIds?: string[]; notes?: string }) => Promise<boolean>;
  addService: (s: Omit<ServiceRecord, "id">) => Promise<boolean>;
  updateService: (id: string, s: Omit<ServiceRecord, "id">) => Promise<boolean>;
  deleteService: (id: string) => Promise<boolean>;
  addContract: (c: Omit<Contract, "id">) => Promise<boolean>;
  updateContract: (id: string, c: Omit<Contract, "id">) => Promise<boolean>;
  deleteContract: (id: string) => Promise<boolean>;
  addDocument: (d: Omit<VehicleDocument, "id">) => Promise<boolean>;
  updateDocument: (id: string, d: Omit<VehicleDocument, "id">) => Promise<boolean>;
  deleteDocument: (id: string) => Promise<boolean>;
  addIncident: (i: Omit<Incident, "id" | "status" | "resolvedDate">) => Promise<boolean>;
  updateIncident: (id: string, i: Omit<Incident, "id" | "status" | "resolvedDate">) => Promise<boolean>;
  updateIncidentStatus: (id: string, status: IncidentStatus) => Promise<boolean>;
  deleteIncident: (id: string) => Promise<boolean>;
  addExpense: (e: Omit<Expense, "id">) => Promise<boolean>;
  updateExpense: (id: string, e: Omit<Expense, "id">) => Promise<boolean>;
  deleteExpense: (id: string) => Promise<boolean>;
  importData: (data: ImportedData) => Promise<void>;
  clearAll: () => Promise<void>;
}

const Ctx = createContext<Store | null>(null);

class ApiError extends Error {}

/** Panggil API server. Mengembalikan JSON, atau melempar ApiError berisi pesan yang bisa ditampilkan. */
async function api<T>(path: string, init: { method?: string; body?: unknown; actor?: string } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/v1${path}`, {
      method: init.method ?? "GET",
      headers: {
        "X-Requested-With": "fleet",
        ...(init.body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(init.actor ? { "X-Actor-Name": encodeURIComponent(init.actor) } : {}),
      },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      cache: "no-store",
    });
  } catch {
    throw new ApiError("Tidak bisa terhubung ke server. Periksa koneksi internet Anda.");
  }
  const json = (await res.json().catch(() => null)) as { error?: string } | null;
  if (!res.ok) throw new ApiError(json?.error ?? `Permintaan gagal (${res.status}).`);
  return json as T;
}

type Snapshot = Data & { user: CurrentUser };

const upsert = <T extends { id: string }>(list: T[], item: T) =>
  list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [item, ...list];

export function FleetProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [actor, setActorState] = useState("");
  const actorRef = useRef("");
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [services, setServices] = useState<ServiceRecord[]>([]);
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [documents, setDocuments] = useState<VehicleDocument[]>([]);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [odometerLogs, setOdometerLogs] = useState<OdometerLog[]>([]);
  const [audit, setAudit] = useState<AuditEntry[]>([]);

  const apply = useCallback((s: Data) => {
    setVehicles(s.vehicles);
    setServices(s.services);
    setContracts(s.contracts);
    setDocuments(s.documents);
    setIncidents(s.incidents);
    setExpenses(s.expenses);
    setOdometerLogs(s.odometerLogs);
    setAudit(s.audit);
  }, []);

  const reload = useCallback(async () => {
    try {
      const snap = await api<Snapshot>("/snapshot", { actor: actorRef.current });
      apply(snap);
      setUser(snap.user);
      setLoadError(null);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "Gagal memuat data.");
    } finally {
      setReady(true);
    }
  }, [apply]);

  // Muat data saat dibuka, lalu segarkan berkala dan saat tab kembali aktif agar perubahan pengguna lain terlihat
  useEffect(() => {
    try {
      const saved = localStorage.getItem(ACTOR_KEY) ?? "";
      actorRef.current = saved;
      setActorState(saved);
    } catch {}
    void reload();
    const timer = setInterval(() => { if (document.visibilityState === "visible") void reload(); }, REFRESH_MS);
    const onVisible = () => { if (document.visibilityState === "visible") void reload(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", onVisible); };
  }, [reload]);

  const setActor = (name: string) => {
    actorRef.current = name;
    setActorState(name);
    try { localStorage.setItem(ACTOR_KEY, name); } catch {}
  };

  /** Jalankan satu perubahan ke server. Galat ditampilkan sebagai toast dan data tidak berubah. */
  const run = async <T,>(call: Promise<T>, onOk: (r: T) => void): Promise<boolean> => {
    try {
      onOk(await call);
      return true;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Perubahan gagal disimpan.");
      return false;
    }
  };

  const send = <T,>(method: string, path: string, body?: unknown) => api<T>(path, { method, body, actor: actorRef.current });

  const pushAudit = (a?: AuditEntry) => { if (a) setAudit((p) => [a, ...p].slice(0, 300)); };
  const mergeVehicles = (vs?: Vehicle[]) => {
    if (!vs?.length) return;
    setVehicles((p) => vs.reduce((acc, v) => upsert(acc, v), p));
  };

  type ItemResult<T> = { item: T; vehicles?: Vehicle[]; audit?: AuditEntry };

  const addVehicle: Store["addVehicle"] = (v) => run(send<ItemResult<Vehicle>>("POST", "/vehicles", v), (r) => {
    setVehicles((p) => upsert(p, r.item)); pushAudit(r.audit);
  });
  const updateVehicle: Store["updateVehicle"] = (id, v) => run(send<ItemResult<Vehicle>>("PUT", `/vehicles/${id}`, v), (r) => {
    setVehicles((p) => upsert(p, r.item)); pushAudit(r.audit);
  });
  const deleteVehicle: Store["deleteVehicle"] = (id) => run(send<{ audit?: AuditEntry }>("DELETE", `/vehicles/${id}`), (r) => {
    setVehicles((p) => p.filter((x) => x.id !== id));
    setServices((p) => p.filter((x) => x.vehicleId !== id));
    setContracts((p) => p.filter((x) => x.vehicleId !== id));
    setDocuments((p) => p.filter((x) => x.vehicleId !== id));
    setIncidents((p) => p.filter((x) => x.vehicleId !== id));
    setExpenses((p) => p.filter((x) => x.vehicleId !== id));
    setOdometerLogs((p) => p.filter((x) => x.vehicleId !== id));
    pushAudit(r.audit);
  });

  const updateOdometer: Store["updateOdometer"] = (id, km, opts) =>
    run(
      send<{ log?: OdometerLog; vehicles?: Vehicle[]; audit?: AuditEntry }>("POST", `/vehicles/${id}/odometer`, {
        km, date: toISODate(new Date()), notes: opts?.notes ?? "", evidenceIds: opts?.evidenceIds ?? [],
      }),
      (r) => { if (r.log) setOdometerLogs((p) => upsert(p, r.log as OdometerLog)); mergeVehicles(r.vehicles); pushAudit(r.audit); },
    );

  // ---- entitas turunan: pola sama (item + kendaraan yang ikut berubah + audit)
  function childActions<T extends { id: string }>(path: string, set: Dispatch<SetStateAction<T[]>>) {
    const afterSave = (r: ItemResult<T>) => { set((p) => upsert(p, r.item)); mergeVehicles(r.vehicles); pushAudit(r.audit); };
    return {
      add: (body: unknown) => run(send<ItemResult<T>>("POST", path, body), afterSave),
      update: (id: string, body: unknown) => run(send<ItemResult<T>>("PUT", `${path}/${id}`, body), afterSave),
      remove: (id: string) =>
        run(send<{ vehicles?: Vehicle[]; audit?: AuditEntry }>("DELETE", `${path}/${id}`), (r) => {
          set((p) => p.filter((x) => x.id !== id)); mergeVehicles(r.vehicles); pushAudit(r.audit);
        }),
    };
  }

  const svc = childActions<ServiceRecord>("/services", setServices);
  const ktr = childActions<Contract>("/contracts", setContracts);
  const doc = childActions<VehicleDocument>("/documents", setDocuments);
  const inc = childActions<Incident>("/incidents", setIncidents);
  const exp = childActions<Expense>("/expenses", setExpenses);

  const updateIncidentStatus: Store["updateIncidentStatus"] = (id, status) =>
    run(send<{ item: Incident; audit?: AuditEntry }>("PUT", `/incidents/${id}/status`, { status, today: toISODate(new Date()) }), (r) => {
      setIncidents((p) => upsert(p, r.item)); pushAudit(r.audit);
    });

  const importData: Store["importData"] = async (data) => {
    const r = await send<{ count: number; snapshot: Data }>("POST", "/import", data);
    apply(r.snapshot);
  };

  const clearAll: Store["clearAll"] = async () => {
    await send<{ ok: boolean }>("POST", "/reset", { confirm: "KOSONGKAN" });
    await reload();
  };

  return (
    <Ctx.Provider
      value={{
        ready, loadError, reload, user, actor, setActor,
        vehicles, services, contracts, documents, incidents, expenses, odometerLogs, audit,
        addVehicle, updateVehicle, deleteVehicle, updateOdometer,
        addService: svc.add, updateService: svc.update, deleteService: svc.remove,
        addContract: ktr.add, updateContract: ktr.update, deleteContract: ktr.remove,
        addDocument: doc.add, updateDocument: doc.update, deleteDocument: doc.remove,
        addIncident: inc.add, updateIncident: inc.update, updateIncidentStatus, deleteIncident: inc.remove,
        addExpense: exp.add, updateExpense: exp.update, deleteExpense: exp.remove,
        importData, clearAll,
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
