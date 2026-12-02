import type { Vehicle } from "./types";
import { parseLocal } from "./utils";

export type Level = "overdue" | "soon" | "ok";

export const TAX_SOON_DAYS = 30;
export const DOC_SOON_DAYS = 30;
export const CONTRACT_SOON_DAYS = 60;

const DAY = 86_400_000;
const startOfDay = (t: Date) => new Date(t.getFullYear(), t.getMonth(), t.getDate());

export const daysUntil = (iso: string, today = new Date()) =>
  Math.round((parseLocal(iso).getTime() - startOfDay(today).getTime()) / DAY);

export const expiryLevel = (days: number, soonDays: number): Level =>
  days < 0 ? "overdue" : days <= soonDays ? "soon" : "ok";

export function expiryText(days: number) {
  if (days < 0) return `Lewat ${Math.abs(days)} hari`;
  return days === 0 ? "Hari ini" : `${days} hari lagi`;
}

function addMonths(d: Date, m: number) {
  const r = new Date(d);
  r.setMonth(r.getMonth() + m);
  return r;
}

/**
 * Status servis mengikuti logika sheet Excel perusahaan:
 *  - overdue ("Segera servis"): km sejak servis >= batas km, atau usia servis >= batas bulan
 *  - soon ("Jadwal servis"): km sejak servis >= jadwal km, atau usia servis >= jadwal bulan
 *  - noData: belum ada tanggal servis terakhir, jadi tidak bisa dihitung
 */
export function serviceReminder(v: Vehicle, today = new Date()) {
  if (!v.lastServiceDate) {
    return { noData: true as const, level: "ok" as Level, nextKm: 0, nextDate: null as Date | null, kmSince: 0, kmLeft: 0, daysLeft: 0 };
  }
  const last = parseLocal(v.lastServiceDate);
  const t0 = startOfDay(today).getTime();
  const kmSince = Math.max(0, v.odometer - v.lastServiceKm);
  const nextDate = v.intervalMonths > 0 ? addMonths(last, v.intervalMonths) : null;
  const limitDate = v.limitMonths > 0 ? addMonths(last, v.limitMonths) : null;
  const over = kmSince >= v.limitKm || (limitDate !== null && limitDate.getTime() <= t0);
  const due = kmSince >= v.intervalKm || (nextDate !== null && nextDate.getTime() <= t0);
  const level: Level = over ? "overdue" : due ? "soon" : "ok";
  return {
    noData: false as const, level, kmSince,
    nextKm: v.lastServiceKm + v.intervalKm, nextDate,
    kmLeft: v.intervalKm - kmSince,
    daysLeft: nextDate ? Math.round((nextDate.getTime() - t0) / DAY) : 9999,
  };
}

export function taxReminder(v: Vehicle, today = new Date()) {
  if (!v.taxDate) return { daysLeft: 9999, level: "ok" as Level };
  const daysLeft = daysUntil(v.taxDate, today);
  return { daysLeft, level: expiryLevel(daysLeft, TAX_SOON_DAYS) };
}

export const levelRank: Record<Level, number> = { overdue: 0, soon: 1, ok: 2 };
