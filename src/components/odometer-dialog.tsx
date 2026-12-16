"use client";

import { useState } from "react";
import { AlertCircle, Gauge } from "lucide-react";
import { toast } from "sonner";
import { EvidenceUploadField, useEvidenceDraft } from "@/components/evidence-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useFleet } from "@/lib/store";
import type { Vehicle } from "@/lib/types";

export function OdometerDialog({ vehicle }: { vehicle: Vehicle }) {
  const { updateOdometer } = useFleet();
  const [open, setOpen] = useState(false);
  const [km, setKm] = useState(String(vehicle.odometer));
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const draft = useEvidenceDraft();

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) {
          setKm(String(vehicle.odometer));
          setNotes("");
          draft.reset();
        }
      }}
    >
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm"><Gauge className="h-4 w-4" />Update km</Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Update odometer</DialogTitle>
          <DialogDescription>{vehicle.plate} · {vehicle.model}</DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-3"
          onSubmit={async (e) => {
            e.preventDefault();
            if (saving || draft.busy) return;
            if (!draft.hasImages) {
              toast.error("Foto speedometer / odometer wajib diunggah sebelum menyimpan.");
              return;
            }
            setSaving(true);
            try {
              let evidenceIds: string[] | undefined;
              try {
                evidenceIds = await draft.commit();
              } catch (err) {
                toast.error(err instanceof Error ? err.message : "Foto gagal diunggah.");
                return;
              }
              if (!(await updateOdometer(vehicle.id, Number(km), { evidenceIds, notes: notes.trim() || undefined }))) return;
              toast.success(`Odometer ${vehicle.plate} diperbarui ke ${Number(km).toLocaleString("id-ID")} km.`);
              setOpen(false);
            } finally {
              setSaving(false);
            }
          }}
        >
          <Field label="Odometer (km)">
            <Input required type="number" min={vehicle.odometer} value={km} onChange={(e) => setKm(e.target.value)} />
          </Field>
          <Field label="Catatan (opsional)">
            <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Pengecekan rutin mingguan" />
          </Field>
          <EvidenceUploadField
            draft={draft}
            required
            invalid={!draft.hasImages}
            label="Foto speedometer / odometer"
            hint="Wajib min. 1 foto"
            maxFiles={3}
          />
          {!draft.hasImages && (
            <div role="alert" className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-xs text-destructive">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>Data belum bisa disimpan sebelum foto odometer diunggah.</span>
            </div>
          )}
          <DialogFooter className="mt-1">
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={saving}>Batal</Button>
            <Button type="submit" disabled={saving || draft.busy || !draft.hasImages}>
              {saving ? "Menyimpan..." : "Simpan odometer"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
