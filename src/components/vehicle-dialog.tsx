"use client";

import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { EvidenceUploadField, useEvidenceDraft } from "@/components/evidence-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { defaultRule } from "@/lib/rules";
import { useFleet } from "@/lib/store";
import { CATEGORIES, CITIES, PROJECTS, STATUSES, projectOf, type Category, type City, type Project, type Vehicle, type VehicleStatus } from "@/lib/types";
import { toISODate } from "@/lib/utils";

function fromVehicle(v?: Vehicle) {
  if (v) {
    return {
      plate: v.plate, model: v.model, year: String(v.year || new Date().getFullYear()),
      city: v.city, project: v.project, category: v.category, status: v.status,
      odometer: String(v.odometer), pic: v.pic, lastServiceDate: v.lastServiceDate,
      lastServiceKm: String(v.lastServiceKm), intervalKm: String(v.intervalKm),
      limitKm: String(v.limitKm), intervalMonths: String(v.intervalMonths),
      limitMonths: String(v.limitMonths), taxDate: v.taxDate,
      vin: v.vin ?? "", engineNo: v.engineNo ?? "", color: v.color ?? "",
    };
  }
  const city: City = "Jayapura";
  const project = projectOf(city);
  const r = defaultRule(project, "Mobil", city);
  return {
    plate: "", model: "", year: String(new Date().getFullYear()), city, project: project as Project, category: "Mobil" as Category,
    status: "Aktif" as VehicleStatus, odometer: "0", pic: "", lastServiceDate: "", lastServiceKm: "0",
    intervalKm: String(r.intervalKm), limitKm: String(r.limitKm), intervalMonths: String(r.intervalMonths),
    limitMonths: String(r.limitMonths), taxDate: toISODate(new Date()),
    vin: "", engineNo: "", color: "",
  };
}
type Form = ReturnType<typeof fromVehicle>;

export function VehicleDialog({ trigger, vehicle }: { trigger: ReactNode; vehicle?: Vehicle }) {
  const { addVehicle, updateVehicle } = useFleet();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState<Form>(() => fromVehicle(vehicle));
  const [saving, setSaving] = useState(false);
  const draft = useEvidenceDraft(vehicle?.evidenceIds);
  const isEdit = !!vehicle;

  const updateField = (k: keyof Form, value: string) =>
    setF((p) => {
      const next = { ...p, [k]: value } as Form;
      if (k === "city") next.project = projectOf(next.city);
      if (k === "city" || k === "project" || k === "category") {
        const r = defaultRule(next.project, next.category, next.city);
        next.intervalKm = String(r.intervalKm);
        next.limitKm = String(r.limitKm);
        next.intervalMonths = String(r.intervalMonths);
        next.limitMonths = String(r.limitMonths);
      }
      return next;
    });

  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement>) => updateField(k, e.target.value);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      let evidenceIds: string[] | undefined;
      try { evidenceIds = await draft.commit(); } catch (err) { toast.error(err instanceof Error ? err.message : "Foto gagal diunggah."); return; }
      const plate = f.plate.trim().toUpperCase();
      const payload = {
        ...(vehicle ?? {}),
        plate, model: f.model.trim(), year: Number(f.year), city: f.city,
        project: f.project, category: f.category, status: f.status, odometer: Number(f.odometer), pic: f.pic.trim(),
        lastServiceDate: f.lastServiceDate, lastServiceKm: Number(f.lastServiceKm),
        intervalKm: Number(f.intervalKm), limitKm: Number(f.limitKm),
        intervalMonths: Number(f.intervalMonths), limitMonths: Number(f.limitMonths), taxDate: f.taxDate,
        vin: f.vin.trim() || undefined, engineNo: f.engineNo.trim() || undefined, color: f.color.trim() || undefined,
        evidenceIds,
      };
      if (vehicle) {
        if (!(await updateVehicle(vehicle.id, payload))) return;
        toast.success(`Data ${plate} berhasil diperbarui.`);
      } else {
        if (!(await addVehicle(payload))) return;
        toast.success(`Kendaraan ${plate} berhasil ditambahkan.`);
      }
      setOpen(false);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (o) { setF(fromVehicle(vehicle)); draft.reset(vehicle?.evidenceIds); } }}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{isEdit ? `Edit kendaraan ${vehicle.plate}` : "Tambah kendaraan"}</DialogTitle>
          <DialogDescription>
            Aturan servis terisi otomatis dari proyek, kategori, dan kota. Kosongkan tanggal servis terakhir bila belum ada data.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid grid-cols-2 gap-3">
          <Field label="Nomor polisi"><Input required value={f.plate} onChange={set("plate")} placeholder="PA 1234 AB" /></Field>
          <Field label="Tahun"><Input required type="number" min={1990} value={f.year} onChange={set("year")} /></Field>
          <Field label="Kendaraan" className="col-span-2"><Input required value={f.model} onChange={set("model")} placeholder="Daihatsu New Terios X MT MC" /></Field>
          <Field label="Lokasi">
            <Select value={f.city} onValueChange={(v) => updateField("city", v)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{CITIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
            </Select>
          </Field>
          <Field label="Proyek">
            <Select value={f.project} onValueChange={(v) => updateField("project", v)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{PROJECTS.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
            </Select>
          </Field>
          <Field label="Kategori">
            <Select value={f.category} onValueChange={(v) => updateField("category", v)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
            </Select>
          </Field>
          <Field label="Status">
            <Select value={f.status} onValueChange={(v) => updateField("status", v)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{STATUSES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
            </Select>
          </Field>
          <Field label="Unit PLN pengguna" className="col-span-2"><Input required value={f.pic} onChange={set("pic")} placeholder="ULP Merauke" /></Field>
          <Field label="Odometer saat ini (km)"><Input required type="number" min={0} value={f.odometer} onChange={set("odometer")} /></Field>
          <Field label="Jatuh tempo pajak"><Input type="date" value={f.taxDate} onChange={set("taxDate")} /></Field>
          <Field label="Servis terakhir (tanggal)"><Input type="date" value={f.lastServiceDate} onChange={set("lastServiceDate")} /></Field>
          <Field label="Servis terakhir (km)"><Input type="number" min={0} value={f.lastServiceKm} onChange={set("lastServiceKm")} /></Field>
          <Field label="Jadwal servis (km)"><Input required type="number" min={1} value={f.intervalKm} onChange={set("intervalKm")} /></Field>
          <Field label="Segera servis (km)"><Input required type="number" min={1} value={f.limitKm} onChange={set("limitKm")} /></Field>
          <Field label="Jadwal servis (bulan, 0 = off)"><Input required type="number" min={0} value={f.intervalMonths} onChange={set("intervalMonths")} /></Field>
          <Field label="Segera servis (bulan, 0 = off)"><Input required type="number" min={0} value={f.limitMonths} onChange={set("limitMonths")} /></Field>
          <Field label="No. rangka (opsional)"><Input value={f.vin} onChange={set("vin")} /></Field>
          <Field label="No. mesin (opsional)"><Input value={f.engineNo} onChange={set("engineNo")} /></Field>
          <EvidenceUploadField draft={draft} label="Foto fisik kendaraan (opsional)" className="col-span-2" />
          <DialogFooter className="col-span-2 mt-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={saving}>Batal</Button>
            <Button type="submit" disabled={saving}>{saving ? "Menyimpan..." : isEdit ? "Simpan perubahan" : "Simpan kendaraan"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
