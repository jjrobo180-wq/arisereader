// Arise Quizzes → Forms & surveys (shared/hubForms.ts). The maker builds a form and shares its private link; anyone
// with the link fills it in with no account; answers come back here.
//
//   GET    /api/hub-forms                          { forms }
//   POST   /api/hub-forms                          { form }    a new form (from a draft)
//   PUT    /api/hub-forms/:id                      { form }    title, intro, questions, open, sortBy
//   DELETE /api/hub-forms/:id
//   POST   /api/hub-forms/:id/link                 { form }    a new link; the old one stops working
//   PATCH  /api/hub-forms/:id/responses/:rid       { status }
//   DELETE /api/hub-forms/:id/responses/:rid
//   GET    /f/:token                               the address people open; sends them on to the page
//   GET    /api/form/:token                        { title, intro, questions } (open forms only)
//   POST   /api/form/:token                        { answers }
//
// Kept in the settings table: forms_u<id> = HubForm[], forms_t_<token> = "<owner id>:<form id>".
import { randomBytes } from "node:crypto";
import type { Express, RequestHandler } from "express";
import { clientAddress, createAttemptLimiter } from "./attemptLimiter";
import { FORM_LIMITS, FORM_TOKEN, answerText, cleanAnswers, cleanFormDraft, cleanSettings, formClosed, type FormResponse, type HubForm } from "../shared/hubForms";

export type FormsDeps = {
  read: (key: string) => Promise<string | null | undefined>;
  write: (key: string, value: string) => Promise<void>;
  now?: () => number;
  newToken?: () => string;
  /** Arise Forms: a notification to the maker for each answer, when the form asks for one. */
  notify?: (userId: number, message: { title: string; body: string; url?: string; tag?: string }) => Promise<unknown> | unknown;
};

export function registerHubFormRoutes(app: Express, authMiddleware: RequestHandler, deps: FormsDeps) {
  const now = deps.now ?? Date.now;
  const newToken = deps.newToken ?? (() => randomBytes(16).toString("hex"));
  const badLinks = createAttemptLimiter({ max: 30, windowMs: 3600_000, now });
  const sends = createAttemptLimiter({ max: 40, windowMs: 3600_000, now });
  const perLink = createAttemptLimiter({ max: 400, windowMs: 86_400_000, now });
  const userKey = (id: number) => `forms_u${id}`;
  const tokenKey = (t: string) => `forms_t_${t}`;
  const newId = (p: string) => `${p}${now().toString(36)}${randomBytes(3).toString("hex")}`;

  const load = async (uid: number): Promise<HubForm[]> => {
    try { const v = JSON.parse((await deps.read(userKey(uid))) || "[]"); return Array.isArray(v) ? v : []; } catch { return []; }
  };
  const save = (uid: number, forms: HubForm[]) => deps.write(userKey(uid), JSON.stringify(forms));
  const fail = (res: any, what: string, e: any) => { console.error(`[forms] ${what} failed`, e?.message); res.status(500).json({ message: "That didn't save. Please try again." }); };
  const uidOf = (req: any) => Number(req.user?.id);

  app.get("/api/hub-forms", authMiddleware, async (req: any, res) => {
    res.set("Cache-Control", "no-store");
    try { res.json({ forms: await load(uidOf(req)) }); } catch (e) { fail(res, "load", e); }
  });

  app.post("/api/hub-forms", authMiddleware, async (req: any, res) => {
    try {
      const uid = uidOf(req);
      const forms = await load(uid);
      if (forms.length >= FORM_LIMITS.forms) return res.status(409).json({ message: `You can keep up to ${FORM_LIMITS.forms} forms. Delete one first.` });
      const draft = cleanFormDraft(req.body);
      if (!draft.questions.length) return res.status(400).json({ message: "Add at least one question." });
      const form: HubForm = { ...draft, id: newId("f"), token: newToken(), createdAt: new Date(now()).toISOString(), responses: [] };
      await deps.write(tokenKey(form.token), `${uid}:${form.id}`);
      await save(uid, [form, ...forms]);
      res.json({ form });
    } catch (e) { fail(res, "create", e); }
  });

  /** Runs a change on one of this person's forms and saves it; answers 404 if it's gone. */
  const change = async (req: any, res: any, fn: (f: HubForm) => HubForm | { error: string; status: number }) => {
    try {
      const uid = uidOf(req);
      const forms = await load(uid);
      const at = forms.findIndex((f) => f.id === req.params.id);
      if (at < 0) return res.status(404).json({ message: "That form is gone." });
      const out = fn(forms[at]);
      if ("error" in out) return res.status(out.status).json({ message: out.error });
      forms[at] = out;
      await save(uid, forms);
      res.json({ form: out });
    } catch (e) { fail(res, "update", e); }
  };

  app.put("/api/hub-forms/:id", authMiddleware, (req: any, res) => change(req, res, (f) => {
    const draft = cleanFormDraft(req.body);
    if (!draft.questions.length) return { error: "Add at least one question.", status: 400 };
    return { ...f, ...draft };
  }));

  app.post("/api/hub-forms/:id/link", authMiddleware, async (req: any, res) => {
    try {
      const uid = uidOf(req);
      const forms = await load(uid);
      const at = forms.findIndex((f) => f.id === req.params.id);
      if (at < 0) return res.status(404).json({ message: "That form is gone." });
      const old = forms[at].token, token = newToken();
      await deps.write(tokenKey(token), `${uid}:${forms[at].id}`);
      forms[at] = { ...forms[at], token };
      await save(uid, forms);
      if (old) await deps.write(tokenKey(old), "");
      res.json({ form: forms[at] });
    } catch (e) { fail(res, "new link", e); }
  });

  app.patch("/api/hub-forms/:id/responses/:rid", authMiddleware, (req: any, res) => change(req, res, (f) => {
    const status = req.body?.status;
    if (status !== "new" && status !== "done") return { error: "Unknown status.", status: 400 };
    if (!f.responses.some((r) => r.id === req.params.rid)) return { error: "That answer is gone.", status: 404 };
    return { ...f, responses: f.responses.map((r) => (r.id === req.params.rid ? { ...r, status } : r)) };
  }));

  app.delete("/api/hub-forms/:id/responses/:rid", authMiddleware, (req: any, res) => change(req, res, (f) => ({ ...f, responses: f.responses.filter((r) => r.id !== req.params.rid) })));

  app.delete("/api/hub-forms/:id", authMiddleware, async (req: any, res) => {
    try {
      const uid = uidOf(req);
      const forms = await load(uid);
      const gone = forms.find((f) => f.id === req.params.id);
      if (gone?.token) await deps.write(tokenKey(gone.token), "");
      await save(uid, forms.filter((f) => f.id !== req.params.id));
      res.json({ ok: true });
    } catch (e) { fail(res, "delete", e); }
  });

  // ─── The public side: no account ───
  app.get("/f/:token", (req, res) => {
    const token = String(req.params.token || "");
    const to = FORM_TOKEN.test(token) ? `/#/f/${token}` : "/";
    res.set({ "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow", "Referrer-Policy": "no-referrer" });
    res.type("html").send(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Form</title></head><body><script>location.replace(${JSON.stringify(to)});</script><noscript><a href="${to}">Open the form</a></noscript></body></html>`);
  });

  /** The form behind a link, or null (and an answer sent) when the link is wrong. */
  const byToken = async (req: any, res: any): Promise<{ uid: number; forms: HubForm[]; form: HubForm } | null> => {
    const who = clientAddress(req);
    const token = String(req.params.token || "");
    if (badLinks.retryAfter(who)) { res.status(429).json({ message: "Too many tries. Please wait a while." }); return null; }
    const ref = FORM_TOKEN.test(token) ? String((await deps.read(tokenKey(token)).catch(() => "")) || "") : "";
    const [uidText, formId] = ref.split(":");
    const uid = Number(uidText);
    const forms = uid ? await load(uid) : [];
    const form = forms.find((f) => f.id === formId && f.token === token);
    if (!form) { badLinks.fail(who); res.status(404).json({ message: "This link isn't working. Ask for a new one." }); return null; }
    return { uid, forms, form };
  };

  app.get("/api/form/:token", async (req, res) => {
    res.set("Cache-Control", "no-store");
    const hit = await byToken(req, res);
    if (!hit) return;
    const { title, intro, questions } = hit.form;
    const closed = formClosed(hit.form, new Date(now()).toISOString().slice(0, 10));
    res.json({ title, intro, questions, open: !closed, closed, ...(hit.form.settings ? { settings: cleanSettings(hit.form.settings) } : {}) });
  });

  app.post("/api/form/:token", async (req, res) => {
    const hit = await byToken(req, res);
    if (!hit) return;
    const who = clientAddress(req);
    if (sends.retryAfter(who) || perLink.retryAfter(String(req.params.token))) return res.status(429).json({ message: "Too many answers sent. Please try again later." });
    const closed = formClosed(hit.form, new Date(now()).toISOString().slice(0, 10));
    if (closed) return res.status(409).json({ message: closed });
    if (hit.form.responses.length >= FORM_LIMITS.responses) return res.status(409).json({ message: "This form is full. Please let the person who sent it know." });
    const clean = cleanAnswers(hit.form, req.body?.answers);
    if ("error" in clean) return res.status(400).json({ message: clean.error });
    try {
      sends.fail(who); perLink.fail(String(req.params.token));
      const response: FormResponse = { id: newId("r"), at: new Date(now()).toISOString(), answers: clean.answers, status: "new" };
      // Read again just before writing, so two people sending at once don't lose each other's answers.
      const forms = await load(hit.uid);
      const at = forms.findIndex((f) => f.id === hit.form.id);
      if (at < 0) return res.status(404).json({ message: "This link isn't working. Ask for a new one." });
      forms[at] = { ...forms[at], responses: [...forms[at].responses, response] };
      await save(hit.uid, forms);
      res.json({ ok: true });
      if (forms[at].settings?.notify && deps.notify) {
        const f = forms[at]; const first = f.questions.find((q) => response.answers[q.id] && q.kind !== "statement");
        void Promise.resolve(deps.notify(hit.uid, { title: `New answer: ${f.title}`, body: first ? `${first.label}: ${answerText(response.answers[first.id]).slice(0, 120)}` : `${f.responses.length} answers so far`, url: "#/pro?app=forms", tag: `form-${f.id}` })).catch(() => null);
      }
    } catch (e) { fail(res, "send", e); }
  });
}
