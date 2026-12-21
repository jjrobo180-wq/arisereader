// Arise Document Sign (Dec 3, 2026): the shared rules, the PDF writer, and the server's routes end to end with a memory store.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { OWNER, checkValues, cleanFields, cleanOwnerValues, cleanRecipients, folderOf, readyToSend, statusLine, suggestFields, whoseTurn, type SignRecipient } from "../shared/ariseSign";
import { imagesToPdf } from "../shared/pdfWriter";
import { memorySignStore, registerAriseSignRoutes } from "../server/ariseSign";

const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200, 1), Buffer.from([0xff, 0xd9])]);
const person = (id: string, order: number, extra: Partial<SignRecipient> = {}): SignRecipient => ({ id, name: id, email: `${id}@x.com`, role: "signer", order, status: "sent", ...extra });

test("recipients and fields are cleaned: only real people, fields only for signers on real pages", () => {
  const people = cleanRecipients([{ id: "a", name: "Ann", email: "ANN@X.COM" }, { name: "", email: "" }, { id: "c", name: "Cy", email: "c@x.com", role: "cc" }, { id: "b", name: "Bo", role: "wizard" }]);
  assert.deepEqual(people.map((p) => [p.id, p.email, p.role]), [["a", "ann@x.com", "signer"], ["c", "c@x.com", "cc"], ["b", "", "signer"]]);
  const fields = cleanFields([
    { id: "f1", recipient: "a", type: "signature", page: 0, x: 0.95, y: 0.5 },
    { id: "f2", recipient: "c", type: "signature", page: 0, x: 0.1, y: 0.1 },
    { id: "f3", recipient: "a", type: "date", page: 3, x: 0.1, y: 0.1 },
    { id: "f4", recipient: "a", type: "rocket", page: 0, x: 0.1, y: 0.1 },
    { id: "f5", recipient: "b", type: "checkbox", page: 1, x: 0.2, y: 0.2 },
  ], people, 2);
  assert.deepEqual(fields.map((f) => f.id), ["f1", "f5"]);
  assert.ok(fields[0].x + fields[0].w <= 1, "kept on the page");
  assert.equal(fields[1].required, false, "checkboxes are optional unless asked");
});

test("whose turn: everyone at once, or one after another; nobody after a decline", () => {
  const e = { status: "sent" as const, sequential: false, recipients: [person("a", 1), person("b", 2), person("c", 3, { role: "cc" })] };
  assert.deepEqual(whoseTurn(e).map((r) => r.id), ["a", "b"]);
  assert.deepEqual(whoseTurn({ ...e, sequential: true }).map((r) => r.id), ["a"]);
  assert.deepEqual(whoseTurn({ ...e, sequential: true, recipients: [person("a", 1, { status: "signed" }), person("b", 2)] }).map((r) => r.id), ["b"]);
  assert.deepEqual(whoseTurn({ ...e, recipients: [person("a", 1, { status: "declined" }), person("b", 2)] }), []);
  assert.match(statusLine(e), /Waiting for a, b · 0 of 2 signed/);
  assert.equal(folderOf({ status: "voided" }), "closed");
});

test("ready to send says what's missing in plain words", () => {
  const problems = readyToSend({ title: "Permission slip", pages: [{ w: 10, h: 10 }], recipients: [person("a", 1, { email: "nope" })], fields: [] });
  assert.ok(problems.some((p) => /needs an email/.test(p)));
  assert.ok(problems.some((p) => /Put a signature/.test(p)));
  assert.deepEqual(readyToSend({ title: "x", pages: [{ w: 10, h: 10 }], recipients: [person("a", 1)], fields: [{ id: "f", recipient: "a", type: "initials", page: 0, x: 0, y: 0, w: 0.1, h: 0.1, required: true }] }), []);
});

test("a signer's values: their own fields only, date and email filled by Arise, signatures must be pictures", () => {
  const fields = [
    { id: "s", recipient: "a", type: "signature" as const, page: 0, x: 0, y: 0, w: 0.2, h: 0.05, required: true },
    { id: "d", recipient: "a", type: "date" as const, page: 0, x: 0, y: 0, w: 0.2, h: 0.05, required: true },
    { id: "t", recipient: "a", type: "text" as const, page: 0, x: 0, y: 0, w: 0.2, h: 0.05, required: true, label: "Student" },
    { id: "o", recipient: "b", type: "text" as const, page: 0, x: 0, y: 0, w: 0.2, h: 0.05, required: true },
  ];
  const bad = checkValues(fields, "a", { s: "javascript:alert(1)", t: "", o: "sneaky" }, { name: "Ann", email: "a@x.com", today: "Dec 3, 2026" });
  assert.deepEqual(bad.missing.sort(), ["Signature", "Student"]);
  assert.equal(bad.values.o, undefined);
  const good = checkValues(fields, "a", { s: PNG, t: "Sam", d: "Jan 1, 1999" }, { name: "Ann", email: "a@x.com", today: "Dec 3, 2026" });
  assert.deepEqual(good.missing, []);
  assert.equal(good.values.d, "Dec 3, 2026", "the date is the day it's signed, not what was typed");
});

test("Find the signature lines puts fields next to labels with a line", () => {
  const found = suggestFields([
    { page: 0, text: "Parent signature:", x: 0.1, y: 0.8, w: 0.15, h: 0.015 },
    { page: 0, text: "Date ______", x: 0.6, y: 0.8, w: 0.12, h: 0.015 },
    { page: 0, text: "The signature of a great idea", x: 0.1, y: 0.2, w: 0.5, h: 0.015 },
  ], "a");
  assert.deepEqual(found.map((f) => f.type), ["signature", "date"]);
  assert.ok(found[0].x > 0.25, "after the label");
});

test("the PDF writer makes a real PDF with one page per picture", () => {
  const bytes = imagesToPdf([{ jpeg: new Uint8Array(JPEG), width: 850, height: 1100 }, { jpeg: new Uint8Array(JPEG), width: 1100, height: 850 }], { title: "Slip (signed)", author: "Ms. K" });
  const text = Buffer.from(bytes).toString("latin1");
  assert.ok(text.startsWith("%PDF-"));
  assert.ok(text.trimEnd().endsWith("%%EOF"));
  assert.equal((text.match(/\/Type \/Page\b/g) || []).length, 2);
  assert.match(text, /\/DCTDecode/);
  const xref = Number(/startxref\s+(\d+)/.exec(text)![1]);
  assert.equal(text.slice(xref, xref + 4), "xref", "startxref points at the table");
});

// ─── The server, end to end ───

/** A tiny stand-in for Express (routes, :params, middleware, json/redirect), so this runs without installing anything. */
function miniApp() {
  const routes: { method: string; re: RegExp; keys: string[]; handlers: any[] }[] = [];
  const add = (method: string) => (path: string, ...handlers: any[]) => {
    const keys: string[] = [];
    const re = new RegExp(`^${path.replace(/:([a-zA-Z]+)/g, (_, k) => { keys.push(k); return "([^/]+)"; })}$`);
    routes.push({ method, re, keys, handlers });
  };
  const app: any = { get: add("GET"), post: add("POST"), put: add("PUT"), delete: add("DELETE") };
  app.handle = async (method: string, path: string, headers: Record<string, string>, body: unknown) => {
    const route = routes.find((r) => r.method === method && r.re.test(path));
    if (!route) return { status: 404, body: null, headers: {} as Record<string, string> };
    const m = route.re.exec(path)!;
    const req: any = { method, headers, body, params: Object.fromEntries(route.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])])), ip: "203.0.113.9", socket: { remoteAddress: "203.0.113.9" } };
    const out = { status: 200, body: null as any, headers: {} as Record<string, string>, done: false };
    let finish!: () => void; const ended = new Promise<void>((ok) => { finish = ok; });
    const res: any = {
      status(n: number) { out.status = n; return res; },
      set(k: string, v: string) { out.headers[k.toLowerCase()] = v; return res; },
      json(v: unknown) { out.body = JSON.parse(JSON.stringify(v)); out.done = true; finish(); return res; },
      send(v: unknown) { out.body = v; out.done = true; finish(); return res; },
      end() { out.done = true; finish(); return res; },
      redirect(code: number, to: string) { out.status = code; out.headers.location = to; out.done = true; finish(); return res; },
    };
    const run = async (i: number): Promise<void> => { if (i < route.handlers.length && !out.done) await route.handlers[i](req, res, () => run(i + 1)); };
    await run(0);
    await Promise.race([ended, new Promise((ok) => setTimeout(ok, 50))]);
    return out;
  };
  return app;
}

async function server(now = () => new Date("2026-12-03T17:00:00Z")) {
  const app = miniApp();
  const auth = (req: any, res: any, next: () => void) => { const id = Number(req.headers["x-user"]); if (!id) return res.status(401).json({ message: "Sign in" }); req.user = { id, role: req.headers["x-role"] || "teacher" }; next(); };
  const mails: { to: string; subject: string; html: string }[] = [];
  registerAriseSignRoutes(app, auth as any, () => ((_req: any, _res: any, next: () => void) => next()) as any, {
    store: memorySignStore(), siteUrl: "https://arisetodo.com", now,
    me: async (id) => ({ name: id === 1 ? "Ms. Kay" : "Pat", email: id === 1 ? "kay@school.org" : "pat@x.com" }),
    sendEmail: async (to, subject, html) => { mails.push({ to: String(to), subject, html }); return { sent: true }; },
  });
  const call = async (method: string, path: string, body?: unknown, user: number | null = 1, _type = "application/json", role = "teacher") => {
    const r = await app.handle(method, path, { ...(user ? { "x-user": String(user), "x-role": role } : {}), "user-agent": "test" }, body === undefined ? {} : Buffer.isBuffer(body) ? body : JSON.parse(JSON.stringify(body)));
    return { status: r.status, body: r.body as any, res: { headers: { get: (k: string) => r.headers[k] ?? null } } };
  };
  return { call, mails, close: () => {} };
}
const tokenIn = (url: string) => url.split("/sign/")[1];

test("send, sign in order, complete: links are private, emails go out, the owner sees it all", async () => {
  const s = await server();
  try {
    const made = await s.call("POST", "/api/sign/envelopes", { title: "Field trip", docName: "trip.pdf", docType: "pdf", pages: [{ w: 850, h: 1100 }] });
    assert.equal(made.status, 200);
    const id = made.body.envelope.id;
    assert.equal((await s.call("POST", `/api/sign/envelopes/${id}/doc`, Buffer.from("not a pdf"), 1, "application/pdf")).status, 400);
    assert.equal((await s.call("POST", `/api/sign/envelopes/${id}/doc`, Buffer.from("%PDF-1.4 hello"), 1, "application/pdf")).body.docHash.length, 64);
    // Not sendable yet: no page picture, nobody.
    assert.equal((await s.call("POST", `/api/sign/envelopes/${id}/send`, {})).status, 400);
    assert.equal((await s.call("POST", `/api/sign/envelopes/${id}/page/0`, JPEG, 1, "image/jpeg")).status, 200);
    const saved = await s.call("PUT", `/api/sign/envelopes/${id}`, {
      sequential: true, message: "Please sign",
      recipients: [{ id: "p", name: "Pat", email: "pat@x.com", role: "signer", order: 1 }, { id: "k", name: "Kay", email: "kay@school.org", role: "signer", order: 2 }, { id: "c", name: "Office", email: "office@school.org", role: "cc", order: 3 }],
      fields: [{ id: "fp", recipient: "p", type: "signature", page: 0, x: 0.1, y: 0.8 }, { id: "fd", recipient: "p", type: "date", page: 0, x: 0.5, y: 0.8 }, { id: "fk", recipient: "k", type: "initials", page: 0, x: 0.1, y: 0.9 }],
    });
    assert.equal(saved.body.envelope.fields.length, 3);
    // Someone else can't see or change it.
    assert.equal((await s.call("GET", `/api/sign/envelopes/${id}`, undefined, 2)).status, 404);
    const sent = await s.call("POST", `/api/sign/envelopes/${id}/send`, {});
    assert.equal(sent.status, 200, JSON.stringify(sent.body));
    const links = sent.body.envelope.links;
    assert.equal(sent.body.envelope.tokens, undefined, "raw tokens never leave the server");
    // Pat (first) and the copy are emailed; Kay waits her turn.
    assert.deepEqual(s.mails.map((m) => m.to).sort(), ["office@school.org", "pat@x.com"]);
    assert.ok(s.mails.find((m) => m.to === "pat@x.com")!.html.includes(links.p));

    // The short link goes to the app's page.
    const redirect = await s.call("GET", `/sign/${tokenIn(links.p)}`, undefined, null);
    assert.equal(redirect.res.headers.get("location"), `/#/sign/${tokenIn(links.p)}`);
    assert.equal((await s.call("GET", "/api/sign/r/not-a-real-link-at-all-123456", undefined, null)).status, 404);

    // Kay can't sign before Pat.
    const early = await s.call("POST", `/api/sign/r/${tokenIn(links.k)}/sign`, { consent: true, name: "Kay", values: { fk: PNG } }, null);
    assert.equal(early.status, 409);
    // Pat opens it: sees the fields, never anyone's link.
    const view = await s.call("GET", `/api/sign/r/${tokenIn(links.p)}`, undefined, null);
    assert.equal(view.body.envelope.me.id, "p");
    assert.equal(view.body.envelope.yourTurn, true);
    assert.ok(!JSON.stringify(view.body).includes(tokenIn(links.k)), "no one else's link");
    assert.equal((await s.call("GET", `/api/sign/r/${tokenIn(links.p)}/page/0`, undefined, null)).status, 200);
    // Without agreeing, or without the signature: no.
    assert.equal((await s.call("POST", `/api/sign/r/${tokenIn(links.p)}/sign`, { values: { fp: PNG } }, null)).status, 400);
    const missing = await s.call("POST", `/api/sign/r/${tokenIn(links.p)}/sign`, { consent: true, name: "Pat", values: {} }, null);
    assert.deepEqual(missing.body.missing, ["Signature"]);
    const patSigned = await s.call("POST", `/api/sign/r/${tokenIn(links.p)}/sign`, { consent: true, name: "Pat Lee", values: { fp: PNG } }, null);
    assert.equal(patSigned.status, 200);
    assert.equal((await s.call("POST", `/api/sign/r/${tokenIn(links.p)}/sign`, { consent: true, name: "Pat", values: { fp: PNG } }, null)).status, 409, "only once");
    // Now Kay is emailed.
    assert.ok(s.mails.some((m) => m.to === "kay@school.org" && /sent you a document/.test(m.subject)));
    // Kay's inbox (her account email) shows it as hers to sign.
    const kayList = await s.call("GET", "/api/sign/envelopes", undefined, 1);
    assert.equal(kayList.body.inbox.find((i: any) => i.id === id)?.yourTurn, true);
    const done = await s.call("POST", `/api/sign/r/${tokenIn(links.k)}/sign`, { consent: true, name: "Kay", values: { fk: PNG } }, null);
    assert.equal(done.body.envelope.status, "completed");
    assert.ok(done.body.envelope.audit.some((a: any) => a.what === "completed"));
    assert.ok(s.mails.some((m) => /^Completed:/.test(m.subject) && m.to === "office@school.org"));
    const owner = await s.call("GET", `/api/sign/envelopes/${id}`);
    assert.equal(owner.body.envelope.status, "completed");
    assert.equal(owner.body.envelope.recipients.find((r: any) => r.id === "p").name, "Pat Lee");
    assert.equal(owner.body.envelope.recipients.find((r: any) => r.id === "p").values.fd, "Dec 3, 2026");
    // A finished one can be sent again as a new draft, or kept as a template, and deleted.
    const again = await s.call("POST", `/api/sign/envelopes/${id}/copy`, { as: "template" });
    assert.equal(again.body.envelope.status, "template");
    assert.equal(again.body.envelope.recipients[0].email, "", "a template keeps roles, not people");
    assert.equal((await s.call("DELETE", `/api/sign/envelopes/${id}`)).status, 200);
    assert.equal((await s.call("GET", `/api/sign/r/${tokenIn(links.p)}`, undefined, null)).status, 404, "its links stop working");
  } finally { s.close(); }
});

test("decline and void close it; students can't send", async () => {
  const s = await server();
  try {
    assert.equal((await s.call("POST", "/api/sign/envelopes", { title: "x", pages: [{ w: 100, h: 100 }] }, 7, "application/json", "student")).status, 403);
    const make = async () => {
      const { body } = await s.call("POST", "/api/sign/envelopes", { title: "Form", pages: [{ w: 850, h: 1100 }] });
      const id = body.envelope.id;
      await s.call("POST", `/api/sign/envelopes/${id}/page/0`, JPEG, 1, "image/jpeg");
      await s.call("PUT", `/api/sign/envelopes/${id}`, { recipients: [{ id: "p", name: "Pat", email: "pat@x.com" }, { id: "q", name: "Quinn", email: "q@x.com" }], fields: [{ id: "a", recipient: "p", type: "signature", page: 0, x: 0.1, y: 0.1 }, { id: "b", recipient: "q", type: "signature", page: 0, x: 0.1, y: 0.5 }] });
      return (await s.call("POST", `/api/sign/envelopes/${id}/send`, {})).body.envelope;
    };
    const one = await make();
    const declined = await s.call("POST", `/api/sign/r/${tokenIn(one.links.p)}/decline`, { reason: "Wrong date" }, null);
    assert.equal(declined.body.envelope.status, "declined");
    assert.ok(s.mails.some((m) => m.to === "kay@school.org" && /Declined/.test(m.subject)));
    assert.equal((await s.call("POST", `/api/sign/r/${tokenIn(one.links.q)}/sign`, { consent: true, name: "Q", values: { b: PNG } }, null)).status, 409);

    const two = await make();
    assert.equal((await s.call("DELETE", `/api/sign/envelopes/${two.id}`)).status, 409, "void it first");
    const voided = await s.call("POST", `/api/sign/envelopes/${two.id}/void`, { reason: "Sent by mistake" });
    assert.equal(voided.body.envelope.status, "voided");
    assert.ok(s.mails.some((m) => /^Voided:/.test(m.subject)));
    assert.equal((await s.call("POST", `/api/sign/r/${tokenIn(two.links.p)}/sign`, { consent: true, name: "P", values: { a: PNG } }, null)).status, 409);
  } finally { s.close(); }
});

test("Arise Document Sign and Para Team are Premium plugins that open inside every hub", async () => {
  const { officeAppPlugin, pluginTier, pluginsFor } = await import("../shared/pluginStore");
  for (const hub of ["work", "life"] as const) {
    for (const id of [`${hub}-sign`, `${hub}-para-team`]) {
      const p = officeAppPlugin(hub, id);
      assert.ok(p, `${id} is in the ${hub} store`);
      assert.equal(p!.category, "Premium", id);
      assert.equal(pluginTier(p!), "premium", id);
      assert.match(p!.target.kind === "officeApp" ? p!.target.href : "", /^#\/pro\?app=(sign|para)$/, `${id} opens inside the hub, not as its own page`);
    }
    assert.ok(pluginsFor(hub, { teacher: hub === "work" }).some((p) => p.id === `${hub}-sign`), `${hub} lists Arise Document Sign`);
  }
});

test("the sender fills in their own fields before sending: kept safe, required ones checked, shown to signers", async () => {
  const fields = cleanFields([
    { id: "ms", recipient: OWNER, type: "signature", page: 0, x: 0.1, y: 0.1 },
    { id: "md", recipient: OWNER, type: "date", page: 0, x: 0.5, y: 0.1 },
    { id: "ps", recipient: "p", type: "signature", page: 0, x: 0.1, y: 0.8 },
  ], [person("p", 1)], 1);
  assert.equal(fields.length, 3, "Me fields stay");
  assert.deepEqual(cleanOwnerValues(fields, { ms: "not a picture", md: "Dec 1, 2026", ps: PNG }), { md: "Dec 1, 2026" }, "only my fields, signatures only as pictures");
  const base = { title: "Form", pages: [{ w: 10, h: 10 }], recipients: [person("p", 1)], fields };
  assert.ok(readyToSend({ ...base, ownerValues: { md: "Dec 1, 2026" } }).some((p) => /Fill in your own signature/.test(p)));
  assert.deepEqual(readyToSend({ ...base, ownerValues: { md: "Dec 1, 2026", ms: PNG } }), []);
  // Only me: no one else signs, so it needs no signer.
  assert.deepEqual(readyToSend({ title: "x", pages: [{ w: 10, h: 10 }], recipients: [], fields: fields.slice(0, 2), ownerValues: { ms: PNG, md: "x" } }), []);

  const s = await server();
  const { body } = await s.call("POST", "/api/sign/envelopes", { title: "Form", pages: [{ w: 850, h: 1100 }] });
  const id = body.envelope.id;
  await s.call("POST", `/api/sign/envelopes/${id}/page/0`, JPEG, 1, "image/jpeg");
  const saved = await s.call("PUT", `/api/sign/envelopes/${id}`, { recipients: [{ id: "p", name: "Pat", email: "pat@x.com" }], fields, ownerValues: { ms: PNG, md: "Dec 2, 2026", ps: PNG } });
  assert.deepEqual(Object.keys(saved.body.envelope.ownerValues).sort(), ["md", "ms"]);
  const sent = await s.call("POST", `/api/sign/envelopes/${id}/send`, {});
  assert.equal(sent.body.envelope.status, "sent");
  assert.ok(sent.body.envelope.audit.some((a: any) => /Filled in by the sender/.test(a.detail || "")));
  const view = await s.call("GET", `/api/sign/r/${tokenIn(sent.body.envelope.links.p)}`, undefined, null);
  assert.equal(view.body.envelope.ownerValues.md, "Dec 2, 2026", "the signer sees what I filled in");

  // Everything mine, a copy to someone: done the moment it's sent, and the copy gets the signed one.
  const two = (await s.call("POST", "/api/sign/envelopes", { title: "Note", pages: [{ w: 850, h: 1100 }] })).body.envelope.id;
  await s.call("POST", `/api/sign/envelopes/${two}/page/0`, JPEG, 1, "image/jpeg");
  await s.call("PUT", `/api/sign/envelopes/${two}`, { recipients: [{ id: "c", name: "Office", email: "office@school.org", role: "cc" }], fields: fields.slice(0, 2), ownerValues: { ms: PNG, md: "Dec 2, 2026" } });
  const done = await s.call("POST", `/api/sign/envelopes/${two}/send`, {});
  assert.equal(done.body.envelope.status, "completed");
  assert.ok(s.mails.some((m) => m.to === "office@school.org" && /^Completed:/.test(m.subject)));
  assert.ok(!s.mails.some((m) => m.to === "office@school.org" && /sent you a document/.test(m.subject)), "no 'please look' email for something already done");
});

test("boxes can be stretched from their corner in the editor, and Me's boxes are filled in right there", () => {
  const pages = readFileSync(new URL("../client/src/components/sign/SignPages.tsx", import.meta.url), "utf8");
  assert.match(pages, /data-testid="sign-resize"/);
  assert.match(pages, /props\.onResize!\(f\.id,/);
  const app = readFileSync(new URL("../client/src/components/sign/SignApp.tsx", import.meta.url), "utf8");
  assert.match(app, /onResize=\{\(id, w, h\) => setFields/);
  assert.match(app, /Me \(fill in now\)/);
  assert.match(app, /ownerValues: mine/);
});

test("signing doesn't fail on a moment out of reach, and big signatures fit", () => {
  const api = readFileSync(new URL("../client/src/lib/signApi.ts", import.meta.url), "utf8");
  assert.match(api, /const BRIEF = new Set\(\[0, 502, 503, 504/);
  assert.match(api, /for \(let attempt = 0; attempt < 4; attempt\+\+\)/);
  assert.match(api, /if \(body\?\.message \|\| !BRIEF\.has\(res\.status\)\) break;/, "the server's own answers aren't repeated");
  const page = readFileSync(new URL("../client/src/pages/SignPage.tsx", import.meta.url), "utf8");
  assert.match(page, /now\.me\.status === "signed" \|\| now\.status === "completed"/, "a signing that went through isn't shown as failed");
  const index = readFileSync(new URL("../server/index.ts", import.meta.url), "utf8");
  assert.ok(index.indexOf('app.use(/^\\/api\\/sign\\//, express.json({ limit: "3mb" }));') > 0);
  assert.ok(index.indexOf("/api\\/sign\\//, express.json") < index.indexOf("express.json({\n    verify"), "before the 100 KB parser");
});

test("Todo Super App's emails say Todo Super App, not Arise Reader: Arise Document Sign, meeting polls, shared apps, notes, coaching", async () => {
  const { emailDocument } = await import("../server/emailFormat");
  const page = emailDocument("Sign this", "<p>Hi</p>", "https://www.arisereader.com", "Todo Super App");
  assert.match(page, /Todo Super App: life, work and family in one app\./);
  assert.match(page, /arisetodo\.com/);
  assert.ok(!/Arise Reader/.test(page));
  const routes = readFileSync(new URL("../server/routes.ts", import.meta.url), "utf8");
  assert.match(routes, /supabaseSignStore\(getAdminSupabase\), sendEmail: \(to, subject, html, options\) => sendEmail\(to, subject, html, \{ \.\.\.options, brand: "Todo Super App" \}\)/);
  assert.match(routes, /gate: hubGate, sendEmail: \(to, subject, html, options\) => sendEmail\(to, subject, html, \{ \.\.\.options, brand: "Todo Super App" \}\)/);
  assert.match(routes, /Or open it on the web<\/a><\/p>`, \{ brand: "Todo Super App" \}\);/);
  assert.match(routes, /email: async \(to, subject, html\) => \(await sendEmail\(to, subject, html, \{ brand: "Todo Super App" \}\)\)\.sent/);
  assert.match(readFileSync(new URL("../server/meetingPoll.ts", import.meta.url), "utf8"), /fromName: senderFor\(req, poll\), brand: "Todo Super App" \}/);
  assert.match(readFileSync(new URL("../server/teacherMailbox.ts", import.meta.url), "utf8"), /emailDocument\(message\.subject, message\.html, deps\.appUrl, message\.brand \|\| ""\)/);
  assert.ok(!readFileSync(new URL("../server/ariseSign.ts", import.meta.url), "utf8").includes("via Arise Document Sign"), "no 'via Arise Document Sign via Arise Reader'");
});
