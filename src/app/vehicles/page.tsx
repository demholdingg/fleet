"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { Pencil, Plus, RotateCcw, Search, Wrench } from "lucide-react";
import { FilterSelect } from "@/components/filter-select";
import { OdometerDialog } from "@/components/odometer-dialog";
import { ServiceDialog } from "@/components/service-dialog";
import { LevelBadge, ServiceBadge, StatusBadge, taxLabel } from "@/components/status-badges";
import { TablePagination } from "@/components/table-pagination";
import { VehicleDialog } from "@/components/vehicle-dialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { serviceReminder, taxReminder } from "@/lib/reminder";
import { useFleet } from "@/lib/store";
import { CATEGORIES, CITIES, PROJECTS, STATUSES } from "@/lib/types";
import { formatDate, formatNumber } from "@/lib/utils";

const PAGE = 50;

const SVC_OPTIONS = [
  { value: "segera", label: "Segera servis" },
  { value: "jadwal", label: "Jadwal servis" },
  { value: "aman", label: "Aman" },
  { value: "nodata", label: "Belum ada data" },
];

const SORT_OPTIONS = [
  { value: "km-desc", label: "Km sejak servis terbanyak" },
  { value: "odo-desc", label: "Odometer tertinggi" },
  { value: "tax-asc", label: "Pajak terdekat" },
  { value: "plate-asc", label: "Nomor polisi A–Z" },
];

function VehiclesContent() {
  const { vehicles } = useFleet();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [q, setQ] = useState(() => searchParams.get("q") ?? "");
  const project = searchParams.get("project") ?? "";
  const city = searchParams.get("city") ?? "";
  const category = searchParams.get("category") ?? "";
  const status = searchParams.get("status") ?? "";
  const svc = searchParams.get("svc") ?? "";
  const sort = searchParams.get("sort") ?? "";
  const [page, setPage] = useState(0);

  const setParam = (key: string, val: string) => {
    const next = new URLSearchParams(searchParams.toString());
    if (val) next.set(key, val);
    else next.delete(key);
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      const cur = searchParams.get("q") ?? "";
      if (q !== cur) setParam("q", q.trim());
    }, 200);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const hasFilters = !!(q || project || city || category || status || svc || sort);
  const resetFilters = () => {
    setQ("");
    router.replace(pathname, { scroll: false });
  };

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    const filtered = vehicles.filter((v) => {
      if (project && v.project !== project) return false;
      if (city && v.city !== city) return false;
      if (category && v.category !== category) return false;
      if (status && v.status !== status) return false;
      if (s && ![v.plate, v.model, v.pic].some((x) => x.toLowerCase().includes(s))) return false;
      if (svc) {
        const r = serviceReminder(v);
        const key = r.noData ? "nodata" : r.level === "overdue" ? "segera" : r.level === "soon" ? "jadwal" : "aman";
        if (key !== svc) return false;
      }
      return true;
    });

    if (!sort) return filtered;
    return [...filtered].sort((a, b) => {
      if (sort === "km-desc") return serviceReminder(b).kmSince - serviceReminder(a).kmSince;
      if (sort === "odo-desc") return b.odometer - a.odometer;
      if (sort === "tax-asc") return taxReminder(a).daysLeft - taxReminder(b).daysLeft;
      if (sort === "plate-asc") return a.plate.localeCompare(b.plate);
      return 0;
    });
  }, [vehicles, q, project, city, category, status, svc, sort]);

  useEffect(() => setPage(0), [q, project, city, category, status, svc, sort]);
  const pages = Math.max(1, Math.ceil(list.length / PAGE));
  const view = list.slice(page * PAGE, page * PAGE + PAGE);
  const currentQs = searchParams.toString();
  const detailHref = (id: string) =>
    currentQs ? `/vehicles/${id}?back=${encodeURIComponent(`${pathname}?${currentQs}`)}` : `/vehicles/${id}`;

  return (
    <div className="grid gap-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Kendaraan</h1>
          <p className="text-sm text-muted-foreground">{formatNumber(list.length)} dari {formatNumber(vehicles.length)} kendaraan.</p>
        </div>
        <VehicleDialog trigger={<Button><Plus className="h-4 w-4" />Tambah kendaraan</Button>} />
      </header>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-56 flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
          <Input className="bg-card pl-9" placeholder="Cari nopol, kendaraan, unit" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <FilterSelect className="w-36 bg-card" value={project} onValueChange={(v) => setParam("project", v)} allLabel="Semua proyek" options={PROJECTS} ariaLabel="Filter proyek" />
        <FilterSelect className="w-40 bg-card" value={city} onValueChange={(v) => setParam("city", v)} allLabel="Semua lokasi" options={CITIES} ariaLabel="Filter lokasi" />
        <FilterSelect className="w-36 bg-card" value={category} onValueChange={(v) => setParam("category", v)} allLabel="Mobil & motor" options={CATEGORIES} ariaLabel="Filter kategori" />
        <FilterSelect className="w-36 bg-card" value={status} onValueChange={(v) => setParam("status", v)} allLabel="Semua status" options={STATUSES} ariaLabel="Filter status" />
        <FilterSelect className="w-44 bg-card" value={svc} onValueChange={(v) => setParam("svc", v)} allLabel="Semua status servis" options={SVC_OPTIONS} ariaLabel="Filter status servis" />
        <FilterSelect className="w-48 bg-card" value={sort} onValueChange={(v) => setParam("sort", v)} allLabel="Urutan default" options={SORT_OPTIONS} ariaLabel="Urutkan kendaraan" />
        {hasFilters && (
          <Button variant="ghost" size="sm" onClick={resetFilters}>
            <RotateCcw className="h-3.5 w-3.5" />Reset filter
          </Button>
        )}
      </div>

      <Card>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nomor polisi</TableHead>
              <TableHead>Kendaraan</TableHead>
              <TableHead>Lokasi</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Odometer</TableHead>
              <TableHead>Servis</TableHead>
              <TableHead>Pajak</TableHead>
              <TableHead><span className="sr-only">Aksi</span></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {view.length === 0 && (
              <TableRow>
                <TableCell colSpan={8} className="py-10 text-center text-muted-foreground">
                  Tidak ada kendaraan yang cocok. Ubah kata kunci atau filter.
                </TableCell>
              </TableRow>
            )}
            {view.map((v) => {
              const s = serviceReminder(v);
              const t = taxReminder(v);
              return (
                <TableRow key={v.id}>
                  <TableCell className="font-medium">
                    <Link href={detailHref(v.id)} className="text-primary underline-offset-4 hover:underline">{v.plate}</Link>
                  </TableCell>
                  <TableCell>
                    <div>{v.model}</div>
                    <div className="text-xs text-muted-foreground">{v.category} · {v.pic}</div>
                  </TableCell>
                  <TableCell>
                    {v.city}
                    <div className="text-xs text-muted-foreground">{v.project.replace("Project ", "")}</div>
                  </TableCell>
                  <TableCell><StatusBadge status={v.status} /></TableCell>
                  <TableCell className="text-right tabular-nums">{formatNumber(v.odometer)} km</TableCell>
                  <TableCell>
                    <ServiceBadge r={s} />
                    <div className="mt-1 text-xs text-muted-foreground">
                      {s.noData
                        ? "Isi servis terakhir"
                        : `${formatNumber(s.kmSince)} km sejak servis${s.nextDate ? " · " + formatDate(s.nextDate) : ""}`}
                    </div>
                  </TableCell>
                  <TableCell>
                    {v.taxDate ? (
                      <>
                        <LevelBadge level={t.level}>{taxLabel(t)}</LevelBadge>
                        <div className="mt-1 text-xs text-muted-foreground">{formatDate(v.taxDate)}</div>
                      </>
                    ) : <span className="text-muted-foreground">-</span>}
                  </TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      <OdometerDialog vehicle={v} />
                      <VehicleDialog
                        vehicle={v}
                        trigger={
                          <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Edit ${v.plate}`}>
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                        }
                      />
                      <Button asChild variant="ghost" size="sm">
                        <Link href={detailHref(v.id)}>Riwayat</Link>
                      </Button>
                      <ServiceDialog vehicleId={v.id} trigger={<Button variant="outline" size="sm"><Wrench className="h-4 w-4" />Catat servis</Button>} />
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </Card>

      <TablePagination page={page} pages={pages} total={list.length} onPageChange={setPage} />
    </div>
  );
}

export default function VehiclesPage() {
  return (
    <Suspense>
      <VehiclesContent />
    </Suspense>
  );
}
