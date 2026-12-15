import { NextResponse } from "next/server";
import { currentUser, requireWrite, type AppUser } from "./auth";
import { fail } from "./http";

/** Pembungkus semua endpoint: cek login, cek hak tulis, dan ubah galat menjadi respons JSON. */
export async function handle(
  req: Request,
  opts: { write?: boolean },
  fn: (user: AppUser) => Promise<unknown>,
): Promise<Response> {
  try {
    const user = await currentUser(req);
    if (opts.write) requireWrite(req, user);
    const out = await fn(user);
    return out instanceof Response ? out : NextResponse.json(out);
  } catch (e) {
    return fail(e);
  }
}
