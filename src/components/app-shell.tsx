"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMemo, useState } from "react";
import {
  BarChart3, CalendarDays, CarFront, Database, FileSignature, FileText, History, LayoutDashboard, Menu, Receipt, ShieldAlert, Wrench,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { serviceReminder } from "@/lib/reminder";
import { useFleet } from "@/lib/store";
import { cn } from "@/lib/utils";

type NavItem = { href: string; label: string; icon: React.ComponentType<{ className?: string }>; badgeKey?: "service" | "incident" };
const navGroups: { title: string; items: NavItem[] }[] = [
  {
    title: "Operasional",
    items: [
      { href: "/", label: "Dashboard", icon: LayoutDashboard },
      { href: "/vehicles", label: "Kendaraan", icon: CarFront },
      { href: "/service", label: "Servis", icon: Wrench, badgeKey: "service" },
      { href: "/calendar", label: "Kalender", icon: CalendarDays },
    ],
  },
  {
    title: "Administrasi",
    items: [
      { href: "/contracts", label: "Kontrak", icon: FileSignature },
      { href: "/documents", label: "Dokumen", icon: FileText },
      { href: "/incidents", label: "Insiden", icon: ShieldAlert, badgeKey: "incident" },
    ],
  },
  {
    title: "Keuangan & Laporan",
    items: [
      { href: "/costs", label: "Biaya", icon: Receipt },
      { href: "/reports", label: "Laporan", icon: BarChart3 },
    ],
  },
  {
    title: "Sistem",
    items: [
      { href: "/activity", label: "Aktivitas", icon: History },
      { href: "/data", label: "Data", icon: Database },
    ],
  },
];

function SidebarContent({
  path,
  actor,
  setActor,
  account,
  badges,
  onNavigate,
}: {
  path: string;
  actor: string;
  setActor: (name: string) => void;
  account: { name: string; email: string } | null;
  badges: { service: number; incident: number };
  onNavigate?: () => void;
}) {
  return (
    <div className="flex h-full flex-col bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 text-slate-100">
      <div className="flex items-center gap-2.5 px-5 py-4">
        <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary text-primary-foreground ring-1 ring-white/15">
          <CarFront className="h-4 w-4" />
        </div>
        <div>
          <p className="text-sm font-semibold leading-none text-white">Monitoring Armada</p>
          <p className="mt-1 text-xs text-slate-400">Sewa PLN · Papua & Maluku</p>
        </div>
      </div>
      <Separator className="bg-slate-800" />
      <nav className="flex-1 space-y-4 overflow-y-auto p-3">
        {navGroups.map((group) => (
          <div key={group.title} className="space-y-1">
            <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400/80">
              {group.title}
            </p>
            {group.items.map(({ href, label, icon: Icon, badgeKey }) => {
              const active = href === "/" ? path === "/" : path.startsWith(href);
              const count = badgeKey ? badges[badgeKey] : 0;
              return (
                <Link
                  key={href}
                  href={href}
                  onClick={onNavigate}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex items-center justify-between gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors",
                    active
                      ? "bg-primary text-primary-foreground shadow-sm ring-1 ring-white/10"
                      : "text-slate-300 hover:bg-slate-800/80 hover:text-white",
                  )}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4 shrink-0" />
                    {label}
                  </span>
                  {count > 0 && (
                    <Badge variant={badgeKey === "service" ? "danger" : "warn"} className="px-1.5 py-0 text-[11px]">
                      {count}
                    </Badge>
                  )}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>
      <Separator className="bg-slate-800" />
      {account ? (
        <div className="grid gap-0.5 p-4">
          <span className="text-xs text-slate-400">Masuk sebagai</span>
          <span className="truncate text-sm font-medium text-slate-100">{account.name}</span>
          {account.name !== account.email && <span className="truncate text-xs text-slate-400">{account.email}</span>}
        </div>
      ) : (
        <div className="grid gap-1.5 p-4">
          <div className="flex items-center justify-between">
            <Label htmlFor="actor" className="text-xs text-slate-300">
              Nama Anda
            </Label>
            <span className={cn("text-[11px]", actor.trim() ? "text-emerald-400" : "text-amber-400")}>
              {actor.trim() ? "Aktif di log" : "Belum diisi"}
            </span>
          </div>
          <Input
            id="actor"
            value={actor}
            onChange={(e) => setActor(e.target.value)}
            placeholder="Contoh: Budi (Admin Sorong)"
            className="h-9 border-slate-700 bg-slate-900/90 text-slate-100 placeholder:text-slate-500 focus-visible:ring-cyan-500 focus-visible:ring-offset-slate-950"
          />
        </div>
      )}
    </div>
  );
}

function LoadingSkeleton() {
  return (
    <div className="grid gap-6">
      <div className="space-y-2">
        <Skeleton className="h-7 w-48" />
        <Skeleton className="h-4 w-72" />
      </div>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} className="h-28 rounded-lg" />
        ))}
      </div>
      <Skeleton className="h-80 rounded-lg" />
    </div>
  );
}

function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="mx-auto mt-16 grid max-w-md gap-3 rounded-lg border bg-card p-6 text-center">
      <h1 className="text-lg font-semibold">Data tidak bisa dimuat</h1>
      <p className="text-sm text-muted-foreground">{message}</p>
      <Button onClick={onRetry} className="mx-auto">Coba lagi</Button>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const { ready, loadError, reload, user, actor, setActor, vehicles, incidents } = useFleet();
  const account = user && user.email !== "local" ? { name: user.name, email: user.email } : null;
  const [mobileOpen, setMobileOpen] = useState(false);

  const badges = useMemo(() => {
    const service = vehicles.filter(
      (v) => v.status !== "Nonaktif" && v.status !== "Hilang" && (() => {
        const r = serviceReminder(v);
        return !r.noData && r.level === "overdue";
      })(),
    ).length;
    const incident = incidents.filter((i) => i.status !== "Selesai").length;
    return { service, incident };
  }, [vehicles, incidents]);

  return (
    <div className="min-h-screen md:flex">
      <header className="sticky top-0 z-40 flex items-center justify-between border-b border-slate-800 bg-slate-950 px-4 py-3 text-slate-100 print:hidden md:hidden">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-primary text-primary-foreground ring-1 ring-white/15">
            <CarFront className="h-4 w-4" />
          </div>
          <span className="text-sm font-semibold text-white">Monitoring Armada</span>
        </div>
        <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
          <SheetTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="text-slate-200 hover:bg-slate-800 hover:text-white"
              aria-label="Buka menu navigasi"
            >
              <Menu className="h-4 w-4" />
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="w-72 border-r-slate-800 bg-slate-950 p-0 text-slate-100">
            <SheetHeader className="sr-only">
              <SheetTitle>Navigasi Monitoring Armada</SheetTitle>
              <SheetDescription>Menu utama aplikasi monitoring armada</SheetDescription>
            </SheetHeader>
            <SidebarContent path={path} actor={actor} setActor={setActor} account={account} badges={badges} onNavigate={() => setMobileOpen(false)} />
          </SheetContent>
        </Sheet>
      </header>

      <aside className="hidden border-r border-slate-800 bg-slate-950 print:hidden md:sticky md:top-0 md:flex md:h-screen md:w-64 md:shrink-0 md:flex-col">
        <SidebarContent path={path} actor={actor} setActor={setActor} account={account} badges={badges} />
      </aside>

      <main className="bg-canvas min-w-0 flex-1 p-4 md:p-8 print:bg-none print:bg-white print:p-0">
        {!ready ? <LoadingSkeleton /> : loadError && !user ? <LoadError message={loadError} onRetry={() => void reload()} /> : children}
      </main>
    </div>
  );
}
