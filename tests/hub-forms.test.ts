// Arise Quizzes → Forms & surveys: the rules (shared/hubForms.ts) and every route (server/hubForms.ts), no account to fill in.
// Run with: npx tsx --test tests/hub-forms.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { FORM_TEMPLATES, cleanAnswers, cleanFormDraft, responsesCsv, sortResponses, type HubForm } from "../shared/hubForms";
import { registerHubFormRoutes } from "../server/hubForms";

test("a draft is cleaned: no blank questions, pick questions need two choices, sortBy must be a pick-one", () => {
  const d = cleanFormDraft({ title: "  ", questions: [{ kind: "short", label: "Name" }, { kind: "choice", label: "Only one", options: ["A"] }, { kind: "short", label: "" }, { kind: "choice", id: "need", label: "Need", options: ["High", "Low"] }], sortBy: "need" });
  assert.equal(d.title, "Untitled form");
  assert.deepEqual(d.questions.map((q) => q.label), ["Name", "Need"]);
  assert.equal(d.sortBy, "need");
  assert.equal(cleanFormDraft({ questions: [{ kind: "short", label: "X", id: "x" }], sortBy: "x" }).sortBy, "");
});

test("answers are checked: required ones, choices that exist, dates", () => {
  const f = cleanFormDraft(FORM_TEMPLATES.find((t) => t.id === "referral")!.draft);
  assert.deepEqual(cleanAnswers(f, { teacher: "Ms. Lee" }), { error: "Please answer: Student's full name" });
  const ok = cleanAnswers(f, { teacher: "Ms. Lee", student: "Ava", work: "Lab 4", need: "3: Highest need", notes: "" });
  assert.ok("answers" in ok && ok.answers.need === "3: Highest need" && !("notes" in ok.answers));
  assert.ok("error" in cleanAnswers(f, { teacher: "A", student: "B", work: "C", need: "made up" }));
});

test("every starting point is a valid form", () => {
  for (const t of FORM_TEMPLATES) assert.equal(cleanFormDraft(t.draft).questions.length, t.draft.questions.length, t.id);
});

test("answers sort by the sort question's choices (highest need first), done last; spreadsheet text has a row each", () => {
  const f = { ...cleanFormDraft(FORM_TEMPLATES[1].draft), id: "f", token: "t", createdAt: "", responses: [
    { id: "a", at: "2026-12-01", answers: { need: "1: Some need", student: "A" }, status: "new" },
    { id: "b", at: "2026-12-02", answers: { need: "3: Highest need", student: "B" }, status: "new" },
    { id: "c", at: "2026-11-30", answers: { need: "3: Highest need", student: "C" }, status: "done" },
  ] } as HubForm;
  assert.deepEqual(sortResponses(f).map((r) => r.id), ["b", "a", "c"]);
  assert.equal(responsesCsv(f).split("\n").length, 4);
});

// A stand-in for Express: it keeps each route's handlers and runs them with a plain request and answer.
function fakeApp() {
  const routes: { method: string; parts: string[]; handlers: any[] }[] = [];
  const add = (method: string) => (path: string, ...handlers: any[]) => { routes.push({ method, parts: path.split("/"), handlers }); };
  const app: any = { get: add("GET"), post: add("POST"), put: add("PUT"), patch: add("PATCH"), delete: add("DELETE") };
  const call = async (method: string, path: string, body?: any) => {
    const parts = path.split("/");
    const route = routes.find((r) => r.method === method && r.parts.length === parts.length && r.parts.every((p, i) => p.startsWith(":") || p === parts[i]));
    if (!route) return { status: 404, body: { message: "no route" } };
    const params: Record<string, string> = {};
    route.parts.forEach((p, i) => { if (p.startsWith(":")) params[p.slice(1)] = parts[i]; });
    const out: { status: number; body: any } = { status: 200, body: undefined };
    const res: any = { set() { return res; }, type() { return res; }, status(c: number) { out.status = c; return res; }, json(b: any) { out.body = b; return res; }, send(b: any) { out.body = b; return res; } };
    const req: any = { params, body, headers: {}, ip: "1.2.3.4", socket: {} };
    for (const h of route.handlers) {
      let went = false;
      await h(req, res, () => { went = true; });
      if (!went) break;
    }
    return out;
  };
  return { app, call };
}

test("routes: make a form, fill it in with no account, a wrong or old link is refused, closing stops answers", async () => {
  const store = new Map<string, string>();
  const { app, call } = fakeApp();
  let n = 0;
  registerHubFormRoutes(app, (req: any, _res: any, next: any) => { req.user = { id: 9 }; next(); }, {
    read: async (k) => store.get(k) ?? null, write: async (k, v) => { store.set(k, v); }, newToken: () => String(++n).repeat(32).slice(0, 32),
  });
  assert.equal((await call("POST", "/api/hub-forms", { title: "Empty", questions: [] })).status, 400);
  const made = (await call("POST", "/api/hub-forms", FORM_TEMPLATES.find((t) => t.id === "referral")!.draft)).body.form;
  const tok = made.token;
  const pub = (await call("GET", `/api/form/${tok}`)).body;
  assert.equal(pub.title, "Student referral");
  assert.equal(pub.responses, undefined, "the public side never sees answers");
  assert.equal((await call("GET", `/api/form/${"b".repeat(32)}`)).status, 404);
  assert.equal((await call("POST", `/api/form/${tok}`, { answers: { teacher: "Ms. Lee" } })).status, 400);
  assert.equal((await call("POST", `/api/form/${tok}`, { answers: { teacher: "Ms. Lee", student: "Ava", work: "Lab 4", need: "3: Highest need" } })).status, 200);
  const list = (await call("GET", "/api/hub-forms")).body.forms;
  assert.equal(list[0].responses.length, 1);
  const rid = list[0].responses[0].id;
  assert.equal((await call("PATCH", `/api/hub-forms/${made.id}/responses/${rid}`, { status: "done" })).body.form.responses[0].status, "done");
  assert.equal((await call("PUT", `/api/hub-forms/${made.id}`, { ...made, open: false })).status, 200);
  assert.equal((await call("POST", `/api/form/${tok}`, { answers: { teacher: "A", student: "B", work: "C", need: "2: Moderate need" } })).status, 409, "closed");
  const relinked = (await call("POST", `/api/hub-forms/${made.id}/link`)).body.form;
  assert.notEqual(relinked.token, tok);
  assert.equal((await call("GET", `/api/form/${tok}`)).status, 404, "the old link stops working");
  assert.equal((await call("GET", `/api/form/${relinked.token}`)).status, 200);
  assert.equal((await call("DELETE", `/api/hub-forms/${made.id}`)).status, 200);
  assert.equal((await call("GET", `/api/form/${relinked.token}`)).status, 404);
  assert.equal((await call("GET", "/api/hub-forms")).body.forms.length, 0);
});
