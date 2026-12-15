import { withClient } from "@/server/db";
import { evidenceStats } from "@/server/evidence";
import { handle } from "@/server/route";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export function GET(req: Request) {
  return handle(req, {}, () => withClient(evidenceStats));
}
