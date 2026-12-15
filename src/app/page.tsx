"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowRight, Wrench } from "lucide-react";
import { FilterSelect } from "@/components/filter-select";
import { ServiceDialog } from "@/components/service-dialog";
import { LevelBadge } from "@/components/status-badges";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { buildAlerts, type AlertKind } from "@/lib/alerts";
import { serviceReminder } from "@/lib/reminder";
import { useFleet } from "@/lib/store";
import { CITIES, PROJECTS, projectOf } from "@/lib/types";
import { cn, formatNumber } from "@/lib/utils";

const KINDS: AlertKind[] = ["Servis", "Pajak", "Dokumen", "Kontrak"];

export default function DashboardPage() {
  const { vehicles, documents, contracts, incidents } = useFleet();
  const [project, setProject] = useState("");
  const [city, setCity] = useState("");
  const [kind, setKind] = useState("");

  const cityOptions = useMemo(
    () => (project ? CITIES.filter((c) => projectOf(c) === project) : CITIES),
    [project],
  );

  const scoped = useMemo(
    () => vehicles.filter((v) => (!project || v.project === project) && (!city || v.city === city)),
    [vehicles, project, city],
  );
  const alerts = useMemo(() => buildAlerts(scoped, documents, contracts), [scoped, documents, contracts]);

  const perCity = useMemo(
    () =>
      CITIES.map((c) => {
        const list = scoped.filter((v) => v.city === c);
        const live = list.filter((v) => v.status !== "Nonaktif" && v.status !== "Hilang");
        const r = live.map((v) => serviceReminder(v));
        return {
          city: c,
          mobil: list.filter((v) => v.category === "Mobil").length,
          motor: list.filter((v) => v.category === "Motor").length,
          segera: r.filter((x) => !x.noData && x.level === "overdue").length,
          jadwal: r.filter((x) => !x.noData && x.level === "soon").length,
          nodata: r.filter((x) => x.noData).length,
        };
      }).filter((c) => c.mobil + c.motor > 0),
    [scoped],
  );

  const sum = (f: (c: (typeof perCity)[number]) => number) => perCity.reduce((s, c) => s + f(c), 0);
  const ids = new Set(scoped.map((v) => v.id));
  const openIncidents = incidents.filter((i) => ids.has(i.vehicleId) && i.status !== "Selesai").length;
  const docOver = alerts.filter((a) => (a.kind === "Pajak" || a.kind === "Dokumen") && a.level === "overdue").length;
  const shown = alerts.filter((a) => !kind || a.kind === kind);

  const vehiclesHref = (extra: Record<string, string>) => {
    const p = new URLSearchParams();
    if (project) p.set("project", project);
    if (city) p.set("city", city);
    for (const [k, v] of Object.entries(extra)) if (v) p.set(k, v);
    const qs = p.toString();
    return `/vehicles${qs ? `?${qs}` : ""}`;
  };

  const cards = [
    {
      label: "Total armada",
      value: sum((c) => c.mobil + c.motor),
      hint: `${sum((c) => c.mobil)} mobil · ${sum((c) => c.motor)} motor`,
      href: vehiclesHref({}),
    },
    {
      label: "Segera servis",
      value: sum((c) => c.segera),
      hint: "melewati batas km atau bulan",
      danger: sum((c) => c.segera) > 0,
      href: vehiclesHref({ svc: "segera" }),
    },
    {
      label: "Jadwal servis",
      value: sum((c) => c.jadwal),
      hint: "sudah waktunya dijadwalkan",
      warn: sum((c) => c.jadwal) > 0,
      href: vehiclesHref({ svc: "jadwal" }),
    },
    {
      label: "Pajak & dokumen lewat",
      value: docOver,
      hint: "pajak, STNK, KIR, asuransi",
      danger: docOver > 0,
      href: `/documents${city ? `?city=${encodeURIComponent(city)}` : ""}`,
    },
    {
      label: "Belum ada data servis",
      value: sum((c) => c.nodata),
      hint: `${openIncidents} insiden belum selesai`,
      href: vehiclesHref({ svc: "nodata" }),
    },
  ];

  const allActionHref =
    kind === "Servis"
      ? "/service"
      : kind === "Dokumen"
        ? "/documents"
        : kind === "Kontrak"
          ? "/contracts"
          : vehiclesHref({});

  return (
    <div className="grid gap-6">
      {vehicles.length === 0 && (
        <Card className="border-dashed">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 p-5">
            <div>
              <p className="font-semibold">Belum ada data</p>
              <p className="text-sm text-muted-foreground">Mulai dengan menambahkan kendaraan. Kontrak, dokumen, servis, dan biaya dicatat per kendaraan.</p>
            </div>
            <Link href="/vehicles" className="inline-flex h-9 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90">Tambah kendaraan</Link>
          </CardContent>
        </Card>
      )}
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
          <p className="text-sm text-muted-foreground">Kondisi armada dan jadwal yang perlu ditindak. Klik kartu atau kota untuk melihat unit terkait.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <FilterSelect
            className="w-40 bg-card"
            value={project}
            onValueChange={(v) => {
              setProject(v);
              if (v && city && projectOf(city) !== v) setCity("");
            }}
            allLabel="Semua proyek"
            options={PROJECTS}
            ariaLabel="Filter proyek"
          />
          <FilterSelect
            className="w-44 bg-card"
            value={city}
            onValueChange={setCity}
            allLabel="Semua kota"
            options={cityOptions}
            ariaLabel="Filter kota"
          />
        </div>
      </header>

      <section className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        {cards.map((c) => (
          <Link key={c.label} href={c.href} className="group block">
            <Card className="h-full transition-colors group-hover:border-primary/50 group-hover:bg-accent/20">
              <CardContent className="p-5">
                <div className="flex items-center justify-between gap-1">
                  <p className="text-sm text-muted-foreground">{c.label}</p>
                  <ArrowRight className="h-3.5 w-3.5 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
                </div>
                <p className={cn("mt-1 text-3xl font-semibold tabular-nums", c.danger && "text-danger", c.warn && "text-warn")}>
                  {formatNumber(c.value)}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">{c.hint}</p>
              </CardContent>
            </Card>
          </Link>
        ))}
      </section>

      <section className="grid gap-6 xl:grid-cols-5">
        <Card className="xl:col-span-3">
          <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 space-y-0">
            <div className="space-y-1">
              <CardTitle className="text-base">Perlu tindakan</CardTitle>
              <CardDescription>
                10 teratas dari {formatNumber(shown.length)} peringatan, yang paling terlambat lebih dulu.
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <FilterSelect
                className="w-40"
                value={kind}
                onValueChange={setKind}
                allLabel="Semua jenis"
                options={KINDS}
                ariaLabel="Filter jenis peringatan"
              />
              <Button asChild variant="outline" size="sm">
                <Link href={allActionHref}>Lihat semua</Link>
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {shown.length === 0 ? (
              <p className="py-6 text-sm text-muted-foreground">Tidak ada peringatan untuk filter ini.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nomor polisi</TableHead>
                    <TableHead>Lokasi</TableHead>
                    <TableHead>Jenis</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right"><span className="sr-only">Aksi</span></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {shown.slice(0, 10).map((a) => (
                    <TableRow key={a.id}>
                      <TableCell className="font-medium">
                        <Link href={`/vehicles/${a.vehicleId}`} className="text-primary underline-offset-4 hover:underline">
                          {a.plate}
                        </Link>
                      </TableCell>
                      <TableCell>{a.city}</TableCell>
                      <TableCell>{a.kind}</TableCell>
                      <TableCell><LevelBadge level={a.level}>{a.label}</LevelBadge></TableCell>
                      <TableCell className="text-right">
                        {a.kind === "Servis" ? (
                          <ServiceDialog
                            vehicleId={a.vehicleId}
                            trigger={
                              <Button variant="outline" size="sm">
                                <Wrench className="h-3.5 w-3.5" />Catat
                              </Button>
                            }
                          />
                        ) : (
                          <Button asChild variant="ghost" size="sm">
                            <Link href={`/vehicles/${a.vehicleId}`}>Detail</Link>
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">Per lokasi</CardTitle>
            <CardDescription>Klik kota untuk melihat daftar kendaraannya (tidak termasuk nonaktif/hilang).</CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Lokasi</TableHead>
                  <TableHead className="text-right">Mobil</TableHead>
                  <TableHead className="text-right">Motor</TableHead>
                  <TableHead className="text-right">Segera</TableHead>
                  <TableHead className="text-right">Jadwal</TableHead>
                  <TableHead className="text-right">Tanpa data</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {perCity.map((c) => (
                  <TableRow key={c.city}>
                    <TableCell className="font-medium">
                      <Link
                        href={`/vehicles?city=${encodeURIComponent(c.city)}`}
                        className="text-primary underline-offset-4 hover:underline"
                      >
                        {c.city}
                      </Link>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{c.mobil}</TableCell>
                    <TableCell className="text-right tabular-nums">{c.motor}</TableCell>
                    <TableCell className={cn("text-right tabular-nums", c.segera > 0 && "font-medium text-danger")}>{c.segera}</TableCell>
                    <TableCell className={cn("text-right tabular-nums", c.jadwal > 0 && "font-medium text-warn")}>{c.jadwal}</TableCell>
                    <TableCell className="text-right tabular-nums text-muted-foreground">{c.nodata}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
