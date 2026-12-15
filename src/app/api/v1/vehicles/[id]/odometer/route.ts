import { HttpError, readJson } from "@/server/http";
import { tx } from "@/server/db";
import { addOdometer, odometerLogRow, vehiclesByIds } from "@/server/entities";
import { handle } from "@/server/route";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export function POST(req: Request, { params }: { params: { id: string } }) {
  return handle(req, { write: true }, async (user) => {
    if (!/^[0-9a-fA-F-]{36}$/.test(params.id)) throw new HttpError(400, "Nomor kendaraan tidak valid.");
    const body = await readJson(req);
    return tx(async (c) => {
      const r = await addOdometer(c, user, params.id, body);
      return { log: await odometerLogRow(c, r.id as string), vehicles: await vehiclesByIds(c, r.vehicleIds), audit: r.audit };
    });
  });
}
