// TTS Buddy (shared/ttsBuddy.ts says what it is). No accounts: a teacher's phone keeps a long random key, a child's
// laptop keeps its own, and the server only stores a hash of each. Nothing about the child is needed or kept beyond
// the answers on the current worksheet and an optional first name or seat number the teacher types.
//
// Teacher (header x-buddy-teacher):
//   GET    /api/buddy/teacher                       worksheets, class code, linked laptops and their progress
//   POST   /api/buddy/teacher/read                  photos of a worksheet → a new worksheet, split into items
//   GET    /api/buddy/teacher/worksheets/:wid       one worksheet
//   PUT    /api/buddy/teacher/worksheets/:wid       save edits
//   DELETE /api/buddy/teacher/worksheets/:wid
//   POST   /api/buddy/teacher/send                  this worksheet goes to every linked laptop (and the class code)
//   POST   /api/buddy/teacher/link                  link a laptop by the 4-digit code on its screen
//   PATCH  /api/buddy/teacher/laptops/:lid          rename (first name or seat), or {unlink: true}
// Laptop (header x-buddy-laptop):
//   POST   /api/buddy/laptop                        a new laptop: its id, key and code
//   GET    /api/buddy/laptop/:lid                   waiting (its code) or ready (the worksheet)
//   POST   /api/buddy/laptop/:lid/join              join with the teacher's class code
//   POST   /api/buddy/laptop/:lid/progress          answers so far, the step it's on, done
// Both:
//   POST   /api/buddy/speak                         one part of an item read aloud: mp3 + when each word is said
import type { Express } from "express";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { createAttemptLimiter, clientAddress, waitWords } from "./attemptLimiter";
import { createMemoryKv, type FitKv } from "./fitKv";
import { fitVisionTargets } from "./fit";
import {
  LAPTOP_HOURS, LIMITS, PAIR_MINUTES, READ_PROMPT, SUPPORTS_PROMPT, alignWords, classCode, cleanAcc, cleanFigure, cleanName, cleanSupports,
  PICTURE_TEXT, foldLabelSteps, sameWords, weakSupports, cleanWorksheet, estimateTimes, isAnswered, noAcc, normClass, normPair, pairCode, questionCount, shownFor, spokenFor, supportsInput, tokens,
  type Acc, type Laptop, type Timed, type Worksheet,
} from "../shared/ttsBuddy";
import { plainError } from "./plainError";

export type Spoken = { audio: Buffer; type?: string; words: Timed[]; duration: number };
export type BuddyDeps = {
  kv?: FitKv;
  /** Reads the worksheet photos with the AI; returns its JSON reply. */
  readPhotos?: (images: string[]) => Promise<string>;
  /** The natural voice for a piece of text, with when each word is said. */
  speak?: (text: string) => Promise<Spoken>;
  aiConfigured?: () => boolean;
  /** Where page photos and cropped pictures are kept (Supabase Storage; memory in tests). */
  files?: BuddyFiles;
  /** A text-only AI chat (the site's usual AI) that answers in JSON: drafts accommodations. */
  askText?: (system: string, user: string) => Promise<string>;
  /** Speech to text, for students who say their answer. */
  hear?: (audio: Buffer, mime: string) => Promise<string>;
  now?: () => number;
  rand?: () => number;
};

export type BuddyFiles = { put(path: string, data: Buffer, type: string): Promise<void>; get(path: string): Promise<{ data: Buffer; type: string } | null>; del(paths: string[]): Promise<void> };
export function createMemoryFiles(): BuddyFiles {
  const m = new Map<string, { data: Buffer; type: string }>();
  return { async put(p, data, type) { m.set(p, { data, type }); }, async get(p) { return m.get(p) ?? null; }, async del(ps) { for (const p of ps) m.delete(p); } };
}
/** Page photos and pictures in a private Supabase Storage bucket. Only this server reads them, for the right devices. */
export function createSupabaseFiles(): BuddyFiles {
  const BUCKET_NAME = "buddy-files";
  let ready: Promise<unknown> | null = null;
  const st = async () => { const s = (await import("./supabase")).getAdminSupabase().storage; await (ready ??= s.createBucket(BUCKET_NAME, { public: false, fileSizeLimit: "6MB" }).catch(() => null)); return s.from(BUCKET_NAME); };
  return {
    async put(p, data, type) { const r = await (await st()).upload(p, data, { contentType: type, upsert: true }); if (r.error) throw r.error; },
    async get(p) { const r = await (await st()).download(p).catch(() => ({ data: null })); return r.data ? { data: Buffer.from(await r.data.arrayBuffer()), type: r.data.type || "image/jpeg" } : null; },
    async del(ps) { if (ps.length) await (await st()).remove(ps).catch(() => null); },
  };
}
const dataUrl = (s: string) => { const m = /^data:(image\/(?:png|jpe?g|webp));base64,([A-Za-z0-9+/=]+)$/.exec(s); return m ? { type: m[1], data: Buffer.from(m[2], "base64") } : null; };

const IMAGE_RE = /^data:image\/(png|jpe?g|webp);base64,[A-Za-z0-9+/=]+$/;
/** Groq takes about 4 MB per request, so each page must stay under that once it's text. */
const MAX_IMAGE = 3_700_000;
const hash = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 40);
const KEY_RE = /^[A-Za-z0-9_-]{32,80}$/;

type TeacherRec = { classCode: string; worksheets: string[]; laptops: string[]; current: string; acc?: Acc };
type LaptopRec = { secret: string; code: string; codeAt: number; teacher: string; laptop: Laptop | null; created: number };
type WsRec = { owner: string; ws: Worksheet };

/** Small write-through cache in front of the store: laptops ask every few seconds, so their reads stay in memory. */
function cachedKv(kv: FitKv): FitKv {
  const mem = new Map<string, any>();
  return {
    async get(k) {
      if (mem.has(k)) return structuredClone(mem.get(k));
      const v = await kv.get(k);
      mem.set(k, v); if (mem.size > 20_000) for (const x of Array.from(mem.keys()).slice(0, 5_000)) mem.delete(x);
      return structuredClone(v);
    },
    async set(k, v) { await kv.set(k, v); mem.set(k, v == null ? null : structuredClone(v)); },
  };
}

export function registerTtsBuddyRoutes(app: Express, deps: BuddyDeps = {}) {
  const now = deps.now ?? Date.now;
  const rand = deps.rand ?? Math.random;
  const kv = cachedKv(deps.kv ?? createMemoryKv());
  const readPhotos = deps.readPhotos ?? ((images: string[]) => readWorksheet(images));
  const speak = deps.speak ?? createBuddyVoice().speak;
  const aiConfigured = deps.aiConfigured ?? buddyAiReady;
  const files = deps.files ?? createMemoryFiles();
  const askText = deps.askText ?? bestTextAi;
  const hear = deps.hear ?? groqHear;
  const draftsByTeacher = createAttemptLimiter({ max: 60, windowMs: 24 * 3600_000, now });
  const hearsByLaptop = createAttemptLimiter({ max: 300, windowMs: 3600_000, now });
  const readsByTeacher = createAttemptLimiter({ max: LIMITS.readsPerDay, windowMs: 24 * 3600_000, now });
  // A whole school usually shares one internet address, so the per-address limits are roomy.
  const readsByPlace = createAttemptLimiter({ max: LIMITS.readsPerDay * 10, windowMs: 24 * 3600_000, now });
  const newLaptops = createAttemptLimiter({ max: 600, windowMs: 3600_000, now });
  const linkTries = createAttemptLimiter({ max: 30, windowMs: 10 * 60_000, now });
  const iso = () => new Date(now()).toISOString();

  const K = { t: (id: string) => `buddy:teacher:${id}`, w: (id: string) => `buddy:ws:${id}`, l: (id: string) => `buddy:laptop:${id}`, p: (c: string) => `buddy:pair:${c}`, c: (c: string) => `buddy:class:${c}` };
  const teacherId = (req: any) => { const k = String(req.headers?.["x-buddy-teacher"] || ""); return KEY_RE.test(k) ? hash(`t|${k}`) : ""; };
  const getTeacher = async (tid: string): Promise<TeacherRec> => ({ classCode: "", worksheets: [], laptops: [], current: "", ...((await kv.get(K.t(tid))) || {}) });
  const getWs = async (wid: string): Promise<WsRec | null> => (/^[a-z0-9-]{8,40}$/i.test(wid) ? kv.get(K.w(wid)) : null);
  const ownWs = async (tid: string, wid: string) => { const r = await getWs(wid); return r && r.owner === tid ? r : null; };
  /** A laptop's link ends after a school day; it goes back to showing a code. */
  const live = (r: LaptopRec) => !!r.laptop && now() - Date.parse(r.laptop.linkedAt) < LAPTOP_HOURS * 3600_000;
  const getLaptop = async (req: any, lid: string): Promise<LaptopRec | null> => {
    if (!/^[a-z0-9-]{8,40}$/i.test(lid)) return null;
    const k = String(req.headers?.["x-buddy-laptop"] || "");
    const r: LaptopRec | null = KEY_RE.test(k) ? await kv.get(K.l(lid)) : null;
    return r && r.secret === hash(`l|${k}`) ? r : null;
  };

  /** A fresh 4-digit code nobody else is showing right now. */
  const freshPair = async (lid: string) => {
    for (let i = 0; i < 25; i++) {
      const code = pairCode(rand);
      const held: { lid: string; at: number } | null = await kv.get(K.p(code));
      if (!held || held.lid === lid || now() - held.at > PAIR_MINUTES * 60_000) { await kv.set(K.p(code), { lid, at: now() }); return code; }
    }
    throw new Error("no code free");
  };
  const ensureClassCode = async (tid: string, t: TeacherRec) => {
    if (t.classCode && (await kv.get(K.c(t.classCode))) === tid) return t.classCode;
    for (let i = 0; i < 25; i++) {
      const code = classCode(rand);
      if (!(await kv.get(K.c(code)))) { await kv.set(K.c(code), tid); t.classCode = code; return code; }
    }
    throw new Error("no class code free");
  };
  const link = async (tid: string, t: TeacherRec, lid: string, rec: LaptopRec, wid: string, name: string) => {
    if (rec.code) { const held = await kv.get(K.p(rec.code)); if (held?.lid === lid) await kv.set(K.p(rec.code), null); }
    rec.teacher = tid; rec.code = "";
    rec.laptop = { id: lid, name, worksheetId: wid, answers: {}, step: 0, done: false, seen: iso(), linkedAt: iso(), acc: cleanAcc(t.acc) };
    await kv.set(K.l(lid), rec);
    t.laptops = [lid, ...t.laptops.filter((x) => x !== lid)].slice(0, LIMITS.laptops);
  };
  const progressOf = (rec: LaptopRec, ws: Worksheet | null) => {
    const l = rec.laptop!;
    const qs = ws ? ws.items.filter((i) => i.kind !== "read") : [];
    return { ...l, answered: qs.filter((q) => isAnswered(q, l.answers[q.id])).length, questions: qs.length, worksheetTitle: ws?.title || "" };
  };
  const bad = (res: any, status: number, message: string) => res.status(status).json({ message });

  /** Supports (accommodations) are written by the AI as soon as a worksheet is read — and for older worksheets, the
   *  first time they're opened — in the background, so nothing waits on them. Laptops pick them up on their next check. */
  const drafting = new Map<string, Promise<{ made: number; errors: string[] }>>();
  const lastDraft = new Map<string, { by: string; at: number; errors: string[] }>();
  const tried = new Set<string>();
  const draft = (wid: string, onlyIds?: string[]): Promise<{ made: number; errors: string[] }> => {
    // Already writing for this worksheet: a whole-worksheet request waits for that one; new pages' steps go next.
    const running = drafting.get(wid); if (running) return onlyIds ? running.then(() => draft(wid, onlyIds)) : running;
    const p = (async () => {
      const first = await getWs(wid); if (!first) return { made: 0, errors: ["gone"] };
      const want = onlyIds ? first.ws.items.filter((i) => onlyIds.includes(i.id)) : first.ws.items;
      const groups: string[][] = []; for (let i = 0; i < want.length; i += 6) groups.push(want.slice(i, i + 6).map((x) => x.id));
      const found = new Map<string, any>(); const errors: string[] = [];
      await Promise.all(groups.map(async (ids) => {
        try { const out = looseJson(await askText(SUPPORTS_PROMPT, supportsInput(first.ws, ids))); for (const sItem of Array.isArray(out?.items) ? out.items : []) if (ids.includes(sItem?.id)) found.set(sItem.id, sItem); }
        catch (e: any) { errors.push(String(e?.message || e).slice(0, 200)); console.error("[tts-buddy] supports:", e?.message); }
      }));
      // Into the newest copy (the teacher may have edited while this ran).
      const latest = await getWs(wid); if (!latest) return { made: 0, errors };
      let made = 0;
      for (const it of latest.ws.items) {
        const raw = found.get(it.id); if (!raw) continue;
        if (typeof raw.simple === "string" && sameWords(raw.simple, it.text)) raw.simple = "";
        const sp = cleanSupports(raw, it.choices.length); if (sp) { it.supports = sp; made++; }
      }
      // One more try for the ones that came back weak (the same words as the question, a key math word unexplained).
      const wanted = new Set(want.map((i) => i.id));
      const weak = latest.ws.items.filter((it) => wanted.has(it.id)).map((it) => ({ it, why: weakSupports(it) })).filter((x) => x.why.length).slice(0, 12);
      if (weak.length) {
        try {
          const note = `\n\nThis is a second try for these items. Fix exactly this:\n${weak.map((x) => `- item ${x.it.id}: ${x.why.join("; ")}`).join("\n")}`;
          const again = looseJson(await askText(SUPPORTS_PROMPT + note, supportsInput(latest.ws, weak.map((x) => x.it.id))));
          for (const raw of Array.isArray(again?.items) ? again.items : []) {
            const it = latest.ws.items.find((i) => i.id === raw?.id); if (!it) continue;
            if (typeof raw.simple === "string" && sameWords(raw.simple, it.text)) raw.simple = "";
            const sp = cleanSupports(raw, it.choices.length); if (!sp) continue;
            const cur = it.supports;
            it.supports = cur ? { ...cur, simple: cur.simple || sp.simple, vocab: [...cur.vocab, ...sp.vocab.filter((v) => !cur.vocab.some((c) => c.w.toLowerCase() === v.w.toLowerCase()))].slice(0, 4), steps: cur.steps.length ? cur.steps : sp.steps, bank: cur.bank.length ? cur.bank : sp.bank, starter: cur.starter || sp.starter, keep: cur.keep.length ? cur.keep : sp.keep } : sp;
            if (!cur) made++;
          }
        } catch (e: any) { errors.push(String(e?.message || e).slice(0, 200)); }
      }
      if (made) await kv.set(K.w(wid), latest);
      lastDraft.set(wid, { by: lastTextAi.by, at: Date.now(), errors });
      if (made) await kv.set(K.w(wid), latest);
      return { made, errors };
    })().finally(() => drafting.delete(wid));
    drafting.set(wid, p); tried.add(wid);
    return p;
  };

  // ---------------- Teacher ----------------
  app.get("/api/buddy/teacher", async (req: any, res: any) => {
    res.set?.("Cache-Control", "no-store");
    const tid = teacherId(req); if (!tid) return bad(res, 401, "Open TTS Buddy again to start.");
    const t = await getTeacher(tid);
    const worksheets = (await Promise.all(t.worksheets.map((id) => getWs(id)))).filter((r): r is WsRec => !!r && r.owner === tid)
      .map(({ ws }) => ({ id: ws.id, title: ws.title, questions: questionCount(ws), steps: ws.items.length, createdAt: ws.createdAt }));
    const wsCache = new Map<string, Worksheet | null>();
    const laptops = [];
    for (const lid of t.laptops) {
      const rec: LaptopRec | null = await kv.get(K.l(lid));
      if (!rec || rec.teacher !== tid || !live(rec)) continue;
      const wid = rec.laptop!.worksheetId;
      if (!wsCache.has(wid)) wsCache.set(wid, (await getWs(wid))?.ws ?? null);
      laptops.push(progressOf(rec, wsCache.get(wid)!));
    }
    res.json({ classCode: t.classCode, current: t.current, worksheets, laptops, aiReady: aiConfigured(), acc: cleanAcc(t.acc) });
  });

  app.post("/api/buddy/teacher/read", async (req: any, res: any) => {
    res.set?.("Cache-Control", "no-store");
    const tid = teacherId(req); if (!tid) return bad(res, 401, "Open TTS Buddy again to start.");
    if (!aiConfigured()) return bad(res, 503, "Reading worksheets isn't turned on yet.");
    const sent = Array.isArray(req.body?.images) ? req.body.images.length : 0;
    const images: string[] = Array.isArray(req.body?.images) ? req.body.images.filter((s: unknown) => typeof s === "string" && IMAGE_RE.test(s) && s.length <= MAX_IMAGE).slice(0, LIMITS.pages) : [];
    if (!images.length) return bad(res, 400, sent ? "That photo is too big or isn't a picture. Take it again." : "Add a photo of the worksheet.");
    const place = clientAddress(req);
    const wait = Math.max(readsByTeacher.retryAfter(tid), readsByPlace.retryAfter(place));
    if (wait) return bad(res, 429, `That's a lot of worksheets today. Try again in ${waitWords(wait)}.`);
    readsByTeacher.fail(tid); readsByPlace.fail(place);
    let raw: any;
    try { raw = looseJson(await readPhotos(images)); } catch (e: any) { console.error("[tts-buddy] read failed:", e?.message); return res.status(502).json({ message: plainError(e, "Couldn't read that worksheet. Try again."), detail: String(e?.detail || "").slice(0, 600) }); }
    const ws = cleanWorksheet({ ...raw, pages: images.length }, randomUUID(), iso());
    ws.items = foldLabelSteps(ws.items);
    if (!ws.items.length) return bad(res, 422, "That doesn't look like a worksheet I can read. Try a clearer photo, straight on, with the whole page in view.");
    // The page photos are kept, so pictures can be cut out of them (now on the phone, or fixed later on any device).
    await Promise.all(images.map((img, i) => { const f = dataUrl(img); return f ? files.put(`page/${ws.id}/${i + 1}`, f.data, f.type).catch((e) => console.error("[tts-buddy] page save:", e?.message)) : null; }));
    await kv.set(K.w(ws.id), { owner: tid, ws } satisfies WsRec);
    void draft(ws.id);
    const t = await getTeacher(tid);
    const dropped = t.worksheets.slice(LIMITS.worksheets - 1);
    t.worksheets = [ws.id, ...t.worksheets].slice(0, LIMITS.worksheets);
    for (const id of dropped) await kv.set(K.w(id), null);
    await kv.set(K.t(tid), t);
    res.json({ worksheet: ws, drafting: true });
  });

  app.get("/api/buddy/teacher/worksheets/:wid", async (req: any, res: any) => {
    res.set?.("Cache-Control", "no-store");
    const tid = teacherId(req); if (!tid) return bad(res, 401, "Open TTS Buddy again to start.");
    const r = await ownWs(tid, req.params.wid); if (!r) return bad(res, 404, "That worksheet is gone.");
    // A worksheet from before supports existed (or whose first try failed) gets them now, once per server start.
    if (!r.ws.items.some((i) => i.supports) && !drafting.has(r.ws.id) && !tried.has(r.ws.id) && aiConfigured()) void draft(r.ws.id);
    res.json({ worksheet: r.ws, drafting: drafting.has(r.ws.id), supportsBy: lastDraft.get(r.ws.id)?.by || "" });
  });

  app.put("/api/buddy/teacher/worksheets/:wid", async (req: any, res: any) => {
    const tid = teacherId(req); if (!tid) return bad(res, 401, "Open TTS Buddy again to start.");
    const r = await ownWs(tid, req.params.wid); if (!r) return bad(res, 404, "That worksheet is gone.");
    const ws = cleanWorksheet({ ...req.body, pages: r.ws.pages, createdAt: r.ws.createdAt }, r.ws.id, iso());
    if (!ws.items.length) return bad(res, 400, "A worksheet needs at least one question.");
    // Saved pictures are the server's to point at: an edit keeps the item's picture, or removes it, but never invents one.
    const before = new Map(r.ws.items.map((i) => [i.id, i.figure]));
    for (const it of ws.items) { const old = before.get(it.id); it.figure = it.figure && old ? { ...it.figure, img: old.img, page: old.page, box: old.box } : null; }
    // Supports written in the background after the phone loaded the worksheet aren't lost by saving its older copy.
    const sup = new Map(r.ws.items.map((i) => [i.id, i.supports]));
    for (const it of ws.items) if (!it.supports && sup.get(it.id)) it.supports = sup.get(it.id)!;
    await kv.set(K.w(ws.id), { owner: tid, ws } satisfies WsRec);
    res.json({ worksheet: ws });
  });

  app.delete("/api/buddy/teacher/worksheets/:wid", async (req: any, res: any) => {
    const tid = teacherId(req); if (!tid) return bad(res, 401, "Open TTS Buddy again to start.");
    const r = await ownWs(tid, req.params.wid); if (!r) return res.json({ ok: true });
    await kv.set(K.w(r.ws.id), null);
    void files.del([...Array.from({ length: r.ws.pages }, (_, i) => `page/${r.ws.id}/${i + 1}`), ...r.ws.items.filter((i) => i.figure?.img).map((i) => `fig/${r.ws.id}/${i.id}/${i.figure!.img}`)]);
    const t = await getTeacher(tid);
    t.worksheets = t.worksheets.filter((x) => x !== r.ws.id); if (t.current === r.ws.id) t.current = "";
    await kv.set(K.t(tid), t);
    res.json({ ok: true });
  });

  app.post("/api/buddy/teacher/send", async (req: any, res: any) => {
    const tid = teacherId(req); if (!tid) return bad(res, 401, "Open TTS Buddy again to start.");
    const r = await ownWs(tid, String(req.body?.worksheetId || "")); if (!r) return bad(res, 404, "That worksheet is gone.");
    const t = await getTeacher(tid);
    await ensureClassCode(tid, t);
    t.current = r.ws.id;
    let sent = 0;
    for (const lid of t.laptops) {
      const rec: LaptopRec | null = await kv.get(K.l(lid));
      if (!rec || rec.teacher !== tid || !live(rec)) continue;
      if (rec.laptop!.worksheetId !== r.ws.id) { rec.laptop = { ...rec.laptop!, worksheetId: r.ws.id, answers: {}, step: 0, done: false }; await kv.set(K.l(lid), rec); }
      sent++;
    }
    await kv.set(K.t(tid), t);
    res.json({ classCode: t.classCode, sent });
  });

  app.post("/api/buddy/teacher/link", async (req: any, res: any) => {
    const tid = teacherId(req); if (!tid) return bad(res, 401, "Open TTS Buddy again to start.");
    const wait = linkTries.retryAfter(tid); if (wait) return bad(res, 429, `Too many codes tried. Wait ${waitWords(wait)}.`);
    const code = normPair(req.body?.code);
    if (code.length !== 4) return bad(res, 400, "Type the 4 numbers on the laptop's screen.");
    const r = await ownWs(tid, String(req.body?.worksheetId || "")); if (!r) return bad(res, 404, "Pick a worksheet to send first.");
    const held: { lid: string; at: number } | null = await kv.get(K.p(code));
    const rec: LaptopRec | null = held && now() - held.at <= PAIR_MINUTES * 60_000 ? await kv.get(K.l(held.lid)) : null;
    if (!held || !rec || rec.code !== code) { linkTries.fail(tid); return bad(res, 404, "No laptop is showing that code. Check the numbers, or reload the page on the laptop."); }
    const t = await getTeacher(tid);
    await link(tid, t, held.lid, rec, r.ws.id, cleanName(req.body?.name));
    await ensureClassCode(tid, t);
    if (!t.current) t.current = r.ws.id;
    await kv.set(K.t(tid), t);
    res.json({ laptop: progressOf(rec, r.ws) });
  });

  app.patch("/api/buddy/teacher/laptops/:lid", async (req: any, res: any) => {
    const tid = teacherId(req); if (!tid) return bad(res, 401, "Open TTS Buddy again to start.");
    const rec: LaptopRec | null = /^[a-z0-9-]{8,40}$/i.test(req.params.lid) ? await kv.get(K.l(req.params.lid)) : null;
    if (!rec || rec.teacher !== tid || !rec.laptop) return bad(res, 404, "That laptop isn't linked anymore.");
    const t = await getTeacher(tid);
    if (req.body?.unlink) {
      rec.laptop = null; rec.teacher = "";
      await kv.set(K.l(req.params.lid), rec);
      t.laptops = t.laptops.filter((x) => x !== req.params.lid); await kv.set(K.t(tid), t);
      return res.json({ ok: true });
    }
    if (typeof req.body?.name === "string") rec.laptop.name = cleanName(req.body.name);
    if (req.body?.acc) rec.laptop.acc = cleanAcc(req.body.acc);
    if (req.body?.restart) rec.laptop = { ...rec.laptop, answers: {}, step: 0, done: false };
    await kv.set(K.l(req.params.lid), rec);
    res.json({ ok: true });
  });

  // ---------------- Laptop ----------------
  app.post("/api/buddy/laptop", async (req: any, res: any) => {
    res.set?.("Cache-Control", "no-store");
    const place = clientAddress(req);
    const wait = newLaptops.retryAfter(place); if (wait) return bad(res, 429, `Try again in ${waitWords(wait)}.`);
    newLaptops.fail(place);
    const id = randomUUID(); const key = randomBytes(24).toString("base64url");
    const code = await freshPair(id);
    await kv.set(K.l(id), { secret: hash(`l|${key}`), code, codeAt: now(), teacher: "", laptop: null, created: now() } satisfies LaptopRec);
    res.json({ id, key, code });
  });

  app.get("/api/buddy/laptop/:lid", async (req: any, res: any) => {
    res.set?.("Cache-Control", "no-store");
    const rec = await getLaptop(req, req.params.lid); if (!rec) return bad(res, 404, "start over");
    if (!live(rec)) {
      if (rec.laptop) { rec.laptop = null; rec.teacher = ""; }
      if (!rec.code || now() - rec.codeAt > (PAIR_MINUTES - 2) * 60_000) { rec.code = await freshPair(req.params.lid); rec.codeAt = now(); await kv.set(K.l(req.params.lid), rec); }
      return res.json({ state: "waiting", code: rec.code });
    }
    const l = rec.laptop!;
    if (now() - Date.parse(l.seen) > 20_000) { l.seen = iso(); await kv.set(K.l(req.params.lid), rec); }
    const ws = (await getWs(l.worksheetId))?.ws;
    if (!ws) return res.json({ state: "linked", name: l.name });
    res.json({ state: "ready", name: l.name, worksheet: ws, answers: l.answers, step: l.step, done: l.done, acc: cleanAcc(l.acc) });
  });

  app.post("/api/buddy/laptop/:lid/join", async (req: any, res: any) => {
    const rec = await getLaptop(req, req.params.lid); if (!rec) return bad(res, 404, "start over");
    const wait = linkTries.retryAfter(`l:${req.params.lid}`); if (wait) return bad(res, 429, `Too many tries. Wait ${waitWords(wait)}.`);
    const code = normClass(req.body?.classCode);
    const tid: string | null = code.length === 4 ? await kv.get(K.c(code)) : null;
    const t = tid ? await getTeacher(tid) : null;
    if (!tid || !t || t.classCode !== code) { linkTries.fail(`l:${req.params.lid}`); return bad(res, 404, "That class code didn't work. Check the letters with your teacher."); }
    if (!t.current || !(await ownWs(tid, t.current))) return bad(res, 409, "Your teacher hasn't sent a worksheet yet. Try again in a moment.");
    await link(tid, t, req.params.lid, rec, t.current, cleanName(req.body?.name));
    await kv.set(K.t(tid), t);
    res.json({ ok: true });
  });

  app.post("/api/buddy/laptop/:lid/progress", async (req: any, res: any) => {
    const rec = await getLaptop(req, req.params.lid); if (!rec || !live(rec)) return bad(res, 404, "start over");
    const ws = (await getWs(rec.laptop!.worksheetId))?.ws;
    if (!ws || req.body?.worksheetId !== ws.id) return bad(res, 409, "Your teacher sent a new worksheet.");
    const ids = new Set(ws.items.map((i) => i.id));
    const answers: Record<string, string> = {};
    for (const [k, v] of Object.entries(req.body?.answers || {})) if (ids.has(k) && typeof v === "string") answers[k] = v.slice(0, 2000);
    rec.laptop = { ...rec.laptop!, answers, step: Math.max(0, Math.min(ws.items.length, Number(req.body?.step) || 0)), done: req.body?.done === true, seen: iso() };
    await kv.set(K.l(req.params.lid), rec);
    res.json({ ok: true });
  });

  // ---------------- Pictures ----------------
  app.get("/api/buddy/teacher/worksheets/:wid/pages/:n", async (req: any, res: any) => {
    const tid = teacherId(req); if (!tid) return bad(res, 401, "Open TTS Buddy again to start.");
    const r = await ownWs(tid, req.params.wid); const n = Number(req.params.n);
    if (!r || !(n >= 1 && n <= r.ws.pages)) return bad(res, 404, "That page is gone.");
    const f = await files.get(`page/${r.ws.id}/${n}`); if (!f) return bad(res, 404, "That page photo wasn't kept. Snap it again to add pictures.");
    res.set?.("Cache-Control", "private, max-age=3600"); res.type(f.type); res.send(f.data);
  });

  /** One more page of a worksheet: read on its own (the phone sends a long worksheet a page at a time, so no single
   *  request is big or slow, and one page the reader can't manage doesn't lose the others). Its steps go on the end. */
  app.post("/api/buddy/teacher/worksheets/:wid/pages", async (req: any, res: any) => {
    res.set?.("Cache-Control", "no-store");
    const tid = teacherId(req); if (!tid) return bad(res, 401, "Open TTS Buddy again to start.");
    const r = await ownWs(tid, req.params.wid); if (!r) return bad(res, 404, "That worksheet is gone.");
    if (r.ws.pages >= LIMITS.pages) return bad(res, 400, `A worksheet can have up to ${LIMITS.pages} pages.`);
    const image = typeof req.body?.image === "string" && IMAGE_RE.test(req.body.image) && req.body.image.length <= MAX_IMAGE ? req.body.image : "";
    if (!image) return bad(res, 400, "That photo is too big or isn't a picture. Take it again.");
    const place = clientAddress(req);
    const wait = Math.max(readsByTeacher.retryAfter(tid), readsByPlace.retryAfter(place));
    if (wait) return bad(res, 429, `That's a lot of pages today. Try again in ${waitWords(wait)}.`);
    readsByTeacher.fail(tid); readsByPlace.fail(place);
    let raw: any;
    try { raw = looseJson(await readPhotos([image])); } catch (e: any) { console.error("[tts-buddy] page read failed:", e?.message); return res.status(502).json({ message: plainError(e, "Couldn't read that page. Try again."), detail: String(e?.detail || "").slice(0, 600) }); }
    const n = r.ws.pages + 1;
    const page = cleanWorksheet({ ...raw, pages: 1 }, r.ws.id, iso());
    page.items = foldLabelSteps(page.items);
    if (!page.items.length) return bad(res, 422, "Couldn't find any questions on that page. Try a clearer photo, straight on, with the whole page in view.");
    const latest = (await getWs(r.ws.id))!;
    const taken = new Set(latest.ws.items.map((i) => i.id));
    const added = page.items.slice(0, Math.max(0, LIMITS.items - latest.ws.items.length)).map((it, i) => {
      let id = `p${n}q${i + 1}`; while (taken.has(id)) id += "x"; taken.add(id);
      return { ...it, id, figure: it.figure ? { ...it.figure, page: n } : null };
    });
    latest.ws.items.push(...added); latest.ws.pages = n;
    if (!latest.ws.title || latest.ws.title === "Worksheet") latest.ws.title = page.title;
    const f = dataUrl(image); if (f) await files.put(`page/${r.ws.id}/${n}`, f.data, f.type).catch((e) => console.error("[tts-buddy] page save:", e?.message));
    await kv.set(K.w(r.ws.id), latest);
    void draft(r.ws.id, added.map((i) => i.id));
    res.json({ worksheet: latest.ws, added: added.map((i) => i.id), page: n, drafting: true });
  });

  /** A photo of a page, for a worksheet read before photos were kept (or to replace a blurry one). */
  app.put("/api/buddy/teacher/worksheets/:wid/pages/:n", async (req: any, res: any) => {
    const tid = teacherId(req); if (!tid) return bad(res, 401, "Open TTS Buddy again to start.");
    const r = await ownWs(tid, req.params.wid); const n = Number(req.params.n);
    if (!r || !(n >= 1 && n <= Math.min(LIMITS.pages, r.ws.pages + 1))) return bad(res, 404, "That page is gone.");
    const f = typeof req.body?.image === "string" && IMAGE_RE.test(req.body.image) && req.body.image.length <= MAX_IMAGE ? dataUrl(req.body.image) : null;
    if (!f) return bad(res, 400, "That photo didn't come through. Try again.");
    await files.put(`page/${r.ws.id}/${n}`, f.data, f.type);
    if (n > r.ws.pages) { r.ws.pages = n; await kv.set(K.w(r.ws.id), r); }
    res.json({ ok: true, pages: r.ws.pages });
  });

  /** A picture cut out of a page photo (on the teacher's phone), or {remove: true}. */
  app.put("/api/buddy/teacher/worksheets/:wid/figures/:itemId", async (req: any, res: any) => {
    const tid = teacherId(req); if (!tid) return bad(res, 401, "Open TTS Buddy again to start.");
    const r = await ownWs(tid, req.params.wid); if (!r) return bad(res, 404, "That worksheet is gone.");
    const it = r.ws.items.find((i) => i.id === req.params.itemId); if (!it) return bad(res, 404, "That question is gone.");
    const old = it.figure?.img ? `fig/${r.ws.id}/${it.id}/${it.figure.img}` : "";
    if (req.body?.remove) { it.figure = null; }
    else {
      const f = typeof req.body?.image === "string" && req.body.image.length <= 2_500_000 ? dataUrl(req.body.image) : null;
      const fig = cleanFigure({ page: req.body?.page ?? it.figure?.page ?? 1, box: req.body?.box ?? it.figure?.box, alt: req.body?.alt ?? it.figure?.alt ?? "" });
      if (!f || !fig || fig.page > r.ws.pages) return bad(res, 400, "That picture didn't come through. Try again.");
      fig.img = randomBytes(6).toString("hex");
      await files.put(`fig/${r.ws.id}/${it.id}/${fig.img}`, f.data, f.type);
      // An older reading wrote the picture out as "[picture of …]": now the real picture is there, that text becomes
      // its description (heard with "Hear about the picture") instead of being read as part of the question.
      const m = PICTURE_TEXT.exec(it.text);
      if (m) { if (!fig.alt) fig.alt = m[0].trim().replace(/^\[|\]$/g, "").replace(/^(?:a |an )?(?:picture|image|photo|drawing|illustration) of /i, "").slice(0, 200); it.text = it.text.replace(PICTURE_TEXT, " ").replace(/[ \t]{2,}/g, " ").trim(); it.say = ""; }
      it.figure = fig;
    }
    await kv.set(K.w(r.ws.id), r);
    if (old) void files.del([old]);
    res.json({ worksheet: r.ws });
  });

  /** A picture, for the worksheet's teacher or a laptop it was sent to. */
  app.get("/api/buddy/figure/:wid/:itemId/:img", async (req: any, res: any) => {
    const wid = String(req.params.wid);
    let r: WsRec | null = null;
    const tid = teacherId(req);
    if (tid) r = await ownWs(tid, wid);
    if (!r && req.query?.lid) { const rec = await getLaptop(req, String(req.query.lid)); if (rec && live(rec) && rec.laptop!.worksheetId === wid) r = await getWs(wid); }
    if (!r) return bad(res, 403, "That picture isn't on this device.");
    const it = r.ws.items.find((i) => i.id === req.params.itemId);
    if (!it?.figure?.img || it.figure.img !== req.params.img) return bad(res, 404, "That picture is gone.");
    const f = await files.get(`fig/${wid}/${it.id}/${it.figure.img}`); if (!f) return bad(res, 404, "That picture is gone.");
    res.set?.("Cache-Control", "private, max-age=86400"); res.type(f.type); res.send(f.data);
  });

  // ---------------- Accommodations ----------------
  /** The AI drafts accommodations for every item (or the ones named); the teacher can edit them after. */
  app.post("/api/buddy/teacher/worksheets/:wid/supports", async (req: any, res: any) => {
    res.set?.("Cache-Control", "no-store");
    const tid = teacherId(req); if (!tid) return bad(res, 401, "Open TTS Buddy again to start.");
    const r = await ownWs(tid, req.params.wid); if (!r) return bad(res, 404, "That worksheet is gone.");
    const wait = draftsByTeacher.retryAfter(tid); if (wait) return bad(res, 429, `Try again in ${waitWords(wait)}.`);
    draftsByTeacher.fail(tid);
    const ids = Array.isArray(req.body?.itemIds) ? r.ws.items.filter((i) => req.body.itemIds.includes(i.id)).map((i) => i.id) : undefined;
    const out = await draft(r.ws.id, ids);
    if (!out.made) return res.status(502).json({ message: "Couldn't write supports right now. Try again in a moment.", detail: out.errors.join(" | ").slice(0, 400) });
    res.json({ worksheet: (await getWs(r.ws.id))!.ws, made: out.made });
  });

  /** The accommodations newly linked laptops start with (each laptop can be changed after). */
  app.post("/api/buddy/teacher/acc", async (req: any, res: any) => {
    const tid = teacherId(req); if (!tid) return bad(res, 401, "Open TTS Buddy again to start.");
    const t = await getTeacher(tid); t.acc = cleanAcc(req.body?.acc);
    let changed = 0;
    if (req.body?.everyone) for (const lid of t.laptops) {
      const rec: LaptopRec | null = await kv.get(K.l(lid));
      if (rec && rec.teacher === tid && live(rec)) { rec.laptop!.acc = t.acc; await kv.set(K.l(lid), rec); changed++; }
    }
    await kv.set(K.t(tid), t);
    res.json({ acc: t.acc, changed });
  });

  /** "Say the answer": a student's recording → the words, when their teacher turned the microphone on for them. */
  app.post("/api/buddy/laptop/:lid/hear", async (req: any, res: any) => {
    const rec = await getLaptop(req, req.params.lid); if (!rec || !live(rec)) return bad(res, 404, "start over");
    if (!cleanAcc(rec.laptop!.acc).mic) return bad(res, 403, "Ask your teacher to turn on Say the answer.");
    const wait = hearsByLaptop.retryAfter(req.params.lid); if (wait) return bad(res, 429, "Try typing for a little while.");
    hearsByLaptop.fail(req.params.lid);
    const m = /^data:(audio\/[a-z0-9.+-]+)(?:;[^,]*)?;base64,([A-Za-z0-9+/=]+)$/i.exec(String(req.body?.audio || ""));
    if (!m || m[2].length > 4_000_000) return bad(res, 400, "That recording didn't come through. Try again.");
    try { res.json({ text: (await hear(Buffer.from(m[2], "base64"), m[1])).trim().slice(0, 2000) }); }
    catch (e: any) { console.error("[tts-buddy] hear:", e?.message); bad(res, 503, "Couldn't hear that. Try again, or type it."); }
  });

  // ---------------- Voice ----------------
  app.post("/api/buddy/speak", async (req: any, res: any) => {
    res.set?.("Cache-Control", "no-store");
    const wid = String(req.body?.worksheetId || "");
    let ws: Worksheet | null = null;
    const tid = teacherId(req);
    if (tid) ws = (await ownWs(tid, wid))?.ws ?? null;
    if (!ws && req.body?.laptopId) {
      const rec = await getLaptop(req, String(req.body.laptopId));
      if (rec && live(rec) && rec.laptop!.worksheetId === wid) ws = (await getWs(wid))?.ws ?? null;
    }
    if (!ws) return bad(res, 403, "That worksheet isn't on this device.");
    const item = ws.items.find((i) => i.id === req.body?.itemId);
    const part = String(req.body?.part || "q");
    const said = item ? spokenFor(item, part) : "";
    if (!item || !said) return bad(res, 404, "Nothing to read there.");
    let spoken: Spoken;
    try { spoken = await speak(said); } catch (e: any) { console.error("[tts-buddy] voice failed:", e?.message); return bad(res, 503, "The voice isn't available right now."); }
    const shown = tokens(shownFor(item, part)).map((t) => t.w);
    const words = spoken.words.length ? alignWords(shown, spoken.words, spoken.duration) : estimateTimes(shown, spoken.duration);
    res.json({ audio: `data:${spoken.type || "audio/mpeg"};base64,${spoken.audio.toString("base64")}`, words, duration: spoken.duration });
  });
}

// ---------------- The AI pieces ----------------
// This site's AI runs on Groq (server/aiProvider.ts: OpenAI is off, and any request to OpenAI's chat is quietly sent
// to Groq's text-only model, which can't see photos). So the worksheet photos go straight to Groq's vision model,
// one page per request (Groq takes up to about 4 MB per request), and OpenAI is used only when the site turns it on.
const openAiOn = () => !!process.env.OPENAI_API_KEY && process.env.OPENAI_API_KEY !== "routed-to-grok" && process.env.USE_OPENAI === "1";
/** The same vision services, keys and models Arise Fit's photo scans use (server/fit.ts fitVisionTargets): xAI's
 *  Grok, then Groq, then OpenAI only when it's turned on. Keys are found under whatever name the site keeps them. */
export const buddyAiReady = () => fitVisionTargets().length > 0;
const GROQ = "https://api.groq.com/openai/v1";
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const groqKey = () => { const t = fitVisionTargets().find((x) => x.provider === "groq"); return t?.key || process.env.GROQ_API_KEY || ""; };

/** The JSON in a model's reply, even when it wrapped it in a code fence or a sentence. */
export function looseJson(text: string): any {
  const t = String(text || "").trim();
  try { return JSON.parse(t); } catch { /* look inside */ }
  const a = t.indexOf("{"), b = t.lastIndexOf("}");
  if (a >= 0 && b > a) { try { return JSON.parse(t.slice(a, b + 1)); } catch { /* not JSON */ } }
  return null;
}

type Target = { provider: string; url: string; model: string; key: string; api: "responses" | "chat" };
type Send = (url: string, key: string, body: any) => Promise<Response>;
const post: Send = (url, key, body) => fetch(url, { method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(90_000) });
const replyText = (body: any, api: Target["api"]) => api === "chat" ? String(body?.choices?.[0]?.message?.content || "")
  : typeof body?.output_text === "string" ? body.output_text
  : (Array.isArray(body?.output) ? body.output.flatMap((i: any) => i.content || []).filter((p: any) => p.type === "output_text").map((p: any) => String(p.text || "")).join("\n") : "");

/** One page → {title, items}. Tries each vision service in turn; retries when busy, and drops JSON mode if a model
 *  refuses it. */
export async function readPage(image: string, page: number, pages: number, send: Send = post, targets: Target[] = fitVisionTargets()): Promise<{ title: string; items: any[] }> {
  const ask = `${pages > 1 ? `This is page ${page} of ${pages}.` : "Here is the worksheet."} Reply with the JSON only.`;
  let lastStatus = 0;
  const why: string[] = [];
  for (const t of targets) {
    let json = true;
    for (let attempt = 0; attempt < 4; attempt++) {
      const body = t.api === "chat"
        ? { model: t.model, temperature: 0, max_completion_tokens: 6000, ...(json ? { response_format: { type: "json_object" } } : {}),
            messages: [{ role: "system", content: READ_PROMPT }, { role: "user", content: [{ type: "text", text: ask }, { type: "image_url", image_url: { url: image, detail: "high" } }] }] }
        : { model: t.model, max_output_tokens: 6000, store: false, instructions: READ_PROMPT, ...(json ? { text: { format: { type: "json_object" } } } : {}),
            input: [{ role: "user", content: [{ type: "input_text", text: ask }, { type: "input_image", image_url: image, detail: "high" }] }] };
      let r: Response;
      try { r = await send(t.url, t.key, body); }
      catch (e: any) { why.push(`${t.provider}: ${e?.name || "network"}`); if (attempt < 1) { await wait(1500); continue; } lastStatus = -1; break; }
      if (r.ok) {
        const parsed = looseJson(replyText(await r.json().catch(() => null), t.api));
        if (parsed && Array.isArray(parsed.items)) return { title: String(parsed.title || ""), items: parsed.items };
        why.push(`${t.provider}: no JSON`);
        if (attempt < 1) continue; // asked again once: models sometimes trip on long JSON
        lastStatus = 422; break;
      }
      lastStatus = r.status;
      const reason = await r.text().catch(() => "");
      console.error(`[tts-buddy] ${t.provider} ${t.model} page ${page}: ${r.status} ${reason.slice(0, 300)}`);
      why.push(`${t.provider} ${t.model}: ${r.status} ${String(looseJson(reason)?.error?.message || looseJson(reason)?.error || reason).replace(/(gsk|sk|xai)-?_?\w{8,}/g, "[key]").slice(0, 160)}`);
      if (r.status === 400 && json && /response_format|json|format/i.test(reason)) { json = false; continue; }
      if (r.status === 429 || r.status >= 500) { await wait(Math.min(20, Number(r.headers.get("retry-after")) || 3 * 2 ** attempt) * 1000); continue; }
      break; // this one can't take it (bad key, retired model, too big): the next service
    }
  }
  if (!targets.length) why.push("no vision key");
  const fail = (m: string) => Object.assign(new Error(m), { detail: why.join(" | ") });
  if (lastStatus === 429) throw fail("The reader is busy right now. Try again in a minute.");
  if (lastStatus === 413) throw fail("That photo is too big. Try again, a little farther back.");
  throw fail(lastStatus === 422 ? "Couldn't make out the questions on that page. Try a clearer photo, straight on, in good light." : "Couldn't reach the worksheet reader. Try again in a moment.");
}

/** All the pages at once; the items come back in page order as one worksheet. */
export async function readWorksheet(images: string[], read = readPage): Promise<string> {
  // One page after another: several big photos at the same moment is what makes the reader say "busy".
  const pages: { title: string; items: any[] }[] = [];
  for (const [i, img] of images.entries()) pages.push(await read(img, i + 1, images.length));
  return JSON.stringify({ title: pages.find((p) => p.title.trim())?.title || "", items: pages.flatMap((p, i) => p.items.map((it: any) => (it?.figure && typeof it.figure === "object" ? { ...it, figure: { ...it.figure, page: i + 1 } } : it))) });
}

// v3: one voice for everything (Deepgram's Aura), so clips made before don't mix two voices.
const VOICE_VERSION = "v3";
const deepgramKey = () => process.env.DEEPGRAM_API_KEY || process.env.DEEPGRAM_KEY || "";
/** The one voice TTS Buddy speaks in: warm, clear, unhurried (BUDDY_VOICE can pick another Aura voice). */
const BUDDY_AURA = () => process.env.BUDDY_VOICE || "aura-2-luna-en";
const BUCKET = "buddy-voice";
/** The site's own read-aloud voice (server/groqVoice.ts: Groq's Orpheus, then Deepgram's Aura, then OpenAI's).
 *  "autumn" is the warm, unhurried one. Then Groq's Whisper hears it back with the time of every word, so the words
 *  on screen light up when they're said. Each piece of text is made once and kept (memory, then Supabase Storage). */
export function createBuddyVoice(opts: { storage?: () => any } = {}) {
  const memory = new Map<string, Spoken>();
  const inFlight = new Map<string, Promise<Spoken>>();
  let bucket: Promise<unknown> | null = null;
  const storage = async () => (opts.storage ? opts.storage() : (await import("./supabase")).getAdminSupabase().storage);
  const remember = (id: string, s: Spoken) => { memory.delete(id); memory.set(id, s); while (memory.size > 400) memory.delete(memory.keys().next().value as string); };

  async function timings(audio: Buffer, type: string): Promise<{ words: Timed[]; duration: number }> {
    const ask = async (url: string, key: string, model: string) => {
      const form = new FormData();
      form.append("file", new Blob([new Uint8Array(audio)], { type }), type === "audio/wav" ? "speech.wav" : "speech.mp3");
      form.append("model", model); form.append("language", "en");
      form.append("response_format", "verbose_json"); form.append("timestamp_granularities[]", "word");
      const t = await fetch(url, { method: "POST", headers: { Authorization: `Bearer ${key}` }, body: form, signal: AbortSignal.timeout(30_000) });
      if (!t.ok) throw new Error(`timings ${t.status} ${(await t.text().catch(() => "")).slice(0, 200)}`);
      const j: any = await t.json();
      return { duration: Number(j.duration) || 0, words: (j.words || []).map((w: any) => ({ word: String(w.word), start: Number(w.start) || 0, end: Number(w.end) || 0 })) };
    };
    try {
      if (groqKey()) return await ask(`${GROQ}/audio/transcriptions`, groqKey(), "whisper-large-v3-turbo");
      if (openAiOn()) return await ask("https://api.openai.com/v1/audio/transcriptions", process.env.OPENAI_API_KEY!, "whisper-1");
    } catch (e: any) { console.warn("[tts-buddy] word timings:", e?.message); }
    return { words: [], duration: 0 };
  }

  /** Deepgram's Aura: answers in well under a second, as one MP3 with nothing stitched together, and isn't
   *  stopped by a burst of requests the way Groq's voice was (which then switched some clips to another voice). */
  async function aura(text: string): Promise<{ audio: Buffer; type: string } | null> {
    const key = deepgramKey(); if (!key) return null;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const r = await fetch(`https://api.deepgram.com/v1/speak?model=${encodeURIComponent(BUDDY_AURA())}&encoding=mp3`, { method: "POST", headers: { Authorization: `Token ${key}`, "Content-Type": "application/json" }, body: JSON.stringify({ text: text.slice(0, 1900) }), signal: AbortSignal.timeout(20_000) });
        if (r.ok) return { audio: Buffer.from(await r.arrayBuffer()), type: "audio/mpeg" };
        console.warn("[tts-buddy] aura:", r.status, (await r.text().catch(() => "")).slice(0, 160));
        if (r.status !== 429 && r.status < 500) return null;
      } catch (e: any) { console.warn("[tts-buddy] aura:", e?.message); }
      await new Promise((ok) => setTimeout(ok, 600 * (attempt + 1)));
    }
    return null;
  }
  /** When each word is said, from Deepgram's listening (fast, and not limited like Groq's). */
  async function deepgramTimings(audio: Buffer, type: string): Promise<{ words: Timed[]; duration: number } | null> {
    const key = deepgramKey(); if (!key) return null;
    try {
      const r = await fetch("https://api.deepgram.com/v1/listen?model=nova-3&language=en&punctuate=false&smart_format=false", { method: "POST", headers: { Authorization: `Token ${key}`, "Content-Type": type }, body: new Uint8Array(audio), signal: AbortSignal.timeout(20_000) });
      if (!r.ok) { console.warn("[tts-buddy] deepgram timings:", r.status); return null; }
      const j: any = await r.json();
      const words = (j?.results?.channels?.[0]?.alternatives?.[0]?.words || []).map((w: any) => ({ word: String(w.punctuated_word || w.word), start: Number(w.start) || 0, end: Number(w.end) || 0 }));
      return { words, duration: Number(j?.metadata?.duration) || 0 };
    } catch (e: any) { console.warn("[tts-buddy] deepgram timings:", e?.message); return null; }
  }

  async function make(text: string): Promise<Spoken> {
    let s = await aura(text);
    if (!s) { const { aiSpeech } = await import("./groqVoice"); s = await aiSpeech(text, "autumn"); } // last resort: the site's other voices
    const t = (s.type === "audio/mpeg" && (await deepgramTimings(s.audio, s.type))) || (await timings(s.audio, s.type));
    // Without timings the page spreads the words evenly; about 2.6 words a second at this pace.
    return { audio: s.audio, type: s.type, words: t.words, duration: t.duration || Math.max(1, text.split(/\s+/).length / 2.6) };
  }

  return {
    async speak(text: string): Promise<Spoken> {
      const id = createHash("sha1").update(`${VOICE_VERSION}|${text}`).digest("hex");
      const hit = memory.get(id); if (hit) { remember(id, hit); return hit; }
      let p = inFlight.get(id);
      if (!p) {
        p = (async () => {
          try {
            const s = await storage();
            const m = await s.from(BUCKET).download(`${id}.json`);
            if (m.data) {
              const meta = JSON.parse(await m.data.text());
              const a = await s.from(BUCKET).download(`${id}.${meta.type === "audio/wav" ? "wav" : "mp3"}`);
              if (a.data) return { audio: Buffer.from(await a.data.arrayBuffer()), type: meta.type || "audio/mpeg", words: meta.words || [], duration: meta.duration || 0 };
            }
          } catch { /* not saved yet */ }
          const made = await make(text);
          void (async () => {
            try {
              const s = await storage();
              await (bucket ??= s.createBucket(BUCKET, { public: false, fileSizeLimit: "8MB" }).catch(() => null));
              await s.from(BUCKET).upload(`${id}.${made.type === "audio/wav" ? "wav" : "mp3"}`, made.audio, { contentType: made.type, upsert: true });
              await s.from(BUCKET).upload(`${id}.json`, Buffer.from(JSON.stringify({ type: made.type, words: made.words, duration: made.duration })), { contentType: "application/json", upsert: true });
            } catch { /* made again next time */ }
          })();
          return made;
        })().finally(() => inFlight.delete(id));
        inFlight.set(id, p);
      }
      const s = await p; remember(id, s); return s;
    },
  };
}

/** The site's usual AI for text (server/aiProvider.ts sends requests to OpenAI's address on to whichever service is working). */
async function siteChat(system: string, user: string): Promise<string> {
  const r = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST", headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY || "routed"}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: "gpt-4.1-mini", temperature: 0.3, max_tokens: 5000, response_format: { type: "json_object" }, messages: [{ role: "system", content: system }, { role: "user", content: user }] }),
    signal: AbortSignal.timeout(90_000),
  });
  if (!r.ok) throw new Error(`chat ${r.status} ${(await r.text().catch(() => "")).slice(0, 200)}`);
  const j: any = await r.json();
  return String(j?.choices?.[0]?.message?.content || "");
}
async function groqHear(audio: Buffer, mime: string): Promise<string> {
  const key = groqKey(); if (!key) throw new Error("no speech key");
  const ext = /mp4|m4a|aac/.test(mime) ? "m4a" : /ogg/.test(mime) ? "ogg" : /wav/.test(mime) ? "wav" : /mpeg|mp3/.test(mime) ? "mp3" : "webm";
  const form = new FormData();
  form.append("file", new Blob([new Uint8Array(audio)], { type: mime }), `answer.${ext}`);
  form.append("model", "whisper-large-v3-turbo"); form.append("language", "en"); form.append("response_format", "json");
  const r = await fetch(`${GROQ}/audio/transcriptions`, { method: "POST", headers: { Authorization: `Bearer ${key}` }, body: form, signal: AbortSignal.timeout(30_000) });
  if (!r.ok) throw new Error(`hear ${r.status}`);
  return String((await r.json())?.text || "");
}

/** The strongest text AI this site has: xAI's Grok (the same key and model Arise Fit's photo scans use), then the
 *  site's usual chat route. */
export const lastTextAi = { by: "" };
async function bestTextAi(system: string, user: string): Promise<string> {
  const xai = fitVisionTargets().find((t) => t.provider === "xai");
  lastTextAi.by = xai ? "grok (trying)" : "site chat (no xAI key)";
  if (xai) {
    try {
      const r = await fetch(xai.url, {
        method: "POST", headers: { Authorization: `Bearer ${xai.key}`, "Content-Type": "application/json" },
        body: JSON.stringify({ model: xai.model, store: false, max_output_tokens: 8000, instructions: system, input: [{ role: "user", content: [{ type: "input_text", text: user }] }], text: { format: { type: "json_object" } } }),
        signal: AbortSignal.timeout(120_000),
      });
      if (r.ok) { const text = replyText(await r.json(), "responses"); if (looseJson(text)) { lastTextAi.by = `grok ${xai.model}`; return text; } lastTextAi.by = "site chat (grok gave no JSON)"; }
      else { const why = (await r.text().catch(() => "")).slice(0, 160); console.error("[tts-buddy] grok text:", r.status, why); lastTextAi.by = `site chat (grok ${r.status}: ${why.replace(/(xai|gsk|sk)-?\w{8,}/g, "[key]")})`; }
    } catch (e: any) { console.error("[tts-buddy] grok text:", e?.message); lastTextAi.by = `site chat (grok ${e?.name || "error"})`; }
  }
  return siteChat(system, user);
}
