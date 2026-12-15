import { createPublicKey, createVerify } from "node:crypto";
import { HttpError } from "./http";
import { pool, ready } from "./db";

export interface AppUser {
  id: string | null;
  email: string;
  name: string;
  role: "admin" | "viewer";
}

/**
 * AUTH_MODE=none   : tanpa login (perilaku lama). Nama pengguna diambil dari kolom "Nama Anda".
 * AUTH_MODE=access : identitas dari token Cloudflare Access (butuh CF_ACCESS_TEAM_DOMAIN dan CF_ACCESS_AUD).
 */
const mode = () => (process.env.AUTH_MODE ?? "none").toLowerCase();

interface Jwk { kid: string; kty: string; n: string; e: string }
let jwksCache: { at: number; keys: Jwk[] } | null = null;

async function getJwks(team: string): Promise<Jwk[]> {
  if (jwksCache && Date.now() - jwksCache.at < 3_600_000) return jwksCache.keys;
  const res = await fetch(`https://${team}/cdn-cgi/access/certs`, { cache: "no-store" });
  if (!res.ok) throw new HttpError(503, "Tidak bisa mengambil kunci verifikasi Cloudflare Access.");
  const body = (await res.json()) as { keys?: Jwk[] };
  jwksCache = { at: Date.now(), keys: body.keys ?? [] };
  return jwksCache.keys;
}

async function verifyAccessJwt(token: string): Promise<{ email: string; name?: string }> {
  const team = process.env.CF_ACCESS_TEAM_DOMAIN;
  const aud = process.env.CF_ACCESS_AUD;
  if (!team || !aud) throw new HttpError(500, "AUTH_MODE=access membutuhkan CF_ACCESS_TEAM_DOMAIN dan CF_ACCESS_AUD.");

  const parts = token.split(".");
  if (parts.length !== 3) throw new HttpError(401, "Token Access tidak valid.");
  let header: { alg?: string; kid?: string };
  let claims: { aud?: string | string[]; iss?: string; exp?: number; nbf?: number; email?: string; name?: string };
  try {
    header = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8"));
    claims = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
  } catch {
    throw new HttpError(401, "Token Access tidak valid.");
  }
  if (header.alg !== "RS256") throw new HttpError(401, "Algoritma token tidak didukung.");

  const jwk = (await getJwks(team)).find((k) => k.kid === header.kid);
  if (!jwk) {
    jwksCache = null; // kunci mungkin berputar, ambil ulang pada permintaan berikutnya
    throw new HttpError(401, "Kunci token tidak dikenal.");
  }
  const key = createPublicKey({ key: jwk, format: "jwk" } as unknown as Parameters<typeof createPublicKey>[0]);
  const ok = createVerify("RSA-SHA256").update(`${parts[0]}.${parts[1]}`).verify(key, Buffer.from(parts[2], "base64url"));
  if (!ok) throw new HttpError(401, "Tanda tangan token tidak valid.");

  const now = Math.floor(Date.now() / 1000);
  const auds = Array.isArray(claims.aud) ? claims.aud : [claims.aud ?? ""];
  if (!auds.includes(aud)) throw new HttpError(401, "Token bukan untuk aplikasi ini.");
  if (claims.iss !== `https://${team}`) throw new HttpError(401, "Penerbit token tidak sesuai.");
  if (!claims.exp || claims.exp < now) throw new HttpError(401, "Sesi login sudah habis. Muat ulang halaman.");
  if (claims.nbf && claims.nbf > now + 60) throw new HttpError(401, "Token belum berlaku.");
  if (!claims.email) throw new HttpError(401, "Token tidak memuat email.");
  return { email: claims.email, name: claims.name };
}

const cleanName = (s: string | null) => {
  let v = s ?? "";
  try { v = decodeURIComponent(v); } catch {}
  return v.replace(/[\u0000-\u001f]/g, "").trim().slice(0, 60);
};

export async function currentUser(req: Request): Promise<AppUser> {
  if (mode() !== "access") {
    return { id: null, email: "local", name: cleanName(req.headers.get("x-actor-name")) || "Tanpa nama", role: "admin" };
  }

  const token = req.headers.get("cf-access-jwt-assertion");
  if (!token) throw new HttpError(401, "Belum login. Buka aplikasi lewat alamat yang dilindungi Cloudflare Access.");
  const claims = await verifyAccessJwt(token);
  const email = claims.email.toLowerCase();
  await ready();

  const admins = (process.env.ADMIN_EMAILS ?? "").toLowerCase().split(",").map((s) => s.trim()).filter(Boolean);
  const role = admins.includes(email) || (process.env.DEFAULT_ROLE ?? "admin") !== "viewer" ? "admin" : "viewer";

  const find = () => pool().query("SELECT id, name, role FROM users WHERE lower(email) = $1", [email]);
  let row = (await find()).rows[0] as { id: string; name: string | null; role: "admin" | "viewer" } | undefined;
  if (!row) {
    try {
      row = (
        await pool().query("INSERT INTO users (email, name, role, last_seen_at) VALUES ($1, $2, $3, now()) RETURNING id, name, role", [
          email, claims.name ?? null, role,
        ])
      ).rows[0];
    } catch (e) {
      if ((e as { code?: string }).code !== "23505") throw e; // dua permintaan pertama bersamaan
      row = (await find()).rows[0];
    }
  } else {
    await pool().query(
      "UPDATE users SET last_seen_at = now() WHERE id = $1 AND (last_seen_at IS NULL OR last_seen_at < now() - interval '5 minutes')",
      [row.id],
    );
  }
  if (!row) throw new HttpError(500, "Gagal memuat pengguna.");
  return { id: row.id, email, name: row.name || email, role: row.role };
}

/** Perubahan data wajib memakai header X-Requested-With (menahan permintaan lintas situs) dan peran admin. */
export function requireWrite(req: Request, user: AppUser) {
  if (req.headers.get("x-requested-with") !== "fleet") throw new HttpError(403, "Permintaan ditolak.");
  if (user.role !== "admin") throw new HttpError(403, "Akun Anda hanya boleh melihat data.");
}
