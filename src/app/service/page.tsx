"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Pencil, Plus, Search } from "lucide-react";
import { toast } from "sonner";
import { DeleteButton } from "@/components/delete-button";
import { GroupedEvidenceBadges, serviceEvidenceGroups } from "@/components/evidence-field";
import { FilterSelect } from "@/components/filter-select";
import { ServiceDialog } from "@/components/service-dialog";
import { ServiceBadge } from "@/components/status-badges";
import { TablePagination } from "@/components/table-pagination";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { levelRank, serviceReminder } from "@/lib/reminder";
import { useFleet } from "@/lib/store";
import { CITIES, WORKSHOP_TYPES } from "@/lib/types";
import { formatDate, formatNumber, formatRupiah } from "@/lib/utils";

const PAGE = 50;

export default function ServicePage() {
  const { vehicles, services, deleteService } = useFleet();
  const [city, setCity] = useState("");
  const [workshopType, setWorkshopType] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);

  const due = useMemo(
    () =>
      vehicles
        .filter((v) => v.status !== "Nonaktif" && v.status !== "Hilang" && (!city || v.city === city))
        .map((v) => ({ v, r: serviceReminder(v) }))
        .filter((x) => !x.r.noData && x.r.level !== "ok")
        .sort((a, b) => levelRank[a.r.level] - levelRank[b.r.level] || a.r.kmLeft - b.r.kmLeft),
    [vehicles, city],
  );

  const byId = useMemo(() => new Map(vehicles.map((v) => [v.id, v])), [vehicles]);

  const history = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...services]
      .filter((s) => {
        const v = byId.get(s.vehicleId);
        if (city && v?.city !== city) return false;
        if (workshopType && (s.workshopType ?? "") !== workshopType) return false;
        if (!q) return true;
        return (
          (v && [v.plate, v.model, v.city].some((x) => x.toLowerCase().includes(q))) ||
          s.workshop.toLowerCase().includes(q) ||
          s.notes.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [services, byId, city, workshopType, query]);

  useEffect(() => setPage(0), [city, workshopType, query]);
  const pages = Math.max(1, Math.ceil(history.length / PAGE));
  const historyView = history.slice(page * PAGE, page * PAGE + PAGE);

  return (
    <div className="grid gap-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Servis</h1>
          <p className="text-sm text-muted-foreground">Pengingat servis rutin dan riwayat servis per kendaraan.</p>
        </div>
        <ServiceDialog trigger={<Button><Plus className="h-4 w-4" />Catat servis</Button>} />
      </header>

      <div className="flex flex-wrap gap-3">
        <FilterSelect className="w-44 bg-card" value={city} onValueChange={setCity} allLabel="Semua kota" options={CITIES} ariaLabel="Filter kota" />
      </div>

      <Tabs defaultValue="reminders" className="grid gap-4">
        <TabsList className="w-fit">
          <TabsTrigger value="reminders">Pengingat servis ({formatNumber(due.length)})</TabsTrigger>
          <TabsTrigger value="history">Riwayat servis ({formatNumber(history.length)})</TabsTrigger>
        </TabsList>

        <TabsContent value="reminders">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Pengingat servis</CardTitle>
              <CardDescription>
                Kendaraan yang sudah masuk jadwal servis atau melewati batas, memakai aturan km dan bulan per proyek dan kategori.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {due.length === 0 ? (
                <p className="py-6 text-sm text-muted-foreground">Belum ada kendaraan yang mendekati jadwal servis.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Nomor polisi</TableHead>
                      <TableHead>Kota</TableHead>
                      <TableHead>Odometer</TableHead>
                      <TableHead>Jadwal berikutnya</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead><span className="sr-only">Aksi</span></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {due.map(({ v, r }) => (
                      <TableRow key={v.id}>
                        <TableCell className="font-medium">
                          <Link href={`/vehicles/${v.id}`} className="text-primary underline-offset-4 hover:underline">{v.plate}</Link>
                          <div className="text-xs font-normal text-muted-foreground">{v.model}</div>
                        </TableCell>
                        <TableCell>{v.city}</TableCell>
                        <TableCell className="tabular-nums">{formatNumber(v.odometer)} km</TableCell>
                        <TableCell>
                          {formatNumber(r.nextKm)} km
                          <div className="text-xs text-muted-foreground">
                            {r.nextDate ? formatDate(r.nextDate) : `${formatNumber(r.kmSince)} km sejak servis`}
                          </div>
                        </TableCell>
                        <TableCell><ServiceBadge r={r} /></TableCell>
                        <TableCell className="text-right">
                          <ServiceDialog vehicleId={v.id} trigger={<Button variant="outline" size="sm">Catat servis</Button>} />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="history" className="grid gap-4">
          <Card>
            <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 space-y-0">
              <div className="space-y-1">
                <CardTitle className="text-base">Riwayat servis</CardTitle>
                <CardDescription>
                  {formatNumber(history.length)} catatan ditemukan. Klik nomor polisi untuk riwayat lengkap kendaraan.
                </CardDescription>
              </div>
              <div className="flex flex-wrap gap-2">
                <FilterSelect
                  className="w-40"
                  value={workshopType}
                  onValueChange={setWorkshopType}
                  allLabel="Semua bengkel"
                  options={WORKSHOP_TYPES}
                  ariaLabel="Filter tipe bengkel"
                />
                <div className="relative w-full sm:w-64">
                  <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                  <Input
                    className="pl-9"
                    placeholder="Cari nopol, bengkel, catatan…"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Tanggal</TableHead>
                    <TableHead>Nomor polisi</TableHead>
                    <TableHead>Kota</TableHead>
                    <TableHead>Jenis</TableHead>
                    <TableHead className="text-right">Odometer</TableHead>
                    <TableHead>Bengkel</TableHead>
                    <TableHead className="text-right">Biaya</TableHead>
                    <TableHead>Catatan</TableHead>
                    <TableHead>Evidence</TableHead>
                    <TableHead><span className="sr-only">Aksi</span></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {historyView.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={10} className="py-8 text-center text-muted-foreground">
                        {services.length === 0
                          ? "Belum ada riwayat. Klik “Catat servis” setelah kendaraan selesai diservis."
                          : "Tidak ada riwayat servis yang cocok dengan pencarian."}
                      </TableCell>
                    </TableRow>
                  )}
                  {historyView.map((s) => {
                    const v = byId.get(s.vehicleId);
                    return (
                      <TableRow key={s.id}>
                        <TableCell className="whitespace-nowrap">{formatDate(s.date)}</TableCell>
                        <TableCell className="font-medium">
                          {v ? <Link href={`/vehicles/${v.id}`} className="text-primary underline-offset-4 hover:underline">{v.plate}</Link> : "-"}
                        </TableCell>
                        <TableCell>{v?.city ?? "-"}</TableCell>
                        <TableCell>{s.kind ?? "-"}</TableCell>
                        <TableCell className="text-right tabular-nums">{formatNumber(s.km)} km</TableCell>
                        <TableCell>
                          <div>{s.workshop}</div>
                          {s.workshopType && (
                            <Badge variant={s.workshopType === "Rekanan" ? "good" : "neutral"} className="mt-1">
                              {s.workshopType}
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">{formatRupiah(s.cost)}</TableCell>
                        <TableCell className="max-w-56 truncate text-muted-foreground">{s.notes}</TableCell>
                        <TableCell><GroupedEvidenceBadges groups={serviceEvidenceGroups(s)} title={`Evidence servis ${v?.plate ?? ""}`} /></TableCell>
                        <TableCell>
                          <div className="flex justify-end gap-1">
                            <ServiceDialog
                              record={s}
                              trigger={
                                <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Edit riwayat servis">
                                  <Pencil className="h-3.5 w-3.5" />
                                </Button>
                              }
                            />
                            <DeleteButton
                              title="Hapus riwayat servis?"
                              description={`Catatan servis ${v?.plate ?? ""} tanggal ${formatDate(s.date)} akan dihapus.`}
                              onConfirm={async () => {
                                if (!(await deleteService(s.id))) return;
                                toast.success("Riwayat servis dihapus.");
                              }}
                            />
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
          <TablePagination page={page} pages={pages} total={history.length} onPageChange={setPage} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
