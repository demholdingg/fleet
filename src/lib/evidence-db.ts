/**
 * Foto bukti. Gambar dikompres di browser (maks. 1280 px) lalu diunggah ke server dan disimpan di volume,
 * sehingga semua pengguna melihat foto yang sama. Fungsi di sini dipakai komponen EvidenceField.
 */

export interface StoredEvidence {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  width: number;
  height: number;
  createdAt: string;
  blob: Blob;
}

const MAX_DIMENSION = 1280;
const QUALITY = 0.78;

async function call(path: string, init: RequestInit = {}): Promise<Response> {
  return fetch(`/api/v1/evidence${path}`, {
    ...init,
    headers: { "X-Requested-With": "fleet", ...(init.headers ?? {}) },
    cache: "no-store",
  });
}

async function failMessage(res: Response, fallback: string) {
  const j = (await res.json().catch(() => null)) as { error?: string } | null;
  return j?.error ?? `${fallback} (${res.status}).`;
}

const uid = () => `ev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

/** Kompres gambar di sisi klien (maks. 1280px, WebP/JPEG) supaya hemat kuota browser. */
export async function prepareEvidenceImage(file: File): Promise<StoredEvidence> {
  const id = uid();
  const createdAt = new Date().toISOString();

  if (typeof document === "undefined" || !file.type.startsWith("image/")) {
    return { id, name: file.name, mimeType: file.type || "application/octet-stream", size: file.size, width: 0, height: 0, createdAt, blob: file };
  }

  try {
    const url = URL.createObjectURL(file);
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Gambar tidak dapat dibaca."));
      el.src = url;
    });
    URL.revokeObjectURL(url);

    const scale = Math.min(1, MAX_DIMENSION / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas tidak tersedia.");
    ctx.drawImage(img, 0, 0, width, height);

    const toBlob = (type: string) =>
      new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, QUALITY));

    let blob = await toBlob("image/webp");
    if (!blob || blob.size === 0) blob = await toBlob("image/jpeg");
    if (!blob) blob = file;

    // Jika hasil kompres justru lebih besar dari berkas asli yang ukurannya sudah kecil, pakai asli
    const finalBlob = blob.size < file.size || scale < 1 ? blob : file;
    return {
      id,
      name: file.name,
      mimeType: finalBlob.type || "image/jpeg",
      size: finalBlob.size,
      width,
      height,
      createdAt,
      blob: finalBlob,
    };
  } catch {
    return { id, name: file.name, mimeType: file.type || "image/jpeg", size: file.size, width: 0, height: 0, createdAt, blob: file };
  }
}

export async function putEvidences(items: StoredEvidence[]): Promise<void> {
  for (const item of items) {
    const form = new FormData();
    form.set("id", item.id);
    form.set("name", item.name);
    form.set("width", String(item.width));
    form.set("height", String(item.height));
    form.set("file", item.blob, item.name);
    const res = await call("", { method: "POST", body: form });
    if (!res.ok) throw new Error(await failMessage(res, "Foto gagal diunggah"));
  }
}

export async function getEvidence(id: string): Promise<StoredEvidence | undefined> {
  if (!id) return undefined;
  const res = await call(`/${encodeURIComponent(id)}`).catch(() => null);
  if (!res || !res.ok) return undefined;
  const blob = await res.blob();
  const h = res.headers;
  return {
    id,
    name: decodeURIComponent(h.get("X-Evidence-Name") ?? id),
    mimeType: blob.type || h.get("Content-Type") || "application/octet-stream",
    size: Number(h.get("X-Evidence-Size") ?? blob.size),
    width: Number(h.get("X-Evidence-Width") ?? 0),
    height: Number(h.get("X-Evidence-Height") ?? 0),
    createdAt: h.get("X-Evidence-Created") ?? new Date().toISOString(),
    blob,
  };
}

export async function getEvidences(ids: string[]): Promise<StoredEvidence[]> {
  if (ids.length === 0) return [];
  const results = await Promise.all(ids.map((id) => getEvidence(id)));
  return results.filter((x): x is StoredEvidence => !!x);
}

export async function deleteEvidences(ids: string[] | undefined): Promise<void> {
  if (!ids?.length) return;
  await Promise.all(ids.map((id) => call(`/${encodeURIComponent(id)}`, { method: "DELETE" }).catch(() => undefined)));
}

/** Pengosongan data dilakukan server lewat endpoint reset, jadi tidak ada yang perlu dihapus dari browser. */
export async function clearEvidences(): Promise<void> {}

export async function getEvidenceStats(): Promise<{ count: number; totalBytes: number }> {
  const res = await call("/stats").catch(() => null);
  if (!res || !res.ok) return { count: 0, totalBytes: 0 };
  return (await res.json()) as { count: number; totalBytes: number };
}
