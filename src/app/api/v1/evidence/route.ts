import { HttpError } from "@/server/http";
import { tx } from "@/server/db";
import { saveEvidence } from "@/server/evidence";
import { handle } from "@/server/route";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export function POST(req: Request) {
  return handle(req, { write: true }, async (user) => {
    let form: FormData;
    try {
      form = await req.formData();
    } catch {
      throw new HttpError(400, "Isi permintaan bukan unggahan berkas yang valid.");
    }
    return tx((c) => saveEvidence(c, user, form));
  });
}
