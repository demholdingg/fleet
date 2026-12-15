"use client";

import { useId, useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EvidenceUploadField, useEvidenceDraft } from "@/components/evidence-field";
import { VehicleSelect } from "@/components/form-dialog";
import { useFleet } from "@/lib/store";
import { WORKSHOP_TYPES, type ServiceRecord, type WorkshopType } from "@/lib/types";
import { toISODate } from "@/lib/utils";

export function ServiceDialog({
  trigger,
  vehicleId,
  record,
}: {
  trigger: ReactNode;
  vehicleId?: string;
  record?: ServiceRecord;
}) {
  const { vehicles, services, addService, updateService } = useFleet();
  const isEdit = !!record;
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [vid, setVid] = useState(record?.vehicleId ?? vehicleId ?? "");
  const [date, setDate] = useState(record?.date ?? toISODate(new Date()));
  const [km, setKm] = useState(record ? String(record.km) : "");
  const [workshopType, setWorkshopType] = useState<WorkshopType>(record?.workshopType ?? "Rekanan");
  const [workshop, setWorkshop] = useState(record?.workshop ?? "");
  const [cost, setCost] = useState(record?.cost ? String(record.cost) : "");
  const [notes, setNotes] = useState(record?.notes ?? "");
  const [saving, setSaving] = useState(false);
  const draft = useEvidenceDraft(record?.evidenceIds);

  const workshopSuggestions = useMemo(() => {
    const names = services
      .filter((s) => (s.workshopType ?? "Rekanan") === workshopType && s.workshop.trim())
      .map((s) => s.workshop.trim());
    return [...new Set(names)].sort();
  }, [services, workshopType]);

  function onOpen(o: boolean) {
    setOpen(o);
    if (o) {
      draft.reset(record?.evidenceIds);
      if (record) {
        setVid(record.vehicleId);
        setDate(record.date);
        setKm(String(record.km));
        setWorkshopType(record.workshopType ?? "Rekanan");
        setWorkshop(record.workshop);
        setCost(record.cost ? String(record.cost) : "");
        setNotes(record.notes);
      } else {
        const id = vehicleId ?? "";
        setVid(id);
        setDate(toISODate(new Date()));
        setKm(id ? String(vehicles.find((v) => v.id === id)?.odometer ?? "") : "");
        setWorkshopType("Rekanan");
        setWorkshop("");
        setCost("");
        setNotes("");
      }
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    if (!vid) {
      toast.error("Pilih kendaraan terlebih dahulu.");
      return;
    }
    setSaving(true);
    try {
      let evidenceIds: string[] | undefined;
      try { evidenceIds = await draft.commit(); } catch (err) { toast.error(err instanceof Error ? err.message : "Foto gagal diunggah."); return; }
      const plate = vehicles.find((v) => v.id === vid)?.plate ?? "";
      const payload = {
        vehicleId: vid,
        kind: record?.kind ?? "Servis Rutin",
        date,
        km: Number(km),
        workshop: workshop.trim(),
        workshopType,
        cost: Number(cost || 0),
        notes: notes.trim(),
        evidenceIds,
      };
      if (record) {
        if (!(await updateService(record.id, payload))) return;
        toast.success(`Riwayat servis ${plate} diperbarui.`);
      } else {
        if (!(await addService(payload))) return;
        toast.success(`Servis ${plate} berhasil dicatat.`);
      }
      setOpen(false);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit riwayat servis" : "Catat servis"}</DialogTitle>
          <DialogDescription>
            Setelah disimpan, jadwal servis berikutnya dihitung ulang dari data ini.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid grid-cols-2 gap-3">
          <Field label="Kendaraan" className="col-span-2">
            <VehicleSelect
              value={vid}
              disabled={!!vehicleId || isEdit}
              onValueChange={(nextId) => {
                setVid(nextId);
                setKm(String(vehicles.find((v) => v.id === nextId)?.odometer ?? ""));
              }}
            />
          </Field>
          <Field label="Tanggal servis"><Input required type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
          <Field label="Odometer (km)"><Input required type="number" min={0} value={km} onChange={(e) => setKm(e.target.value)} /></Field>
          <Field label="Tipe bengkel">
            <Select value={workshopType} onValueChange={(v) => setWorkshopType(v as WorkshopType)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {WORKSHOP_TYPES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Nama bengkel">
            <Input
              required
              list={listId}
              value={workshop}
              onChange={(e) => setWorkshop(e.target.value)}
              placeholder={workshopType === "Rekanan" ? "Nama bengkel rekanan" : "Nama bengkel umum"}
            />
            <datalist id={listId}>
              {workshopSuggestions.map((name) => <option key={name} value={name} />)}
            </datalist>
          </Field>
          <Field label="Biaya (Rp)" className="col-span-2"><Input type="number" min={0} value={cost} onChange={(e) => setCost(e.target.value)} /></Field>
          <Field label="Catatan" className="col-span-2"><Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Ganti oli, filter, rem…" /></Field>
          <EvidenceUploadField draft={draft} label="Foto nota bengkel / pengerjaan (opsional)" className="col-span-2" />
          <DialogFooter className="col-span-2 mt-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={saving}>Batal</Button>
            <Button type="submit" disabled={saving}>{saving ? "Menyimpan..." : isEdit ? "Simpan perubahan" : "Simpan servis"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
