"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { FilterSelect } from "@/components/filter-select";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { latestContracts, latestDocuments } from "@/lib/alerts";
import { serviceReminder } from "@/lib/reminder";
import { useFleet } from "@/lib/store";
import { CITIES } from "@/lib/types";
import { cn, formatDate, formatMonth, toISODate } from "@/lib/utils";

type Kind = "Servis" | "Pajak" | "Dokumen" | "Kontrak";
const KINDS: Kind[] = ["Servis", "Pajak", "Dokumen", "Kontrak"];
interface Ev { date: string; kind: Kind; vehicleId: string; plate: string; city: string; text: string }

const chip: Record<Kind, string> = {
  Servis: "bg-accent text-accent-foreground",
  Pajak: "bg-warn-soft text-warn",
  Dokumen: "bg-warn-soft text-warn",
  Kontrak: "bg-secondary text-secondary-foreground",
};
const DAYS = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];

export default function CalendarPage() {
  const { vehicles, documents, contracts } = useFleet();
  const [city, setCity] = useState("");
  const [kind, setKind] = useState("");
  const [selectedDate, setSelectedDate] = useState("");
  const [cursor, setCursor] = useState(() => {
    const n = new Date();
    return new Date(n.getFullYear(), n.getMonth(), 1);
  });
  const y = cursor.getFullYear();
  const m = cursor.getMonth();

  const events = useMemo(() => {
    const byId = new Map(vehicles.map((v) => [v.id, v]));
    const out: Ev[] = [];
    for (const v of vehicles) {
      if (v.status === "Nonaktif" || v.status === "Hilang") continue;
      const r = serviceReminder(v);
      if (!r.noData && r.nextDate) out.push({ date: toISODate(r.nextDate), kind: "Servis", vehicleId: v.id, plate: v.plate, city: v.city, text: "Jadwal servis berikutnya" });
      if (v.taxDate) out.push({ date: v.taxDate, kind: "Pajak", vehicleId: v.id, plate: v.plate, city: v.city, text: "Jatuh tempo pajak" });
    }
    for (const d of latestDocuments(documents).values()) {
      const v = byId.get(d.vehicleId);
      if (v) out.push({ date: d.expiry, kind: "Dokumen", vehicleId: v.id, plate: v.plate, city: v.city, text: `${d.type} habis` });
    }
    for (const c of latestContracts(contracts).values()) {
      const v = byId.get(c.vehicleId);
      if (v && v.status === "Aktif") out.push({ date: c.end, kind: "Kontrak", vehicleId: v.id, plate: v.plate, city: v.city, text: `Kontrak ${c.contractNo} berakhir` });
    }
    return out.filter((e) => (!city || e.city === city) && (!kind || e.kind === kind));
  }, [vehicles, documents, contracts, city, kind]);

  const prefix = `${y}-${String(m + 1).padStart(2, "0")}`;
  const monthEvents = useMemo(
    () => events.filter((e) => e.date.startsWith(prefix)).sort((a, b) => a.date.localeCompare(b.date)),
    [events, prefix],
  );
  const byDate = useMemo(() => {
    const map = new Map<string, Ev[]>();
    for (const e of monthEvents) map.set(e.date, [...(map.get(e.date) ?? []), e]);
    return map;
  }, [monthEvents]);

  const listedEvents = selectedDate ? (byDate.get(selectedDate) ?? []) : monthEvents;

  const offset = (new Date(y, m, 1).getDay() + 6) % 7;
  const total = new Date(y, m + 1, 0).getDate();
  const cells: (number | null)[] = [...Array(offset).fill(null), ...Array.from({ length: total }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  const todayISO = toISODate(new Date());

  const moveMonth = (delta: number) => {
    setSelectedDate("");
    setCursor(new Date(y, m + delta, 1));
  };

  return (
    <div className="grid gap-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Kalender servis</h1>
          <p className="text-sm text-muted-foreground">Klik tanggal pada kalender untuk memfilter agenda hari tersebut.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <FilterSelect className="w-40 bg-card" value={kind} onValueChange={setKind} allLabel="Semua jenis" options={KINDS} ariaLabel="Filter jenis agenda" />
          <FilterSelect className="w-44 bg-card" value={city} onValueChange={setCity} allLabel="Semua kota" options={CITIES} ariaLabel="Filter kota" />
        </div>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button variant="outline" size="icon" aria-label="Bulan sebelumnya" onClick={() => moveMonth(-1)}><ChevronLeft className="h-4 w-4" /></Button>
          <h2 className="min-w-40 text-center text-base font-semibold capitalize">{formatMonth(prefix)}</h2>
          <Button variant="outline" size="icon" aria-label="Bulan berikutnya" onClick={() => moveMonth(1)}><ChevronRight className="h-4 w-4" /></Button>
        </div>
        {selectedDate && (
          <Button variant="outline" size="sm" onClick={() => setSelectedDate("")}>
            <X className="h-3.5 w-3.5" />Menampilkan {formatDate(selectedDate)} · Tampilkan semua
          </Button>
        )}
      </div>

      <Card className="overflow-hidden">
        <div className="grid grid-cols-7 border-b bg-muted/60 text-center text-xs font-medium text-muted-foreground">
          {DAYS.map((d) => <div key={d} className="py-2">{d}</div>)}
        </div>
        <div className="grid grid-cols-7">
          {cells.map((day, i) => {
            const iso = day ? `${prefix}-${String(day).padStart(2, "0")}` : "";
            const list = day ? byDate.get(iso) ?? [] : [];
            const isSelected = !!iso && selectedDate === iso;
            return (
              <div
                key={i}
                role={day ? "button" : undefined}
                tabIndex={day ? 0 : undefined}
                onClick={() => day && setSelectedDate((prev) => (prev === iso ? "" : iso))}
                onKeyDown={(e) => {
                  if (day && (e.key === "Enter" || e.key === " ")) {
                    e.preventDefault();
                    setSelectedDate((prev) => (prev === iso ? "" : iso));
                  }
                }}
                className={cn(
                  "min-h-16 border-b border-r p-1.5 transition-colors sm:min-h-24",
                  !day && "bg-muted/30",
                  day && "cursor-pointer hover:bg-muted/40",
                  isSelected && "bg-accent/40 ring-2 ring-inset ring-primary",
                )}
              >
                {day && (
                  <>
                    <span className={cn("text-xs", iso === todayISO ? "rounded bg-primary px-1.5 py-0.5 font-semibold text-primary-foreground" : "text-muted-foreground")}>{day}</span>
                    <div className="mt-1 hidden gap-1 sm:grid">
                      {list.slice(0, 2).map((e, k) => (
                        <div key={k} title={`${e.plate}: ${e.text}`} className={cn("truncate rounded px-1 py-0.5 text-[10px] font-medium", chip[e.kind])}>{e.plate}</div>
                      ))}
                      {list.length > 2 && <span className="text-[10px] text-muted-foreground">+{list.length - 2} lagi</span>}
                    </div>
                    {list.length > 0 && <span className="mt-1 block text-[10px] font-medium text-primary sm:hidden">{list.length} agenda</span>}
                  </>
                )}
              </div>
            );
          })}
        </div>
      </Card>

      <Card>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Tanggal</TableHead>
              <TableHead>Kendaraan</TableHead>
              <TableHead>Kota</TableHead>
              <TableHead>Jenis</TableHead>
              <TableHead>Agenda</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {listedEvents.length === 0 && (
              <TableRow>
                <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">
                  {selectedDate ? `Tidak ada agenda pada ${formatDate(selectedDate)}.` : "Tidak ada agenda pada bulan ini."}
                </TableCell>
              </TableRow>
            )}
            {listedEvents.length > 150 && (
              <TableRow>
                <TableCell colSpan={5} className="py-3 text-center text-xs text-muted-foreground">
                  150 dari {listedEvents.length} agenda ditampilkan. Pakai filter kota/jenis atau klik tanggal tertentu.
                </TableCell>
              </TableRow>
            )}
            {listedEvents.slice(0, 150).map((e, i) => (
              <TableRow key={i}>
                <TableCell>{formatDate(e.date)}</TableCell>
                <TableCell className="font-medium">
                  <Link href={`/vehicles/${e.vehicleId}`} className="text-primary underline-offset-4 hover:underline">{e.plate}</Link>
                </TableCell>
                <TableCell>{e.city}</TableCell>
                <TableCell><span className={cn("rounded px-2 py-0.5 text-xs font-medium", chip[e.kind])}>{e.kind}</span></TableCell>
                <TableCell>{e.text}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}
