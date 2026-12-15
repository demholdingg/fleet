import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { Pool, types, type PoolClient } from "pg";

// DATE tetap berupa teks "yyyy-mm-dd" (hindari pergeseran zona waktu), BIGINT menjadi angka JS
types.setTypeParser(1082, (v: string) => v);
types.setTypeParser(20, (v: string) => Number(v));

const g = globalThis as unknown as { __fleetPool?: Pool; __fleetReady?: Promise<void> };

export function pool(): Pool {
  if (!g.__fleetPool) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL belum diatur.");
    g.__fleetPool = new Pool({ connectionString: url, max: 10, idleTimeoutMillis: 30_000, connectionTimeoutMillis: 10_000 });
    g.__fleetPool.on("error", (e: Error) => console.error("[db] pool error:", e.message));
  }
  return g.__fleetPool;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function transient(e: unknown) {
  const err = e as { code?: string; message?: string };
  return (
    ["ECONNREFUSED", "ENOTFOUND", "ETIMEDOUT", "ECONNRESET", "57P03", "08001", "08004", "08006"].includes(err?.code ?? "") ||
    /Connection terminated|timeout expired/i.test(err?.message ?? "")
  );
}

/** Jalankan berkas db/migrations/*.sql yang belum pernah dijalankan, berurutan nama. */
async function migrate(): Promise<void> {
  const dir = path.join(process.cwd(), "db", "migrations");
  const files = (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort();
  const client = await pool().connect();
  try {
    await client.query("SELECT pg_advisory_lock(727274)");
    await client.query(
      "CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())",
    );
    const done = new Set((await client.query("SELECT name FROM schema_migrations")).rows.map((r: { name: string }) => r.name));
    for (const f of files) {
      if (done.has(f)) continue;
      const sql = await readFile(path.join(dir, f), "utf8");
      await client.query("BEGIN");
      try {
        await client.query(sql);
        await client.query("INSERT INTO schema_migrations (name) VALUES ($1)", [f]);
        await client.query("COMMIT");
        console.log(`[db] migrasi ${f} selesai`);
      } catch (e) {
        await client.query("ROLLBACK");
        throw e;
      }
    }
  } finally {
    await client.query("SELECT pg_advisory_unlock(727274)").catch(() => undefined);
    client.release();
  }
}

/** Menunggu database siap dan skema terbaru terpasang (dijalankan sekali per proses). */
export function ready(): Promise<void> {
  if (!g.__fleetReady) {
    g.__fleetReady = (async () => {
      for (let attempt = 1; ; attempt++) {
        try {
          await migrate();
          return;
        } catch (e) {
          if (!transient(e) || attempt >= 30) throw e;
          await sleep(2000);
        }
      }
    })().catch((e) => {
      g.__fleetReady = undefined;
      throw e;
    });
  }
  return g.__fleetReady;
}

/** Transaksi: semua perubahan berhasil bersama atau dibatalkan bersama. */
export async function tx<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
  await ready();
  const c = await pool().connect();
  try {
    await c.query("BEGIN");
    const out = await fn(c);
    await c.query("COMMIT");
    return out;
  } catch (e) {
    await c.query("ROLLBACK").catch(() => undefined);
    throw e;
  } finally {
    c.release();
  }
}

export async function withClient<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
  await ready();
  const c = await pool().connect();
  try {
    return await fn(c);
  } finally {
    c.release();
  }
}
