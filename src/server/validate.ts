import { HttpError } from "./http";

export type Body = Record<string, unknown>;

export function asBody(b: unknown): Body {
  if (!b || typeof b !== "object" || Array.isArray(b)) throw new HttpError(400, "Isi permintaan harus berupa objek.");
  return b as Body;
}

const bad = (m: string) => new HttpError(400, m);

export function text(b: Body, k: string, o: { label?: string; req?: boolean; max?: number } = {}): string {
  const label = o.label ?? k;
  const raw = b[k];
  if (raw === undefined || raw === null || raw === "") {
    if (o.req) throw bad(`${label} wajib diisi.`);
    return "";
  }
  if (typeof raw !== "string") throw bad(`${label} tidak valid.`);
  const t = raw.trim();
  if (o.req && !t) throw bad(`${label} wajib diisi.`);
  if (t.length > (o.max ?? 500)) throw bad(`${label} terlalu panjang (maksimal ${o.max ?? 500} karakter).`);
  return t;
}

/** Bilangan bulat. Mengembalikan null bila kosong dan tidak wajib. */
export function int(b: Body, k: string, o: { label?: string; req?: boolean; min?: number; max?: number } = {}): number | null {
  const label = o.label ?? k;
  const raw = b[k];
  if (raw === undefined || raw === null || raw === "") {
    if (o.req) throw bad(`${label} wajib diisi.`);
    return null;
  }
  const n = typeof raw === "number" ? raw : typeof raw === "string" ? Number(raw) : NaN;
  if (!Number.isFinite(n)) throw bad(`${label} harus berupa angka.`);
  const r = Math.round(n);
  const min = o.min ?? 0;
  const max = o.max ?? 2_000_000_000;
  if (r < min || r > max) throw bad(`${label} harus antara ${min} dan ${max}.`);
  return r;
}

export const intOr0 = (b: Body, k: string, o: { label?: string; min?: number; max?: number } = {}) => int(b, k, o) ?? 0;
export const money = (b: Body, k: string, label?: string) => int(b, k, { label, max: 9_000_000_000_000 });

export function dateStr(b: Body, k: string, o: { label?: string; req?: boolean } = {}): string | null {
  const label = o.label ?? k;
  const raw = b[k];
  if (raw === undefined || raw === null || raw === "") {
    if (o.req) throw bad(`${label} wajib diisi.`);
    return null;
  }
  if (typeof raw !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) throw bad(`${label} harus berformat yyyy-mm-dd.`);
  const [y, m, d] = raw.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) throw bad(`${label} bukan tanggal yang valid.`);
  return raw;
}

export function pick<T extends string>(b: Body, k: string, list: readonly T[], o: { label?: string; def?: T } = {}): T {
  const label = o.label ?? k;
  const raw = b[k];
  if ((raw === undefined || raw === null || raw === "") && o.def !== undefined) return o.def;
  if (typeof raw !== "string" || !(list as readonly string[]).includes(raw)) throw bad(`${label} harus salah satu dari: ${list.join(", ")}.`);
  return raw as T;
}

export function flag(b: Body, k: string): boolean {
  return b[k] === true || b[k] === "true" || b[k] === 1;
}

export function uuid(b: Body, k: string, label: string): string {
  const raw = b[k];
  if (typeof raw !== "string" || !/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(raw)) {
    throw bad(`${label} tidak valid.`);
  }
  return raw.toLowerCase();
}

export function evidenceIds(b: Body, key = "evidenceIds"): string[] {
  const raw = b[key];
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw) || raw.length > 20) throw bad("Daftar foto bukti tidak valid.");
  for (const id of raw) if (typeof id !== "string" || !/^ev_[a-z0-9_]{1,60}$/.test(id)) throw bad("Nomor foto bukti tidak valid.");
  return raw as string[];
}

export function yearMonth(b: Body, k: string, label: string): string | null {
  const raw = b[k];
  if (raw === undefined || raw === null || raw === "") return null;
  if (typeof raw !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(raw)) throw bad(`${label} harus berformat yyyy-mm.`);
  return raw;
}
