import { HttpError, readJson } from "@/server/http";
import { tx } from "@/server/db";
import { isEntity, remove, selectOne, update, vehiclesByIds } from "@/server/entities";
import { handle } from "@/server/route";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function check(entity: string, id: string) {
  if (!isEntity(entity)) throw new HttpError(404, "Jenis data tidak dikenal.");
  if (!/^[0-9a-fA-F-]{36}$/.test(id)) throw new HttpError(400, "Nomor data tidak valid.");
  return entity;
}

export function PUT(req: Request, { params }: { params: { entity: string; id: string } }) {
  return handle(req, { write: true }, async (user) => {
    const entity = check(params.entity, params.id);
    const body = await readJson(req);
    return tx(async (c) => {
      const r = await update(c, user, entity, params.id, body);
      return { item: await selectOne(c, entity, params.id), vehicles: await vehiclesByIds(c, r.vehicleIds), audit: r.audit };
    });
  });
}

export function DELETE(req: Request, { params }: { params: { entity: string; id: string } }) {
  return handle(req, { write: true }, async (user) => {
    const entity = check(params.entity, params.id);
    return tx(async (c) => {
      const r = await remove(c, user, entity, params.id);
      return { ok: true, vehicles: await vehiclesByIds(c, r.vehicleIds), audit: r.audit };
    });
  });
}
