"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { Pencil, Plus, Search } from "lucide-react";
import { toast } from "sonner";
import { DeleteButton } from "@/components/delete-button";
import { DocumentDialog } from "@/components/entity-dialogs";
import { EvidenceBadges } from "@/components/evidence-field";
import { FilterSelect } from "@/components/filter-select";
import { LevelBadge } from "@/components/status-badges";
import { TablePagination } from "@/components/table-pagination";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { latestDocuments } from "@/lib/alerts";
import { DOC_SOON_DAYS, daysUntil, expiryLevel, expiryText } from "@/lib/reminder";
import { useFleet } from "@/lib/store";
import { CITIES, DOC_TYPES } from "@/lib/types";
import { formatDate } from "@/lib/utils";

const PAGE = 50;

const LEVEL_OPTIONS = [
  { value: "overdue", label: "Lewat jatuh tempo" },
  { value: "soon", label: `Segera (<= ${DOC_SOON_DAYS} hari)` },
  { value: "ok", label: "Masih berlaku" },
];

function DocumentsContent() {
  const { vehicles, documents, deleteDocument } = useFleet();
  const searchParams = useSearchParams();
  const [query, setQuery] = useState("");
  const [city, setCity] = useState(() => searchParams.get("city") ?? "");
  const [type, setType] = useState("");
  const [levelFilter, setLevelFilter] = useState("");
  const [page, setPage] = useState(0);

  const byId = useMemo(() => new Map(vehicles.map((v) => [v.id, v])), [vehicles]);
  const current = useMemo(() => new Set([...latestDocuments(documents).values()].map((d) => d.id)), [documents]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return documents
      .filter((d) => {
        const v = byId.get(d.vehicleId);
        if (city && v?.city !== city) return false;
        if (type && d.type !== type) return false;
        if (levelFilter) {
          if (!current.has(d.id)) return false;
          const lv = expiryLevel(daysUntil(d.expiry), DOC_SOON_DAYS);
          if (lv !== levelFilter) return false;
        }
        if (q && ![v?.plate ?? "", d.number, d.holder, d.type].some((x) => x.toLowerCase().includes(q))) {
          return false;
        }
        return true;
      })
      .sort((a, b) => a.expiry.localeCompare(b.expiry));
  }, [documents, byId, city, type, levelFilter, current, query]);

  useEffect(() => setPage(0), [query, city, type, levelFilter]);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const view = rows.slice(page * PAGE, page * PAGE + PAGE);

  return (
    <div className="grid gap-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Dokumen</h1>
          <p className="text-sm text-muted-foreground">STNK tahunan, STNK 5 tahunan, KIR, asuransi, dan SIM driver beserta masa berlakunya.</p>
        </div>
        <DocumentDialog trigger={<Button><Plus className="h-4 w-4" />Tambah dokumen</Button>} />
      </header>

      <div className="flex flex-wrap gap-3">
        <div className="relative min-w-56 flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
          <Input className="bg-card pl-9" placeholder="Cari nopol, nomor, pemegang…" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <FilterSelect className="w-44 bg-card" value={city} onValueChange={setCity} allLabel="Semua kota" options={CITIES} ariaLabel="Filter kota" />
        <FilterSelect className="w-48 bg-card" value={type} onValueChange={setType} allLabel="Semua jenis" options={DOC_TYPES} ariaLabel="Filter jenis" />
        <FilterSelect className="w-48 bg-card" value={levelFilter} onValueChange={setLevelFilter} allLabel="Semua status" options={LEVEL_OPTIONS} ariaLabel="Filter status berlaku" />
      </div>

      <Card>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Kendaraan</TableHead>
              <TableHead>Jenis</TableHead>
              <TableHead>Nomor</TableHead>
              <TableHead>Pemegang</TableHead>
              <TableHead>Berlaku sampai</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Scan / Evidence</TableHead>
              <TableHead><span className="sr-only">Aksi</span></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {view.length === 0 && (
              <TableRow><TableCell colSpan={8} className="py-10 text-center text-muted-foreground">Belum ada dokumen yang cocok. Tambahkan dokumen atau ubah filter.</TableCell></TableRow>
            )}
            {view.map((d) => {
              const v = byId.get(d.vehicleId);
              const days = daysUntil(d.expiry);
              return (
                <TableRow key={d.id}>
                  <TableCell className="font-medium">
                    {v ? <Link href={`/vehicles/${v.id}`} className="text-primary underline-offset-4 hover:underline">{v.plate}</Link> : "-"}
                    <div className="text-xs font-normal text-muted-foreground">{v?.city}</div>
                  </TableCell>
                  <TableCell>{d.type}</TableCell>
                  <TableCell>{d.number || "-"}</TableCell>
                  <TableCell>{d.holder || "-"}</TableCell>
                  <TableCell className="whitespace-nowrap">{formatDate(d.expiry)}</TableCell>
                  <TableCell>
                    {current.has(d.id)
                      ? <LevelBadge level={expiryLevel(days, DOC_SOON_DAYS)}>{expiryText(days)}</LevelBadge>
                      : <Badge>Sudah diganti</Badge>}
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {/^https?:\/\//.test(d.link) && (
                        <a href={d.link} target="_blank" rel="noreferrer" className="text-sm text-primary underline">Buka tautan</a>
                      )}
                      {d.evidenceIds?.length ? (
                        <EvidenceBadges ids={d.evidenceIds} title={`Scan ${d.type} (${v?.plate ?? "-"})`} />
                      ) : (!/^https?:\/\//.test(d.link) && <span className="text-muted-foreground">-</span>)}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      <DocumentDialog
                        doc={d}
                        trigger={
                          <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Edit dokumen ${d.type}`}>
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                        }
                      />
                      <DeleteButton
                        title={`Hapus dokumen ${d.type}?`}
                        description={`Dokumen ${d.type} untuk ${v?.plate ?? "-"} akan dihapus.`}
                        onConfirm={async () => {
                          if (!(await deleteDocument(d.id))) return;
                          toast.success(`Dokumen ${d.type} dihapus.`);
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

export default function DocumentsPage() {
  return (
    <Suspense>
      <DocumentsContent />
    </Suspense>
  );
}
