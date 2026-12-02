"use client";

import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useFleet } from "@/lib/store";
import { formatDateTime } from "@/lib/utils";

export default function ActivityPage() {
  const { audit, actor } = useFleet();
  return (
    <div className="grid gap-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Riwayat aktivitas</h1>
        <p className="text-sm text-muted-foreground">
          300 perubahan terakhir. {actor ? "" : "Isi “Nama Anda” di sidebar agar perubahan tercatat atas nama Anda."}
        </p>
      </header>
      <Card>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Waktu</TableHead>
              <TableHead>Pengguna</TableHead>
              <TableHead>Aksi</TableHead>
              <TableHead>Detail</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {audit.length === 0 && (
              <TableRow><TableCell colSpan={4} className="py-10 text-center text-muted-foreground">Belum ada aktivitas. Perubahan data akan muncul di sini.</TableCell></TableRow>
            )}
            {audit.map((a) => (
              <TableRow key={a.id}>
                <TableCell className="whitespace-nowrap">{formatDateTime(a.at)}</TableCell>
                <TableCell>{a.actor}</TableCell>
                <TableCell className="font-medium">{a.action}</TableCell>
                <TableCell className="text-muted-foreground">{a.detail}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}
