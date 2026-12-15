import { NextResponse } from "next/server";

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** Pesan ramah untuk galat PostgreSQL yang umum; null bila tidak dikenali. */
export function friendlyMessage(e: unknown): string | null {
  if (e instanceof HttpError) return e.message;
  const err = e as { code?: string; constraint?: string };
  switch (err?.code) {
    case "23505":
      return err.constraint === "vehicles_plate_key_uq" ? "Nomor polisi sudah terdaftar." : "Data ganda ditemukan.";
    case "23P01":
      return "Masa kontrak bertumpuk dengan kontrak lain pada kendaraan yang sama.";
    case "23503":
      return "Data terkait (misalnya kendaraan) tidak ditemukan.";
    case "22P02":
      return "Format data tidak valid.";
    case "23514":
      return err.constraint === "contracts_dates_ck" ? "Tanggal berakhir kontrak tidak boleh sebelum tanggal mulai." : "Isian melanggar aturan data.";
    default:
      return null;
  }
}

export function fail(e: unknown): NextResponse {
  if (e instanceof HttpError) return NextResponse.json({ error: e.message }, { status: e.status });
  const msg = friendlyMessage(e);
  if (msg) {
    const code = (e as { code?: string }).code;
    return NextResponse.json({ error: msg }, { status: code === "23505" || code === "23P01" ? 409 : 400 });
  }
  console.error("[api] galat tak terduga:", e);
  return NextResponse.json({ error: "Terjadi kesalahan di server." }, { status: 500 });
}

export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw new HttpError(400, "Isi permintaan bukan JSON yang valid.");
  }
}
