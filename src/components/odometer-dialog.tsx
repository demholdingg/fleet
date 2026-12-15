"use client";

import { useState } from "react";
import { Gauge } from "lucide-react";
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
            if (saving) return;
            setSaving(true);
            try {
              let evidenceIds: string[] | undefined;
      try { evidenceIds = await draft.commit(); } catch (err) { toast.error(err instanceof Error ? err.message : "Foto gagal diunggah."); return; }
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
          <EvidenceUploadField draft={draft} label="Foto speedometer / odometer (opsional)" maxFiles={3} />
          <DialogFooter className="mt-1">
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={saving}>Batal</Button>
            <Button type="submit" disabled={saving}>{saving ? "Menyimpan..." : "Simpan odometer"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
