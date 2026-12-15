import { withClient } from "@/server/db";
import { loadSnapshot } from "@/server/entities";
import { handle } from "@/server/route";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export function GET(req: Request) {
  return handle(req, {}, async (user) => {
    const data = await withClient(loadSnapshot);
    return { user: { email: user.email, name: user.name, role: user.role }, ...data };
  });
}
