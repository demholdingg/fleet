import { readJson } from "@/server/http";
import { tx } from "@/server/db";
import { importAll, loadSnapshot } from "@/server/entities";
import { handle } from "@/server/route";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export function POST(req: Request) {
  return handle(req, { write: true }, async (user) => {
    const body = await readJson(req);
    return tx(async (c) => {
      const count = await importAll(c, user, body);
      return { count, snapshot: await loadSnapshot(c) };
    });
  });
}
