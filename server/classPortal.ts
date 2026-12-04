// Arise Classroom (shared/classPortal.ts): courses, assignments with rubrics, submissions and grades, announcements
// and discussions. Kept in Supabase Storage (bucket "arise-classroom"), one JSON file per course; every change to a
// course is applied one at a time, so a class turning work in at once never loses anyone's.
//
//   Teacher (signed in, not a student)
//     GET    /api/classroom/courses                     my courses (summaries)
//     POST   /api/classroom/courses                     a new course (gets its class code)
//     GET    /api/classroom/courses/:id                 the whole course
//     POST   /api/classroom/courses/:id/op              one change (teacherOp)
//     DELETE /api/classroom/courses/:id
//     POST   /api/classroom/courses/:id/files           upload a file (raw body; X-File-Name)
//     GET    /api/classroom/courses/:id/files/:fid
//   Students (no account: the class code and their own code, sent as X-Class-Key "CLASSCODE.STUDENTCODE")
//     POST   /api/class/join                            {code, studentCode} or {code, name} (when the teacher allows)
//     GET    /api/class/me                              what they see (studentView)
//     POST   /api/class/op                              one change (studentOp)
//     POST   /api/class/files                           upload a file for their work
//     GET    /api/class/files/:fid                      their own files and the assignments' attachments
import type { Express, RequestHandler } from "express";
import { clientAddress, createAttemptLimiter, waitWords } from "./attemptLimiter";
import { PORTAL_LIMITS, cleanCode, courseSummary, newCode, newCourse, portalId, selfJoin, studentOp, studentView, teacherOp, type Course } from "../shared/classPortal";

export interface PortalStore {
  getJson<T>(path: string): Promise<T | null>;
  putJson(path: string, value: unknown): Promise<void>;
  getFile(path: string): Promise<{ data: Buffer; type: string } | null>;
  putFile(path: string, data: Buffer, type: string): Promise<void>;
  remove(paths: string[]): Promise<void>;
  list?(prefix: string): Promise<string[]>;
}

export function memoryPortalStore(): PortalStore {
  const m = new Map<string, { data: Buffer; type: string }>();
  return {
    async getJson(p) { const f = m.get(p); return f ? JSON.parse(f.data.toString("utf8")) : null; },
    async putJson(p, v) { m.set(p, { data: Buffer.from(JSON.stringify(v)), type: "application/json" }); },
    async getFile(p) { return m.get(p) ?? null; },
    async putFile(p, data, type) { m.set(p, { data, type }); },
    async remove(ps) { for (const p of ps) m.delete(p); },
    async list(prefix) { return [...m.keys()].filter((k) => k.startsWith(prefix)); },
  };
}

const BUCKET = "arise-classroom";
export function supabasePortalStore(getDb: () => any): PortalStore {
  let ready: Promise<void> | null = null;
  const from = async () => {
    ready ??= Promise.resolve(getDb().storage.createBucket?.(BUCKET, { public: false, fileSizeLimit: "20MB" }))
      .then((r: any) => { if (r?.error && !/already exists|duplicate/i.test(r.error.message || "")) console.error("[classroom] bucket:", r.error.message); })
      .catch((e: any) => console.error("[classroom] bucket check:", e?.message));
    await ready;
    return getDb().storage.from(BUCKET);
  };
  const read = async (p: string) => {
    const { data, error } = await (await from()).download(p);
    if (error || !data) { if (error && !/not found|404|object not found/i.test(String(error.message || error))) throw error; return null; }
    return { data: Buffer.from(await data.arrayBuffer()), type: data.type || "application/octet-stream" };
  };
  const write = async (p: string, data: Buffer, type: string) => {
    const { error } = await (await from()).upload(p, data, { contentType: type, upsert: true, cacheControl: "0" });
    if (error) throw error;
  };
  return {
    async getJson(p) { const f = await read(p); return f ? JSON.parse(f.data.toString("utf8")) : null; },
    async putJson(p, v) { await write(p, Buffer.from(JSON.stringify(v)), "application/json"); },
    getFile: read,
    putFile: write,
    async remove(paths) { if (paths.length) await (await from()).remove(paths); },
    async list(prefix) {
      const { data } = await (await from()).list(prefix.replace(/\/$/, ""), { limit: 1000 });
      return (data ?? []).map((f: any) => `${prefix.replace(/\/$/, "")}/${f.name}`);
    },
  };
}

export type PortalDeps = {
  store: PortalStore;
  /** The signed-in teacher's name, shown to students ("Ms. Kay"). */
  nameOf: (userId: number) => Promise<string>;
  now?: () => Date;
};

const ID = /^[a-z0-9]{4,24}$/;
const FILE_TYPES = /^(image\/(png|jpe?g|gif|webp|heic|heif)|application\/pdf|text\/plain|application\/(msword|vnd\.openxmlformats-officedocument\.[a-z.]+|vnd\.ms-[a-z.]+|vnd\.oasis\.opendocument\.[a-z.]+|zip)|audio\/[a-z0-9.+-]+|video\/(mp4|quicktime|webm))$/i;

export function registerClassPortalRoutes(app: Express, auth: RequestHandler, raw: (opts: { type: string | string[] | ((req: any) => boolean); limit: string }) => RequestHandler, deps: PortalDeps) {
  const { store } = deps;
  const iso = () => (deps.now ? deps.now() : new Date()).toISOString();
  const guesses = createAttemptLimiter({ max: 40, windowMs: 10 * 60_000 });
  const coursePath = (id: string) => `course/${id}.json`;
  const ownPath = (uid: number) => `own/${uid}.json`;
  const codePath = (code: string) => `code/${code}.json`;
  const filePath = (cid: string, fid: string) => `file/${cid}/${fid}`;

  // One change at a time per course.
  const chains = new Map<string, Promise<unknown>>();
  const serial = <T>(key: string, work: () => Promise<T>): Promise<T> => {
    const run = (chains.get(key) ?? Promise.resolve()).catch(() => {}).then(work);
    chains.set(key, run.finally(() => { if (chains.get(key) === run) chains.delete(key); }));
    return run;
  };
  const load = (id: string) => (ID.test(id) ? store.getJson<Course>(coursePath(id)) : Promise.resolve(null));
  const save = (c: Course) => store.putJson(coursePath(c.id), c);
  const mine = async (uid: number) => (await store.getJson<string[]>(ownPath(uid))) ?? [];
  const isStudent = (u: any) => String(u?.role || "") === "student";

  /** The course, if it's this teacher's. */
  async function owned(req: any, res: any): Promise<Course | null> {
    if (isStudent(req.user)) { res.status(403).json({ message: "Students use the class code to sign in to Arise Classroom." }); return null; }
    const c = await load(String(req.params.id || ""));
    if (!c || c.ownerId !== Number(req.user.id)) { res.status(404).json({ message: "That course isn't here." }); return null; }
    return c;
  }
  const oops = (res: any, where: string) => (e: any) => { console.error(`[classroom] ${where}:`, e?.message || e); if (!res.headersSent) res.status(500).json({ message: "Arise Classroom couldn't save that. Try again." }); };

  // ─── Teacher ───

  app.get("/api/classroom/courses", auth, async (req: any, res) => {
    if (isStudent(req.user)) return res.status(403).json({ message: "Students use the class code to sign in to Arise Classroom." });
    try {
      const ids = await mine(Number(req.user.id));
      const now = iso();
      const list = (await Promise.all(ids.map(load))).filter((c): c is Course => !!c && c.ownerId === Number(req.user.id));
      res.json({ courses: list.map((c) => courseSummary(c, now)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)) });
    } catch (e) { oops(res, "list")(e); }
  });

  app.post("/api/classroom/courses", auth, async (req: any, res) => {
    if (isStudent(req.user)) return res.status(403).json({ message: "Students use the class code to sign in to Arise Classroom." });
    const uid = Number(req.user.id);
    try {
      await serial(`own:${uid}`, async () => {
        const ids = await mine(uid);
        if (ids.length >= PORTAL_LIMITS.courses) return res.status(400).json({ message: `You can have up to ${PORTAL_LIMITS.courses} courses. Delete an old one first.` });
        let code = newCode();
        for (let i = 0; i < 8 && (await store.getJson(codePath(code))); i++) code = newCode();
        const c = newCourse(uid, await deps.nameOf(uid).catch(() => ""), req.body ?? {}, iso(), code);
        await save(c);
        await store.putJson(codePath(code), { courseId: c.id });
        await store.putJson(ownPath(uid), [c.id, ...ids]);
        res.json({ course: c });
      });
    } catch (e) { oops(res, "create")(e); }
  });

  app.get("/api/classroom/courses/:id", auth, async (req: any, res) => {
    try { const c = await owned(req, res); if (c) res.json({ course: c }); } catch (e) { oops(res, "get")(e); }
  });

  app.post("/api/classroom/courses/:id/op", auth, async (req: any, res) => {
    try {
      await serial(String(req.params.id), async () => {
        const c = await owned(req, res); if (!c) return;
        // The teacher's name follows their account (renamed since the course was made).
        const name = await deps.nameOf(c.ownerId).catch(() => "");
        if (name) c.teacherName = name;
        const r = teacherOp(c, req.body ?? {}, iso());
        if (!r.ok) return res.status(r.status).json({ message: r.message });
        await save(r.course);
        res.json({ course: r.course, made: r.made ?? null });
      });
    } catch (e) { oops(res, "op")(e); }
  });

  app.delete("/api/classroom/courses/:id", auth, async (req: any, res) => {
    try {
      await serial(String(req.params.id), async () => {
        const c = await owned(req, res); if (!c) return;
        const uid = Number(req.user.id);
        const files = (await store.list?.(`file/${c.id}/`)) ?? [];
        await store.remove([coursePath(c.id), codePath(c.code), ...files]);
        await serial(`own:${uid}`, async () => store.putJson(ownPath(uid), (await mine(uid)).filter((x) => x !== c.id)));
        res.json({ ok: true });
      });
    } catch (e) { oops(res, "delete")(e); }
  });

  const fileUpload = raw({ type: () => true, limit: `${Math.round(PORTAL_LIMITS.fileBytes / 1024 / 1024) + 1}mb` });
  const takeFile = (req: any): { ok: true; data: Buffer; type: string; name: string } | { ok: false; message: string } => {
    const data: Buffer = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    const type = String(req.headers["content-type"] || "").split(";")[0].trim().toLowerCase();
    const name = decodeURIComponent(String(req.headers["x-file-name"] || "file")).replace(/[\\/\u0000-\u001f]/g, "").slice(0, 120) || "file";
    if (!data.length) return { ok: false, message: "That file is empty." };
    if (data.length > PORTAL_LIMITS.fileBytes) return { ok: false, message: "That file is too big (15 MB at most)." };
    if (!FILE_TYPES.test(type)) return { ok: false, message: "Upload a photo, PDF, document, audio or video file." };
    return { ok: true, data, type, name };
  };

  app.post("/api/classroom/courses/:id/files", auth, fileUpload, async (req: any, res) => {
    try {
      const c = await owned(req, res); if (!c) return;
      const f = takeFile(req); if (!f.ok) return res.status(400).json({ message: f.message });
      const id = `t${portalId()}`.slice(0, 24);
      await store.putFile(filePath(c.id, id), f.data, f.type);
      res.json({ file: { id, name: f.name, type: f.type, size: f.data.length } });
    } catch (e) { oops(res, "upload")(e); }
  });

  app.get("/api/classroom/courses/:id/files/:fid", auth, async (req: any, res) => {
    try {
      const c = await owned(req, res); if (!c) return;
      if (!ID.test(String(req.params.fid))) return res.status(404).json({ message: "That file isn't here." });
      const f = await store.getFile(filePath(c.id, req.params.fid));
      if (!f) return res.status(404).json({ message: "That file isn't here." });
      res.set("Content-Type", f.type).set("Cache-Control", "private, max-age=300").set("X-Content-Type-Options", "nosniff").send(f.data);
    } catch (e) { oops(res, "file")(e); }
  });

  // ─── Students ───

  // The short address students type: arisetodo.com/class (and /class/CODE from a teacher's link) open the portal.
  app.get("/class", (_req, res) => res.redirect(302, "/#/class"));
  app.get("/class/:code", (req, res) => { const c = cleanCode(req.params.code); res.redirect(302, c.length === 6 ? `/#/class/${c}` : "/#/class"); });

  /** The student from X-Class-Key, or an answer saying why not. */
  async function student(req: any, res: any): Promise<{ c: Course; sid: string } | null> {
    const ip = clientAddress(req);
    const wait = guesses.retryAfter(ip);
    if (wait) { res.status(429).json({ message: `Too many tries. Wait ${waitWords(wait)} and try again.` }); return null; }
    const [cc, sc] = String(req.headers["x-class-key"] || "").split(".").map(cleanCode);
    const idx = cc?.length === 6 ? await store.getJson<{ courseId: string }>(codePath(cc)) : null;
    const c = idx ? await load(idx.courseId) : null;
    const s = c?.students.find((x) => x.code === sc);
    if (!c || !s) { guesses.fail(ip); res.status(401).json({ message: "That class code and your code don't match. Check them with your teacher." }); return null; }
    return { c, sid: s.id };
  }
  const seen = (c: Course, sid: string, now: string) => { const s = c.students.find((x) => x.id === sid); if (s) s.lastSeen = now; };

  app.post("/api/class/join", async (req: any, res) => {
    const ip = clientAddress(req);
    const wait = guesses.retryAfter(ip);
    if (wait) return res.status(429).json({ message: `Too many tries. Wait ${waitWords(wait)} and try again.` });
    try {
      const cc = cleanCode(req.body?.code);
      const idx = cc.length === 6 ? await store.getJson<{ courseId: string }>(codePath(cc)) : null;
      if (!idx) { guesses.fail(ip); return res.status(404).json({ message: "There's no class with that code. Check it with your teacher." }); }
      await serial(idx.courseId, async () => {
        const c = await load(idx.courseId);
        if (!c) { guesses.fail(ip); return res.status(404).json({ message: "There's no class with that code." }); }
        const now = iso();
        let sid = "";
        if (req.body?.studentCode) {
          const s = c.students.find((x) => x.code === cleanCode(req.body.studentCode));
          if (!s) { guesses.fail(ip); return res.status(401).json({ message: "That isn't your code. Check it with your teacher." }); }
          sid = s.id; seen(c, sid, now); await save(c);
          return res.json({ key: `${c.code}.${s.code}`, view: studentView(c, sid, now) });
        }
        const r = selfJoin(c, req.body?.name, now);
        if (!r.ok) return res.status(r.status).json({ message: r.message });
        const made = (r.made as { id: string; code: string }[])[0];
        if (!made) return res.status(409).json({ message: "Someone with that name is already in this class. Ask your teacher for your code." });
        seen(r.course, made.id, now);
        await save(r.course);
        res.json({ key: `${c.code}.${made.code}`, view: studentView(r.course, made.id, now), newCode: made.code });
      });
    } catch (e) { oops(res, "join")(e); }
  });

  app.get("/api/class/me", async (req: any, res) => {
    try {
      const who = await student(req, res); if (!who) return;
      res.json({ view: studentView(who.c, who.sid, iso()) });
    } catch (e) { oops(res, "me")(e); }
  });

  app.post("/api/class/op", async (req: any, res) => {
    try {
      const first = await student(req, res); if (!first) return;
      await serial(first.c.id, async () => {
        const c = await load(first.c.id); if (!c) return res.status(404).json({ message: "This class is gone." });
        const now = iso();
        const r = studentOp(c, first.sid, req.body ?? {}, now);
        if (!r.ok) return res.status(r.status).json({ message: r.message });
        seen(r.course, first.sid, now);
        await save(r.course);
        res.json({ view: studentView(r.course, first.sid, now), made: r.made ?? null });
      });
    } catch (e) { oops(res, "student op")(e); }
  });

  app.post("/api/class/files", fileUpload, async (req: any, res) => {
    try {
      const who = await student(req, res); if (!who) return;
      const f = takeFile(req); if (!f.ok) return res.status(400).json({ message: f.message });
      // A student's file id starts with their own id, so only they (and the teacher) can open it.
      const id = `${who.sid}${portalId()}`.slice(0, 24);
      await store.putFile(filePath(who.c.id, id), f.data, f.type);
      res.json({ file: { id, name: f.name, type: f.type, size: f.data.length } });
    } catch (e) { oops(res, "student upload")(e); }
  });

  app.get("/api/class/files/:fid", async (req: any, res) => {
    try {
      const who = await student(req, res); if (!who) return;
      const fid = String(req.params.fid);
      const attached = who.c.assignments.some((a) => a.published && a.attachments.some((x) => x.id === fid));
      if (!ID.test(fid) || (!fid.startsWith(who.sid) && !attached)) return res.status(404).json({ message: "That file isn't here." });
      const f = await store.getFile(filePath(who.c.id, fid));
      if (!f) return res.status(404).json({ message: "That file isn't here." });
      res.set("Content-Type", f.type).set("Cache-Control", "private, max-age=300").set("X-Content-Type-Options", "nosniff").send(f.data);
    } catch (e) { oops(res, "student file")(e); }
  });
}
