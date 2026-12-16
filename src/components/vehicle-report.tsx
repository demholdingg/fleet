"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Download, ExternalLink, FileSpreadsheet, HelpCircle, Printer } from "lucide-react";
import { toast } from "sonner";
import { CategorySummaryTable } from "@/components/cost-widgets";
import { EvidenceBadges, EvidenceGallery, GroupedEvidenceBadges, serviceEvidenceGroups } from "@/components/evidence-field";
import { VehicleSelect } from "@/components/form-dialog";
import { LevelBadge, ServiceBadge, StatusBadge, taxLabel } from "@/components/status-badges";
import { TablePagination } from "@/components/table-pagination";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { latestDocuments } from "@/lib/alerts";
import { allVehiclesReportSheets, vehicleReportSheets } from "@/lib/cost-export";
import { buildCostReport, describeFilter } from "@/lib/cost-report";
import { DOC_SOON_DAYS, daysUntil, expiryLevel, expiryText, serviceReminder, taxReminder } from "@/lib/reminder";
import { useFleet } from "@/lib/store";
import { formatDate, formatNumber, formatRupiah, toISODate } from "@/lib/utils";
import { downloadXlsx } from "@/lib/xlsx";

const PAGE = 25;

const inPeriod = (date: string, from: string, to: string) => {
  const ym = date.slice(0, 7);
  if (from && ym < from) return false;
  if (to && ym > to) return false;
  return true;
};

export function VehicleReportView({
  vehicleId,
  onVehicleChange,
}: {
  vehicleId: string;
  onVehicleChange: (id: string) => void;
}) {
  const { vehicles, services, expenses, contracts, incidents, documents, odometerLogs } = useFleet();
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(0);

  const selectedVehicle = useMemo(
    () => vehicles.find((v) => v.id === vehicleId) ?? vehicles[0],
    [vehicles, vehicleId],
  );
  const activeId = selectedVehicle?.id ?? "";
  const periodInvalid = !!(from && to && from > to);
  const today = toISODate(new Date());

  const report = useMemo(() => {
    if (!selectedVehicle || periodInvalid) return buildCostReport([], [], [], {});
    return buildCostReport([selectedVehicle], services, expenses, { from, to });
  }, [selectedVehicle, services, expenses, from, to, periodInvalid]);

  const myServices = useMemo(
    () =>
      selectedVehicle
        ? services
            .filter((s) => s.vehicleId === selectedVehicle.id && (periodInvalid || inPeriod(s.date, from, to)))
            .sort((a, b) => b.date.localeCompare(a.date))
        : [],
    [services, selectedVehicle, from, to, periodInvalid],
  );

  const myIncidents = useMemo(
    () =>
      selectedVehicle
        ? incidents
            .filter((i) => i.vehicleId === selectedVehicle.id && (periodInvalid || inPeriod(i.date, from, to)))
            .sort((a, b) => b.date.localeCompare(a.date))
        : [],
    [incidents, selectedVehicle, from, to, periodInvalid],
  );

  const myContracts = useMemo(
    () =>
      selectedVehicle
        ? contracts.filter((c) => c.vehicleId === selectedVehicle.id).sort((a, b) => b.end.localeCompare(a.end))
        : [],
    [contracts, selectedVehicle],
  );

  const myDocs = useMemo(
    () =>
      selectedVehicle
        ? [...latestDocuments(documents.filter((d) => d.vehicleId === selectedVehicle.id)).values()]
        : [],
    [documents, selectedVehicle],
  );

  const myOdoLogs = useMemo(
    () =>
      selectedVehicle
        ? odometerLogs
            .filter((o) => o.vehicleId === selectedVehicle.id && (periodInvalid || inPeriod(o.date, from, to)))
            .sort((a, b) => b.date.localeCompare(a.date))
        : [],
    [odometerLogs, selectedVehicle, from, to, periodInvalid],
  );

  useEffect(() => setPage(0), [activeId, from, to]);

  const pages = Math.max(1, Math.ceil(report.txns.length / PAGE));
  const txnView = report.txns.slice(page * PAGE, page * PAGE + PAGE);

  const filterText = describeFilter({ from, to });
  const latestContract = myContracts[0];
  const perKm = report.rows[0]?.perKm ?? null;
  const incidentCost = myIncidents.reduce((s, i) => s + i.cost, 0);
  const filterActive = !!(from || to);

  function exportSingleExcel() {
    if (!selectedVehicle) return;
    const slug = selectedVehicle.plate.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    downloadXlsx(
      `laporan-kendaraan-${slug}-${today}.xlsx`,
      vehicleReportSheets({
        vehicle: selectedVehicle,
        report,
        services: myServices,
        incidents: myIncidents,
        contracts: myContracts,
        filterText,
        today,
      }),
    );
    toast.success(`Laporan Excel ${selectedVehicle.plate} diunduh.`);
  }

  function exportAllExcel() {
    if (vehicles.length === 0) return;
    downloadXlsx(
      `laporan-masing-masing-kendaraan-${today}.xlsx`,
      allVehiclesReportSheets(vehicles, services, expenses, contracts, {
        filter: { from, to },
        filterText,
        today,
      }),
    );
    toast.success("Laporan Excel semua kendaraan (1 sheet per unit) diunduh.");
  }

  if (vehicles.length === 0) {
    return (
      <Card>
        <CardContent className="py-10 text-center text-sm text-muted-foreground">
          Belum ada data kendaraan. Tambahkan kendaraan terlebih dahulu untuk melihat laporan per unit.
        </CardContent>
      </Card>
    );
  }

  if (!selectedVehicle) return null;

  const svcRem = serviceReminder(selectedVehicle);
  const taxRem = taxReminder(selectedVehicle);

  return (
    <>
      <div className="grid gap-6 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="w-72">
              <VehicleSelect value={activeId} onValueChange={onVehicleChange} placeholder="Pilih kendaraan…" />
            </div>
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Input type="month" className="w-40 bg-card" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="Dari bulan" />
              s.d.
              <Input type="month" className="w-40 bg-card" value={to} onChange={(e) => setTo(e.target.value)} aria-label="Sampai bulan" />
            </div>
            {filterActive && (
              <Button variant="ghost" size="sm" onClick={() => { setFrom(""); setTo(""); }}>
                Reset periode
              </Button>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={exportAllExcel} disabled={periodInvalid}>
              <FileSpreadsheet className="h-4 w-4" />Ekspor semua unit
            </Button>
            <Button variant="outline" onClick={exportSingleExcel} disabled={periodInvalid}>
              <Download className="h-4 w-4" />Unduh Excel
            </Button>
            <Button onClick={() => window.print()} disabled={periodInvalid}>
              <Printer className="h-4 w-4" />Cetak / simpan PDF
            </Button>
          </div>
        </div>

        {periodInvalid && (
          <p role="alert" className="text-sm text-danger">
            Bulan awal lebih besar dari bulan akhir. Perbaiki periode untuk melihat laporan.
          </p>
        )}

        <Card>
          <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 space-y-0">
            <div>
              <CardTitle className="flex flex-wrap items-center gap-2 text-lg">
                <span>{selectedVehicle.plate}</span>
                <span className="font-normal text-muted-foreground">· {selectedVehicle.model} ({selectedVehicle.year})</span>
              </CardTitle>
              <CardDescription className="mt-1 flex flex-wrap items-center gap-2">
                <span>{selectedVehicle.city} · {selectedVehicle.project} · Unit PLN: {latestContract?.client ?? selectedVehicle.pic}</span>
                <StatusBadge status={selectedVehicle.status} />
                <ServiceBadge r={svcRem} />
              </CardDescription>
            </div>
            <Button asChild variant="outline" size="sm">
              <Link href={`/vehicles/${selectedVehicle.id}`}>
                Profil kendaraan <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="grid gap-4 border-t pt-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <p className="text-xs text-muted-foreground">Odometer saat ini</p>
              <p className="text-sm font-medium tabular-nums">{formatNumber(selectedVehicle.odometer)} km</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Servis terakhir</p>
              <p className="text-sm font-medium">
                {selectedVehicle.lastServiceDate
                  ? `${formatDate(selectedVehicle.lastServiceDate)} (${formatNumber(selectedVehicle.lastServiceKm)} km)`
                  : "Belum ada data"}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Pajak kendaraan</p>
              <p className="text-sm font-medium">
                {selectedVehicle.taxDate ? (
                  <>
                    <LevelBadge level={taxRem.level}>{taxLabel(taxRem)}</LevelBadge>{" "}
                    <span className="ml-1 text-muted-foreground">{formatDate(selectedVehicle.taxDate)}</span>
                  </>
                ) : "-"}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Kontrak terbaru</p>
              <p className="text-sm font-medium">
                {latestContract ? `${latestContract.contractNo} (s.d. ${formatDate(latestContract.end)})` : "Belum ada kontrak"}
              </p>
            </div>
          </CardContent>
          {selectedVehicle.evidenceIds && selectedVehicle.evidenceIds.length > 0 && (
            <CardContent className="border-t pt-4">
              <p className="mb-2 text-xs font-medium text-muted-foreground">Foto fisik unit</p>
              <EvidenceGallery ids={selectedVehicle.evidenceIds} title={`Foto unit ${selectedVehicle.plate}`} compact />
            </CardContent>
          )}
        </Card>

        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardContent className="p-5">
              <p className="text-sm text-muted-foreground">Total biaya (12 kategori)</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">{formatRupiah(report.grandTotal)}</p>
              <p className="mt-1 text-xs text-muted-foreground">{formatNumber(report.totalCount)} transaksi</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-5">
              <p className="flex items-center gap-1 text-sm text-muted-foreground">
                Biaya per km
                <Tooltip>
                  <TooltipTrigger asChild>
                    <HelpCircle className="h-3.5 w-3.5 cursor-help" />
                  </TooltipTrigger>
                  <TooltipContent>Total biaya dibagi selisih odometer dan km catatan paling awal (tanpa filter periode).</TooltipContent>
                </Tooltip>
              </p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">{perKm !== null ? formatRupiah(Math.round(perKm)) : "-"}</p>
              <p className="mt-1 text-xs text-muted-foreground">{filterActive ? "Tidak dihitung saat periode dibatasi" : "Estimasi operasional"}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-5">
              <p className="text-sm text-muted-foreground">Tarif sewa / bulan</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">{latestContract ? formatRupiah(latestContract.monthlyRate) : "-"}</p>
              <p className="mt-1 text-xs text-muted-foreground">{latestContract ? latestContract.client : "Belum ada kontrak"}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-5">
              <p className="text-sm text-muted-foreground">Estimasi biaya insiden</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">{formatRupiah(incidentCost)}</p>
              <p className="mt-1 text-xs text-muted-foreground">{formatNumber(myIncidents.length)} laporan (terpisah dari total biaya)</p>
            </CardContent>
          </Card>
        </section>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Ringkasan biaya 12 kategori — {selectedVehicle.plate}</CardTitle>
            <CardDescription>{filterText}. Termasuk biaya dari menu Biaya dan menu Servis.</CardDescription>
          </CardHeader>
          <CardContent>
            <CategorySummaryTable summary={report.summary} totalCount={report.totalCount} grandTotal={report.grandTotal} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Rincian transaksi biaya</CardTitle>
            <CardDescription>{formatNumber(report.totalCount)} transaksi, total {formatRupiah(report.grandTotal)}.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Tanggal</TableHead>
                  <TableHead>Kategori</TableHead>
                  <TableHead>Sumber</TableHead>
                  <TableHead className="text-right">Odometer</TableHead>
                  <TableHead className="text-right">Jumlah</TableHead>
                  <TableHead>Catatan</TableHead>
                  <TableHead>Evidence</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {txnView.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={7} className="py-8 text-center text-muted-foreground">
                      Belum ada transaksi biaya untuk kendaraan dan periode ini.
                    </TableCell>
                  </TableRow>
                )}
                {txnView.map((t) => (
                  <TableRow key={`${t.source}-${t.id}`}>
                    <TableCell className="whitespace-nowrap">{formatDate(t.date)}</TableCell>
                    <TableCell>{t.category}</TableCell>
                    <TableCell>
                      <Badge variant={t.source === "Servis" ? "neutral" : "good"}>{t.source}</Badge>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{t.km > 0 ? `${formatNumber(t.km)} km` : "-"}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatRupiah(t.amount)}</TableCell>
                    <TableCell className="max-w-md whitespace-normal text-muted-foreground">{t.notes || "-"}</TableCell>
                    <TableCell><EvidenceBadges ids={t.evidenceIds} title={`Evidence ${t.category}`} /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
              {report.txns.length > 0 && (
                <TableFooter>
                  <TableRow>
                    <TableCell colSpan={4}>Total ({formatNumber(report.totalCount)} transaksi)</TableCell>
                    <TableCell className="text-right tabular-nums">{formatRupiah(report.grandTotal)}</TableCell>
                    <TableCell colSpan={2} />
                  </TableRow>
                </TableFooter>
              )}
            </Table>
            <TablePagination page={page} pages={pages} total={report.txns.length} onPageChange={setPage} />
          </CardContent>
        </Card>

        <section className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Riwayat servis ({formatNumber(myServices.length)})</CardTitle>
              <CardDescription>{filterActive ? "Mengikuti periode filter di atas." : "Seluruh catatan servis unit ini."}</CardDescription>
            </CardHeader>
            <CardContent>
              {myServices.length === 0 ? (
                <p className="text-sm text-muted-foreground">Belum ada catatan servis.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Tanggal</TableHead>
                      <TableHead>Jenis</TableHead>
                      <TableHead>Bengkel</TableHead>
                      <TableHead className="text-right">Km</TableHead>
                      <TableHead className="text-right">Biaya</TableHead>
                      <TableHead>Evidence</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {myServices.map((s) => (
                      <TableRow key={s.id}>
                        <TableCell className="whitespace-nowrap">{formatDate(s.date)}</TableCell>
                        <TableCell>{s.kind ?? "Servis Rutin"}</TableCell>
                        <TableCell>
                          <div>{s.workshop}</div>
                          {s.workshopType && (
                            <Badge variant={s.workshopType === "Rekanan" ? "good" : "neutral"} className="mt-1">
                              {s.workshopType}
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">{s.km > 0 ? formatNumber(s.km) : "-"}</TableCell>
                        <TableCell className="text-right tabular-nums">{s.cost ? formatRupiah(s.cost) : "-"}</TableCell>
                        <TableCell><GroupedEvidenceBadges groups={serviceEvidenceGroups(s)} title={`Evidence servis ${selectedVehicle.plate}`} /></TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Insiden & dokumen</CardTitle>
              <CardDescription>{formatNumber(myIncidents.length)} insiden · {formatNumber(myDocs.length)} dokumen aktif.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 text-sm">
              <div>
                <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Insiden</p>
                {myIncidents.length === 0 ? (
                  <p className="text-muted-foreground">Tidak ada insiden pada periode ini.</p>
                ) : (
                  <div className="grid gap-2">
                    {myIncidents.map((i) => (
                      <div key={i.id} className="flex items-start justify-between gap-2 border-b pb-2 last:border-0 last:pb-0">
                        <div>
                          <p className="font-medium">{i.type} <Badge className="ml-1">{i.status}</Badge></p>
                          <p className="text-xs text-muted-foreground">{formatDate(i.date)} · {i.description}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <EvidenceBadges ids={i.evidenceIds} title={`Evidence insiden ${selectedVehicle.plate}`} />
                          <span className="whitespace-nowrap tabular-nums font-medium">{formatRupiah(i.cost)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div>
                <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Dokumen</p>
                {myDocs.length === 0 ? (
                  <p className="text-muted-foreground">Belum ada dokumen tercatat.</p>
                ) : (
                  <div className="grid gap-2">
                    {myDocs.map((d) => {
                      const days = daysUntil(d.expiry);
                      return (
                        <div key={d.id} className="flex flex-wrap items-center justify-between gap-2">
                          <span>{d.type} <span className="text-xs text-muted-foreground">({d.number})</span></span>
                          <span className="flex items-center gap-2 text-xs">
                            <EvidenceBadges ids={d.evidenceIds} title={`Scan ${d.type} ${selectedVehicle.plate}`} />
                            <LevelBadge level={expiryLevel(days, DOC_SOON_DAYS)}>{expiryText(days)}</LevelBadge>
                            <span className="text-muted-foreground">{formatDate(d.expiry)}</span>
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
              {myOdoLogs.length > 0 && (
                <div>
                  <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Update odometer ({myOdoLogs.length})</p>
                  <div className="grid gap-2">
                    {myOdoLogs.slice(0, 5).map((o) => (
                      <div key={o.id} className="flex items-center justify-between gap-2">
                        <span>{formatDate(o.date)} · <span className="font-medium tabular-nums">{formatNumber(o.km)} km</span>{o.notes ? ` · ${o.notes}` : ""}</span>
                        <EvidenceBadges ids={o.evidenceIds} title={`Foto odometer ${selectedVehicle.plate}`} />
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </section>
      </div>

      {/* Tampilan khusus cetak / simpan PDF untuk satu kendaraan */}
      <div className="hidden print:block">
        <style>{"@media print { @page { size: A4 portrait; margin: 12mm; } }"}</style>
        <h1 className="text-base font-bold">Laporan Kendaraan: {selectedVehicle.plate} — {selectedVehicle.model}</h1>
        <p className="mb-3 text-[10px] text-gray-600">
          {selectedVehicle.city} ({selectedVehicle.project}) · Unit PLN: {latestContract?.client ?? selectedVehicle.pic} · {filterText} · Dibuat {formatDate(today)}
        </p>

        <div className="mb-3 grid grid-cols-4 gap-2 border border-gray-300 p-2 text-[9px]">
          <div><span className="text-gray-500">Status:</span> <span className="font-semibold">{selectedVehicle.status}</span></div>
          <div><span className="text-gray-500">Odometer:</span> <span className="font-semibold">{formatNumber(selectedVehicle.odometer)} km</span></div>
          <div><span className="text-gray-500">Total biaya:</span> <span className="font-semibold">{formatRupiah(report.grandTotal)}</span></div>
          <div><span className="text-gray-500">Biaya/km:</span> <span className="font-semibold">{perKm !== null ? formatRupiah(Math.round(perKm)) : "-"}</span></div>
        </div>

        <h2 className="mb-1 text-[11px] font-semibold">Ringkasan biaya per kategori</h2>
        <div className="mb-4">
          <CategorySummaryTable compact summary={report.summary} totalCount={report.totalCount} grandTotal={report.grandTotal} />
        </div>

        <h2 className="mb-1 text-[11px] font-semibold">Rincian transaksi biaya ({formatNumber(report.totalCount)})</h2>
        <table className="mb-4 w-full border-collapse text-[9px]">
          <thead>
            <tr>
              <th className="border border-gray-400 bg-gray-100 px-1.5 py-1 text-left">Tanggal</th>
              <th className="border border-gray-400 bg-gray-100 px-1.5 py-1 text-left">Kategori</th>
              <th className="border border-gray-400 bg-gray-100 px-1.5 py-1 text-left">Sumber</th>
              <th className="border border-gray-400 bg-gray-100 px-1.5 py-1 text-right">Km</th>
              <th className="border border-gray-400 bg-gray-100 px-1.5 py-1 text-right">Jumlah</th>
              <th className="border border-gray-400 bg-gray-100 px-1.5 py-1 text-left">Catatan</th>
            </tr>
          </thead>
          <tbody>
            {report.txns.length === 0 && (
              <tr><td colSpan={6} className="border border-gray-300 px-1.5 py-2 text-center text-gray-500">Tidak ada transaksi biaya.</td></tr>
            )}
            {report.txns.map((t) => (
              <tr key={`${t.source}-${t.id}`} className="break-inside-avoid">
                <td className="border border-gray-300 px-1.5 py-0.5 whitespace-nowrap">{formatDate(t.date)}</td>
                <td className="border border-gray-300 px-1.5 py-0.5">{t.category}</td>
                <td className="border border-gray-300 px-1.5 py-0.5">{t.source}</td>
                <td className="border border-gray-300 px-1.5 py-0.5 text-right tabular-nums">{t.km > 0 ? formatNumber(t.km) : "-"}</td>
                <td className="border border-gray-300 px-1.5 py-0.5 text-right tabular-nums">{formatRupiah(t.amount)}</td>
                <td className="border border-gray-300 px-1.5 py-0.5">{t.notes || "-"}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="font-bold">
              <td colSpan={4} className="border border-gray-400 px-1.5 py-1">Total</td>
              <td className="border border-gray-400 px-1.5 py-1 text-right tabular-nums">{formatRupiah(report.grandTotal)}</td>
              <td className="border border-gray-400 px-1.5 py-1" />
            </tr>
          </tfoot>
        </table>

        {myIncidents.length > 0 && (
          <>
            <h2 className="mb-1 text-[11px] font-semibold">Insiden ({myIncidents.length})</h2>
            <p className="text-[9px] text-gray-700">
              {myIncidents.map((i) => `${formatDate(i.date)} ${i.type} (${i.status}, ${formatRupiah(i.cost)})`).join(" · ")}
            </p>
          </>
        )}
        {selectedVehicle.evidenceIds && selectedVehicle.evidenceIds.length > 0 && (
          <div className="mt-3">
            <h2 className="mb-1 text-[11px] font-semibold">Foto unit kendaraan</h2>
            <EvidenceGallery ids={selectedVehicle.evidenceIds} compact />
          </div>
        )}
      </div>
    </>
  );
}
