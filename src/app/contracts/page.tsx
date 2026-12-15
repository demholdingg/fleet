"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Pencil, Plus, Search } from "lucide-react";
import { toast } from "sonner";
import { DeleteButton } from "@/components/delete-button";
import { ContractDialog } from "@/components/entity-dialogs";
import { FilterSelect } from "@/components/filter-select";
import { TablePagination } from "@/components/table-pagination";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { activeContract } from "@/lib/alerts";
import { CONTRACT_SOON_DAYS, daysUntil } from "@/lib/reminder";
import { useFleet } from "@/lib/store";
import { CITIES, type Contract } from "@/lib/types";
import { formatDate, formatNumber, formatRupiah, toISODate } from "@/lib/utils";

const PAGE = 50;

type StatusKey = "active" | "soon" | "ended" | "upcoming";
const STATUS_OPTIONS = [
  { value: "active", label: "Berjalan" },
  { value: "soon", label: `Berakhir <= ${CONTRACT_SOON_DAYS} hari` },
  { value: "ended", label: "Berakhir" },
  { value: "upcoming", label: "Belum mulai" },
];

function contractStatus(c: Contract) {
  const today = toISODate(new Date());
  if (c.start > today) return { key: "upcoming" as StatusKey, label: "Belum mulai", variant: "neutral" as const };
  if (c.end < today) return { key: "ended" as StatusKey, label: "Berakhir", variant: "neutral" as const };
  const d = daysUntil(c.end);
  return d <= CONTRACT_SOON_DAYS
    ? { key: "soon" as StatusKey, label: `Berakhir ${d} hari lagi`, variant: "warn" as const }
    : { key: "active" as StatusKey, label: "Berjalan", variant: "good" as const };
}

export default function ContractsPage() {
  const { vehicles, contracts, deleteContract } = useFleet();
  const [query, setQuery] = useState("");
  const [city, setCity] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(0);
  const byId = useMemo(() => new Map(vehicles.map((v) => [v.id, v])), [vehicles]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return contracts
      .filter((c) => {
        const v = byId.get(c.vehicleId);
        if (city && v?.city !== city) return false;
        if (statusFilter && contractStatus(c).key !== statusFilter) return false;
        if (q && ![c.contractNo, c.client, v?.plate ?? "", v?.model ?? ""].some((x) => x.toLowerCase().includes(q))) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.end.localeCompare(a.end));
  }, [contracts, byId, city, statusFilter, query]);

  useEffect(() => setPage(0), [query, city, statusFilter]);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const view = rows.slice(page * PAGE, page * PAGE + PAGE);

  const idle = useMemo(
    () => vehicles.filter((v) => v.status === "Aktif" && !activeContract(v.id, contracts) && (!city || v.city === city)),
    [vehicles, contracts, city],
  );

  return (
    <div className="grid gap-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Kontrak sewa</h1>
          <p className="text-sm text-muted-foreground">Kontrak per kendaraan dan unit PLN penyewa.</p>
        </div>
        <ContractDialog trigger={<Button><Plus className="h-4 w-4" />Tambah kontrak</Button>} />
      </header>

      <div className="flex flex-wrap gap-3">
        <div className="relative min-w-56 flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
          <Input className="bg-card pl-9" placeholder="Cari nopol, no. kontrak, unit PLN…" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <FilterSelect className="w-44 bg-card" value={city} onValueChange={setCity} allLabel="Semua kota" options={CITIES} ariaLabel="Filter kota" />
        <FilterSelect className="w-48 bg-card" value={statusFilter} onValueChange={setStatusFilter} allLabel="Semua status" options={STATUS_OPTIONS} ariaLabel="Filter status kontrak" />
      </div>

      <Card>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>No. kontrak</TableHead>
              <TableHead>Kendaraan</TableHead>
              <TableHead>Unit PLN</TableHead>
              <TableHead>Periode</TableHead>
              <TableHead className="text-right">Tarif / bulan</TableHead>
              <TableHead className="text-right">Batas km</TableHead>
              <TableHead>Status</TableHead>
              <TableHead><span className="sr-only">Aksi</span></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {view.length === 0 && (
              <TableRow><TableCell colSpan={8} className="py-10 text-center text-muted-foreground">Belum ada kontrak yang cocok.</TableCell></TableRow>
            )}
            {view.map((c) => {
              const v = byId.get(c.vehicleId);
              const s = contractStatus(c);
              return (
                <TableRow key={c.id}>
                  <TableCell className="font-medium">{c.contractNo}</TableCell>
                  <TableCell>
                    {v ? <Link href={`/vehicles/${v.id}`} className="text-primary underline-offset-4 hover:underline">{v.plate}</Link> : "-"}
                    <div className="text-xs text-muted-foreground">{v?.city}</div>
                  </TableCell>
                  <TableCell>{c.client}</TableCell>
                  <TableCell className="whitespace-nowrap">{formatDate(c.start)} – {formatDate(c.end)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatRupiah(c.monthlyRate)}</TableCell>
                  <TableCell className="text-right tabular-nums">{c.kmLimit > 0 ? `${formatNumber(c.kmLimit)} km` : "-"}</TableCell>
                  <TableCell><Badge variant={s.variant}>{s.label}</Badge></TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      <ContractDialog
                        contract={c}
                        trigger={
                          <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Edit kontrak ${c.contractNo}`}>
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                        }
                      />
                      <DeleteButton
                        title={`Hapus kontrak ${c.contractNo}?`}
                        description={`Kontrak ${c.contractNo} untuk ${v?.plate ?? "-"} akan dihapus.`}
                        onConfirm={async () => {
                          if (!(await deleteContract(c.id))) return;
                          toast.success(`Kontrak ${c.contractNo} dihapus.`);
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

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Armada menganggur ({formatNumber(idle.length)})</CardTitle>
          <CardDescription>Kendaraan berstatus Aktif yang tidak punya kontrak berjalan hari ini.</CardDescription>
        </CardHeader>
        <CardContent>
          {idle.length === 0 ? (
            <p className="text-sm text-muted-foreground">Semua kendaraan aktif sedang disewa.</p>
          ) : (
            <ul className="flex flex-wrap gap-2">
              {idle.map((v) => (
                <li key={v.id}>
                  <Link href={`/vehicles/${v.id}`}>
                    <Badge variant="warn">{v.plate} · {v.city}</Badge>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
