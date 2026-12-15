import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const DAY = 86_400_000;

/** Tanggal "yyyy-mm-dd" sebagai tanggal lokal (bukan UTC), penting untuk zona WIT. */
export function parseLocal(s: string) {
  const [y, m, d] = s.slice(0, 10).split("-").map(Number);
  return new Date(y, m - 1, d);
}

/** Format "yyyy-mm-dd" dari tanggal lokal. */
export const toISODate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export const daysBetween = (from: string, to: string) =>
  Math.round((parseLocal(to).getTime() - parseLocal(from).getTime()) / DAY);

export const formatDate = (d: Date | string) =>
  new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric" }).format(
    typeof d === "string" ? parseLocal(d) : d,
  );

export const formatDateTime = (iso: string) =>
  new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));

export const formatMonth = (ym: string) =>
  new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric" }).format(parseLocal(ym + "-01"));

export const formatNumber = (n: number) => new Intl.NumberFormat("id-ID").format(n);

export const formatRupiah = (n: number) =>
  new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(n);

/** Unduh CSV yang bisa langsung dibuka di Excel (pemisah titik koma, cocok untuk Excel berbahasa Indonesia). */
export function downloadCSV(filename: string, rows: (string | number)[][]) {
  const esc = (v: string | number) => {
    const s = String(v);
    return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = "\uFEFF" + rows.map((r) => r.map(esc).join(";")).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/** Pecahan (0..1) menjadi persen berformat Indonesia, mis. 0.125 -> "12,5%". */
export const formatPct = (f: number) =>
  new Intl.NumberFormat("id-ID", { style: "percent", minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(f);
