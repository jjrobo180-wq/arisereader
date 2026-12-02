// Arise WorkHub: Academic Recovery Advisory referrals (shared/recoveryReferrals.ts). One private form link per
// teacher; other teachers open it with no account and send in students; the owner reads and tracks them in WorkHub.
//
//   GET    /api/teacher-hub/recovery            { token, referrals }   (makes the link the first time)
//   POST   /api/teacher-hub/recovery/reset      a new link; the old one stops working
//   PATCH  /api/teacher-hub/recovery/:id        { status }
//   DELETE /api/teacher-hub/recovery/:id
//   GET    /recovery/:token                     the address people open; sends them on to the form page
//   GET    /api/recovery-form/:token            { ok } (is the link still good?)
//   POST   /api/recovery-form/:token            one referral
//
// Kept in the settings table: recovery_u<id> = { token, referrals }, recovery_t_<token> = the owner's id.
import { randomBytes } from "node:crypto";
import type { Express, RequestHandler } from "express";
import { clientAddress, createAttemptLimiter } from "./attemptLimiter";
import {
  FORM_TOKEN, REFERRAL_LIMITS, REFERRAL_STATUSES, cleanReferrals, cleanSubmission, type Referral,
} from "../shared/recoveryReferrals";

export type RecoveryDeps = {
  gate: (req: any, res: any) => Promise<boolean>;
  read: (key: string) => Promise<string | null | undefined>;
  write: (key: string, value: string) => Promise<void>;
  now?: () => number;
  newToken?: () => string;
};

type Saved = { token: string; referrals: Referral[] };

export function registerRecoveryRoutes(app: Express, authMiddleware: RequestHandler, deps: RecoveryDeps) {
  const now = deps.now ?? Date.now;
  const newToken = deps.newToken ?? (() => randomBytes(16).toString("hex"));
  const badLinks = createAttemptLimiter({ max: 30, windowMs: 3600_000, now });
  const sends = createAttemptLimiter({ max: 40, windowMs: 3600_000, now });
  const perLink = createAttemptLimiter({ max: 300, windowMs: 86_400_000, now });
  const userKey = (id: number) => `recovery_u${id}`;
  const tokenKey = (token: string) => `recovery_t_${token}`;

  const load = async (id: number): Promise<Saved> => {
    try {
      const v = JSON.parse((await deps.read(userKey(id))) || "{}");
      return { token: FORM_TOKEN.test(String(v?.token)) ? String(v.token) : "", referrals: cleanReferrals(v?.referrals) };
    } catch { return { token: "", referrals: [] }; }
  };
  const save = (id: number, s: Saved) => deps.write(userKey(id), JSON.stringify(s));
  const ensureToken = async (id: number, s: Saved) => {
    if (s.token) return s;
    const token = newToken();
    await deps.write(tokenKey(token), String(id));
    const next = { ...s, token };
    await save(id, next);
    return next;
  };

  app.get("/api/teacher-hub/recovery", authMiddleware, async (req: any, res) => {
    if (!(await deps.gate(req, res))) return;
    res.set("Cache-Control", "no-store");
    try {
      const s = await ensureToken(Number(req.user.id), await load(Number(req.user.id)));
      res.json({ token: s.token, referrals: s.referrals });
    } catch (error: any) { console.error("[recovery] load failed", error?.message); res.status(500).json({ message: "Could not load referrals right now." }); }
  });

  app.post("/api/teacher-hub/recovery/reset", authMiddleware, async (req: any, res) => {
    if (!(await deps.gate(req, res))) return;
    try {
      const id = Number(req.user.id);
      const s = await load(id);
      if (s.token) await deps.write(tokenKey(s.token), "");
      const next = await ensureToken(id, { ...s, token: "" });
      res.json({ token: next.token });
    } catch (error: any) { console.error("[recovery] reset failed", error?.message); res.status(500).json({ message: "Could not make a new link right now." }); }
  });

  app.patch("/api/teacher-hub/recovery/:id", authMiddleware, async (req: any, res) => {
    if (!(await deps.gate(req, res))) return;
    try {
      const status = req.body?.status;
      if (!REFERRAL_STATUSES.includes(status)) return res.status(400).json({ message: "Unknown status." });
      const id = Number(req.user.id);
      const s = await load(id);
      if (!s.referrals.some((r) => r.id === req.params.id)) return res.status(404).json({ message: "That referral is gone." });
      await save(id, { ...s, referrals: s.referrals.map((r) => (r.id === req.params.id ? { ...r, status } : r)) });
      res.json({ ok: true });
    } catch (error: any) { console.error("[recovery] update failed", error?.message); res.status(500).json({ message: "Could not save that right now." }); }
  });

  app.delete("/api/teacher-hub/recovery/:id", authMiddleware, async (req: any, res) => {
    if (!(await deps.gate(req, res))) return;
    try {
      const id = Number(req.user.id);
      const s = await load(id);
      await save(id, { ...s, referrals: s.referrals.filter((r) => r.id !== req.params.id) });
      res.json({ ok: true });
    } catch (error: any) { console.error("[recovery] delete failed", error?.message); res.status(500).json({ message: "Could not delete that right now." }); }
  });

  /** The address people open. A bare page (no logo) that sends them on to the form. */
  app.get("/recovery/:token", (req, res) => {
    const token = String(req.params.token || "");
    const to = FORM_TOKEN.test(token) ? `/#/recovery/${token}` : "/";
    res.set({ "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow", "Referrer-Policy": "no-referrer" });
    res.type("html").send(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Academic Recovery Advisory referral</title></head><body><script>location.replace(${JSON.stringify(to)});</script><noscript><a href="${to}">Open the referral form</a></noscript></body></html>`);
  });

  /** The owner for a link, or null (and an answer sent) when it is wrong. */
  const owner = async (req: any, res: any): Promise<number | null> => {
    const who = clientAddress(req);
    const token = String(req.params.token || "");
    if (badLinks.retryAfter(who)) { res.status(429).json({ message: "Too many tries. Please wait a while." }); return null; }
    const id = FORM_TOKEN.test(token) ? Number(await deps.read(tokenKey(token)).catch(() => "")) : 0;
    if (!id) { badLinks.fail(who); res.status(404).json({ message: "This link isn't working. Ask for a new one." }); return null; }
    return id;
  };

  app.get("/api/recovery-form/:token", async (req, res) => {
    res.set("Cache-Control", "no-store");
    if (await owner(req, res)) res.json({ ok: true });
  });

  app.post("/api/recovery-form/:token", async (req, res) => {
    const id = await owner(req, res);
    if (!id) return;
    const who = clientAddress(req);
    if (sends.retryAfter(who) || perLink.retryAfter(String(req.params.token))) return res.status(429).json({ message: "Too many referrals sent. Please try again later." });
    const clean = cleanSubmission(req.body);
    if ("error" in clean) return res.status(400).json({ message: clean.error });
    try {
      const s = await load(id);
      if (s.referrals.length >= REFERRAL_LIMITS.max) return res.status(409).json({ message: "The list is full. Please let Mr. J know." });
      sends.fail(who);
      perLink.fail(String(req.params.token));
      const at = new Date(now()).toISOString();
      const referral: Referral = { ...clean, id: `r${now().toString(36)}${randomBytes(3).toString("hex")}`, createdAt: at, status: "new" };
      await save(id, { ...s, referrals: [...s.referrals, referral] });
      res.json({ ok: true });
    } catch (error: any) {
      console.error("[recovery] send failed", error?.message);
      res.status(500).json({ message: "Could not save your referral. Please try again." });
    }
  });
}
