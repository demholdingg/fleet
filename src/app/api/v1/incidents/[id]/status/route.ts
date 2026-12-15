import { HttpError, readJson } from "@/server/http";
import { tx } from "@/server/db";
import { selectOne, setIncidentStatus } from "@/server/entities";
import { handle } from "@/server/route";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export function PUT(req: Request, { params }: { params: { id: string } }) {
  return handle(req, { write: true }, async (user) => {
    if (!/^[0-9a-fA-F-]{36}$/.test(params.id)) throw new HttpError(400, "Nomor insiden tidak valid.");
    const body = (await readJson(req)) as { today?: string } | null;
    const today = typeof body?.today === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.today) ? body.today : new Date().toISOString().slice(0, 10);
    return tx(async (c) => {
      const r = await setIncidentStatus(c, user, params.id, body, today);
      return { item: await selectOne(c, "incidents", params.id), audit: r.audit };
    });
  });
}
