import { HttpError, readJson } from "@/server/http";
import { tx } from "@/server/db";
import { create, isEntity, selectOne, vehiclesByIds } from "@/server/entities";
import { handle } from "@/server/route";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export function POST(req: Request, { params }: { params: { entity: string } }) {
  return handle(req, { write: true }, async (user) => {
    if (!isEntity(params.entity)) throw new HttpError(404, "Jenis data tidak dikenal.");
    const entity = params.entity;
    const body = await readJson(req);
    return tx(async (c) => {
      const r = await create(c, user, entity, body);
      return { item: await selectOne(c, entity, r.id as string), vehicles: await vehiclesByIds(c, r.vehicleIds), audit: r.audit };
    });
  });
}
