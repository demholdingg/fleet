"use client";

import { useEffect, useRef, useState } from "react";
import { Download, FileSpreadsheet, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DATA_IMPORTS, exportSheet, importCount, parseImportRows, readExcelRows, type DataImportKey } from "@/lib/data-transfer";
import { getEvidenceStats } from "@/lib/evidence-db";
import { useFleet, type ImportedData } from "@/lib/store";
import { downloadXlsx } from "@/lib/xlsx";
import { formatNumber } from "@/lib/utils";

function DataTransferCard({
  section,
  count,
  busy,
  onImport,
  onExport,
}: {
  section: (typeof DATA_IMPORTS)[number];
  count: number;
  busy: boolean;
  onImport: (key: DataImportKey, file: File) => void;
  onExport: (key: DataImportKey, template?: boolean) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center justify-between gap-2 text-base">
          <span>{section.title}</span>
          <span className="text-sm font-normal text-muted-foreground">{formatNumber(count)} catatan</span>
        </CardTitle>
        <CardDescription>
          Impor menambahkan catatan baru tanpa mengubah data yang sudah ada. Data terkait kendaraan memakai nomor polisi.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" onClick={() => onExport(section.key)}>
          <Download />Ekspor Excel
        </Button>
        <Button size="sm" variant="outline" onClick={() => onExport(section.key, true)}>
          <FileSpreadsheet />Template
        </Button>
        <Button size="sm" onClick={() => inputRef.current?.click()} disabled={busy}>
          <Upload />{busy ? "Memproses..." : "Impor Excel"}
        </Button>
        <input
          ref={inputRef}
          type="file"
          accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          className="hidden"
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (file) onImport(section.key, file);
          }}
        />
      </CardContent>
    </Card>
  );
}

export default function DataPage() {
  const { vehicles, services, contracts, documents, incidents, expenses, odometerLogs, audit, clearAll, importData } = useFleet();
  const [busyKey, setBusyKey] = useState<DataImportKey | null>(null);
  const [evStats, setEvStats] = useState({ count: 0, totalBytes: 0 });

  useEffect(() => {
    void getEvidenceStats().then(setEvStats);
  }, [vehicles, services, documents, incidents, expenses, odometerLogs]);

  const counts: [string, number][] = [
    ["Kendaraan", vehicles.length],
    ["Riwayat servis", services.length],
    ["Kontrak", contracts.length],
    ["Dokumen", documents.length],
    ["Insiden", incidents.length],
    ["Biaya", expenses.length],
    ["Log odometer", odometerLogs.length],
    ["Riwayat aktivitas", audit.length],
  ];
  const total = counts.reduce((s, [, n]) => s + n, 0) + evStats.count;
  const evSizeLabel = evStats.totalBytes < 1024 * 1024
    ? `${Math.round(evStats.totalBytes / 1024)} KB`
    : `${(evStats.totalBytes / (1024 * 1024)).toFixed(1)} MB`;
  const data: ImportedData = { vehicles, services, contracts, documents, incidents, expenses };

  function exportData(key: DataImportKey, template = false) {
    const section = DATA_IMPORTS.find((item) => item.key === key);
    if (!section) return;
    downloadXlsx(
      `${section.filename}${template ? "-template" : ""}`,
      [exportSheet(key, template ? {} : data, vehicles)],
    );
  }

  async function importFile(key: DataImportKey, file: File) {
    setBusyKey(key);
    try {
      const rows = await readExcelRows(file);
      const imported = parseImportRows(key, rows, vehicles);
      const count = importCount(imported);
      await importData(imported);
      toast.success(`${formatNumber(count)} catatan ${DATA_IMPORTS.find((item) => item.key === key)?.title.toLowerCase()} berhasil diimpor.`);
    } catch (error) {
      toast.error("Impor Excel gagal", {
        description: error instanceof Error ? error.message : "File tidak dapat diproses.",
      });
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <div className="grid gap-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Data</h1>
        <p className="text-sm text-muted-foreground">Isi data yang tersimpan di aplikasi ini.</p>
      </header>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Isi data saat ini</CardTitle>
          <CardDescription>
            Data tersimpan di database server dan dipakai bersama oleh semua pengguna. Foto bukti juga tersimpan di server.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {counts.map(([k, n]) => (
              <div key={k} className="rounded-md border p-3">
                <dd className="text-2xl font-semibold tabular-nums">{formatNumber(n)}</dd>
                <dt className="text-xs text-muted-foreground">{k}</dt>
              </div>
            ))}
            <div className="rounded-md border p-3">
              <dd className="text-2xl font-semibold tabular-nums">{formatNumber(evStats.count)}</dd>
              <dt className="text-xs text-muted-foreground">Foto evidence ({evSizeLabel})</dt>
            </div>
          </dl>
        </CardContent>
      </Card>

      <section className="grid gap-4">
        <div>
          <h2 className="text-lg font-semibold">Impor & ekspor Excel</h2>
          <p className="text-sm text-muted-foreground">
            Unduh template untuk panduan kolom. Impor hanya memproses file .xlsx; jika ada baris tidak valid, seluruh impor dibatalkan.
          </p>
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          {DATA_IMPORTS.map((section) => (
            <DataTransferCard
              key={section.key}
              section={section}
              count={counts.find(([label]) => label === section.title)?.[1] ?? 0}
              busy={busyKey === section.key}
              onImport={importFile}
              onExport={exportData}
            />
          ))}
        </div>
      </section>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Kosongkan semua data</CardTitle>
          <CardDescription>Menghapus semua kendaraan beserta servis, kontrak, dokumen, insiden, biaya, dan riwayat aktivitas dari database. Berlaku untuk semua pengguna.</CardDescription>
        </CardHeader>
        <CardContent>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="outline" disabled={total === 0}><Trash2 className="h-4 w-4" />Kosongkan semua data</Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Kosongkan semua data?</AlertDialogTitle>
                <AlertDialogDescription>
                  {formatNumber(total)} catatan akan dihapus permanen dari database untuk semua pengguna dan tidak bisa dikembalikan.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Batal</AlertDialogCancel>
                <AlertDialogAction
                  onClick={async () => {
                    try { await clearAll(); toast.success("Semua data dikosongkan."); }
                    catch (e) { toast.error(e instanceof Error ? e.message : "Gagal mengosongkan data."); }
                  }}
                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                >
                  Ya, kosongkan
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </CardContent>
      </Card>
    </div>
  );
}
