"use client";

import { Database, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { buildAlerts } from "@/lib/alerts";
import { serviceReminder } from "@/lib/reminder";
import { useFleet } from "@/lib/store";
import { formatDate, formatNumber, formatRupiah } from "@/lib/utils";

export default function DataPage() {
  const { vehicles, documents, contracts, quality, importCompany, clearAll } = useFleet();

  const noData = vehicles.filter((v) => v.status !== "Nonaktif" && v.status !== "Hilang" && serviceReminder(v).noData).length;
  const alerts = buildAlerts(vehicles, documents, contracts);
  const overdue = (k: string) => alerts.filter((a) => a.kind === k && a.level === "overdue").length;

  async function load() {
    try {
      await importCompany();
      toast.success("Data Excel perusahaan berhasil dimuat.");
    } catch {
      toast.error("Gagal memuat public/data/armada.json. Jalankan scripts/convert_excel.py dulu.");
    }
  }

  const live: [string, string][] = [
    ["Kendaraan belum punya data servis terakhir", formatNumber(noData)],
    ["Pajak kendaraan lewat jatuh tempo", formatNumber(overdue("Pajak"))],
    ["Dokumen (STNK, KIR, asuransi) lewat", formatNumber(overdue("Dokumen"))],
  ];

  const q = quality;
  const notes: string[] = q
    ? [
        `${q.unit_total} unit terbaca: ${q.unit_p2b} Project P2B dan ${q.unit_mmu} Project MMU.`,
        q.unit_tidak_ada_di_master_pajak.length ? `Ada di file proyek tapi tidak ada di daftar pajak: ${q.unit_tidak_ada_di_master_pajak.join(", ")}.` : "",
        q.unit_p2b_tanpa_riwayat_servis.length ? `${q.unit_p2b_tanpa_riwayat_servis.length} unit P2B belum punya riwayat di file maintenance: ${q.unit_p2b_tanpa_riwayat_servis.join(", ")}.` : "",
        `${q.unit_hilang} unit tercatat hilang di file pencatatan dan ditandai berstatus Hilang.`,
        q.pendapatan_tercatat === 0 ? "Sheet Pendapatan di file proyek masih kosong, jadi laba/rugi di Excel selalu menunjukkan rugi. Aplikasi memakai tarif kontrak sebagai estimasi pendapatan." : "",
        `Biaya hanya tercatat untuk Project MMU: ${formatNumber(q.biaya_mmu_baris)} baris, total ${formatRupiah(q.biaya_mmu_total)}. Project P2B belum punya catatan biaya.`,
        q.biaya_nopol_tidak_dikenal.length ? `Nopol di sheet Biaya yang tidak cocok dengan daftar unit (kemungkinan salah ketik, tidak diimpor): ${q.biaya_nopol_tidak_dikenal.join(", ")}.` : "",
        q.tanggal_tidak_terbaca.length ? `${q.tanggal_tidak_terbaca.length} tanggal riwayat servis tidak terbaca dan dilewati: ${q.tanggal_tidak_terbaca.join("; ")}.` : "",
        "Catatan kerusakan di file pencatatan tidak punya tanggal, jadi diimpor sebagai insiden berstatus Dilaporkan dengan tanggal saat impor.",
        "Kontrak diambil dari tanggal mulai/akhir dan tarif di sheet Data Unit. Nomor kontrak dibuat otomatis dari proyek dan nopol, batas km kontrak belum ada di Excel.",
      ].filter(Boolean)
    : [];

  return (
    <div className="grid gap-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Data & impor</h1>
        <p className="text-sm text-muted-foreground">Sumber data aplikasi dan catatan kualitas data dari file Excel.</p>
      </header>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Sumber data</CardTitle>
          <CardDescription>
            {q ? `Data dari Excel perusahaan, dikonversi pada ${formatDate(q.tanggal_dibuat)}.` : "Saat ini memakai data yang Anda input sendiri."}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-3">
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button><Database className="h-4 w-4" />Muat data Excel perusahaan</Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Muat ulang data Excel perusahaan?</AlertDialogTitle>
                <AlertDialogDescription>
                  Semua data di aplikasi saat ini akan diganti dengan data dari public/data/armada.json. Perubahan yang sudah Anda input secara manual akan hilang.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Batal</AlertDialogCancel>
                <AlertDialogAction onClick={load}>Ya, muat ulang</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>

          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="outline"><RotateCcw className="h-4 w-4" />Kosongkan semua data</Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Kosongkan semua data?</AlertDialogTitle>
                <AlertDialogDescription>
                  Semua data kendaraan, servis, kontrak, dokumen, insiden, dan biaya di browser ini akan dihapus. Data Excel perusahaan bisa dimuat ulang kapan saja.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Batal</AlertDialogCancel>
                <AlertDialogAction onClick={() => { clearAll(); toast.success("Semua data dikosongkan."); }}>
                  Ya, kosongkan
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Kondisi data saat ini</CardTitle></CardHeader>
        <CardContent>
          <dl className="grid gap-3 sm:grid-cols-3">
            {live.map(([k, v]) => (
              <div key={k} className="rounded-md border p-3">
                <dd className="text-2xl font-semibold tabular-nums">{v}</dd>
                <dt className="text-xs text-muted-foreground">{k}</dt>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>

      {notes.length > 0 && (
        <Card>
          <CardHeader><CardTitle className="text-base">Catatan dari konversi Excel</CardTitle></CardHeader>
          <CardContent>
            <ul className="grid list-disc gap-2 pl-5 text-sm">
              {notes.map((n) => <li key={n}>{n}</li>)}
            </ul>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader><CardTitle className="text-base">Memperbarui dari Excel</CardTitle></CardHeader>
        <CardContent className="grid gap-2 text-sm">
          <p>Setelah file Excel diperbarui, jalankan di folder proyek:</p>
          <pre className="overflow-x-auto rounded-md bg-muted p-3 text-xs">python3 scripts/convert_excel.py /folder/berisi/xlsx</pre>
          <p>Lalu buka halaman ini dan klik “Muat data Excel perusahaan”. Data yang sudah Anda input di aplikasi akan tertimpa, jadi simpan dulu laporan yang dibutuhkan.</p>
        </CardContent>
      </Card>
    </div>
  );
}
