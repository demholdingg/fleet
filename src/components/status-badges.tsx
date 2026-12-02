import { Badge } from "@/components/ui/badge";
import type { Level, serviceReminder } from "@/lib/reminder";
import type { VehicleStatus } from "@/lib/types";

const levelVariant = { overdue: "danger", soon: "warn", ok: "good" } as const;

export function LevelBadge({ level, children }: { level: Level; children: React.ReactNode }) {
  return <Badge variant={levelVariant[level]}>{children}</Badge>;
}

export function StatusBadge({ status }: { status: VehicleStatus }) {
  const v = status === "Aktif" ? "good" : status === "Servis" ? "warn" : status === "Hilang" ? "danger" : "neutral";
  return <Badge variant={v}>{status}</Badge>;
}

type Reminder = ReturnType<typeof serviceReminder>;

export function serviceLabel(r: Reminder) {
  if (r.noData) return "Belum ada data servis";
  if (r.level === "overdue") return "Segera servis";
  if (r.level === "soon") return "Jadwal servis";
  return `${r.kmLeft.toLocaleString("id-ID")} km lagi`;
}

export function ServiceBadge({ r }: { r: Reminder }) {
  return r.noData ? <Badge>{serviceLabel(r)}</Badge> : <LevelBadge level={r.level}>{serviceLabel(r)}</LevelBadge>;
}

export function taxLabel(r: { level: Level; daysLeft: number }) {
  if (r.daysLeft === 9999) return "Belum ada data";
  return r.daysLeft < 0 ? `Lewat ${Math.abs(r.daysLeft)} hari` : `${r.daysLeft} hari lagi`;
}
