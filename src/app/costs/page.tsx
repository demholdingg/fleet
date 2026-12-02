"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { HelpCircle, Pencil, Plus, Search } from "lucide-react";
import { toast } from "sonner";
import { DeleteButton } from "@/components/delete-button";
import { ExpenseDialog } from "@/components/entity-dialogs";
import { FilterSelect } from "@/components/filter-select";
import { TablePagination } from "@/components/table-pagination";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useFleet } from "@/lib/store";
import { CITIES, EXPENSE_GROUPS, PROJECTS } from "@/lib/types";
import { formatDate, formatNumber, formatRupiah } from "@/lib/utils";

const PAGE = 25;

export default function CostsPage() {
  const { vehicles, services, expenses, deleteExpense } = useFleet();
  const [project, setProject] = useState("");
  const [city, setCity] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const byId = useMemo(() => new Map(vehicles.map((v) => [v.id, v])), [vehicles]);

  const { rows, noCost } = useMemo(() => {
    const all = vehicles
      .filter((v) => (!project || v.project === project) && (!city || v.city === city))
      .map((v) => {
        const svc = services.filter((s) => s.vehicleId === v.id);
        const exp = expenses.filter((e) => e.vehicleId === v.id);
        const groups = EXPENSE_GROUPS.map((g, i) =>
          exp.filter((e) => g.cats.includes(e.category)).reduce((s, x) => s + x.amount, 0) +
          (i === 0 ? svc.reduce((s, x) => s + x.cost, 0) : 0),
        );
        const total = groups.reduce((a, b) => a + b, 0);
        const kms = [...svc.map((s) => s.km), ...exp.map((e) => e.km)].filter((k) => k > 0);
        const range = kms.length ? v.odometer - Math.min(...kms) : 0;
        return { v, groups, total, perKm: range > 0 ? total / range : null };
      });
    return {
      rows: all.filter((r) => r.total > 0).sort((a, b) => b.total - a.total),
      noCost: all.filter((r) => r.total === 0).length,
    };
  }, [vehicles, services, expenses, project, city]);

  const maxPerKm = Math.max(0, ...rows.map((r) => r.perKm ?? 0));
  const grand = rows.reduce((s, r) => s + r.total, 0);

  const recentAll = useMemo(() => {
    const q = query.trim().toLowerCase();
    return expenses
      .filter((e) => {
        const v = byId.get(e.vehicleId);
        if (!v || (project && v.project !== project) || (city && v.city !== city)) return false;
        if (q && ![v.plate, e.category, e.notes].some((x) => x.toLowerCase().includes(q))) return false;
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [expenses, byId, project, city, query]);

  useEffect(() => setPage(0), [project, city, query]);
  const pages = Math.max(1, Math.ceil(recentAll.length / PAGE));
  const recentView = recentAll.slice(page * PAGE, page * PAGE + PAGE);

  return (
    <div className="grid gap-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Biaya kendaraan</h1>
          <p className="text-sm text-muted-foreground">
            Total {formatRupiah(grand)} dari {formatNumber(rows.length)} kendaraan yang punya catatan biaya. {formatNumber(noCost)} kendaraan belum punya catatan biaya.
          </p>
        </div>
        <ExpenseDialog trigger={<Button><Plus className="h-4 w-4" />Catat biaya</Button>} />
      </header>

      <div className="flex flex-wrap gap-3">
        <FilterSelect className="w-40 bg-card" value={project} onValueChange={setProject} allLabel="Semua proyek" options={PROJECTS} ariaLabel="Filter proyek" />
        <FilterSelect className="w-44 bg-card" value={city} onValueChange={setCity} allLabel="Semua lokasi" options={CITIES} ariaLabel="Filter lokasi" />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Biaya per kendaraan</CardTitle>
          <CardDescription>
            50 kendaraan dengan biaya terbesar. Biaya per km = total biaya dibagi jarak tempuh sejak km paling awal yang tercatat.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Kendaraan</TableHead>
                {EXPENSE_GROUPS.map((g) => <TableHead key={g.label} className="text-right">{g.label}</TableHead>)}
                <TableHead className="text-right">Total</TableHead>
                <TableHead className="text-right">
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <span className="inline-flex cursor-help items-center justify-end gap-1">
                        Biaya / km <HelpCircle className="h-3.5 w-3.5" />
                      </span>
                    </TooltipTrigger>
                    <TooltipContent>Perkiraan: total biaya dibagi selisih odometer dan km catatan paling awal.</TooltipContent>
                  </Tooltip>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 && (
                <TableRow><TableCell colSpan={EXPENSE_GROUPS.length + 3} className="py-8 text-center text-muted-foreground">Belum ada biaya tercatat untuk filter ini.</TableCell></TableRow>
              )}
              {rows.slice(0, 50).map(({ v, groups, total, perKm }) => (
                <TableRow key={v.id}>
                  <TableCell className="font-medium">
                    <Link href={`/vehicles/${v.id}`} className="text-primary underline-offset-4 hover:underline">{v.plate}</Link>
                    <div className="text-xs font-normal text-muted-foreground">{v.model} · {v.city}</div>
                  </TableCell>
                  {groups.map((g, i) => <TableCell key={i} className="text-right tabular-nums">{g ? formatRupiah(g) : "-"}</TableCell>)}
                  <TableCell className="text-right font-medium tabular-nums">{formatRupiah(total)}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {perKm === null ? "-" : formatRupiah(Math.round(perKm))}
                    {perKm !== null && perKm === maxPerKm && maxPerKm > 0 && <Badge variant="danger" className="ml-2">Tertinggi</Badge>}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 space-y-0">
          <div className="space-y-1">
            <CardTitle className="text-base">Rincian catatan biaya</CardTitle>
            <CardDescription>{formatNumber(recentAll.length)} catatan ditemukan.</CardDescription>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
            <Input className="pl-9" placeholder="Cari nopol, kategori, catatan…" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
        </CardHeader>
        <CardContent className="grid gap-4">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Tanggal</TableHead>
                <TableHead>Kendaraan</TableHead>
                <TableHead>Kategori</TableHead>
                <TableHead className="text-right">Odometer</TableHead>
                <TableHead className="text-right">Jumlah</TableHead>
                <TableHead>Catatan</TableHead>
                <TableHead><span className="sr-only">Aksi</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {recentView.length === 0 && (
                <TableRow><TableCell colSpan={7} className="py-8 text-center text-muted-foreground">Belum ada biaya tercatat.</TableCell></TableRow>
              )}
              {recentView.map((e) => {
                const v = byId.get(e.vehicleId);
                return (
                  <TableRow key={e.id}>
                    <TableCell className="whitespace-nowrap">{formatDate(e.date)}</TableCell>
                    <TableCell className="font-medium">
                      {v ? <Link href={`/vehicles/${v.id}`} className="text-primary underline-offset-4 hover:underline">{v.plate}</Link> : "-"}
                    </TableCell>
                    <TableCell>{e.category}</TableCell>
                    <TableCell className="text-right tabular-nums">{e.km > 0 ? `${formatNumber(e.km)} km` : "-"}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatRupiah(e.amount)}</TableCell>
                    <TableCell className="max-w-72 truncate text-muted-foreground">{e.notes}</TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-1">
                        <ExpenseDialog
                          expense={e}
                          trigger={
                            <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Edit biaya">
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                          }
                        />
                        <DeleteButton
                          title="Hapus catatan biaya?"
                          description={`Biaya ${e.category} (${v?.plate ?? "-"}) sebesar ${formatRupiah(e.amount)} akan dihapus.`}
                          onConfirm={() => {
                            deleteExpense(e.id);
                            toast.success("Catatan biaya dihapus.");
                          }}
                        />
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
          <TablePagination page={page} pages={pages} total={recentAll.length} onPageChange={setPage} />
        </CardContent>
      </Card>
    </div>
  );
}
