import type { PoolClient } from "pg";
import {
  CATEGORIES, CITIES, DOC_TYPES, EXPENSE_CATEGORIES, INCIDENT_STATUSES, INCIDENT_TYPES, STATUSES, WORKSHOP_TYPES,
  type IncidentStatus,
} from "@/lib/types";
import type { AppUser } from "./auth";
import { HttpError, friendlyMessage } from "./http";
import {
  asBody, dateStr, evidenceIds, flag, int, intOr0, money, pick, text, uuid, yearMonth, type Body,
} from "./validate";

export const ENTITIES = ["vehicles", "services", "contracts", "documents", "incidents", "expenses"] as const;
export type EntityName = (typeof ENTITIES)[number];
export const isEntity = (s: string): s is EntityName => (ENTITIES as readonly string[]).includes(s);

type Cols = Record<string, unknown>;
type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

export interface AuditRow { id: string; at: string; actor: string; action: string; detail: string }
export interface MutationResult { id: string | null; vehicleIds: string[]; audit: AuditRow }

const LABEL: Record<EntityName, string> = {
  vehicles: "Kendaraan", services: "Servis", contracts: "Kontrak", documents: "Dokumen", incidents: "Insiden", expenses: "Biaya",
};

// ---------------------------------------------------------------- baca data
const VEHICLE_SQL = `
SELECT v.id, v.plate, v.model, COALESCE(v.year, 0) AS year, l.name AS city, p.name AS project,
  v.category, v.status, v.odometer, COALESCE(u.name, '') AS pic,
  v.vin, v.engine_no AS "engineNo", v.color,
  CASE WHEN rs.date IS NOT NULL AND (v.last_service_date IS NULL OR rs.date >= v.last_service_date)
       THEN rs.date ELSE v.last_service_date END AS "lastServiceDate",
  CASE WHEN rs.date IS NOT NULL AND (v.last_service_date IS NULL OR rs.date >= v.last_service_date)
       THEN rs.km ELSE v.last_service_km END AS "lastServiceKm",
  v.interval_km AS "intervalKm", v.limit_km AS "limitKm",
  v.interval_months AS "intervalMonths", v.limit_months AS "limitMonths",
  v.tax_date AS "taxDate", v.tax_cost AS "taxCost", v.installment, v.installment_end AS "installmentEnd",
  v.evidence_ids AS "evidenceIds"
FROM vehicles v
JOIN locations l ON l.id = v.location_id
JOIN projects p ON p.id = l.project_id
LEFT JOIN units u ON u.id = v.unit_id
LEFT JOIN LATERAL (
  SELECT s.date, s.km FROM services s
  WHERE s.vehicle_id = v.id AND s.deleted_at IS NULL AND s.kind ~* 'rutin|ruitn'
  ORDER BY s.date DESC, s.km DESC LIMIT 1
) rs ON true
WHERE v.deleted_at IS NULL`;

const SELECTS: Record<EntityName, { sql: string; alias: string; order: string; map: (r: Row) => Row }> = {
  vehicles: {
    sql: VEHICLE_SQL, alias: "v", order: "v.plate",
    map: (r) => ({
      ...r,
      lastServiceDate: r.lastServiceDate ?? "", lastServiceKm: r.lastServiceKm ?? 0, taxDate: r.taxDate ?? "",
      vin: r.vin ?? undefined, engineNo: r.engineNo ?? undefined, color: r.color ?? undefined,
      taxCost: r.taxCost ?? undefined, installment: r.installment ?? undefined, installmentEnd: r.installmentEnd ?? undefined,
    }),
  },
  services: {
    sql: `SELECT s.id, s.vehicle_id AS "vehicleId", s.date, s.km, s.kind, s.workshop, s.workshop_type AS "workshopType",
            s.cost, s.notes,
            s.odometer_evidence_ids AS "odometerEvidenceIds",
            s.plate_evidence_ids AS "plateEvidenceIds",
            s.before_evidence_ids AS "beforeEvidenceIds",
            s.after_evidence_ids AS "afterEvidenceIds",
            s.evidence_ids AS "evidenceIds" FROM services s WHERE s.deleted_at IS NULL`,
    alias: "s", order: "s.date DESC, s.created_at DESC",
    map: (r) => ({ ...r, workshopType: r.workshopType ?? undefined }),
  },
  contracts: {
    sql: `SELECT c.id, c.vehicle_id AS "vehicleId", c.contract_no AS "contractNo", COALESCE(u.name, '') AS client,
            c.start_date AS "start", c.end_date AS "end", c.monthly_rate AS "monthlyRate", c.km_limit AS "kmLimit"
          FROM contracts c LEFT JOIN units u ON u.id = c.unit_id WHERE c.deleted_at IS NULL`,
    alias: "c", order: "c.end_date DESC", map: (r) => r,
  },
  documents: {
    sql: `SELECT d.id, d.vehicle_id AS "vehicleId", d.type, d.number, d.holder, d.expiry, d.link,
            d.evidence_ids AS "evidenceIds" FROM documents d WHERE d.deleted_at IS NULL`,
    alias: "d", order: "d.expiry DESC", map: (r) => r,
  },
  incidents: {
    sql: `SELECT i.id, i.vehicle_id AS "vehicleId", i.date, i.type, i.description, i.status, i.cost,
            i.insurance_claim AS "insuranceClaim", i.resolved_date AS "resolvedDate", i.evidence_ids AS "evidenceIds"
          FROM incidents i WHERE i.deleted_at IS NULL`,
    alias: "i", order: "i.date DESC, i.created_at DESC", map: (r) => ({ ...r, resolvedDate: r.resolvedDate ?? undefined }),
  },
  expenses: {
    sql: `SELECT e.id, e.vehicle_id AS "vehicleId", e.date, e.category, e.km, e.amount, e.notes,
            e.evidence_ids AS "evidenceIds" FROM expenses e WHERE e.deleted_at IS NULL`,
    alias: "e", order: "e.date DESC, e.created_at DESC", map: (r) => r,
  },
};

export async function selectOne(c: PoolClient, entity: EntityName, id: string): Promise<Row | null> {
  const s = SELECTS[entity];
  const r = await c.query(`${s.sql} AND ${s.alias}.id = $1`, [id]);
  return r.rows[0] ? s.map(r.rows[0]) : null;
}

export async function selectAll(c: PoolClient, entity: EntityName): Promise<Row[]> {
  const s = SELECTS[entity];
  const r = await c.query(`${s.sql} ORDER BY ${s.order}`);
  return r.rows.map(s.map);
}

export async function vehiclesByIds(c: PoolClient, ids: string[]): Promise<Row[]> {
  const out: Row[] = [];
  for (const id of [...new Set(ids)]) {
    const v = await selectOne(c, "vehicles", id);
    if (v) out.push(v);
  }
  return out;
}

export async function loadSnapshot(c: PoolClient) {
  // Satu koneksi hanya menjalankan satu query pada satu waktu, jadi dijalankan berurutan
  const vehicles = await selectAll(c, "vehicles");
  const services = await selectAll(c, "services");
  const contracts = await selectAll(c, "contracts");
  const documents = await selectAll(c, "documents");
  const incidents = await selectAll(c, "incidents");
  const expenses = await selectAll(c, "expenses");
  const odo = await c.query(
    `SELECT id, vehicle_id AS "vehicleId", date, km, NULLIF(notes, '') AS notes, evidence_ids AS "evidenceIds"
     FROM odometer_logs WHERE deleted_at IS NULL ORDER BY date DESC, created_at DESC`,
  );
  const audit = await c.query(`SELECT id, at, actor, action, detail FROM audit_logs ORDER BY at DESC LIMIT 300`);
  return {
    vehicles, services, contracts, documents, incidents, expenses,
    odometerLogs: odo.rows.map((r: Row) => ({ ...r, notes: r.notes ?? undefined })),
    audit: audit.rows,
  };
}

// ---------------------------------------------------------------- bantu
async function writeAudit(
  c: PoolClient, user: AppUser, action: string, detail: string, entityType?: string, entityId?: string | null,
): Promise<AuditRow> {
  const r = await c.query(
    `INSERT INTO audit_logs (user_id, actor, action, detail, entity_type, entity_id) VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id, at, actor, action, detail`,
    [user.id, user.name, action, detail.slice(0, 500), entityType ?? null, entityId ?? null],
  );
  return r.rows[0];
}

async function plateOf(c: PoolClient, vehicleId: string): Promise<string> {
  const r = await c.query("SELECT plate FROM vehicles WHERE id = $1", [vehicleId]);
  return r.rows[0]?.plate ?? "-";
}

async function ensureUnit(c: PoolClient, raw: string): Promise<string | null> {
  const name = raw.replace(/\s+/g, " ").trim();
  if (!name) return null;
  const found = await c.query("SELECT id FROM units WHERE lower(name) = lower($1)", [name]);
  if (found.rows[0]) return found.rows[0].id;
  const ins = await c.query("INSERT INTO units (name) VALUES ($1) RETURNING id", [name]);
  return ins.rows[0].id;
}

async function locationId(c: PoolClient, city: string): Promise<number> {
  const r = await c.query("SELECT id FROM locations WHERE name = $1", [city]);
  if (!r.rows[0]) throw new HttpError(400, `Lokasi ${city} tidak dikenal.`);
  return r.rows[0].id;
}

function insertSql(table: string, data: Cols) {
  const cols = Object.keys(data);
  return {
    text: `INSERT INTO ${table} (${cols.join(", ")}) VALUES (${cols.map((_, i) => `$${i + 1}`).join(", ")}) RETURNING id`,
    values: Object.values(data),
  };
}

function updateSql(table: string, id: string, data: Cols) {
  const cols = Object.keys(data);
  return {
    text: `UPDATE ${table} SET ${cols.map((col, i) => `${col} = $${i + 1}`).join(", ")}, updated_at = now()
           WHERE id = $${cols.length + 1} AND deleted_at IS NULL RETURNING id`,
    values: [...Object.values(data), id],
  };
}

const rupiah = (n: number) => `Rp${n.toLocaleString("id-ID")}`;

// ---------------------------------------------------------------- parser per entitas
async function parseVehicle(c: PoolClient, b: Body): Promise<Cols> {
  const city = pick(b, "city", CITIES, { label: "Lokasi" });
  return {
    plate: text(b, "plate", { req: true, max: 20, label: "Nomor polisi" }).toUpperCase(),
    model: text(b, "model", { req: true, max: 120, label: "Kendaraan" }),
    year: int(b, "year", { label: "Tahun", max: 2200 }) || null,
    location_id: await locationId(c, city),
    category: pick(b, "category", CATEGORIES, { label: "Kategori" }),
    status: pick(b, "status", STATUSES, { label: "Status", def: "Aktif" }),
    unit_id: await ensureUnit(c, text(b, "pic", { max: 200, label: "Unit PLN" })),
    odometer: intOr0(b, "odometer", { label: "Odometer" }),
    vin: text(b, "vin", { max: 60 }) || null,
    engine_no: text(b, "engineNo", { max: 60 }) || null,
    color: text(b, "color", { max: 40 }) || null,
    last_service_date: dateStr(b, "lastServiceDate", { label: "Tanggal servis terakhir" }),
    last_service_km: intOr0(b, "lastServiceKm", { label: "Km servis terakhir" }),
    interval_km: int(b, "intervalKm", { req: true, min: 1, label: "Jadwal servis (km)" }),
    limit_km: int(b, "limitKm", { req: true, min: 1, label: "Segera servis (km)" }),
    interval_months: intOr0(b, "intervalMonths", { label: "Jadwal servis (bulan)", max: 120 }),
    limit_months: intOr0(b, "limitMonths", { label: "Segera servis (bulan)", max: 120 }),
    tax_date: dateStr(b, "taxDate", { label: "Jatuh tempo pajak" }),
    tax_cost: money(b, "taxCost", "Biaya pajak"),
    installment: money(b, "installment", "Angsuran"),
    installment_end: yearMonth(b, "installmentEnd", "Akhir angsuran"),
    evidence_ids: evidenceIds(b),
  };
}

async function parseService(_c: PoolClient, b: Body, requireEvidence: boolean): Promise<Cols> {
  const odometerEvidenceIds = evidenceIds(b, "odometerEvidenceIds");
  const plateEvidenceIds = evidenceIds(b, "plateEvidenceIds");
  const beforeEvidenceIds = evidenceIds(b, "beforeEvidenceIds");
  const afterEvidenceIds = evidenceIds(b, "afterEvidenceIds");
  if (requireEvidence) {
    const missing: string[] = [];
    if (odometerEvidenceIds.length === 0) missing.push("Odometer");
    if (plateEvidenceIds.length === 0) missing.push("Plat Nomor");
    if (beforeEvidenceIds.length === 0) missing.push("Pekerjaan Before");
    if (afterEvidenceIds.length === 0) missing.push("Pekerjaan After");
    if (missing.length > 0) {
      throw new HttpError(400, `Foto evidence wajib dilengkapi sebelum menyimpan: ${missing.join(", ")}.`);
    }
  }
  return {
    vehicle_id: uuid(b, "vehicleId", "Kendaraan"),
    date: dateStr(b, "date", { req: true, label: "Tanggal servis" }),
    km: intOr0(b, "km", { label: "Odometer" }),
    kind: text(b, "kind", { max: 80, label: "Jenis servis" }) || "Servis Rutin",
    workshop: text(b, "workshop", { max: 200, label: "Bengkel" }),
    workshop_type: b.workshopType ? pick(b, "workshopType", WORKSHOP_TYPES, { label: "Jenis bengkel" }) : null,
    cost: money(b, "cost", "Biaya") ?? 0,
    notes: text(b, "notes", { max: 1000, label: "Catatan" }),
    odometer_evidence_ids: odometerEvidenceIds,
    plate_evidence_ids: plateEvidenceIds,
    before_evidence_ids: beforeEvidenceIds,
    after_evidence_ids: afterEvidenceIds,
    evidence_ids: evidenceIds(b),
  };
}

async function parseContract(c: PoolClient, b: Body): Promise<Cols> {
  return {
    vehicle_id: uuid(b, "vehicleId", "Kendaraan"),
    contract_no: text(b, "contractNo", { req: true, max: 80, label: "Nomor kontrak" }),
    unit_id: await ensureUnit(c, text(b, "client", { max: 200, label: "Unit PLN penyewa" })),
    start_date: dateStr(b, "start", { req: true, label: "Tanggal mulai" }),
    end_date: dateStr(b, "end", { req: true, label: "Tanggal berakhir" }),
    monthly_rate: money(b, "monthlyRate", "Tarif sewa") ?? 0,
    km_limit: intOr0(b, "kmLimit", { label: "Batas km" }),
  };
}

async function parseDocument(_c: PoolClient, b: Body): Promise<Cols> {
  return {
    vehicle_id: uuid(b, "vehicleId", "Kendaraan"),
    type: pick(b, "type", DOC_TYPES, { label: "Jenis dokumen" }),
    number: text(b, "number", { max: 100, label: "Nomor dokumen" }),
    holder: text(b, "holder", { max: 100, label: "Pemegang" }),
    expiry: dateStr(b, "expiry", { req: true, label: "Berlaku sampai" }),
    link: text(b, "link", { max: 500, label: "Tautan" }),
    evidence_ids: evidenceIds(b),
  };
}

async function parseIncident(_c: PoolClient, b: Body, withStatus: boolean): Promise<Cols> {
  const cols: Cols = {
    vehicle_id: uuid(b, "vehicleId", "Kendaraan"),
    date: dateStr(b, "date", { req: true, label: "Tanggal kejadian" }),
    type: pick(b, "type", INCIDENT_TYPES, { label: "Jenis insiden" }),
    description: text(b, "description", { max: 1000, label: "Uraian" }),
    cost: money(b, "cost", "Estimasi biaya") ?? 0,
    insurance_claim: flag(b, "insuranceClaim"),
    evidence_ids: evidenceIds(b),
  };
  if (withStatus) {
    cols.status = pick(b, "status", INCIDENT_STATUSES, { label: "Status", def: "Dilaporkan" });
    cols.resolved_date = dateStr(b, "resolvedDate", { label: "Tanggal selesai" });
  }
  return cols;
}

async function parseExpense(_c: PoolClient, b: Body): Promise<Cols> {
  return {
    vehicle_id: uuid(b, "vehicleId", "Kendaraan"),
    date: dateStr(b, "date", { req: true, label: "Tanggal" }),
    category: pick(b, "category", EXPENSE_CATEGORIES, { label: "Kategori biaya" }),
    km: intOr0(b, "km", { label: "Odometer" }),
    amount: money(b, "amount", "Jumlah") ?? 0,
    notes: text(b, "notes", { max: 1000, label: "Catatan" }),
    evidence_ids: evidenceIds(b),
  };
}

async function parse(
  c: PoolClient,
  entity: EntityName,
  body: unknown,
  opts: { withStatus?: boolean; isImport?: boolean } = {},
): Promise<Cols> {
  const b = asBody(body);
  switch (entity) {
    case "vehicles": return parseVehicle(c, b);
    case "services": return parseService(c, b, !opts.isImport);
    case "contracts": return parseContract(c, b);
    case "documents": return parseDocument(c, b);
    case "incidents": return parseIncident(c, b, !!opts.withStatus);
    case "expenses": return parseExpense(c, b);
  }
}

// ---------------------------------------------------------------- buat / ubah / hapus
async function afterCreateEffects(c: PoolClient, entity: EntityName, cols: Cols) {
  if (entity === "services") {
    // Servis memajukan odometer, dan kendaraan yang berstatus "Servis" kembali "Aktif"
    await c.query(
      `UPDATE vehicles SET odometer = GREATEST(odometer, $2),
         status = CASE WHEN status = 'Servis' THEN 'Aktif' ELSE status END, updated_at = now() WHERE id = $1`,
      [cols.vehicle_id, cols.km],
    );
  }
}

async function describe(c: PoolClient, entity: EntityName, verb: "create" | "update" | "delete", cols: Row): Promise<[string, string]> {
  if (entity === "vehicles") {
    const city = (await c.query("SELECT name FROM locations WHERE id = $1", [cols.location_id])).rows[0]?.name ?? "";
    return [{ create: "Tambah kendaraan", update: "Ubah kendaraan", delete: "Hapus kendaraan" }[verb], `${cols.plate} · ${cols.model} (${city})`];
  }
  const plate = await plateOf(c, cols.vehicle_id as string);
  switch (entity) {
    case "services":
      return verb === "create" ? ["Catat servis", `${plate} di ${cols.workshop}, ${cols.km} km`]
        : verb === "update" ? ["Ubah servis", `${plate} · ${cols.date}, ${cols.km} km`] : ["Hapus servis", `${plate} · ${cols.date}`];
    case "contracts": {
      const client = cols.unit_id ? (await c.query("SELECT name FROM units WHERE id = $1", [cols.unit_id])).rows[0]?.name ?? "" : "";
      return verb === "create" ? ["Tambah kontrak", `${plate} · ${cols.contract_no} · ${client}`]
        : verb === "update" ? ["Ubah kontrak", `${plate} · ${cols.contract_no}`] : ["Hapus kontrak", `${plate} · ${cols.contract_no}`];
    }
    case "documents":
      return verb === "create" ? ["Tambah dokumen", `${plate} · ${cols.type} berlaku s.d. ${cols.expiry}`]
        : verb === "update" ? ["Ubah dokumen", `${plate} · ${cols.type} berlaku s.d. ${cols.expiry}`] : ["Hapus dokumen", `${plate} · ${cols.type}`];
    case "incidents":
      return verb === "create" ? ["Lapor insiden", `${plate} · ${cols.type}: ${cols.description}`]
        : verb === "update" ? ["Ubah insiden", `${plate} · ${cols.type}`] : ["Hapus insiden", `${plate} · ${cols.type}`];
    case "expenses":
      return verb === "create" ? ["Catat biaya", `${plate} · ${cols.category} ${rupiah(Number(cols.amount))}`]
        : verb === "update" ? ["Ubah biaya", `${plate} · ${cols.category} ${rupiah(Number(cols.amount))}`] : ["Hapus biaya", `${plate} · ${cols.category}`];
    default: return ["", ""];
  }
}

export async function createRow(
  c: PoolClient,
  entity: EntityName,
  body: unknown,
  opts: { withStatus?: boolean; isImport?: boolean } = {},
) {
  const cols = await parse(c, entity, body, opts);
  const q = insertSql(entity, cols);
  const id = (await c.query(q.text, q.values)).rows[0].id as string;
  await afterCreateEffects(c, entity, cols);
  return { id, cols };
}

export async function create(c: PoolClient, user: AppUser, entity: EntityName, body: unknown): Promise<MutationResult> {
  const { id, cols } = await createRow(c, entity, body);
  const [action, detail] = await describe(c, entity, "create", cols);
  const audit = await writeAudit(c, user, action, detail, entity, id);
  return { id, vehicleIds: entity === "vehicles" ? [id] : [cols.vehicle_id as string], audit };
}

export async function update(c: PoolClient, user: AppUser, entity: EntityName, id: string, body: unknown): Promise<MutationResult> {
  const before = await c.query(`SELECT ${entity === "vehicles" ? "id" : "vehicle_id"} AS vid FROM ${entity} WHERE id = $1 AND deleted_at IS NULL`, [id]);
  if (!before.rows[0]) throw new HttpError(404, `${LABEL[entity]} tidak ditemukan.`);
  const cols = await parse(c, entity, body);
  const q = updateSql(entity, id, cols);
  const res = await c.query(q.text, q.values);
  if (!res.rows[0]) throw new HttpError(404, `${LABEL[entity]} tidak ditemukan.`);
  const [action, detail] = await describe(c, entity, "update", cols);
  const audit = await writeAudit(c, user, action, detail, entity, id);
  const vids = entity === "vehicles" ? [id] : [before.rows[0].vid as string, cols.vehicle_id as string];
  return { id, vehicleIds: vids, audit };
}

const CHILD_TABLES = ["odometer_logs", "services", "contracts", "documents", "incidents", "expenses"] as const;

export async function remove(c: PoolClient, user: AppUser, entity: EntityName, id: string): Promise<MutationResult> {
  const cur = await c.query(`SELECT * FROM ${entity} WHERE id = $1 AND deleted_at IS NULL`, [id]);
  const row = cur.rows[0] as Row | undefined;
  if (!row) throw new HttpError(404, `${LABEL[entity]} tidak ditemukan.`);
  await c.query(`UPDATE ${entity} SET deleted_at = now(), updated_at = now() WHERE id = $1`, [id]);
  if (entity === "vehicles") {
    for (const t of CHILD_TABLES) {
      await c.query(`UPDATE ${t} SET deleted_at = now(), updated_at = now() WHERE vehicle_id = $1 AND deleted_at IS NULL`, [id]);
    }
  }
  const [action, detail] = await describe(c, entity, "delete", row);
  const audit = await writeAudit(c, user, action, detail, entity, id);
  return { id, vehicleIds: entity === "vehicles" ? [] : [row.vehicle_id as string], audit };
}

export async function setIncidentStatus(c: PoolClient, user: AppUser, id: string, body: unknown, today: string): Promise<MutationResult> {
  const status: IncidentStatus = pick(asBody(body), "status", INCIDENT_STATUSES, { label: "Status" });
  const cur = await c.query("SELECT vehicle_id, type, status FROM incidents WHERE id = $1 AND deleted_at IS NULL", [id]);
  const row = cur.rows[0];
  if (!row) throw new HttpError(404, "Insiden tidak ditemukan.");
  await c.query(
    `UPDATE incidents SET status = $2, resolved_date = CASE WHEN $2 = 'Selesai' THEN $3::date ELSE NULL END, updated_at = now() WHERE id = $1`,
    [id, status, today],
  );
  const plate = await plateOf(c, row.vehicle_id);
  const audit = await writeAudit(c, user, "Ubah status insiden", `${plate} · ${row.type}: ${row.status} → ${status}`, "incidents", id);
  return { id, vehicleIds: [], audit };
}

export async function addOdometer(c: PoolClient, user: AppUser, vehicleId: string, body: unknown): Promise<MutationResult> {
  const b = asBody(body);
  const km = int(b, "km", { req: true, label: "Odometer" }) as number;
  const date = dateStr(b, "date") ?? new Date().toISOString().slice(0, 10);
  const cur = await c.query("SELECT plate, odometer FROM vehicles WHERE id = $1 AND deleted_at IS NULL", [vehicleId]);
  const v = cur.rows[0];
  if (!v) throw new HttpError(404, "Kendaraan tidak ditemukan.");
  const ev = evidenceIds(b);
  if (ev.length === 0) throw new HttpError(400, "Foto evidence odometer wajib diunggah sebelum menyimpan.");
  const ins = await c.query(
    "INSERT INTO odometer_logs (vehicle_id, date, km, notes, evidence_ids) VALUES ($1, $2, $3, $4, $5) RETURNING id",
    [vehicleId, date, km, text(b, "notes", { max: 500, label: "Catatan" }), ev],
  );
  await c.query("UPDATE vehicles SET odometer = $2, updated_at = now() WHERE id = $1", [vehicleId, km]);
  const audit = await writeAudit(c, user, "Update odometer", `${v.plate}: ${v.odometer} → ${km} km`, "vehicles", vehicleId);
  return { id: ins.rows[0].id, vehicleIds: [vehicleId], audit };
}

export async function odometerLogRow(c: PoolClient, id: string) {
  const r = await c.query(
    `SELECT id, vehicle_id AS "vehicleId", date, km, NULLIF(notes, '') AS notes, evidence_ids AS "evidenceIds" FROM odometer_logs WHERE id = $1`,
    [id],
  );
  const row = r.rows[0];
  return row ? { ...row, notes: row.notes ?? undefined } : null;
}

// ---------------------------------------------------------------- impor massal
const IMPORT_ORDER: EntityName[] = ["vehicles", "services", "contracts", "documents", "incidents", "expenses"];

export async function importAll(c: PoolClient, user: AppUser, data: unknown): Promise<number> {
  const b = asBody(data);
  let total = 0;
  for (const entity of IMPORT_ORDER) {
    const list = b[entity];
    if (list === undefined) continue;
    if (!Array.isArray(list) || list.length > 5000) throw new HttpError(400, `Daftar ${LABEL[entity].toLowerCase()} tidak valid atau lebih dari 5.000 baris.`);
    let n = 0;
    for (const item of list) {
      n++;
      try {
        await createRow(c, entity, item, { withStatus: true, isImport: true });
      } catch (e) {
        throw new HttpError(400, `${LABEL[entity]} baris ${n}: ${friendlyMessage(e) ?? (e instanceof Error ? e.message : "tidak valid")}`);
      }
    }
    total += list.length;
  }
  await writeAudit(c, user, "Impor data Excel", `${total} catatan`);
  return total;
}

/** Hapus seluruh data (kecuali daftar lokasi, proyek, dan pengguna). */
export async function wipeAll(c: PoolClient, user: AppUser) {
  await c.query("TRUNCATE odometer_logs, services, contracts, documents, incidents, expenses, vehicles, units, evidence, audit_logs");
  return writeAudit(c, user, "Kosongkan semua data", "Seluruh data dihapus");
}
