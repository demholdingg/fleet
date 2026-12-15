"use client";

import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { TableCell, TableRow } from "@/components/ui/table";
import type { CategorySummary, CategoryTotals, VehicleCost } from "@/lib/cost-report";
import { EXPENSE_CATEGORIES } from "@/lib/types";
import { cn, formatNumber, formatPct, formatRupiah } from "@/lib/utils";

/** Ringkasan per kategori: jumlah transaksi, total, dan persentase dari total. */
export function CategorySummaryTable({
  summary, totalCount, grandTotal, compact,
}: { summary: CategorySummary[]; totalCount: number; grandTotal: number; compact?: boolean }) {
  const cell = compact ? "px-2 py-1" : "px-3 py-2";
  return (
    <table className={cn("w-full text-sm", compact && "text-xs")}>
      <thead>
        <tr className="border-b text-left text-xs text-muted-foreground">
          <th className={cn(cell, "font-medium")}>Kategori</th>
          <th className={cn(cell, "text-right font-medium")}>Transaksi</th>
          <th className={cn(cell, "text-right font-medium")}>Total</th>
          <th className={cn(cell, "w-44 font-medium")}>% dari total</th>
        </tr>
      </thead>
      <tbody>
        {summary.map((s) => (
          <tr key={s.category} className={cn("border-b last:border-0", s.count === 0 && "text-muted-foreground")}>
            <td className={cell}>{s.category}</td>
            <td className={cn(cell, "text-right tabular-nums")}>{formatNumber(s.count)}</td>
            <td className={cn(cell, "text-right tabular-nums")}>{s.total ? formatRupiah(s.total) : "-"}</td>
            <td className={cell}>
              <div className="flex items-center gap-2">
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted print:hidden">
                  <div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, s.pct * 100)}%` }} />
                </div>
                <span className="w-14 text-right tabular-nums">{formatPct(s.pct)}</span>
              </div>
            </td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr className="border-t-2 font-semibold">
          <td className={cell}>Total</td>
          <td className={cn(cell, "text-right tabular-nums")}>{formatNumber(totalCount)}</td>
          <td className={cn(cell, "text-right tabular-nums")}>{formatRupiah(grandTotal)}</td>
          <td className={cn(cell, "text-right tabular-nums")}>{formatPct(grandTotal > 0 ? 1 : 0)}</td>
        </tr>
      </tfoot>
    </table>
  );
}

/** Rincian 12 kategori untuk satu kendaraan (isi baris yang dibuka). */
export function CategoryBreakdown({ byCat, total }: { byCat: CategoryTotals; total: number }) {
  return (
    <dl className="grid gap-x-8 gap-y-1.5 sm:grid-cols-2 lg:grid-cols-3">
      {EXPENSE_CATEGORIES.map((c) => {
        const { count, total: t } = byCat[c];
        return (
          <div key={c} className={cn("flex items-baseline justify-between gap-3 text-sm", count === 0 && "text-muted-foreground")}>
            <dt>
              {c}
              {count > 0 && <span className="ml-1 text-xs text-muted-foreground">({count}×{total > 0 ? `, ${formatPct(t / total)}` : ""})</span>}
            </dt>
            <dd className="tabular-nums">{t ? formatRupiah(t) : "-"}</dd>
          </div>
        );
      })}
    </dl>
  );
}

/**
 * Baris kendaraan yang bisa dibuka dengan tap/klik untuk melihat rincian 12 kategori.
 * `cells` diletakkan setelah kolom kendaraan; `colSpan` = jumlah seluruh kolom tabel.
 */
export function VehicleCostRow({
  row, open, onToggle, vehicleCell, cells, colSpan, detailFooter,
}: {
  row: VehicleCost; open: boolean; onToggle: () => void; vehicleCell: ReactNode; cells: ReactNode; colSpan: number; detailFooter?: ReactNode;
}) {
  return (
    <>
      <TableRow className="cursor-pointer" onClick={onToggle} data-state={open ? "selected" : undefined}>
        <TableCell className="font-medium">
          <div className="flex items-start gap-2">
            <button
              type="button"
              aria-expanded={open}
              aria-label={`${open ? "Tutup" : "Buka"} rincian kategori ${row.v.plate}`}
              onClick={(e) => { e.stopPropagation(); onToggle(); }}
              className="mt-0.5 rounded p-0.5 text-muted-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ChevronRight className={cn("h-4 w-4 transition-transform", open && "rotate-90")} />
            </button>
            <div>{vehicleCell}</div>
          </div>
        </TableCell>
        {cells}
      </TableRow>
      {open && (
        <TableRow className="bg-muted/40 hover:bg-muted/40">
          <TableCell colSpan={colSpan} className="px-4 py-3">
            <CategoryBreakdown byCat={row.byCat} total={row.total} />
            {detailFooter && <div className="mt-3 border-t pt-2">{detailFooter}</div>}
          </TableCell>
        </TableRow>
      )}
    </>
  );
}

export interface PrintExtra {
  header: string;
  value: (r: VehicleCost) => string;
  total?: string;
}

/** Tabel khusus cetak/PDF: semua kendaraan dengan 12 kategori sebagai kolom. */
export function CostPrintTable({
  rows, extra = [], grandTotal, totalCount,
}: { rows: VehicleCost[]; extra?: PrintExtra[]; grandTotal: number; totalCount: number }) {
  const th = "border border-gray-400 bg-gray-100 px-1 py-0.5 text-left font-semibold";
  const td = "border border-gray-300 px-1 py-0.5";
  const num = `${td} text-right tabular-nums whitespace-nowrap`;
  const colTotal = (c: (typeof EXPENSE_CATEGORIES)[number]) => rows.reduce((s, r) => s + r.byCat[c].total, 0);
  return (
    <table className="w-full border-collapse text-[8px] leading-tight">
      <thead>
        <tr>
          <th className={th}>Kendaraan</th>
          {extra.map((e) => <th key={e.header} className={th}>{e.header}</th>)}
          {EXPENSE_CATEGORIES.map((c) => <th key={c} className={cn(th, "text-right")}>{c}</th>)}
          <th className={cn(th, "text-right")}>Total</th>
          <th className={cn(th, "text-right")}>Trx</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.v.id} className="break-inside-avoid">
            <td className={td}><span className="font-semibold">{r.v.plate}</span> {r.v.model} · {r.v.city}</td>
            {extra.map((e) => <td key={e.header} className={td}>{e.value(r)}</td>)}
            {EXPENSE_CATEGORIES.map((c) => <td key={c} className={num}>{r.byCat[c].total ? formatNumber(r.byCat[c].total) : "-"}</td>)}
            <td className={cn(num, "font-semibold")}>{formatNumber(r.total)}</td>
            <td className={num}>{r.count}</td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr className="font-bold">
          <td className={td}>Total</td>
          {extra.map((e) => <td key={e.header} className={cn(td, "text-right")}>{e.total ?? ""}</td>)}
          {EXPENSE_CATEGORIES.map((c) => <td key={c} className={num}>{formatNumber(colTotal(c))}</td>)}
          <td className={num}>{formatNumber(grandTotal)}</td>
          <td className={num}>{totalCount}</td>
        </tr>
      </tfoot>
    </table>
  );
}
