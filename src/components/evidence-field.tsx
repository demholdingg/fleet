"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Camera, ChevronLeft, ChevronRight, Download, ImageIcon, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  deleteEvidences, getEvidences, prepareEvidenceImage, putEvidences, type StoredEvidence,
} from "@/lib/evidence-db";
import { cn } from "@/lib/utils";
import type { ServiceRecord } from "@/lib/types";

export interface PendingEvidence {
  stored: StoredEvidence;
  previewUrl: string;
}

export interface LoadedEvidence {
  item: StoredEvidence;
  url: string;
}

const formatBytes = (bytes: number) => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

/** Hook untuk memuat berkas evidence dari server berdasarkan array ID dan mengelola ObjectURL. */
export function useLoadedEvidences(ids: string[] | undefined) {
  const key = (ids ?? []).join(",");
  const [items, setItems] = useState<LoadedEvidence[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const list = key ? key.split(",") : [];
    if (list.length === 0) {
      setItems([]);
      return;
    }
    let cancelled = false;
    const urls: string[] = [];
    setLoading(true);
    getEvidences(list)
      .then((res) => {
        if (cancelled) return;
        const mapped = res.map((item) => {
          const url = URL.createObjectURL(item.blob);
          urls.push(url);
          return { item, url };
        });
        setItems(mapped);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
      for (const u of urls) URL.revokeObjectURL(u);
    };
  }, [key]);

  return { items, loading };
}

/**
 * State draft evidence untuk form dialog. Perubahan hanya diunggah/dihapus di server saat `commit()`.
 */
export function useEvidenceDraft(initialIds?: string[]) {
  const [existingIds, setExistingIds] = useState<string[]>(initialIds ?? []);
  const [removedIds, setRemovedIds] = useState<string[]>([]);
  const [pending, setPending] = useState<PendingEvidence[]>([]);
  const [busy, setBusy] = useState(false);
  const pendingRef = useRef<PendingEvidence[]>([]);
  pendingRef.current = pending;

  useEffect(() => {
    return () => {
      for (const p of pendingRef.current) URL.revokeObjectURL(p.previewUrl);
    };
  }, []);

  const reset = useCallback((nextIds?: string[]) => {
    for (const p of pendingRef.current) URL.revokeObjectURL(p.previewUrl);
    setExistingIds(nextIds ?? []);
    setRemovedIds([]);
    setPending([]);
    setBusy(false);
  }, []);

  const addFiles = useCallback(async (files: FileList | File[], maxFiles = 5) => {
    const arr = Array.from(files).filter((f) => f.type.startsWith("image/"));
    if (arr.length === 0) {
      toast.error("Pilih berkas gambar (JPG, PNG, atau WebP).");
      return;
    }
    const available = maxFiles - (existingIds.length + pendingRef.current.length);
    if (available <= 0) {
      toast.error(`Maksimal ${maxFiles} foto evidence.`);
      return;
    }
    const slice = arr.slice(0, available);
    setBusy(true);
    try {
      const prepared = await Promise.all(
        slice.map(async (file) => {
          const stored = await prepareEvidenceImage(file);
          return { stored, previewUrl: URL.createObjectURL(stored.blob) };
        }),
      );
      setPending((p) => [...p, ...prepared]);
      if (arr.length > available) toast.info(`Hanya ${available} foto ditambahkan (batas ${maxFiles}).`);
    } finally {
      setBusy(false);
    }
  }, [existingIds.length]);

  const removeExisting = useCallback((id: string) => {
    setExistingIds((p) => p.filter((x) => x !== id));
    setRemovedIds((p) => (p.includes(id) ? p : [...p, id]));
  }, []);

  const removePending = useCallback((id: string) => {
    setPending((p) => {
      const target = p.find((x) => x.stored.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return p.filter((x) => x.stored.id !== id);
    });
  }, []);

  const commit = useCallback(async (): Promise<string[] | undefined> => {
    if (pendingRef.current.length > 0) {
      await putEvidences(pendingRef.current.map((p) => p.stored));
    }
    if (removedIds.length > 0) {
      await deleteEvidences(removedIds);
    }
    const allIds = [...existingIds, ...pendingRef.current.map((p) => p.stored.id)];
    return allIds.length > 0 ? allIds : undefined;
  }, [existingIds, removedIds]);

  const totalCount = existingIds.length + pending.length;

  return {
    existingIds,
    pending,
    busy,
    count: totalCount,
    hasImages: totalCount > 0,
    reset,
    addFiles,
    removeExisting,
    removePending,
    commit,
  };
}

export type EvidenceDraft = ReturnType<typeof useEvidenceDraft>;

export function EvidenceUploadField({
  draft,
  label = "Evidence foto (opsional)",
  hint = "Otomatis dikompres di browser (maks. 5 foto).",
  maxFiles = 5,
  required,
  invalid,
  className,
}: {
  draft: EvidenceDraft;
  label?: string;
  hint?: string;
  maxFiles?: number;
  required?: boolean;
  invalid?: boolean;
  className?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const { items: loaded } = useLoadedEvidences(draft.existingIds);
  const totalCount = draft.count;

  return (
    <div
      className={cn(
        "grid gap-2",
        (required || invalid) && "rounded-md border p-2.5",
        invalid ? "border-destructive bg-destructive/5" : required ? "border-border bg-muted/20" : undefined,
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium leading-none">
          {label}
          {required && <span className="ml-0.5 text-destructive" aria-hidden="true">*</span>}
        </span>
        <span className={cn("text-xs", invalid ? "font-medium text-destructive" : "text-muted-foreground")}>
          {totalCount}/{maxFiles}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={draft.busy || totalCount >= maxFiles}
          onClick={() => inputRef.current?.click()}
        >
          {draft.busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
          {draft.busy ? "Mengompres…" : "Tambah foto"}
        </Button>
        <span className="text-xs text-muted-foreground">{hint}</span>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.currentTarget.files?.length) void draft.addFiles(e.currentTarget.files, maxFiles);
            e.currentTarget.value = "";
          }}
        />
      </div>

      {(loaded.length > 0 || draft.pending.length > 0) && (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
          {loaded.map(({ item, url }) => (
            <div key={item.id} className="group relative overflow-hidden rounded-md border bg-muted/40">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={url} alt={item.name} className="h-20 w-full object-cover" />
              <button
                type="button"
                aria-label={`Hapus foto ${item.name}`}
                onClick={() => draft.removeExisting(item.id)}
                className="absolute right-1 top-1 rounded bg-black/70 p-1 text-white opacity-90 hover:bg-destructive"
              >
                <Trash2 className="h-3 w-3" />
              </button>
              <p className="truncate px-1 py-0.5 text-[10px] text-muted-foreground">{formatBytes(item.size)}</p>
            </div>
          ))}
          {draft.pending.map(({ stored, previewUrl }) => (
            <div key={stored.id} className="group relative overflow-hidden rounded-md border border-primary/40 bg-muted/40">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={previewUrl} alt={stored.name} className="h-20 w-full object-cover" />
              <button
                type="button"
                aria-label={`Hapus foto ${stored.name}`}
                onClick={() => draft.removePending(stored.id)}
                className="absolute right-1 top-1 rounded bg-black/70 p-1 text-white opacity-90 hover:bg-destructive"
              >
                <Trash2 className="h-3 w-3" />
              </button>
              <p className="truncate px-1 py-0.5 text-[10px] text-muted-foreground">{formatBytes(stored.size)}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function EvidenceLightbox({
  ids,
  labels,
  open,
  onOpenChange,
  initialIndex = 0,
  title = "Evidence foto",
}: {
  ids: string[];
  labels?: Record<string, string>;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  initialIndex?: number;
  title?: string;
}) {
  const { items, loading } = useLoadedEvidences(open ? ids : undefined);
  const [index, setIndex] = useState(initialIndex);

  useEffect(() => {
    if (open) setIndex(initialIndex);
  }, [open, initialIndex]);

  const current = items[Math.min(index, Math.max(0, items.length - 1))];
  const currentLabel = current && labels?.[current.item.id];

  function downloadCurrent() {
    if (!current) return;
    const a = document.createElement("a");
    a.href = current.url;
    a.download = current.item.name || `${current.item.id}.webp`;
    a.click();
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {current
              ? `${currentLabel ? `[${currentLabel}] ` : ""}${current.item.name} · ${formatBytes(current.item.size)}${current.item.width ? ` · ${current.item.width}×${current.item.height}` : ""} (${index + 1}/${items.length})`
              : "Memuat gambar…"}
          </DialogDescription>
        </DialogHeader>

        {loading && (
          <div className="flex h-64 items-center justify-center text-sm text-muted-foreground">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Memuat foto…
          </div>
        )}

        {!loading && items.length === 0 && (
          <div className="flex h-48 items-center justify-center text-sm text-muted-foreground">
            Foto tidak ditemukan di server.
          </div>
        )}

        {!loading && current && (
          <div className="grid gap-3">
            <div className="relative flex max-h-[65vh] items-center justify-center overflow-hidden rounded-md border bg-muted/30">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={current.url} alt={current.item.name} className="max-h-[65vh] w-auto object-contain" />
            </div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {items.length > 1 && (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setIndex((i) => (i - 1 + items.length) % items.length)}
                    >
                      <ChevronLeft className="h-4 w-4" />Sebelumnya
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setIndex((i) => (i + 1) % items.length)}
                    >
                      Berikutnya<ChevronRight className="h-4 w-4" />
                    </Button>
                  </>
                )}
              </div>
              <Button type="button" variant="outline" size="sm" onClick={downloadCurrent}>
                <Download className="h-4 w-4" />Unduh foto
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** Badge / tombol ringkas untuk sel tabel yang memiliki evidence foto. */
export function EvidenceBadges({ ids, title = "Evidence foto" }: { ids?: string[]; title?: string }) {
  const [open, setOpen] = useState(false);
  const count = ids?.length ?? 0;
  if (count === 0) return <span className="text-muted-foreground">-</span>;

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="h-7 gap-1 px-2 text-xs"
        onClick={(e) => {
          e.stopPropagation();
          setOpen(true);
        }}
      >
        <ImageIcon className="h-3.5 w-3.5" />
        {count} foto
      </Button>
      <EvidenceLightbox ids={ids!} open={open} onOpenChange={setOpen} title={title} />
    </>
  );
}

export interface EvidenceGroup {
  label: string;
  ids?: string[];
}

export const serviceEvidenceGroups = (
  s: Pick<ServiceRecord, "odometerEvidenceIds" | "plateEvidenceIds" | "beforeEvidenceIds" | "afterEvidenceIds" | "evidenceIds">,
): EvidenceGroup[] => [
  { label: "Odometer", ids: s.odometerEvidenceIds },
  { label: "Plat Nomor", ids: s.plateEvidenceIds },
  { label: "Before", ids: s.beforeEvidenceIds },
  { label: "After", ids: s.afterEvidenceIds },
  { label: "Nota", ids: s.evidenceIds },
];

/** Tombol ringkas untuk evidence terstruktur (mis. Odometer, Plat Nomor, Before, After). */
export function GroupedEvidenceBadges({ groups, title = "Evidence foto" }: { groups: EvidenceGroup[]; title?: string }) {
  const [open, setOpen] = useState(false);
  const [initialIndex, setInitialIndex] = useState(0);

  const { ids, labels, filledGroups } = useMemo(() => {
    const outIds: string[] = [];
    const map: Record<string, string> = {};
    const nonEmpty: { label: string; startIdx: number; count: number }[] = [];
    for (const g of groups) {
      const list = (g.ids ?? []).filter(Boolean);
      if (list.length === 0) continue;
      nonEmpty.push({ label: g.label, startIdx: outIds.length, count: list.length });
      for (const id of list) {
        if (!map[id]) {
          map[id] = g.label;
          outIds.push(id);
        }
      }
    }
    return { ids: outIds, labels: map, filledGroups: nonEmpty };
  }, [groups]);

  if (ids.length === 0) return <span className="text-muted-foreground">-</span>;

  return (
    <>
      <div className="flex flex-wrap gap-1">
        {filledGroups.map((g) => (
          <Button
            key={g.label}
            type="button"
            variant="outline"
            size="sm"
            className="h-6 gap-1 px-1.5 text-[11px]"
            onClick={(e) => {
              e.stopPropagation();
              setInitialIndex(g.startIdx);
              setOpen(true);
            }}
          >
            <ImageIcon className="h-3 w-3" />
            {g.label}
            {g.count > 1 && <span>({g.count})</span>}
          </Button>
        ))}
      </div>
      <EvidenceLightbox ids={ids} labels={labels} open={open} onOpenChange={setOpen} initialIndex={initialIndex} title={title} />
    </>
  );
}

/** Galeri thumbnail foto (klik untuk lightbox, mendukung cetak PDF). */
export function EvidenceGallery({
  ids,
  title = "Foto unit",
  emptyText = "Belum ada foto.",
  compact,
}: {
  ids?: string[];
  title?: string;
  emptyText?: string;
  compact?: boolean;
}) {
  const safeIds = useMemo(() => ids ?? [], [ids]);
  const { items } = useLoadedEvidences(safeIds);
  const [open, setOpen] = useState(false);
  const [idx, setIdx] = useState(0);

  if (safeIds.length === 0) {
    return <p className="text-sm text-muted-foreground">{emptyText}</p>;
  }

  return (
    <>
      <div className={cn("grid gap-2", compact ? "grid-cols-3 sm:grid-cols-6" : "grid-cols-2 sm:grid-cols-4 md:grid-cols-6")}>
        {items.map(({ item, url }, i) => (
          <button
            key={item.id}
            type="button"
            onClick={() => { setIdx(i); setOpen(true); }}
            className="group overflow-hidden rounded-md border bg-muted/30 text-left transition-colors hover:border-primary"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={url}
              alt={item.name}
              className={cn("w-full object-cover print:max-h-24", compact ? "h-16" : "h-24")}
            />
            <p className="truncate px-1.5 py-1 text-[10px] text-muted-foreground print:hidden">{item.name}</p>
          </button>
        ))}
      </div>
      <EvidenceLightbox ids={safeIds} open={open} onOpenChange={setOpen} initialIndex={idx} title={title} />
    </>
  );
}
