"use client";

import type { ReactNode } from "react";
import { toast } from "sonner";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EvidenceUploadField, useEvidenceDraft } from "@/components/evidence-field";
import { FormDialog, VehicleSelect, useForm } from "@/components/form-dialog";
import { useFleet } from "@/lib/store";
import {
  DEFAULT_EXPENSE_CATEGORY, DOC_TYPES, EXPENSE_CATEGORIES, INCIDENT_TYPES,
  type Contract, type DocType, type Expense, type ExpenseCategory, type Incident, type IncidentType, type VehicleDocument,
} from "@/lib/types";
import { toISODate } from "@/lib/utils";

const today = () => toISODate(new Date());

export function ContractDialog({ trigger, contract }: { trigger: ReactNode; contract?: Contract }) {
  const { addContract, updateContract } = useFleet();
  const isEdit = !!contract;
  const { f, bind, bindValue, reset } = useForm(() => ({
    vehicleId: contract?.vehicleId ?? "",
    contractNo: contract?.contractNo ?? "",
    client: contract?.client ?? "",
    start: contract?.start ?? today(),
    end: contract?.end ?? today(),
    monthlyRate: contract ? String(contract.monthlyRate) : "",
    kmLimit: contract ? String(contract.kmLimit) : "3000",
  }));
  return (
    <FormDialog
      trigger={trigger}
      title={isEdit ? `Edit kontrak ${contract.contractNo}` : "Tambah kontrak sewa"}
      submitLabel={isEdit ? "Simpan perubahan" : "Simpan kontrak"}
      onOpen={reset}
      description="Satu kendaraan boleh punya beberapa kontrak berurutan. Kontrak dengan tanggal berakhir terakhir dianggap yang terbaru."
      onSubmit={async () => {
        if (!f.vehicleId) {
          toast.error("Pilih kendaraan terlebih dahulu.");
          return false;
        }
        const payload = {
          vehicleId: f.vehicleId, contractNo: f.contractNo.trim(), client: f.client.trim(),
          start: f.start, end: f.end, monthlyRate: Number(f.monthlyRate), kmLimit: Number(f.kmLimit),
        };
        if (contract) {
          if (!(await updateContract(contract.id, payload))) return false;
          toast.success(`Kontrak ${payload.contractNo} berhasil diperbarui.`);
        } else {
          if (!(await addContract(payload))) return false;
          toast.success(`Kontrak ${payload.contractNo} berhasil disimpan.`);
        }
      }}
    >
      <Field label="Kendaraan" className="col-span-2"><VehicleSelect {...bindValue("vehicleId")} /></Field>
      <Field label="Nomor kontrak"><Input required placeholder="KTR/PLN/2026/001" {...bind("contractNo")} /></Field>
      <Field label="Unit PLN penyewa"><Input required placeholder="PLN ULP Merauke" {...bind("client")} /></Field>
      <Field label="Mulai"><Input required type="date" {...bind("start")} /></Field>
      <Field label="Berakhir"><Input required type="date" min={f.start} {...bind("end")} /></Field>
      <Field label="Tarif sewa per bulan (Rp)"><Input required type="number" min={0} {...bind("monthlyRate")} /></Field>
      <Field label="Batas km per bulan"><Input required type="number" min={0} {...bind("kmLimit")} /></Field>
    </FormDialog>
  );
}

export function DocumentDialog({ trigger, doc }: { trigger: ReactNode; doc?: VehicleDocument }) {
  const { addDocument, updateDocument } = useFleet();
  const isEdit = !!doc;
  const draft = useEvidenceDraft(doc?.evidenceIds);
  const { f, bind, bindValue, reset } = useForm(() => ({
    vehicleId: doc?.vehicleId ?? "",
    type: doc?.type ?? "KIR",
    number: doc?.number ?? "",
    holder: doc?.holder ?? "",
    expiry: doc?.expiry ?? today(),
    link: doc?.link ?? "",
  }));
  return (
    <FormDialog
      trigger={trigger}
      title={isEdit ? `Edit dokumen ${doc.type}` : "Tambah dokumen"}
      submitLabel={isEdit ? "Simpan perubahan" : "Simpan dokumen"}
      onOpen={() => { reset(); draft.reset(doc?.evidenceIds); }}
      description="Saat dokumen diperpanjang, tambahkan dokumen baru. Yang masa berlakunya paling akhir yang dipakai untuk pengingat."
      onSubmit={async () => {
        if (!f.vehicleId) {
          toast.error("Pilih kendaraan terlebih dahulu.");
          return false;
        }
        let evidenceIds: string[] | undefined;
        try { evidenceIds = await draft.commit(); } catch (err) { toast.error(err instanceof Error ? err.message : "Foto gagal diunggah."); return false; }
        const payload = {
          vehicleId: f.vehicleId, type: f.type as DocType, number: f.number.trim(),
          holder: f.holder.trim(), expiry: f.expiry, link: f.link.trim(), evidenceIds,
        };
        if (doc) {
          if (!(await updateDocument(doc.id, payload))) return false;
          toast.success(`Dokumen ${payload.type} berhasil diperbarui.`);
        } else {
          if (!(await addDocument(payload))) return false;
          toast.success(`Dokumen ${payload.type} berhasil ditambahkan.`);
        }
      }}
    >
      <Field label="Kendaraan" className="col-span-2"><VehicleSelect {...bindValue("vehicleId")} /></Field>
      <Field label="Jenis dokumen">
        <Select {...bindValue("type")}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>{DOC_TYPES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
        </Select>
      </Field>
      <Field label="Nomor dokumen"><Input required {...bind("number")} /></Field>
      <Field label="Berlaku sampai"><Input required type="date" {...bind("expiry")} /></Field>
      <Field label="Pemegang (untuk SIM)"><Input placeholder="Nama driver" {...bind("holder")} /></Field>
      <Field label="Tautan scan (opsional)" className="col-span-2">
        <Input type="url" placeholder="https://drive.google.com/…" {...bind("link")} />
      </Field>
      <EvidenceUploadField draft={draft} label="Foto / scan dokumen (opsional)" className="col-span-2" />
    </FormDialog>
  );
}

export function IncidentDialog({ trigger, incident }: { trigger: ReactNode; incident?: Incident }) {
  const { addIncident, updateIncident } = useFleet();
  const isEdit = !!incident;
  const draft = useEvidenceDraft(incident?.evidenceIds);
  const { f, bind, bindValue, reset } = useForm(() => ({
    vehicleId: incident?.vehicleId ?? "",
    date: incident?.date ?? today(),
    type: incident?.type ?? "Kerusakan",
    description: incident?.description ?? "",
    cost: incident ? String(incident.cost) : "0",
    claim: incident?.insuranceClaim ? "Ya" : "Tidak",
  }));
  return (
    <FormDialog
      trigger={trigger}
      title={isEdit ? "Edit insiden & evidence" : "Lapor insiden"}
      submitLabel={isEdit ? "Simpan perubahan" : "Simpan laporan"}
      onOpen={() => { reset(); draft.reset(incident?.evidenceIds); }}
      description="Status awal selalu Dilaporkan. Ubah statusnya dari tabel saat penanganan berjalan."
      onSubmit={async () => {
        if (!f.vehicleId) {
          toast.error("Pilih kendaraan terlebih dahulu.");
          return false;
        }
        let evidenceIds: string[] | undefined;
        try { evidenceIds = await draft.commit(); } catch (err) { toast.error(err instanceof Error ? err.message : "Foto gagal diunggah."); return false; }
        const payload = {
          vehicleId: f.vehicleId, date: f.date, type: f.type as IncidentType, description: f.description.trim(),
          cost: Number(f.cost || 0), insuranceClaim: f.claim === "Ya", evidenceIds,
        };
        if (incident) {
          if (!(await updateIncident(incident.id, payload))) return false;
          toast.success(`Laporan insiden (${f.type}) diperbarui.`);
        } else {
          if (!(await addIncident(payload))) return false;
          toast.success(`Laporan insiden (${f.type}) tersimpan.`);
        }
      }}
    >
      <Field label="Kendaraan" className="col-span-2"><VehicleSelect {...bindValue("vehicleId")} /></Field>
      <Field label="Tanggal kejadian"><Input required type="date" {...bind("date")} /></Field>
      <Field label="Jenis">
        <Select {...bindValue("type")}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>{INCIDENT_TYPES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
        </Select>
      </Field>
      <Field label="Uraian kejadian" className="col-span-2"><Input required placeholder="Apa yang terjadi" {...bind("description")} /></Field>
      <Field label="Estimasi biaya (Rp)"><Input type="number" min={0} {...bind("cost")} /></Field>
      <Field label="Klaim asuransi">
        <Select {...bindValue("claim")}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="Tidak">Tidak</SelectItem>
            <SelectItem value="Ya">Ya</SelectItem>
          </SelectContent>
        </Select>
      </Field>
      <EvidenceUploadField draft={draft} label="Foto kejadian / perbaikan (opsional)" className="col-span-2" />
    </FormDialog>
  );
}

export function ExpenseDialog({ trigger, expense }: { trigger: ReactNode; expense?: Expense }) {
  const { addExpense, updateExpense } = useFleet();
  const isEdit = !!expense;
  const draft = useEvidenceDraft(expense?.evidenceIds);
  const { f, bind, bindValue, reset } = useForm(() => ({
    vehicleId: expense?.vehicleId ?? "",
    date: expense?.date ?? today(),
    category: expense?.category ?? DEFAULT_EXPENSE_CATEGORY,
    km: expense?.km ? String(expense.km) : "",
    amount: expense ? String(expense.amount) : "",
    notes: expense?.notes ?? "",
  }));
  return (
    <FormDialog
      trigger={trigger}
      title={isEdit ? "Edit catatan biaya" : "Catat biaya"}
      submitLabel={isEdit ? "Simpan perubahan" : "Simpan biaya"}
      onOpen={() => { reset(); draft.reset(expense?.evidenceIds); }}
      description="Untuk biaya servis berkala, gunakan menu Servis. Di sini untuk BBM, ban, sparepart, dan biaya lain."
      onSubmit={async () => {
        if (!f.vehicleId) {
          toast.error("Pilih kendaraan terlebih dahulu.");
          return false;
        }
        let evidenceIds: string[] | undefined;
        try { evidenceIds = await draft.commit(); } catch (err) { toast.error(err instanceof Error ? err.message : "Foto gagal diunggah."); return false; }
        const payload = {
          vehicleId: f.vehicleId, date: f.date, category: f.category as ExpenseCategory,
          km: Number(f.km || 0), amount: Number(f.amount), notes: f.notes.trim(), evidenceIds,
        };
        if (expense) {
          if (!(await updateExpense(expense.id, payload))) return false;
          toast.success("Catatan biaya berhasil diperbarui.");
        } else {
          if (!(await addExpense(payload))) return false;
          toast.success("Catatan biaya berhasil disimpan.");
        }
      }}
    >
      <Field label="Kendaraan" className="col-span-2"><VehicleSelect {...bindValue("vehicleId")} /></Field>
      <Field label="Tanggal"><Input required type="date" {...bind("date")} /></Field>
      <Field label="Kategori">
        <Select {...bindValue("category")}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>{EXPENSE_CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
        </Select>
      </Field>
      <Field label="Jumlah (Rp)"><Input required type="number" min={1} {...bind("amount")} /></Field>
      <Field label="Odometer (km, opsional)"><Input type="number" min={0} {...bind("km")} /></Field>
      <Field label="Catatan" className="col-span-2"><Input {...bind("notes")} /></Field>
      <EvidenceUploadField draft={draft} label="Foto struk / nota (opsional)" className="col-span-2" />
    </FormDialog>
  );
}
