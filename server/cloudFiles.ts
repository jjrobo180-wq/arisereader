// Arise PDF's and Arise Scan's files in the person's account (Dec 24, 2026; the owner: "fix the things to know"), so a
// PDF saved or a document scanned on the phone is there on the computer too. Kept in a private Supabase Storage bucket
// ("arise-files"): u<userId>/<app>/<name>, with u<userId>/<app>/index.json listing them. Files count against the
// account's storage space (the free space, any storage add-on, or Todo Super App Unlimited's 50 GB).
//
//   GET    /api/cloud-files/:app                  { files: [{ name, size, at, type, meta }], usedBytes, limitBytes }
//   PUT    /api/cloud-files/:app/:name            the file's bytes (X-File-Meta: a small JSON, URL-encoded)
//   GET    /api/cloud-files/:app/:name            the file
//   POST   /api/cloud-files/:app/delete           { names: [...] }
import express, { type Express, type RequestHandler } from "express";
import { createAttemptLimiter, waitWords } from "./attemptLimiter";

export interface CloudFilesStore {
  getJson<T>(path: string): Promise<T | null>;
  putJson(path: string, value: unknown): Promise<void>;
  getFile(path: string): Promise<{ data: Buffer; type: string } | null>;
  putFile(path: string, data: Buffer, type: string): Promise<void>;
  remove(paths: string[]): Promise<void>;
}
export type CloudEntry = { size: number; at: string; type: string; meta: unknown };
type Index = { files: Record<string, CloudEntry> };

export const CLOUD_APPS = new Set(["pdf", "scan"]);
export const CLOUD_NAME = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,119}$/;
const MAX_FILE = 30 * 1024 * 1024; // the bucket's own limit (supabaseMailStore)
const TYPES = new Set(["application/pdf", "image/jpeg", "image/png", "application/json"]);

export function registerCloudFileRoutes(app: Express, authMiddleware: RequestHandler, deps: { store: CloudFilesStore; storageLimitFor: (userId: number) => Promise<number>; now?: () => number }) {
  const now = deps.now ?? Date.now;
  const S = deps.store;
  const puts = createAttemptLimiter({ max: 2000, windowMs: 3600_000, now });
  const uid = (req: any) => Number(req.user?.id);
  const idx = (u: number, a: string) => `u${u}/${a}/index.json`;
  const load = async (u: number, a: string): Promise<Index> => { const v = await S.getJson<Index>(idx(u, a)).catch(() => null); return v && typeof v.files === "object" ? v : { files: {} }; };
  const used = async (u: number) => { let t = 0; for (const a of CLOUD_APPS) for (const f of Object.values((await load(u, a)).files)) t += f.size || 0; return t; };
  const check = (req: any, res: any): string | null => {
    const a = String(req.params.app || "");
    if (!uid(req)) { res.status(401).json({ message: "Sign in first." }); return null; }
    if (!CLOUD_APPS.has(a)) { res.status(404).json({ message: "Unknown app." }); return null; }
    if (req.params.name !== undefined && !CLOUD_NAME.test(String(req.params.name))) { res.status(400).json({ message: "That isn't a file name." }); return null; }
    return a;
  };

  app.get("/api/cloud-files/:app", authMiddleware, async (req: any, res) => {
    const a = check(req, res); if (!a) return;
    try {
      const u = uid(req); const i = await load(u, a);
      res.set("Cache-Control", "no-store");
      res.json({ files: Object.entries(i.files).map(([name, f]) => ({ name, ...f })), usedBytes: await used(u), limitBytes: await deps.storageLimitFor(u).catch(() => 0) });
    } catch (e: any) { console.error("[cloud-files] list:", e?.message); res.status(500).json({ message: "Your files couldn't be listed. Try again." }); }
  });

  app.put("/api/cloud-files/:app/:name", authMiddleware, express.raw({ type: () => true, limit: MAX_FILE }), async (req: any, res) => {
    const a = check(req, res); if (!a) return;
    const u = uid(req), name = String(req.params.name);
    const wait = puts.retryAfter(`u${u}`);
    if (wait > 0) return res.status(429).json({ message: `That's a lot of saving. Try again in ${waitWords(wait)}.` });
    const body: Buffer = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    const type = String(req.headers["content-type"] || "").split(";")[0].trim().toLowerCase();
    if (!body.length) return res.status(400).json({ message: "The file was empty." });
    if (!TYPES.has(type)) return res.status(415).json({ message: "Only PDFs, pictures and the app's own notes can be saved here." });
    let meta: unknown = null;
    try { const m = String(req.headers["x-file-meta"] || ""); if (m.length > 4000) throw new Error(); meta = m ? JSON.parse(decodeURIComponent(m)) : null; } catch { return res.status(400).json({ message: "The file's details couldn't be read." }); }
    try {
      puts.fail(`u${u}`);
      const i = await load(u, a);
      const before = i.files[name]?.size || 0;
      const limit = await deps.storageLimitFor(u).catch(() => 0);
      if (limit && (await used(u)) - before + body.length > limit) return res.status(507).json({ message: "Your Arise storage is full. Delete some files, or get more space with Todo Super App Unlimited." });
      await S.putFile(`u${u}/${a}/${name}`, body, type);
      const fresh = await load(u, a); // read again, so two saves at once both stay listed
      fresh.files[name] = { size: body.length, at: new Date(now()).toISOString(), type, meta };
      await S.putJson(idx(u, a), fresh);
      res.json({ ok: true, at: fresh.files[name].at });
    } catch (e: any) { console.error("[cloud-files] save:", e?.message); res.status(500).json({ message: "That didn't save to your account. It's still on this device." }); }
  });

  app.get("/api/cloud-files/:app/:name", authMiddleware, async (req: any, res) => {
    const a = check(req, res); if (!a) return;
    try {
      const f = await S.getFile(`u${uid(req)}/${a}/${req.params.name}`);
      if (!f) return res.status(404).json({ message: "That file is gone." });
      res.set({ "Content-Type": f.type || "application/octet-stream", "Cache-Control": "private, max-age=3600" });
      res.send(f.data);
    } catch (e: any) { console.error("[cloud-files] read:", e?.message); res.status(500).json({ message: "That file couldn't be opened. Try again." }); }
  });

  app.post("/api/cloud-files/:app/delete", authMiddleware, express.json(), async (req: any, res) => {
    const a = check(req, res); if (!a) return;
    const u = uid(req);
    const names = (Array.isArray(req.body?.names) ? req.body.names : []).map(String).filter((n: string) => CLOUD_NAME.test(n)).slice(0, 500);
    try {
      if (names.length) await S.remove(names.map((n: string) => `u${u}/${a}/${n}`)).catch(() => null);
      const i = await load(u, a);
      for (const n of names) delete i.files[n];
      await S.putJson(idx(u, a), i);
      res.json({ ok: true });
    } catch (e: any) { console.error("[cloud-files] delete:", e?.message); res.status(500).json({ message: "That didn't delete. Try again." }); }
  });
}
