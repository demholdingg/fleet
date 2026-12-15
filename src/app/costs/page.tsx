"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Download, HelpCircle, Pencil, Plus, Printer, Search } from "lucide-react";
import { toast } from "sonner";
import { CategorySummaryTable, CostPrintTable, VehicleCostRow } from "@/components/cost-widgets";
import { DeleteButton } from "@/components/delete-button";
import { ExpenseDialog } from "@/components/entity-dialogs";
import { EvidenceBadges } from "@/components/evidence-field";
import { FilterSelect } from "@/components/filter-select";
import { TablePagination } from "@/components/table-pagination";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { costSheets } from "@/lib/cost-export";
import { buildCostReport, describeFilter, type CostFilter } from "@/lib/cost-report";
import { useFleet } from "@/lib/store";
import { CITIES, PROJECTS } from "@/lib/types";
import { downloadXlsx } from "@/lib/xlsx";
import { formatDate, formatNumber, formatRupiah, toISODate } from "@/lib/utils";

const PAGE = 25;

export default function CostsPage() {
  const { vehicles, services, expenses, deleteExpense } = useFleet();
  const [project, setProject] = useState("");
  const [city, setCity] = useState("");
  const [query, setQuery] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [vPage, setVPage] = useState(0);
  const [tPage, setTPage] = useState(0);
  const [open, setOpen] = useState<Set<string>>(new Set());

  const periodInvalid = !!(from && to && from > to);
  const filter: CostFilter = useMemo(() => ({ project, city, query, from, to }), [project, city, query, from, to]);
  const report = useMemo(
    () => (periodInvalid ? buildCostReport([], [], [], {}) : buildCostReport(vehicles, services, expenses, filter)),
    [vehicles, services, expenses, filter, periodInvalid],
  );
  const byId = useMemo(() => new Map(vehicles.map((v) => [v.id, v])), [vehicles]);
  const expenseById = useMemo(() => new Map(expenses.map((e) => [e.id, e])), [expenses]);
  const maxPerKm = Math.max(0, ...report.rows.map((r) => r.perKm ?? 0));
  const filterActive = !!(project || city || query || from || to);
  const today = toISODate(new Date());

  useEffect(() => { setVPage(0); setTPage(0); }, [project, city, query, from, to]);
  const vPages = Math.max(1, Math.ceil(report.rows.length / PAGE));
  const tPages = Math.max(1, Math.ceil(report.txns.length / PAGE));
  const vView = report.rows.slice(vPage * PAGE, vPage * PAGE + PAGE);
  const tView = report.txns.slice(tPage * PAGE, tPage * PAGE + PAGE);

  const toggle = (id: string) =>
    setOpen((p) => {
      const n = new Set(p);
      if (n.has(id)) n.delete(id); else n.add(id);
      return n;
    });
  const reset = () => { setProject(""); setCity(""); setQuery(""); setFrom(""); setTo(""); };

  const filterText = describeFilter(filter);
  const exportExcel = () => {
    downloadXlsx(
      `biaya-kendaraan-${today}.xlsx`,
      costSheets(report, { title: "Laporan Biaya Kendaraan", filterText, today }),
    );
    toast.success("File Excel diunduh.");
  };

  return (
    <>
      <div className="grid gap-6 print:hidden">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Biaya kendaraan</h1>
            <p className="text-sm text-muted-foreground">
              Total {formatRupiah(report.grandTotal)} dari {formatNumber(report.totalCount)} transaksi di {formatNumber(report.rows.length)} kendaraan.
              {report.noCost > 0 && ` ${formatNumber(report.noCost)} kendaraan belum punya catatan biaya.`}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={exportExcel} disabled={report.totalCount === 0}><Download className="h-4 w-4" />Unduh Excel</Button>
            <Button variant="outline" onClick={() => window.print()} disabled={report.totalCount === 0}><Printer className="h-4 w-4" />Cetak / simpan PDF</Button>
            <ExpenseDialog trigger={<Button><Plus className="h-4 w-4" />Catat biaya</Button>} />
          </div>
        </header>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
            <Input className="bg-card pl-9" placeholder="Cari nopol, kategori, catatan…" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
          <FilterSelect className="w-40 bg-card" value={project} onValueChange={setProject} allLabel="Semua proyek" options={PROJECTS} ariaLabel="Filter proyek" />
          <FilterSelect className="w-44 bg-card" value={city} onValueChange={setCity} allLabel="Semua lokasi" options={CITIES} ariaLabel="Filter lokasi" />
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Input type="month" className="w-40 bg-card" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="Dari bulan" />
            s.d.
            <Input type="month" className="w-40 bg-card" value={to} onChange={(e) => setTo(e.target.value)} aria-label="Sampai bulan" />
          </div>
          {filterActive && <Button variant="ghost" size="sm" onClick={reset}>Reset filter</Button>}
        </div>
        {periodInvalid && <p role="alert" className="text-sm text-danger">Bulan awal lebih besar dari bulan akhir. Perbaiki periode untuk melihat data.</p>}

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Ringkasan per kategori</CardTitle>
            <CardDescription>Mengikuti filter di atas. Termasuk biaya yang diisi lewat menu Servis.</CardDescription>
          </CardHeader>
          <CardContent>
            <CategorySummaryTable summary={report.summary} totalCount={report.totalCount} grandTotal={report.grandTotal} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Biaya per kendaraan</CardTitle>
            <CardDescription>Tap sebuah baris untuk melihat rincian 12 kategori kendaraan itu. Diurutkan dari biaya terbesar.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Kendaraan</TableHead>
                  <TableHead className="text-right">Transaksi</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead className="text-right">
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span className="inline-flex cursor-help items-center justify-end gap-1">Biaya / km <HelpCircle className="h-3.5 w-3.5" /></span>
                      </TooltipTrigger>
                      <TooltipContent>Perkiraan: total biaya dibagi selisih odometer dan km catatan paling awal. Hanya dihitung bila tidak ada filter periode atau pencarian.</TooltipContent>
                    </Tooltip>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {report.rows.length === 0 && (
                  <TableRow><TableCell colSpan={4} className="py-8 text-center text-muted-foreground">Belum ada biaya tercatat untuk filter ini.</TableCell></TableRow>
                )}
                {vView.map((r) => (
                  <VehicleCostRow
                    key={r.v.id}
                    row={r}
                    open={open.has(r.v.id)}
                    onToggle={() => toggle(r.v.id)}
                    colSpan={4}
                    vehicleCell={
                      <>
                        <Link href={`/vehicles/${r.v.id}`} onClick={(e) => e.stopPropagation()} className="text-primary underline-offset-4 hover:underline">{r.v.plate}</Link>
                        <div className="text-xs font-normal text-muted-foreground">{r.v.model} · {r.v.city}</div>
                      </>
                    }
                    detailFooter={
                      <div className="flex justify-end">
                        <Link
                          href={`/reports?tab=vehicle&vehicleId=${encodeURIComponent(r.v.id)}`}
                          className="inline-flex items-center gap-1 text-xs font-medium text-primary underline-offset-4 hover:underline"
                        >
                          Buka laporan kendaraan {r.v.plate} <ArrowRight className="h-3 w-3" />
                        </Link>
                      </div>
                    }
                    cells={
                      <>
                        <TableCell className="text-right tabular-nums">{formatNumber(r.count)}</TableCell>
                        <TableCell className="text-right font-medium tabular-nums">{formatRupiah(r.total)}</TableCell>
                        <TableCell className="text-right tabular-nums">
                          {r.perKm === null ? "-" : formatRupiah(Math.round(r.perKm))}
                          {r.perKm !== null && r.perKm === maxPerKm && maxPerKm > 0 && <Badge variant="danger" className="ml-2">Tertinggi</Badge>}
                        </TableCell>
                      </>
                    }
                  />
                ))}
              </TableBody>
              {report.rows.length > 0 && (
                <TableFooter>
                  <TableRow>
                    <TableCell>Total</TableCell>
                    <TableCell className="text-right tabular-nums">{formatNumber(report.totalCount)}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatRupiah(report.grandTotal)}</TableCell>
                    <TableCell className="text-right text-muted-foreground">-</TableCell>
                  </TableRow>
                </TableFooter>
              )}
            </Table>
            <TablePagination page={vPage} pages={vPages} total={report.rows.length} onPageChange={setVPage} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Rincian transaksi</CardTitle>
            <CardDescription>{formatNumber(report.totalCount)} transaksi, total {formatRupiah(report.grandTotal)}.</CardDescription>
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
                  <TableHead>Evidence</TableHead>
                  <TableHead><span className="sr-only">Aksi</span></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {tView.length === 0 && (
                  <TableRow><TableCell colSpan={8} className="py-8 text-center text-muted-foreground">Belum ada transaksi untuk filter ini.</TableCell></TableRow>
                )}
                {tView.map((t) => {
                  const v = byId.get(t.vehicleId);
                  const exp = t.source === "Biaya" ? expenseById.get(t.id) : undefined;
                  return (
                    <TableRow key={`${t.source}-${t.id}`}>
                      <TableCell className="whitespace-nowrap">{formatDate(t.date)}</TableCell>
                      <TableCell className="font-medium">
                        {v ? <Link href={`/vehicles/${v.id}`} className="text-primary underline-offset-4 hover:underline">{v.plate}</Link> : "-"}
                      </TableCell>
                      <TableCell>{t.category}{t.source === "Servis" && <Badge className="ml-2">Servis</Badge>}</TableCell>
                      <TableCell className="text-right tabular-nums">{t.km > 0 ? `${formatNumber(t.km)} km` : "-"}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatRupiah(t.amount)}</TableCell>
                      <TableCell className="max-w-72 truncate text-muted-foreground">{t.notes}</TableCell>
                      <TableCell><EvidenceBadges ids={t.evidenceIds} title={`Evidence ${t.category} (${v?.plate ?? "-"})`} /></TableCell>
                      <TableCell>
                        {exp ? (
                          <div className="flex justify-end gap-1">
                            <ExpenseDialog
                              expense={exp}
                              trigger={<Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Edit biaya"><Pencil className="h-3.5 w-3.5" /></Button>}
                            />
                            <DeleteButton
                              title="Hapus catatan biaya?"
                              description={`Biaya ${exp.category} (${v?.plate ?? "-"}) sebesar ${formatRupiah(exp.amount)} akan dihapus.`}
                              onConfirm={async () => { if (!(await deleteExpense(exp.id))) return; toast.success("Catatan biaya dihapus."); }}
                            />
                          </div>
                        ) : (
                          <span className="block text-right text-xs text-muted-foreground">Ubah di menu Servis</span>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
            <TablePagination page={tPage} pages={tPages} total={report.txns.length} onPageChange={setTPage} />
          </CardContent>
        </Card>
      </div>

      {/* Tampilan khusus cetak / simpan PDF: semua kendaraan, 12 kategori sebagai kolom */}
      <div className="hidden print:block">
        <style>{"@media print { @page { size: A4 landscape; margin: 10mm; } }"}</style>
        <h1 className="text-base font-bold">Laporan Biaya Kendaraan</h1>
        <p className="mb-2 text-[9px] text-gray-600">{filterText} · Dibuat {formatDate(today)}</p>
        <h2 className="mb-1 text-[10px] font-semibold">Ringkasan per kategori</h2>
        <div className="mb-3 max-w-xl">
          <CategorySummaryTable compact summary={report.summary} totalCount={report.totalCount} grandTotal={report.grandTotal} />
        </div>
        <h2 className="mb-1 text-[10px] font-semibold">Biaya per kendaraan</h2>
        <CostPrintTable rows={report.rows} grandTotal={report.grandTotal} totalCount={report.totalCount} />
      </div>
    </>
  );
}
