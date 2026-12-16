"use client";

import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo } from "react";
import { ArrowLeft, BarChart3, Pencil, Trash2, Wrench } from "lucide-react";
import { toast } from "sonner";
import { CategorySummaryTable } from "@/components/cost-widgets";
import { DeleteButton } from "@/components/delete-button";
import { ExpenseDialog, IncidentDialog } from "@/components/entity-dialogs";
import { EvidenceBadges, EvidenceGallery, GroupedEvidenceBadges, serviceEvidenceGroups } from "@/components/evidence-field";
import { OdometerDialog } from "@/components/odometer-dialog";
import { ServiceDialog } from "@/components/service-dialog";
import { LevelBadge, ServiceBadge, StatusBadge, taxLabel } from "@/components/status-badges";
import { VehicleDialog } from "@/components/vehicle-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { latestDocuments } from "@/lib/alerts";
import { buildCostReport } from "@/lib/cost-report";
import { DOC_SOON_DAYS, daysUntil, expiryLevel, expiryText, serviceReminder, taxReminder } from "@/lib/reminder";
import { useFleet } from "@/lib/store";
import { formatDate, formatNumber, formatRupiah } from "@/lib/utils";

function VehicleDetailContent() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const backHref = searchParams.get("back") || "/vehicles";

  const { vehicles, services, expenses, incidents, documents, contracts, odometerLogs, deleteVehicle, deleteService, deleteExpense } = useFleet();
  const v = vehicles.find((x) => x.id === decodeURIComponent(id));

  const history = useMemo(() => {
    if (!v) return [];
    const asc = services.filter((s) => s.vehicleId === v.id).sort((a, b) => a.date.localeCompare(b.date));
    return asc
      .map((s, i) => ({ s, gap: i > 0 && s.km > 0 && asc[i - 1].km > 0 ? s.km - asc[i - 1].km : null }))
      .reverse();
  }, [services, v]);

  if (!v) {
    return (
      <div className="grid gap-3">
        <Button asChild variant="link" className="w-fit px-0">
          <Link href={backHref}><ArrowLeft className="h-4 w-4" />Kembali ke kendaraan</Link>
        </Button>
        <p className="text-sm text-muted-foreground">Kendaraan tidak ditemukan. Mungkin data sudah dihapus atau diganti lewat menu Data.</p>
      </div>
    );
  }

  const r = serviceReminder(v);
  const t = taxReminder(v);
  const myExpenses = expenses.filter((e) => e.vehicleId === v.id).sort((a, b) => b.date.localeCompare(a.date));
  const myIncidents = incidents.filter((i) => i.vehicleId === v.id).sort((a, b) => b.date.localeCompare(a.date));
  const myDocs = [...latestDocuments(documents.filter((d) => d.vehicleId === v.id)).values()];
  const myContracts = contracts.filter((c) => c.vehicleId === v.id).sort((a, b) => b.end.localeCompare(a.end));
  const myOdoLogs = odometerLogs.filter((o) => o.vehicleId === v.id).sort((a, b) => b.date.localeCompare(a.date));
  const costReport = buildCostReport([v], services, expenses);
  const totalCost = costReport.grandTotal;

  const info: [string, string][] = [
    ["Lokasi", `${v.city} · ${v.project.replace("Project ", "")}`],
    ["Kategori", v.category],
    ["Unit PLN", v.pic],
    ["Tahun", v.year ? String(v.year) : "-"],
    ["Odometer", `${formatNumber(v.odometer)} km`],
    ["No. rangka", v.vin || "-"],
    ["No. mesin", v.engineNo || "-"],
    ["Warna", v.color || "-"],
  ];

  const rule =
    `Jadwal servis di ${formatNumber(v.intervalKm)} km` + (v.intervalMonths ? ` atau ${v.intervalMonths} bulan` : "") +
    `, segera servis di ${formatNumber(v.limitKm)} km` + (v.limitMonths ? ` atau ${v.limitMonths} bulan` : "") + " sejak servis terakhir.";

  return (
    <div className="grid gap-6">
      <Button asChild variant="link" className="w-fit px-0">
        <Link href={backHref}><ArrowLeft className="h-4 w-4" />Kembali ke kendaraan</Link>
      </Button>

      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{v.plate}</h1>
          <p className="text-sm text-muted-foreground">{v.model}</p>
          <div className="mt-2 flex flex-wrap gap-2"><StatusBadge status={v.status} /><ServiceBadge r={r} /></div>
        </div>
        <div className="flex flex-wrap gap-2">
          <OdometerDialog vehicle={v} />
          <VehicleDialog
            vehicle={v}
            trigger={<Button variant="outline" size="sm"><Pencil className="h-4 w-4" />Edit</Button>}
          />
          <DeleteButton
            title={`Hapus kendaraan ${v.plate}?`}
            description="Kendaraan beserta seluruh riwayat servis, kontrak, dokumen, insiden, dan biayanya akan dihapus dari aplikasi. Data tetap tersimpan di database untuk keperluan audit."
            onConfirm={async () => {
              if (!(await deleteVehicle(v.id))) return;
              toast.success(`Kendaraan ${v.plate} dihapus.`);
              router.push(backHref);
            }}
            trigger={
              <Button variant="outline" size="sm" className="text-destructive hover:text-destructive">
                <Trash2 className="h-4 w-4" />Hapus
              </Button>
            }
          />
          <Button asChild variant="outline" size="sm">
            <Link href={`/reports?tab=vehicle&vehicleId=${encodeURIComponent(v.id)}`}>
              <BarChart3 className="h-4 w-4" />Laporan
            </Link>
          </Button>
          <ServiceDialog vehicleId={v.id} trigger={<Button><Wrench className="h-4 w-4" />Catat servis</Button>} />
        </div>
      </header>

      <Card>
        <CardContent className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
          {info.map(([k, val]) => (
            <div key={k}>
              <p className="text-xs text-muted-foreground">{k}</p>
              <p className="break-words text-sm font-medium">{val}</p>
            </div>
          ))}
        </CardContent>
        {v.evidenceIds && v.evidenceIds.length > 0 && (
          <CardContent className="border-t pt-4">
            <p className="mb-2 text-xs font-medium text-muted-foreground">Foto fisik kendaraan</p>
            <EvidenceGallery ids={v.evidenceIds} title={`Foto unit ${v.plate}`} />
          </CardContent>
        )}
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Status servis</CardTitle>
          <CardDescription>{rule}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-3">
          <div>
            <p className="text-xs text-muted-foreground">Servis terakhir</p>
            <p className="text-sm font-medium">{v.lastServiceDate ? `${formatDate(v.lastServiceDate)} · ${formatNumber(v.lastServiceKm)} km` : "Belum ada data"}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Sejak servis terakhir</p>
            <p className="text-sm font-medium">{r.noData ? "-" : `${formatNumber(r.kmSince)} km`}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Pajak</p>
            <p className="text-sm font-medium">
              {v.taxDate ? <><LevelBadge level={t.level}>{taxLabel(t)}</LevelBadge> <span className="ml-1 text-muted-foreground">{formatDate(v.taxDate)}</span></> : "-"}
            </p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Riwayat servis</CardTitle>
          <CardDescription>{history.length} catatan, terbaru di atas. Total biaya kendaraan ini {formatRupiah(totalCost)}.</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Tanggal</TableHead>
                <TableHead>Jenis</TableHead>
                <TableHead className="text-right">Odometer</TableHead>
                <TableHead className="text-right">Jarak dari servis sebelumnya</TableHead>
                <TableHead>Bengkel</TableHead>
                <TableHead className="text-right">Biaya</TableHead>
                <TableHead>Catatan</TableHead>
                <TableHead>Evidence</TableHead>
                <TableHead><span className="sr-only">Aksi</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {history.length === 0 && (
                <TableRow>
                  <TableCell colSpan={9} className="py-8 text-center text-muted-foreground">
                    Belum ada riwayat servis untuk kendaraan ini. Klik “Catat servis” setelah servis berikutnya.
                  </TableCell>
                </TableRow>
              )}
              {history.map(({ s, gap }) => (
                <TableRow key={s.id}>
                  <TableCell className="whitespace-nowrap">{formatDate(s.date)}</TableCell>
                  <TableCell>{s.kind ?? "-"}</TableCell>
                  <TableCell className="text-right tabular-nums">{s.km > 0 ? `${formatNumber(s.km)} km` : "-"}</TableCell>
                  <TableCell className="text-right tabular-nums">{gap === null ? "-" : `${formatNumber(gap)} km`}</TableCell>
                  <TableCell>
                    <div>{s.workshop}</div>
                    {s.workshopType && (
                      <Badge variant={s.workshopType === "Rekanan" ? "good" : "neutral"} className="mt-1">
                        {s.workshopType}
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{s.cost ? formatRupiah(s.cost) : "-"}</TableCell>
                  <TableCell className="min-w-64 whitespace-normal text-muted-foreground">{s.notes || "-"}</TableCell>
                  <TableCell><GroupedEvidenceBadges groups={serviceEvidenceGroups(s)} title={`Evidence servis ${v.plate}`} /></TableCell>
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
                        description={`Catatan servis tanggal ${formatDate(s.date)} akan dihapus dan jadwal servis berikutnya dihitung ulang.`}
                        onConfirm={async () => {
                          if (!(await deleteService(s.id))) return;
                          toast.success("Riwayat servis dihapus.");
                        }}
                      />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 space-y-0">
          <div>
            <CardTitle className="text-base">Ringkasan biaya (12 kategori)</CardTitle>
            <CardDescription>
              Total {formatRupiah(costReport.grandTotal)} dari {formatNumber(costReport.totalCount)} transaksi (menu Biaya & Servis).
            </CardDescription>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link href={`/reports?tab=vehicle&vehicleId=${encodeURIComponent(v.id)}`}>
              Laporan lengkap & ekspor
            </Link>
          </Button>
        </CardHeader>
        <CardContent>
          <CategorySummaryTable summary={costReport.summary} totalCount={costReport.totalCount} grandTotal={costReport.grandTotal} />
        </CardContent>
      </Card>

      {myExpenses.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Biaya</CardTitle>
            <CardDescription>{myExpenses.length} catatan biaya.</CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Tanggal</TableHead>
                  <TableHead>Kategori</TableHead>
                  <TableHead className="text-right">Odometer</TableHead>
                  <TableHead className="text-right">Jumlah</TableHead>
                  <TableHead>Catatan</TableHead>
                  <TableHead>Evidence</TableHead>
                  <TableHead><span className="sr-only">Aksi</span></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {myExpenses.map((e) => (
                  <TableRow key={e.id}>
                    <TableCell className="whitespace-nowrap">{formatDate(e.date)}</TableCell>
                    <TableCell>{e.category}</TableCell>
                    <TableCell className="text-right tabular-nums">{e.km > 0 ? `${formatNumber(e.km)} km` : "-"}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatRupiah(e.amount)}</TableCell>
                    <TableCell className="min-w-64 whitespace-normal text-muted-foreground">{e.notes || "-"}</TableCell>
                    <TableCell><EvidenceBadges ids={e.evidenceIds} title={`Evidence biaya ${e.category}`} /></TableCell>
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
                          description={`Biaya ${e.category} sebesar ${formatRupiah(e.amount)} akan dihapus.`}
                          onConfirm={async () => {
                            if (!(await deleteExpense(e.id))) return;
                            toast.success("Catatan biaya dihapus.");
                          }}
                        />
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {myOdoLogs.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Riwayat update odometer</CardTitle>
            <CardDescription>{myOdoLogs.length} catatan pembaruan odometer.</CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Tanggal</TableHead>
                  <TableHead className="text-right">Odometer</TableHead>
                  <TableHead>Catatan</TableHead>
                  <TableHead>Evidence</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {myOdoLogs.map((o) => (
                  <TableRow key={o.id}>
                    <TableCell className="whitespace-nowrap">{formatDate(o.date)}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatNumber(o.km)} km</TableCell>
                    <TableCell className="text-muted-foreground">{o.notes || "-"}</TableCell>
                    <TableCell><EvidenceBadges ids={o.evidenceIds} title={`Foto odometer ${v.plate}`} /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      <Separator />

      <section className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader><CardTitle className="text-base">Insiden</CardTitle></CardHeader>
          <CardContent className="grid gap-3 text-sm">
            {myIncidents.length === 0 && <p className="text-muted-foreground">Belum ada insiden.</p>}
            {myIncidents.map((i) => (
              <div key={i.id} className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-medium">{i.type} <Badge>{i.status}</Badge></p>
                  <p className="text-muted-foreground">{formatDate(i.date)} · {i.description}</p>
                  <div className="mt-1 flex items-center gap-2">
                    <EvidenceBadges ids={i.evidenceIds} title={`Evidence insiden ${v.plate}`} />
                  </div>
                </div>
                <IncidentDialog
                  incident={i}
                  trigger={
                    <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" aria-label="Edit insiden">
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                  }
                />
              </div>
            ))}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-base">Dokumen</CardTitle></CardHeader>
          <CardContent className="grid gap-3 text-sm">
            {myDocs.length === 0 && <p className="text-muted-foreground">Belum ada dokumen.</p>}
            {myDocs.map((d) => {
              const days = daysUntil(d.expiry);
              return (
                <div key={d.id} className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-medium">{d.type} <LevelBadge level={expiryLevel(days, DOC_SOON_DAYS)}>{expiryText(days)}</LevelBadge></p>
                    <p className="text-muted-foreground">Berlaku sampai {formatDate(d.expiry)}</p>
                  </div>
                  <EvidenceBadges ids={d.evidenceIds} title={`Scan ${d.type} ${v.plate}`} />
                </div>
              );
            })}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-base">Kontrak</CardTitle></CardHeader>
          <CardContent className="grid gap-3 text-sm">
            {myContracts.length === 0 && <p className="text-muted-foreground">Belum ada kontrak.</p>}
            {myContracts.map((c) => (
              <div key={c.id}>
                <p className="font-medium">{c.client}</p>
                <p className="text-muted-foreground">{formatDate(c.start)} – {formatDate(c.end)} · {formatRupiah(c.monthlyRate)}/bulan</p>
              </div>
            ))}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}

export default function VehicleDetailPage() {
  return (
    <Suspense>
      <VehicleDetailContent />
    </Suspense>
  );
}
