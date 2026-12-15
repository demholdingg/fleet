"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { ArrowRight, Download, Printer } from "lucide-react";
import { toast } from "sonner";
import { CategorySummaryTable, CostPrintTable, VehicleCostRow } from "@/components/cost-widgets";
import { FilterSelect } from "@/components/filter-select";
import { TablePagination } from "@/components/table-pagination";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { VehicleReportView } from "@/components/vehicle-report";
import { costSheets } from "@/lib/cost-export";
import { buildCostReport, describeFilter, emptyTotals, type VehicleCost } from "@/lib/cost-report";
import { useFleet } from "@/lib/store";
import { CITIES, PROJECTS } from "@/lib/types";
import { downloadXlsx } from "@/lib/xlsx";
import { daysBetween, formatDate, formatMonth, formatNumber, formatRupiah, toISODate } from "@/lib/utils";

const PAGE = 25;

function ReportsContent() {
  const { vehicles, services, contracts, incidents, expenses } = useFleet();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const tab = searchParams.get("tab") === "vehicle" ? "vehicle" : "monthly";
  const vehicleId = searchParams.get("vehicleId") ?? "";

  const [month, setMonth] = useState(() => toISODate(new Date()).slice(0, 7));
  const [project, setProject] = useState("");
  const [city, setCity] = useState("");
  const [client, setClient] = useState("");
  const [page, setPage] = useState(0);
  const [open, setOpen] = useState<Set<string>>(new Set());

  const setQueryParams = (updates: Record<string, string>) => {
    const next = new URLSearchParams(searchParams.toString());
    for (const [k, val] of Object.entries(updates)) {
      if (val) next.set(k, val);
      else next.delete(k);
    }
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const clients = useMemo(() => [...new Set(contracts.map((c) => c.client))].sort(), [contracts]);
  const today = toISODate(new Date());

  // Kontrak yang berlaku pada bulan terpilih, per kendaraan
  const contractOf = useMemo(() => {
    const start = `${month}-01`;
    const end = `${month}-31`;
    const m = new Map<string, { client: string; rate: number }>();
    for (const c of contracts) if (c.start <= end && c.end >= start && !m.has(c.vehicleId)) m.set(c.vehicleId, { client: c.client, rate: c.monthlyRate });
    return m;
  }, [contracts, month]);

  const scopeIds = useMemo(
    () => new Set(vehicles.filter((v) => !client || contractOf.get(v.id)?.client === client).map((v) => v.id)),
    [vehicles, client, contractOf],
  );
  const filter = useMemo(() => ({ project, city, from: month, to: month, vehicleIds: scopeIds }), [project, city, month, scopeIds]);
  const report = useMemo(() => buildCostReport(vehicles, services, expenses, filter), [vehicles, services, expenses, filter]);

  // Semua kendaraan pada filter ikut tampil (juga yang tanpa biaya) supaya tarif sewanya terhitung
  const rows: VehicleCost[] = useMemo(() => {
    const withCost = new Map(report.rows.map((r) => [r.v.id, r]));
    return vehicles
      .filter((v) => scopeIds.has(v.id) && (!project || v.project === project) && (!city || v.city === city))
      .map((v) => withCost.get(v.id) ?? { v, byCat: emptyTotals(), count: 0, total: 0, perKm: null })
      .sort((a, b) => b.total - a.total || a.v.plate.localeCompare(b.v.plate));
  }, [vehicles, scopeIds, project, city, report.rows]);

  const incByVehicle = useMemo(() => {
    const m = new Map<string, { n: number; hari: number; cost: number }>();
    for (const i of incidents) {
      if (!i.date.startsWith(month)) continue;
      const cur = m.get(i.vehicleId) ?? { n: 0, hari: 0, cost: 0 };
      cur.n += 1;
      cur.hari += Math.max(0, daysBetween(i.date, i.resolvedDate ?? today));
      cur.cost += i.cost;
      m.set(i.vehicleId, cur);
    }
    return m;
  }, [incidents, month, today]);

  const info = (r: VehicleCost) => ({
    client: contractOf.get(r.v.id)?.client ?? "-",
    tarif: contractOf.get(r.v.id)?.rate ?? 0,
    inc: incByVehicle.get(r.v.id) ?? { n: 0, hari: 0, cost: 0 },
  });
  const pendapatan = rows.reduce((s, r) => s + info(r).tarif, 0);
  const biaya = report.grandTotal;
  const incSum = rows.reduce((s, r) => s + info(r).inc.cost, 0);

  useEffect(() => setPage(0), [month, project, city, client]);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const view = rows.slice(page * PAGE, page * PAGE + PAGE);
  const toggle = (id: string) =>
    setOpen((p) => {
      const n = new Set(p);
      if (n.has(id)) n.delete(id); else n.add(id);
      return n;
    });

  const filterText = describeFilter({ project, city, from: month, to: month }, client ? [`Unit PLN: ${client}`] : []);
  const title = `Laporan bulanan ${formatMonth(month)}`;

  function exportExcel() {
    downloadXlsx(
      `laporan-biaya-${month}${city ? "-" + city.toLowerCase() : ""}.xlsx`,
      costSheets(report, {
        title, filterText, today, rows,
        extra: [
          { header: "Unit PLN", width: 22, value: (r) => info(r).client },
          { header: "Tarif sewa (Rp)", total: { v: pendapatan, fmt: "rp", bold: true }, value: (r) => ({ v: info(r).tarif, fmt: "rp" }) },
          { header: "Jumlah insiden", value: (r) => ({ v: info(r).inc.n, fmt: "int" }) },
          { header: "Hari penanganan insiden", value: (r) => ({ v: info(r).inc.hari, fmt: "int" }) },
          { header: "Estimasi biaya insiden (Rp)", width: 22, total: { v: incSum, fmt: "rp", bold: true }, value: (r) => ({ v: info(r).inc.cost, fmt: "rp" }) },
        ],
      }),
    );
    toast.success("File Excel diunduh.");
  }

  const cards = [
    { label: "Tarif sewa bulan ini", value: formatRupiah(pendapatan) },
    { label: "Total biaya (12 kategori)", value: formatRupiah(biaya) },
    { label: "Selisih tarif dan biaya", value: formatRupiah(pendapatan - biaya), danger: pendapatan - biaya < 0 },
  ];

  return (
    <Tabs
      value={tab}
      onValueChange={(next) => setQueryParams({ tab: next === "vehicle" ? "vehicle" : "" })}
      className="grid gap-6"
    >
      <div className="flex flex-wrap items-end justify-between gap-3 print:hidden">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Laporan</h1>
          <p className="text-sm text-muted-foreground">
            {tab === "vehicle"
              ? "Laporan lengkap masing-masing kendaraan: ringkasan 12 kategori, transaksi, servis, dan insiden."
              : "Rekap bulanan per kota atau unit PLN. Unduh untuk Excel atau cetak sebagai PDF."}
          </p>
        </div>
        <TabsList>
          <TabsTrigger value="monthly">Rekap bulanan</TabsTrigger>
          <TabsTrigger value="vehicle">Laporan per kendaraan</TabsTrigger>
        </TabsList>
      </div>

      <TabsContent value="monthly" className="mt-0">
        <div className="grid gap-6 print:hidden">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-3">
              <Input type="month" className="w-44 bg-card" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} aria-label="Bulan" />
              <FilterSelect className="w-40 bg-card" value={project} onValueChange={setProject} allLabel="Semua proyek" options={PROJECTS} ariaLabel="Filter proyek" />
              <FilterSelect className="w-44 bg-card" value={city} onValueChange={setCity} allLabel="Semua kota" options={CITIES} ariaLabel="Filter kota" />
              <FilterSelect className="w-52 bg-card" value={client} onValueChange={setClient} allLabel="Semua unit PLN" options={clients} ariaLabel="Filter unit PLN" />
            </div>
            <div className="flex gap-2">
              <Button variant="outline" onClick={exportExcel} disabled={rows.length === 0}><Download className="h-4 w-4" />Unduh Excel</Button>
              <Button onClick={() => window.print()} disabled={rows.length === 0}><Printer className="h-4 w-4" />Cetak / simpan PDF</Button>
            </div>
          </div>

          <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {cards.map((c) => (
              <Card key={c.label}>
                <CardContent className="p-5">
                  <p className="text-sm text-muted-foreground">{c.label}</p>
                  <p className={`mt-1 text-2xl font-semibold tabular-nums ${c.danger ? "text-danger" : ""}`}>{c.value}</p>
                </CardContent>
              </Card>
            ))}
          </section>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Ringkasan biaya per kategori</CardTitle>
              <CardDescription>{formatMonth(month)}. Mengikuti filter di atas.</CardDescription>
            </CardHeader>
            <CardContent>
              <CategorySummaryTable summary={report.summary} totalCount={report.totalCount} grandTotal={report.grandTotal} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Per kendaraan</CardTitle>
              <CardDescription>
                Tap baris untuk rincian 12 kategori. Estimasi biaya insiden ditampilkan terpisah dan tidak masuk total biaya,
                agar tidak dihitung dobel dengan biaya Kecelakaan/Kerusakan yang sudah dicatat.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Kendaraan</TableHead>
                    <TableHead>Unit PLN</TableHead>
                    <TableHead className="text-right">Tarif</TableHead>
                    <TableHead className="text-right">Insiden</TableHead>
                    <TableHead className="text-right">Total biaya</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.length === 0 && (
                    <TableRow><TableCell colSpan={5} className="py-10 text-center text-muted-foreground">Tidak ada data untuk filter ini.</TableCell></TableRow>
                  )}
                  {view.map((r) => {
                    const i = info(r);
                    return (
                      <VehicleCostRow
                        key={r.v.id}
                        row={r}
                        open={open.has(r.v.id)}
                        onToggle={() => toggle(r.v.id)}
                        colSpan={5}
                        vehicleCell={
                          <>
                            <Link
                              href={`/reports?tab=vehicle&vehicleId=${encodeURIComponent(r.v.id)}`}
                              onClick={(e) => e.stopPropagation()}
                              className="text-primary underline-offset-4 hover:underline"
                            >
                              {r.v.plate}
                            </Link>
                            <div className="text-xs font-normal text-muted-foreground">{r.v.model} · {r.v.city}</div>
                          </>
                        }
                        detailFooter={
                          <div className="flex justify-end">
                            <Link
                              href={`/reports?tab=vehicle&vehicleId=${encodeURIComponent(r.v.id)}`}
                              className="inline-flex items-center gap-1 text-xs font-medium text-primary underline-offset-4 hover:underline"
                            >
                              Buka laporan lengkap {r.v.plate} <ArrowRight className="h-3 w-3" />
                            </Link>
                          </div>
                        }
                        cells={
                          <>
                            <TableCell>{i.client}</TableCell>
                            <TableCell className="text-right tabular-nums">{formatRupiah(i.tarif)}</TableCell>
                            <TableCell className="text-right tabular-nums">{i.inc.n > 0 ? `${i.inc.n} (${i.inc.hari} hari) · ${formatRupiah(i.inc.cost)}` : "-"}</TableCell>
                            <TableCell className="text-right font-medium tabular-nums">{formatRupiah(r.total)}</TableCell>
                          </>
                        }
                      />
                    );
                  })}
                </TableBody>
                {rows.length > 0 && (
                  <TableFooter>
                    <TableRow>
                      <TableCell colSpan={2}>Total</TableCell>
                      <TableCell className="text-right tabular-nums">{formatRupiah(pendapatan)}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatRupiah(incSum)}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatRupiah(rows.reduce((s, r) => s + r.total, 0))}</TableCell>
                    </TableRow>
                  </TableFooter>
                )}
              </Table>
              <TablePagination page={page} pages={pages} total={rows.length} onPageChange={setPage} />
            </CardContent>
          </Card>
        </div>

        {/* Tampilan khusus cetak / simpan PDF */}
        <div className="hidden print:block">
          <style>{"@media print { @page { size: A4 landscape; margin: 10mm; } }"}</style>
          <h1 className="text-base font-bold">{title}</h1>
          <p className="mb-2 text-[9px] text-gray-600">{filterText} · Dibuat {formatDate(today)}</p>
          <h2 className="mb-1 text-[10px] font-semibold">Ringkasan biaya per kategori</h2>
          <div className="mb-3 max-w-xl">
            <CategorySummaryTable compact summary={report.summary} totalCount={report.totalCount} grandTotal={report.grandTotal} />
          </div>
          <p className="mb-2 text-[9px]">
            Tarif sewa {formatRupiah(pendapatan)} · Total biaya {formatRupiah(biaya)} · Selisih {formatRupiah(pendapatan - biaya)} ·
            Estimasi biaya insiden (tidak masuk total) {formatRupiah(incSum)}
          </p>
          <h2 className="mb-1 text-[10px] font-semibold">Per kendaraan</h2>
          <CostPrintTable
            rows={rows}
            grandTotal={report.grandTotal}
            totalCount={report.totalCount}
            extra={[
              { header: "Unit PLN", value: (r) => info(r).client },
              { header: "Tarif", value: (r) => formatNumber(info(r).tarif), total: formatNumber(pendapatan) },
            ]}
          />
          <p className="mt-1 text-[8px] text-gray-500">{formatNumber(report.totalCount)} transaksi. Angka dalam Rupiah.</p>
        </div>
      </TabsContent>

      <TabsContent value="vehicle" className="mt-0">
        <VehicleReportView
          vehicleId={vehicleId}
          onVehicleChange={(id) => setQueryParams({ tab: "vehicle", vehicleId: id })}
        />
      </TabsContent>
    </Tabs>
  );
}

export default function ReportsPage() {
  return (
    <Suspense>
      <ReportsContent />
    </Suspense>
  );
}
