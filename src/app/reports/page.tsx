"use client";

import { useMemo, useState } from "react";
import { Download, Printer } from "lucide-react";
import { FilterSelect } from "@/components/filter-select";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useFleet } from "@/lib/store";
import { CITIES, PROJECTS } from "@/lib/types";
import { daysBetween, downloadCSV, formatMonth, formatRupiah, toISODate } from "@/lib/utils";

export default function ReportsPage() {
  const { vehicles, services, contracts, incidents, expenses } = useFleet();
  const [month, setMonth] = useState(() => toISODate(new Date()).slice(0, 7));
  const [project, setProject] = useState("");
  const [city, setCity] = useState("");
  const [client, setClient] = useState("");

  const clients = useMemo(() => [...new Set(contracts.map((c) => c.client))].sort(), [contracts]);
  const today = toISODate(new Date());

  const rows = useMemo(() => {
    const start = `${month}-01`;
    const end = `${month}-31`;
    const inMonth = (d: string) => d.startsWith(month);
    return vehicles
      .filter((v) => (!city || v.city === city) && (!project || v.project === project))
      .map((v) => {
        const c = contracts.find((k) => k.vehicleId === v.id && k.start <= end && k.end >= start);
        const svc = services.filter((s) => s.vehicleId === v.id && inMonth(s.date));
        const exp = expenses.filter((e) => e.vehicleId === v.id && inMonth(e.date));
        const inc = incidents.filter((i) => i.vehicleId === v.id && inMonth(i.date));
        const biayaServis = svc.reduce((s, x) => s + x.cost, 0);
        const bbm = exp.filter((e) => e.category === "BBM / Operasional").reduce((s, x) => s + x.amount, 0);
        const lain = exp.filter((e) => e.category !== "BBM / Operasional").reduce((s, x) => s + x.amount, 0);
        const biayaInsiden = inc.reduce((s, x) => s + x.cost, 0);
        const hari = inc.reduce((s, x) => s + Math.max(0, daysBetween(x.date, x.resolvedDate ?? today)), 0);
        return {
          v, client: c?.client ?? "-", tarif: c?.monthlyRate ?? 0,
          servisN: svc.length, biayaServis, bbm, lain, insidenN: inc.length, hari, biayaInsiden,
          total: biayaServis + bbm + lain + biayaInsiden,
        };
      })
      .filter((r) => !client || r.client === client);
  }, [vehicles, contracts, services, expenses, incidents, month, project, city, client, today]);

  const sum = (f: (r: (typeof rows)[number]) => number) => rows.reduce((s, r) => s + f(r), 0);
  const pendapatan = sum((r) => r.tarif);
  const biaya = sum((r) => r.total);

  const title = `Laporan bulanan ${formatMonth(month)}${city ? ` · ${city}` : ""}${client ? ` · ${client}` : ""}`;

  function exportCSV() {
    downloadCSV(`laporan-armada-${month}${city ? "-" + city.toLowerCase() : ""}.csv`, [
      ["Nopol", "Kendaraan", "Kota", "Unit PLN", "Tarif sewa", "Jumlah servis", "Biaya servis", "BBM", "Ban/sparepart/lainnya", "Jumlah insiden", "Hari penanganan", "Biaya insiden", "Total biaya"],
      ...rows.map((r) => [r.v.plate, r.v.model, r.v.city, r.client, r.tarif, r.servisN, r.biayaServis, r.bbm, r.lain, r.insidenN, r.hari, r.biayaInsiden, r.total]),
      ["TOTAL", "", "", "", pendapatan, sum((r) => r.servisN), sum((r) => r.biayaServis), sum((r) => r.bbm), sum((r) => r.lain), sum((r) => r.insidenN), sum((r) => r.hari), sum((r) => r.biayaInsiden), biaya],
    ]);
  }

  return (
    <div className="grid gap-6">
      <header className="flex flex-wrap items-end justify-between gap-3 print:hidden">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Laporan</h1>
          <p className="text-sm text-muted-foreground">Rekap bulanan per kota atau unit PLN. Unduh untuk Excel atau cetak sebagai PDF.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={exportCSV} disabled={rows.length === 0}><Download className="h-4 w-4" />Unduh Excel (CSV)</Button>
          <Button onClick={() => window.print()} disabled={rows.length === 0}><Printer className="h-4 w-4" />Cetak / simpan PDF</Button>
        </div>
      </header>

      <div className="flex flex-wrap gap-3 print:hidden">
        <Input type="month" className="w-44 bg-card" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} aria-label="Bulan" />
        <FilterSelect className="w-40 bg-card" value={project} onValueChange={setProject} allLabel="Semua proyek" options={PROJECTS} ariaLabel="Filter proyek" />
        <FilterSelect className="w-44 bg-card" value={city} onValueChange={setCity} allLabel="Semua kota" options={CITIES} ariaLabel="Filter kota" />
        <FilterSelect className="w-52 bg-card" value={client} onValueChange={setClient} allLabel="Semua unit PLN" options={clients} ariaLabel="Filter unit PLN" />
      </div>

      <h2 className="hidden text-lg font-semibold print:block">{title}</h2>

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {[
          { label: "Tarif sewa bulan ini", value: formatRupiah(pendapatan) },
          { label: "Total biaya", value: formatRupiah(biaya) },
          { label: "Selisih tarif dan biaya", value: formatRupiah(pendapatan - biaya), danger: pendapatan - biaya < 0 },
        ].map((c) => (
          <Card key={c.label}>
            <CardContent className="p-5">
              <p className="text-sm text-muted-foreground">{c.label}</p>
              <p className={`mt-1 text-2xl font-semibold tabular-nums ${c.danger ? "text-danger" : ""}`}>{c.value}</p>
            </CardContent>
          </Card>
        ))}
      </section>

      <Card>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Kendaraan</TableHead>
              <TableHead>Unit PLN</TableHead>
              <TableHead className="text-right">Tarif</TableHead>
              <TableHead className="text-right">Servis</TableHead>
              <TableHead className="text-right">BBM</TableHead>
              <TableHead className="text-right">Ban/sparepart/lain</TableHead>
              <TableHead className="text-right">Insiden</TableHead>
              <TableHead className="text-right">Total biaya</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 && (
              <TableRow><TableCell colSpan={8} className="py-10 text-center text-muted-foreground">Tidak ada data untuk filter ini.</TableCell></TableRow>
            )}
            {rows.map((r) => (
              <TableRow key={r.v.id}>
                <TableCell className="font-medium">
                  {r.v.plate}
                  <div className="text-xs font-normal text-muted-foreground">{r.v.model} · {r.v.city}</div>
                </TableCell>
                <TableCell>{r.client}</TableCell>
                <TableCell className="text-right tabular-nums">{formatRupiah(r.tarif)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatRupiah(r.biayaServis)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatRupiah(r.bbm)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatRupiah(r.lain)}</TableCell>
                <TableCell className="text-right tabular-nums">{r.insidenN > 0 ? `${r.insidenN} (${r.hari} hari) · ${formatRupiah(r.biayaInsiden)}` : "-"}</TableCell>
                <TableCell className="text-right font-medium tabular-nums">{formatRupiah(r.total)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
          {rows.length > 0 && (
            <TableFooter>
              <TableRow>
                <TableCell colSpan={2}>Total</TableCell>
                <TableCell className="text-right tabular-nums">{formatRupiah(pendapatan)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatRupiah(sum((r) => r.biayaServis))}</TableCell>
                <TableCell className="text-right tabular-nums">{formatRupiah(sum((r) => r.bbm))}</TableCell>
                <TableCell className="text-right tabular-nums">{formatRupiah(sum((r) => r.lain))}</TableCell>
                <TableCell className="text-right tabular-nums">{formatRupiah(sum((r) => r.biayaInsiden))}</TableCell>
                <TableCell className="text-right tabular-nums">{formatRupiah(biaya)}</TableCell>
              </TableRow>
            </TableFooter>
          )}
        </Table>
      </Card>
    </div>
  );
}
