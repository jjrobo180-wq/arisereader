// The Alexa skill (server/alexaSkill.ts) and its account linking (server/alexaOAuth.ts), Jan 2, 2027.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { X509Certificate, createSign } from "node:crypto";
import { answer, certUrlOk, durationMinutes, pemChain, requestChecker, type SkillDeps } from "../server/alexaSkill";
import { alexaOAuth, redirectAllowed } from "../server/alexaOAuth";

/* ---------------- certificates made for the test (openssl) ---------------- */
const dir = mkdtempSync(join(tmpdir(), "alexa-"));
const ssl = (...a: string[]) => execFileSync("openssl", a, { cwd: dir, stdio: "pipe" });
ssl("req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", "ca.key", "-out", "ca.pem", "-days", "30", "-subj", "/CN=Test Root");
const leaf = (name: string, san: string) => {
  ssl("req", "-newkey", "rsa:2048", "-nodes", "-keyout", `${name}.key`, "-out", `${name}.csr`, "-subj", `/CN=${san}`);
  writeFileSync(join(dir, `${name}.ext`), `subjectAltName=DNS:${san}\n`);
  ssl("x509", "-req", "-in", `${name}.csr`, "-CA", "ca.pem", "-CAkey", "ca.key", "-CAcreateserial", "-out", `${name}.pem`, "-days", "10", "-extfile", `${name}.ext`);
  return { pem: readFileSync(join(dir, `${name}.pem`), "utf8"), key: readFileSync(join(dir, `${name}.key`), "utf8") };
};
const good = leaf("good", "echo-api.amazon.com"), wrongName = leaf("bad", "evil.example.com");
const caPem = readFileSync(join(dir, "ca.pem"), "utf8");
const roots = () => [new X509Certificate(caPem)];
const URL_OK = "https://s3.amazonaws.com/echo.api/echo-api-cert-12.pem";
const SKILL = "amzn1.ask.skill.test";

const body = (o: any = {}) => ({ version: "1.0", context: { System: { application: { applicationId: SKILL }, user: { userId: "u", accessToken: "tok" } } }, request: { type: "LaunchRequest", timestamp: new Date().toISOString(), ...o } });
const sign = (raw: Buffer, key: string) => createSign("SHA256").update(raw).sign(key, "base64");
function checker(o: { chain?: string; now?: () => number; roots?: () => X509Certificate[] } = {}) {
  return requestChecker({ fetchCert: async () => (o.chain ?? good.pem + caPem), roots: o.roots ?? roots, now: o.now, skillId: SKILL });
}
const headersFor = (raw: Buffer, key = good.key, url = URL_OK) => ({ signaturecertchainurl: url, "signature-256": sign(raw, key) });

test("the certificate address must be Amazon's", () => {
  for (const u of [URL_OK, "https://s3.amazonaws.com:443/echo.api/echo-api-cert.pem", "HTTPS://S3.AMAZONAWS.COM/echo.api/x.pem", "https://s3.amazonaws.com/echo.api/../echo.api/x.pem"]) assert.equal(certUrlOk(u), true, u);
  for (const u of ["http://s3.amazonaws.com/echo.api/x.pem", "https://notamazon.com/echo.api/x.pem", "https://s3.amazonaws.com/EcHo.aPi/x.pem", "https://s3.amazonaws.com:563/echo.api/x.pem", "https://s3.amazonaws.com/invalid.path/x.pem", "https://s3.amazonaws.com/echo.api/../invalid.path/x.pem", "nonsense"]) assert.equal(certUrlOk(u), false, u);
});

test("a correctly signed, fresh request for our skill passes", async () => {
  const raw = Buffer.from(JSON.stringify(body()));
  assert.equal(await checker()(headersFor(raw), raw, JSON.parse(raw.toString())), "");
  assert.equal(pemChain(good.pem + caPem).length, 2);
});

test("tampered, unsigned, stale, wrong skill, wrong name, expired or untrusted requests are refused", async () => {
  const b = body(), raw = Buffer.from(JSON.stringify(b)), h = headersFor(raw);
  const tampered = Buffer.from(JSON.stringify({ ...b, request: { ...b.request, type: "IntentRequest" } }));
  assert.equal(await checker()(h, tampered, JSON.parse(tampered.toString())), "bad signature");
  assert.equal(await checker()({ signaturecertchainurl: URL_OK }, raw, b), "no signature");
  assert.equal(await checker()(headersFor(raw, good.key, "https://evil.com/echo.api/x.pem"), raw, b), "bad certificate address");
  const old = body({ timestamp: new Date(Date.now() - 200_000).toISOString() }), rawOld = Buffer.from(JSON.stringify(old));
  assert.equal(await checker()(headersFor(rawOld), rawOld, old), "stale request");
  const other = { ...b, context: { System: { ...b.context.System, application: { applicationId: "amzn1.ask.skill.other" } } } }, rawOther = Buffer.from(JSON.stringify(other));
  assert.equal(await checker()(headersFor(rawOther), rawOther, other), "wrong skill");
  assert.equal(await checker({ chain: wrongName.pem + caPem })(headersFor(raw, wrongName.key), raw, b), "untrusted certificate");
  const later = Date.now() + 400 * 86400_000;
  assert.equal(await checker({ now: () => later })(h, raw, b), "untrusted certificate", "expired");
  assert.equal(await checker({ roots: () => [] })(h, raw, b), "untrusted certificate", "no trusted root");
});

/* ---------------- account linking ---------------- */
function kv() { const m = new Map<string, string>(); return { m, get: async (k: string) => m.get(k) || "", set: async (k: string, v: string) => { m.set(k, v); } }; }
const REDIRECT = "https://pitangui.amazon.com/api/skill/link/M2AB3CD4EF5GH";
function oauth(now = () => Date.now()) {
  const store = kv();
  const o = alexaOAuth({ store, signIn: async () => ({ status: 200, body: {} }), session: async () => null, endSession: async () => null, link: { start: () => null, poll: () => ({ status: "expired" as const }) }, clientId: "arise-alexa", clientSecret: "s3cret", now });
  return { o, store };
}
const basic = (id: string, secret: string) => ({ authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}` });
async function codeFor(store: ReturnType<typeof kv>, now: number, code = "abc123") {
  const { createHash } = await import("node:crypto");
  store.m.set(`alexa_code:${createHash("sha256").update(code).digest("hex")}`, JSON.stringify({ userId: 7, hub: "family", exp: now + 300_000, redirect: REDIRECT }));
  return code;
}

test("only Amazon's redirect addresses (and ones set in the environment) are allowed", () => {
  assert.equal(redirectAllowed(REDIRECT), true);
  assert.equal(redirectAllowed("https://layla.amazon.com/api/skill/link/M2AB3CD4EF5GH"), true);
  assert.equal(redirectAllowed("https://evil.com/api/skill/link/M2AB3CD4EF5GH"), false);
  assert.equal(redirectAllowed("https://pitangui.amazon.com.evil.com/api/skill/link/X1234567"), false);
  assert.equal(redirectAllowed("https://example.com/cb", ["https://example.com/cb"]), true);
});

test("a code works once, for the right client, and gives tokens that find the person", async () => {
  const { o, store } = oauth();
  const code = await codeFor(store, Date.now());
  const bad = await o.tokenAnswer({ headers: basic("arise-alexa", "wrong"), body: { grant_type: "authorization_code", code } });
  assert.equal(bad.status, 401);
  const ok = await o.tokenAnswer({ headers: basic("arise-alexa", "s3cret"), body: { grant_type: "authorization_code", code, redirect_uri: REDIRECT } });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.expires_in, 3600);
  assert.deepEqual(await o.resolve(ok.body.access_token), { userId: 7, hub: "family" });
  const again = await o.tokenAnswer({ headers: {}, body: { client_id: "arise-alexa", client_secret: "s3cret", grant_type: "authorization_code", code } });
  assert.equal(again.status, 400, "a code works only once");
  for (const v of store.m.values()) assert.ok(!v.includes(ok.body.access_token) && !v.includes(ok.body.refresh_token), "tokens are kept hashed");
  for (const k of store.m.keys()) assert.ok(!k.includes(ok.body.access_token), "keys are hashes too");
});

test("a wrong redirect or an old code is refused", async () => {
  let t = Date.now();
  const { o, store } = oauth(() => t);
  const code = await codeFor(store, t);
  assert.equal((await o.tokenAnswer({ headers: basic("arise-alexa", "s3cret"), body: { grant_type: "authorization_code", code, redirect_uri: "https://layla.amazon.com/api/skill/link/OTHER1234" } })).status, 400);
  const code2 = await codeFor(store, t, "second");
  t += 6 * 60_000;
  assert.equal((await o.tokenAnswer({ headers: basic("arise-alexa", "s3cret"), body: { grant_type: "authorization_code", code: code2 } })).status, 400);
});

test("refresh tokens rotate, access tokens expire, and revoking takes everything away", async () => {
  let t = Date.now();
  const { o, store } = oauth(() => t);
  const first = (await o.tokenAnswer({ headers: basic("arise-alexa", "s3cret"), body: { grant_type: "authorization_code", code: await codeFor(store, t) } })).body;
  const next = await o.tokenAnswer({ headers: basic("arise-alexa", "s3cret"), body: { grant_type: "refresh_token", refresh_token: first.refresh_token } });
  assert.equal(next.status, 200);
  assert.notEqual(next.body.refresh_token, first.refresh_token);
  assert.equal((await o.tokenAnswer({ headers: basic("arise-alexa", "s3cret"), body: { grant_type: "refresh_token", refresh_token: first.refresh_token } })).status, 400, "the old refresh token stops working");
  t += 3601_000;
  assert.equal(await o.resolve(next.body.access_token), null, "an access token lasts an hour");
  assert.equal(await o.linked(7), true);
  await o.revoke(7);
  assert.equal(await o.linked(7), false);
  assert.equal((await o.tokenAnswer({ headers: basic("arise-alexa", "s3cret"), body: { grant_type: "refresh_token", refresh_token: next.body.refresh_token } })).status, 400);
});

/* ---------------- what the skill says and does ---------------- */
function skill(over: Partial<SkillDeps> = {}) {
  const did: any[] = [];
  const deps: SkillDeps = {
    resolve: async (t) => (t === "tok" ? { userId: 7, hub: "family" } : null),
    name: async () => "Mom",
    readHub: async () => ({ tasks: [] }),
    changeHub: async (_u, _h, a) => { did.push(a); return { ok: true, message: `Added: ${a.title}` }; },
    kindle: {
      announce: async (_u, by, text) => { did.push({ announce: text, by }); return 1; },
      press: async (_u, name) => (/movie/i.test(name) ? "ok" : "missing"),
      buttons: async () => ["Movie night", "Lights off"],
      addTimer: async (_u, label, minutes) => { did.push({ timer: label, minutes }); return true; },
    },
    potty: {
      read: async () => ({ kids: [{ id: "k1", name: "Ariana" }, { id: "k2", name: "Leo" }] }),
      log: async (_u, kid, kind) => { did.push({ kid, kind }); return { ok: true, message: "ok" }; },
    },
    water: { add: async (_u, ml) => ({ totalMl: 1000 + ml, goalMl: 2500, oz: true }), bottleMl: async () => 1183 },
    zone: async () => "America/Denver",
    localTime: () => ({ day: "2027-01-02", time: "3:00 PM" }),
    kindleData: () => ({ tasks: [{ title: "Call the plumber", due: "2027-01-02" }], events: [{ title: "Soccer", date: "2027-01-02", time: "4:00 PM" }, { title: "Lunch", date: "2027-01-02", time: "12:00 PM" }], grocery: [{ name: "Milk" }, { name: "Eggs" }] }),
    ...over,
  };
  return { deps, did };
}
const intent = (name: string, slots: Record<string, string> = {}, token = "tok") => ({
  context: { System: { user: { accessToken: token } } },
  request: { type: "IntentRequest", intent: { name, slots: Object.fromEntries(Object.entries(slots).map(([k, v]) => [k, { name: k, value: v }])) } },
});
const text = (a: any) => a?.response?.outputSpeech?.text || "";

test("no linked account gets the Link Account card; stop and help work without one", async () => {
  const { deps } = skill();
  const a = await answer(intent("ReadListIntent", {}, ""), deps);
  assert.equal(a?.response.card?.type, "LinkAccount");
  assert.equal(text(await answer(intent("AMAZON.StopIntent", {}, ""), deps)), "Okay.");
  assert.match(text(await answer(intent("AMAZON.HelpIntent", {}, ""), deps)), /add milk/);
  assert.equal(await answer({ request: { type: "SessionEndedRequest" } }, deps), null);
});

test("adding and reading the list, and what's next", async () => {
  const { deps, did } = skill();
  assert.equal(text(await answer(intent("AddToListIntent", { item: "bananas" }), deps)), "Added bananas to the shopping list.");
  assert.deepEqual(did.pop(), { action: "groceryAdd", title: "Bananas" });
  assert.equal(text(await answer(intent("AddToListIntent", { item: "call grandma", listName: "to do" }), deps)), "Added call grandma to your to-dos.");
  assert.deepEqual(did.pop(), { action: "add", title: "Call grandma", due: "" });
  assert.match(text(await answer(intent("ReadListIntent"), deps)), /2 things on the shopping list: Milk and Eggs/);
  assert.match(text(await answer(intent("ReadListIntent", { listName: "to do" }), deps)), /Call the plumber/);
  const next = text(await answer(intent("WhatsNextIntent"), deps));
  assert.match(next, /Next is Soccer at 4 PM/, "lunch at noon is past");
  assert.match(next, /one to-do: Call the plumber/);
});

test("announce, timer and Home buttons go to the Kindle", async () => {
  const { deps, did } = skill();
  assert.equal(text(await answer(intent("AnnounceIntent", { message: "dinner's ready" }), deps)), "Announced on your Kindle.");
  assert.deepEqual(did.pop(), { announce: "Dinner's ready", by: "Mom" });
  assert.match(text(await answer(intent("StartTimerIntent", { duration: "PT10M" }), deps)), /10 minutes on your Kindle/);
  assert.deepEqual(did.pop(), { timer: "Timer", minutes: 10 });
  assert.equal(text(await answer(intent("HomeButtonIntent", { button: "movie night" }), deps)), "Done. Movie night.");
  assert.match(text(await answer(intent("HomeButtonIntent", { button: "garage" }), deps)), /Your buttons are Movie night and Lights off/);
  const none = skill({ kindle: { ...deps.kindle, announce: async () => 0 } });
  assert.match(text(await answer(intent("AnnounceIntent", { message: "hi" }), none.deps)), /not on a Kindle yet/);
  assert.equal(durationMinutes("PT1H30M"), 90);
  assert.equal(durationMinutes("PT45S"), 1);
});

test("water and potty trips are logged", async () => {
  const { deps, did } = skill();
  assert.match(text(await answer(intent("LogWaterIntent", { amount: "bottle" }), deps)), /Logged 40 ounces/);
  assert.match(text(await answer(intent("LogWaterIntent", { number: "16", unit: "ounces" }), deps)), /Logged 16 ounces/);
  assert.equal(text(await answer(intent("PottyLogIntent", { child: "ariana", what: "peed" }), deps)), "Logged a pee for Ariana. Great job!");
  assert.deepEqual(did.pop(), { kid: "k1", kind: "pee" });
  assert.match(text(await answer(intent("PottyLogIntent", { what: "pooped" }), deps)), /Which child\? Ariana and Leo/);
  assert.match(text(await answer(intent("PottyLogIntent", { child: "leo", what: "had an accident" }), deps)), /an accident for Leo/);
});
