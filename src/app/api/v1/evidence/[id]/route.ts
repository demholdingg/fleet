import { withClient } from "@/server/db";
import { deleteEvidence, readEvidence } from "@/server/evidence";
import { handle } from "@/server/route";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export function GET(req: Request, { params }: { params: { id: string } }) {
  return handle(req, {}, async () => {
    const { meta, data } = await withClient((c) => readEvidence(c, params.id));
    return new Response(new Uint8Array(data), {
      headers: {
        "Content-Type": meta.mime_type,
        "Content-Length": String(data.length),
        "Content-Disposition": "inline",
        "Cache-Control": "private, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
        "X-Evidence-Name": encodeURIComponent(meta.name),
        "X-Evidence-Size": String(meta.size_bytes),
        "X-Evidence-Width": String(meta.width),
        "X-Evidence-Height": String(meta.height),
        "X-Evidence-Created": new Date(meta.created_at).toISOString(),
      },
    });
  });
}

export function DELETE(req: Request, { params }: { params: { id: string } }) {
  return handle(req, { write: true }, async () => {
    await withClient((c) => deleteEvidence(c, params.id));
    return { ok: true };
  });
}
