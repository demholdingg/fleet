import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import type { PoolClient } from "pg";
import type { AppUser } from "./auth";
import { HttpError } from "./http";

const dir = () => process.env.EVIDENCE_DIR ?? path.join(process.cwd(), ".data", "evidence");
const MAX_BYTES = 8 * 1024 * 1024;
const ID_RE = /^ev_[a-z0-9_]{1,60}$/;

export const assertEvidenceId = (id: string) => {
  if (!ID_RE.test(id)) throw new HttpError(400, "Nomor foto bukti tidak valid.");
  return id;
};

/** Mengenali jenis berkas dari isinya (bukan dari nama atau tipe yang diklaim klien). */
function sniff(b: Buffer): string | null {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length >= 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (b.length >= 12 && b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  if (b.length >= 6 && /^GIF8[79]a$/.test(b.toString("ascii", 0, 6))) return "image/gif";
  if (b.length >= 5 && b.toString("ascii", 0, 5) === "%PDF-") return "application/pdf";
  return null;
}

const toInt = (v: FormDataEntryValue | null) => {
  const n = Number(typeof v === "string" ? v : 0);
  return Number.isFinite(n) ? Math.max(0, Math.min(100000, Math.round(n))) : 0;
};

export async function saveEvidence(c: PoolClient, user: AppUser, form: FormData) {
  const id = assertEvidenceId(String(form.get("id") ?? ""));
  const file = form.get("file");
  if (!(file instanceof Blob)) throw new HttpError(400, "Berkas foto tidak ditemukan.");
  if (file.size === 0 || file.size > MAX_BYTES) throw new HttpError(400, "Ukuran foto harus antara 1 byte dan 8 MB.");
  const buf = Buffer.from(await file.arrayBuffer());
  const mime = sniff(buf);
  if (!mime) throw new HttpError(400, "Jenis berkas tidak didukung. Gunakan JPG, PNG, WebP, GIF, atau PDF.");

  const name = String(form.get("name") ?? "foto").replace(/[\u0000-\u001f]/g, "").slice(0, 200) || "foto";
  await mkdir(dir(), { recursive: true });
  const target = path.join(dir(), id);
  await writeFile(target, buf, { flag: "wx" }).catch((e: NodeJS.ErrnoException) => {
    if (e.code === "EEXIST") throw new HttpError(409, "Foto dengan nomor ini sudah ada.");
    throw e;
  });
  try {
    await c.query(
      "INSERT INTO evidence (id, name, mime_type, size_bytes, width, height, created_by) VALUES ($1, $2, $3, $4, $5, $6, $7)",
      [id, name, mime, buf.length, toInt(form.get("width")), toInt(form.get("height")), user.id],
    );
  } catch (e) {
    await rm(target, { force: true });
    throw e;
  }
  return { id };
}

export async function readEvidence(c: PoolClient, id: string) {
  assertEvidenceId(id);
  const r = await c.query("SELECT name, mime_type, size_bytes, width, height, created_at FROM evidence WHERE id = $1", [id]);
  const meta = r.rows[0];
  if (!meta) throw new HttpError(404, "Foto tidak ditemukan.");
  try {
    return { meta, data: await readFile(path.join(dir(), id)) };
  } catch {
    throw new HttpError(404, "Berkas foto tidak ditemukan di server.");
  }
}

export async function deleteEvidence(c: PoolClient, id: string) {
  assertEvidenceId(id);
  await c.query("DELETE FROM evidence WHERE id = $1", [id]);
  await rm(path.join(dir(), id), { force: true });
}

export async function evidenceStats(c: PoolClient) {
  const r = await c.query("SELECT count(*)::int AS count, COALESCE(sum(size_bytes), 0)::bigint AS total FROM evidence");
  return { count: Number(r.rows[0].count), totalBytes: Number(r.rows[0].total) };
}

export async function purgeEvidenceFiles() {
  await rm(dir(), { recursive: true, force: true });
}
