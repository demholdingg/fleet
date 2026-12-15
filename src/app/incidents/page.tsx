"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Pencil, Plus, Search } from "lucide-react";
import { toast } from "sonner";
import { DeleteButton } from "@/components/delete-button";
import { IncidentDialog } from "@/components/entity-dialogs";
import { EvidenceBadges } from "@/components/evidence-field";
import { FilterSelect } from "@/components/filter-select";
import { TablePagination } from "@/components/table-pagination";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useFleet } from "@/lib/store";
import { CITIES, INCIDENT_STATUSES, type IncidentStatus } from "@/lib/types";
import { daysBetween, formatDate, formatRupiah, toISODate } from "@/lib/utils";

const PAGE = 50;

export default function IncidentsPage() {
  const { vehicles, incidents, updateIncidentStatus, deleteIncident } = useFleet();
  const [query, setQuery] = useState("");
  const [city, setCity] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(0);
  const byId = useMemo(() => new Map(vehicles.map((v) => [v.id, v])), [vehicles]);
  const today = toISODate(new Date());

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return incidents
      .filter((i) => {
        const v = byId.get(i.vehicleId);
        if (city && v?.city !== city) return false;
        if (statusFilter && i.status !== statusFilter) return false;
        if (q && ![v?.plate ?? "", i.description, i.type].some((x) => x.toLowerCase().includes(q))) return false;
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [incidents, byId, city, statusFilter, query]);

  useEffect(() => setPage(0), [query, city, statusFilter]);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const view = rows.slice(page * PAGE, page * PAGE + PAGE);

  const open = rows.filter((i) => i.status !== "Selesai").length;
  const totalCost = rows.reduce((s, i) => s + i.cost, 0);

  return (
    <div className="grid gap-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Insiden</h1>
          <p className="text-sm text-muted-foreground">
            {rows.length} laporan, {open} belum selesai, estimasi biaya {formatRupiah(totalCost)}.
          </p>
        </div>
        <IncidentDialog trigger={<Button><Plus className="h-4 w-4" />Lapor insiden</Button>} />
      </header>

      <div className="flex flex-wrap gap-3">
        <div className="relative min-w-56 flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
          <Input className="bg-card pl-9" placeholder="Cari nopol, jenis, uraian…" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <FilterSelect className="w-44 bg-card" value={city} onValueChange={setCity} allLabel="Semua kota" options={CITIES} ariaLabel="Filter kota" />
        <FilterSelect className="w-44 bg-card" value={statusFilter} onValueChange={setStatusFilter} allLabel="Semua status" options={INCIDENT_STATUSES} ariaLabel="Filter status insiden" />
      </div>

      <Card>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Tanggal</TableHead>
              <TableHead>Kendaraan</TableHead>
              <TableHead>Jenis</TableHead>
              <TableHead>Uraian</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Lama penanganan</TableHead>
              <TableHead className="text-right">Biaya</TableHead>
              <TableHead>Klaim</TableHead>
              <TableHead>Evidence</TableHead>
              <TableHead><span className="sr-only">Aksi</span></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {view.length === 0 && (
              <TableRow><TableCell colSpan={10} className="py-10 text-center text-muted-foreground">Belum ada laporan insiden yang cocok.</TableCell></TableRow>
            )}
            {view.map((i) => {
              const v = byId.get(i.vehicleId);
              const days = Math.max(0, daysBetween(i.date, i.resolvedDate ?? today));
              return (
                <TableRow key={i.id}>
                  <TableCell className="whitespace-nowrap">{formatDate(i.date)}</TableCell>
                  <TableCell className="font-medium">
                    {v ? <Link href={`/vehicles/${v.id}`} className="text-primary underline-offset-4 hover:underline">{v.plate}</Link> : "-"}
                    <div className="text-xs font-normal text-muted-foreground">{v?.city}</div>
                  </TableCell>
                  <TableCell>{i.type}</TableCell>
                  <TableCell className="max-w-64">{i.description}</TableCell>
                  <TableCell>
                    <Select
                      value={i.status}
                      onValueChange={async (val) => {
                        if (!(await updateIncidentStatus(i.id, val as IncidentStatus))) return;
                        toast.success(`Status insiden ${v?.plate ?? ""} diubah ke ${val}.`);
                      }}
                    >
                      <SelectTrigger className="h-8 w-32 text-xs" aria-label={`Status insiden ${v?.plate ?? ""}`}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {INCIDENT_STATUSES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{days} hari</TableCell>
                  <TableCell className="text-right tabular-nums">{formatRupiah(i.cost)}</TableCell>
                  <TableCell>{i.insuranceClaim ? <Badge variant="warn">Klaim</Badge> : <span className="text-muted-foreground">-</span>}</TableCell>
                  <TableCell><EvidenceBadges ids={i.evidenceIds} title={`Evidence insiden ${v?.plate ?? ""}`} /></TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1">
                      <IncidentDialog
                        incident={i}
                        trigger={
                          <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Edit insiden ${v?.plate ?? ""}`}>
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                        }
                      />
                      <DeleteButton
                        title="Hapus laporan insiden?"
                        description={`Laporan ${i.type} untuk ${v?.plate ?? "-"} akan dihapus.`}
                        onConfirm={async () => {
                          if (!(await deleteIncident(i.id))) return;
                          toast.success("Laporan insiden dihapus.");
                        }}
                      />
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </Card>

      <TablePagination page={page} pages={pages} total={rows.length} onPageChange={setPage} />
    </div>
  );
}
