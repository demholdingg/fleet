import { HttpError, readJson } from "@/server/http";
import { tx } from "@/server/db";
import { wipeAll } from "@/server/entities";
import { purgeEvidenceFiles } from "@/server/evidence";
import { handle } from "@/server/route";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export function POST(req: Request) {
  return handle(req, { write: true }, async (user) => {
    const body = (await readJson(req)) as { confirm?: string } | null;
    if (body?.confirm !== "KOSONGKAN") throw new HttpError(400, "Konfirmasi pengosongan data tidak sesuai.");
    const audit = await tx((c) => wipeAll(c, user));
    await purgeEvidenceFiles();
    return { ok: true, audit };
  });
}
