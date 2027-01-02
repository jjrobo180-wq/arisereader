// The Arise To Do Alexa skill (the owner, Jan 2, 2027): POST /api/alexa, called by Amazon for every request.
// Every request is checked the way Amazon requires for a skill hosted outside AWS Lambda: the SignatureCertChainUrl
// (https, s3.amazonaws.com, a path under /echo.api/, port 443), its certificate chain (dates, echo-api.amazon.com, a
// trusted root), the Signature-256 over the exact bytes sent, a timestamp within 150 seconds, and our skill's id.
// The person comes from the access token of Alexa account linking (server/alexaOAuth.ts), and the hub they chose there
// (LifeHub or FamilyHub; never WorkHub, whose students stay off voice speakers).
//
// What it does goes through the same code the app, the Apple TV and the Kindle use: the hub's lists (applyKindle), the
// Kindle's announcements, timers and Home buttons (server/kindleLink.ts, shared/kindleSettings.ts), Potty Training
// (shared/pro/potty/kindle.ts) and Health & Fitness water (the fit store).
import { X509Certificate, createVerify } from "node:crypto";
import { rootCertificates } from "node:tls";
import type { Express } from "express";

/* ---------------- checking that a request really came from Amazon ---------------- */
export function certUrlOk(raw: string): boolean {
  let u: URL;
  try { u = new URL(raw); } catch { return false; }
  if (u.protocol.toLowerCase() !== "https:") return false;
  if (u.hostname.toLowerCase() !== "s3.amazonaws.com") return false;
  if (u.port && u.port !== "443") return false;
  // new URL() has already resolved "." and ".." segments, so this is the real path.
  return u.pathname.startsWith("/echo.api/");
}

export function pemChain(pem: string): X509Certificate[] {
  const blocks = pem.match(/-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/g) || [];
  return blocks.map((b) => new X509Certificate(b));
}

/** The signing certificate, when the chain is current, names echo-api.amazon.com and leads to a trusted root. */
export function chainOk(chain: X509Certificate[], roots: X509Certificate[], now: number): boolean {
  if (!chain.length) return false;
  const leaf = chain[0];
  const inDate = (c: X509Certificate) => Date.parse(c.validFrom) <= now && now <= Date.parse(c.validTo);
  if (!chain.every(inDate)) return false;
  if (!(leaf.subjectAltName || "").split(/,\s*/).includes("DNS:echo-api.amazon.com")) return false;
  for (let i = 0; i < chain.length - 1; i++) if (!chain[i].checkIssued(chain[i + 1]) || !chain[i].verify(chain[i + 1].publicKey)) return false;
  const last = chain[chain.length - 1];
  return roots.some((r) => inDate(r) && (last.fingerprint256 === r.fingerprint256 || (last.checkIssued(r) && last.verify(r.publicKey))));
}

let systemRoots: X509Certificate[] | null = null;
const trustedRoots = () => (systemRoots ??= rootCertificates.map((p) => { try { return new X509Certificate(p); } catch { return null; } }).filter((c): c is X509Certificate => !!c));

export type VerifyDeps = { fetchCert(url: string): Promise<string>; roots?: () => X509Certificate[]; now?: () => number; skillId: string };

export function requestChecker(deps: VerifyDeps) {
  const now = deps.now ?? Date.now;
  const cache = new Map<string, { at: number; chain: X509Certificate[] }>();
  return async function check(headers: Record<string, any>, raw: Buffer | undefined, body: any): Promise<string> {
    const url = String(headers["signaturecertchainurl"] || ""), sig = String(headers["signature-256"] || "");
    if (!raw || !raw.length) return "no body";
    if (!url || !certUrlOk(url)) return "bad certificate address";
    if (!sig) return "no signature";
    let chain = cache.get(url)?.chain;
    if (!chain || now() - (cache.get(url)?.at || 0) > 6 * 3600_000) {
      try { chain = pemChain(await deps.fetchCert(url)); } catch { return "certificate not read"; }
      if (chain.length) { cache.set(url, { at: now(), chain }); if (cache.size > 20) cache.delete(cache.keys().next().value!); }
    }
    if (!chainOk(chain, (deps.roots ?? trustedRoots)(), now())) return "untrusted certificate";
    let good = false;
    try { good = createVerify("SHA256").update(raw).verify(chain[0].publicKey, sig, "base64"); } catch { good = false; }
    if (!good) return "bad signature";
    const at = Date.parse(String(body?.request?.timestamp || ""));
    if (!Number.isFinite(at) || Math.abs(now() - at) > 150_000) return "stale request";
    const app = String(body?.context?.System?.application?.applicationId || body?.session?.application?.applicationId || "");
    if (!deps.skillId || app !== deps.skillId) return "wrong skill";
    return "";
  };
}

/* ---------------- answering ---------------- */
type Hub = "life" | "family";
export type Saved = { ok: boolean; message: string; created?: string } | null;
export type SkillDeps = {
  resolve(accessToken: string): Promise<{ userId: number; hub: Hub } | null>;
  name(userId: number): Promise<string>;
  readHub(userId: number, hub: Hub): Promise<any | null>;
  /** A change to the hub's lists, saved like the Apple TV and Kindle save (server/routes.ts hubScreens). */
  changeHub(userId: number, hub: Hub, a: { action: "add"; title: string; due: string } | { action: "groceryAdd"; title: string }, day: string): Promise<Saved>;
  kindle: {
    announce(userId: number, by: string, text: string): Promise<number>;
    press(userId: number, name: string): Promise<"ok" | "failed" | "missing" | "slow">;
    buttons(userId: number): Promise<string[]>;
    addTimer(userId: number, label: string, minutes: number, now: number): Promise<boolean>;
  };
  potty: {
    read(userId: number): Promise<unknown>;
    log(userId: number, kid: string, kind: "pee" | "poop" | "try" | "acc-pee", by: string, now: number): Promise<Saved>;
  };
  water: { add(userId: number, ml: number, day: string): Promise<{ totalMl: number; goalMl: number; oz: boolean } | null>; bottleMl(userId: number): Promise<number> };
  /** The time zone of the Echo asking (Alexa's Settings API), "" when it can't be read. */
  zone(body: any): Promise<string>;
  /** Today's date and the time there ("2:15 PM"). */
  localTime(zone: string, now: number): { day: string; time: string } | null;
  kindleData(hub: Hub, workspace: any, day: string): { tasks: any[]; events: any[]; grocery: { name: string }[] | null };
  now?: () => number;
};

export type AlexaAnswer = { version: "1.0"; response: { outputSpeech?: { type: "PlainText"; text: string }; card?: any; reprompt?: any; shouldEndSession?: boolean } };
const say = (text: string, end = true, reprompt?: string): AlexaAnswer => ({
  version: "1.0",
  response: { outputSpeech: { type: "PlainText", text }, ...(reprompt ? { reprompt: { outputSpeech: { type: "PlainText", text: reprompt } } } : {}), shouldEndSession: end },
});
const linkCard = (): AlexaAnswer => ({ version: "1.0", response: { outputSpeech: { type: "PlainText", text: "To use Arise To Do, link your account in the Alexa app. I've sent a card there." }, card: { type: "LinkAccount" }, shouldEndSession: true } });
const HELP = "You can say: add milk to the list, what's on my list, what's next, announce dinner's ready, I drank a bottle, Ariana peed, start a ten minute timer, or run movie night.";

const slot = (intent: any, name: string): string => {
  const s = intent?.slots?.[name];
  const resolved = s?.slotValue?.resolutions?.resolutionsPerAuthority?.[0]?.values?.[0]?.value?.name || s?.resolutions?.resolutionsPerAuthority?.find((r: any) => r?.status?.code === "ER_SUCCESS_MATCH")?.values?.[0]?.value?.name;
  return String(resolved || s?.value || "").trim();
};
/** "PT10M" / "PT1H30M" / "PT45S" → minutes (at least 1). */
export function durationMinutes(iso: string): number {
  const m = /^P(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)$/.exec(iso || "");
  if (!m) return 0;
  const mins = Number(m[1] || 0) * 60 + Number(m[2] || 0) + Math.ceil(Number(m[3] || 0) / 60);
  return Math.min(24 * 60, mins);
}
const list = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
const spokenTime = (t: string) => t.replace(/:00 /, " ");
const clean = (s: string, max: number) => s.replace(/[\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export async function answer(body: any, deps: SkillDeps): Promise<AlexaAnswer | null> {
  const now = (deps.now ?? Date.now)();
  const req = body?.request || {};
  if (req.type === "SessionEndedRequest") return null;
  const accessToken = String(body?.context?.System?.user?.accessToken || body?.session?.user?.accessToken || "");
  const who = accessToken ? await deps.resolve(accessToken) : null;
  const intent = req.type === "IntentRequest" ? req.intent : null;
  const name = String(intent?.name || "");
  if (name === "AMAZON.StopIntent" || name === "AMAZON.CancelIntent") return say("Okay.");
  if (name === "AMAZON.HelpIntent") return say(HELP, false, "What would you like to do?");
  if (!who) return linkCard();
  const zone = await deps.zone(body).catch(() => "");
  const here = deps.localTime(zone, now) || deps.localTime("America/Denver", now)!;
  const day = here.day;
  const by = (await deps.name(who.userId).catch(() => "")) || "Someone";

  if (req.type === "LaunchRequest") return say(`Hi ${by}. What would you like to do? ${HELP}`, false, "What would you like to do?");
  if (name === "AMAZON.FallbackIntent" || !intent) return say(`Sorry, I didn't get that. ${HELP}`, false, "What would you like to do?");

  switch (name) {
    case "AddToListIntent": {
      const item = clean(slot(intent, "item"), 80), where = slot(intent, "listName").toLowerCase();
      if (!item) return say("What should I add?", false, "What should I add?");
      const todo = /to.?do|task/.test(where);
      const out = await deps.changeHub(who.userId, who.hub, todo ? { action: "add", title: cap(item), due: "" } : { action: "groceryAdd", title: cap(item) }, day);
      if (!out) return say("Your list was changing on another device. Try again in a moment.");
      if (!out.ok) return say(out.message);
      return say(todo ? `Added ${item} to your to-dos.` : /already/i.test(out.message) ? `${cap(item)} is already on the list.` : `Added ${item} to the shopping list.`);
    }
    case "ReadListIntent": {
      const ws = await deps.readHub(who.userId, who.hub);
      if (!ws) return say(who.hub === "family" ? "Your FamilyHub isn't set up yet. Open Arise To Do on your phone first." : "Open Arise To Do on your phone once to set up your lists.");
      const d = deps.kindleData(who.hub, ws, day), where = slot(intent, "listName").toLowerCase();
      if (/to.?do|task/.test(where)) {
        const due = d.tasks.filter((t) => !t.due || t.due <= day).map((t) => t.title).slice(0, 6);
        return say(due.length ? `You have ${due.length === 1 ? "one thing" : `${d.tasks.filter((t) => !t.due || t.due <= day).length} things`} to do: ${list(due)}.` : "Nothing's due today.");
      }
      const g = (d.grocery || []).map((x) => x.name);
      if (!g.length) return say("The shopping list is empty.");
      return say(`${g.length === 1 ? "There's one thing" : `There are ${g.length} things`} on the shopping list: ${list(g.slice(0, 10))}${g.length > 10 ? ", and more" : ""}.`);
    }
    case "WhatsNextIntent": {
      const ws = await deps.readHub(who.userId, who.hub);
      if (!ws) return say("Open Arise To Do on your phone once to set up your calendar.");
      const d = deps.kindleData(who.hub, ws, day);
      const mins = (t: string) => { const m = /^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i.exec(t.trim()); if (!m) return -1; let h = Number(m[1]) % (m[3] ? 12 : 24); if (m[3]?.toUpperCase() === "PM") h += 12; return h * 60 + Number(m[2]); };
      const nowMin = mins(here.time);
      const today = d.events.filter((e) => e.date === day && (!e.time || mins(e.time) < 0 || mins(e.time) >= nowMin));
      const later = d.events.filter((e) => e.date > day);
      const due = d.tasks.filter((t) => !t.due || t.due <= day);
      const e = today.find((x) => x.time) || today[0];
      const parts: string[] = [];
      if (e) parts.push(`Next is ${e.title}${e.time ? ` at ${spokenTime(e.time)}` : " today"}.`);
      else if (later[0]) parts.push(`Nothing else today. Next is ${later[0].title} on ${new Date(`${later[0].date}T12:00:00`).toLocaleDateString("en-US", { weekday: "long" })}.`);
      else parts.push("Nothing else on the calendar.");
      if (due.length) parts.push(`You have ${due.length === 1 ? "one to-do" : `${due.length} to-dos`}${due.length <= 3 ? `: ${list(due.map((t) => t.title))}` : ""}.`);
      return say(parts.join(" "));
    }
    case "AnnounceIntent": {
      const text = clean(slot(intent, "message"), 200);
      if (!text) return say("What should I announce?", false, "What should I announce on the Kindle?");
      const n = await deps.kindle.announce(who.userId, by, cap(text));
      if (n < 0) return say("That's a lot of announcements. Try again later.");
      if (!n) return say("You're not on a Kindle yet. Scan the code on your Kindle's fridge screen with your phone first.");
      return say(n === 1 ? "Announced on your Kindle." : `Announced on ${n} Kindles.`);
    }
    case "LogWaterIntent": {
      const amount = slot(intent, "amount").toLowerCase(), num = Number(slot(intent, "number")), unit = slot(intent, "unit").toLowerCase();
      const bottle = await deps.water.bottleMl(who.userId).catch(() => 0) || 710;
      let ml = 0;
      if (Number.isFinite(num) && num > 0) ml = /ml|milli/.test(unit) ? num : /cup/.test(unit) ? num * 237 : /bottle/.test(unit) ? num * bottle : /liter|litre/.test(unit) ? num * 1000 : num * 29.5735;
      else ml = /half/.test(amount) ? bottle / 2 : /cup|glass/.test(amount) ? 237 : bottle;
      ml = Math.round(Math.min(ml, 5000));
      if (ml <= 0) return say("How much did you drink?", false, "How much did you drink?");
      const out = await deps.water.add(who.userId, ml, day);
      if (!out) return say("Water isn't set up yet. Open Water in Arise To Do on your phone first.");
      const show = (x: number) => (out.oz ? `${Math.round(x / 29.5735)} ounces` : `${Math.round(x)} milliliters`);
      const left = out.goalMl - out.totalMl;
      return say(`Logged ${show(ml)}. ${left > 0 ? `That's ${show(out.totalMl)} today, ${show(left)} to go.` : "You've reached your goal today. Nice work."}`);
    }
    case "PottyLogIntent": {
      const kidName = slot(intent, "child").toLowerCase(), what = slot(intent, "what").toLowerCase();
      const kind = /accident|wet|oops/.test(what) ? "acc-pee" : /poop|poo|number two|bm/.test(what) ? "poop" : /tr(y|ied)|sat|sit/.test(what) ? "try" : /pee|wee|number one/.test(what) ? "pee" : "";
      if (!kind) return say("Was it a pee, a poop, a try or an accident?", false, "Pee, poop, try or accident?");
      const data: any = await deps.potty.read(who.userId).catch(() => null);
      const kids: { id: string; name: string }[] = Array.isArray(data?.kids) ? data.kids : [];
      if (!kids.length) return say("Potty Training isn't set up yet. Add your child in Arise To Do first.");
      const kid = kidName ? kids.find((k) => k.name.toLowerCase() === kidName) || kids.find((k) => k.name.toLowerCase().startsWith(kidName) || kidName.startsWith(k.name.toLowerCase())) : kids.length === 1 ? kids[0] : undefined;
      if (!kid) return say(`Which child? ${list(kids.map((k) => k.name))}.`, false, "Which child?");
      const out = await deps.potty.log(who.userId, kid.id, kind as any, by, now);
      if (!out) return say("Potty Training was changing on another device. Try again.");
      if (!out.ok) return say(out.message);
      const words = { pee: "a pee", poop: "a poop", try: "a try", "acc-pee": "an accident" }[kind as "pee"];
      return say(`Logged ${words} for ${kid.name}.${kind === "pee" || kind === "poop" ? " Great job!" : ""}`);
    }
    case "StartTimerIntent": {
      const minutes = durationMinutes(slot(intent, "duration")) || Number(slot(intent, "minutes")) || 0;
      const label = clean(slot(intent, "label"), 40) || "Timer";
      if (!minutes || minutes < 1 || minutes > 24 * 60) return say("For how long?", false, "For how many minutes?");
      const ok = await deps.kindle.addTimer(who.userId, cap(label), Math.round(minutes), now);
      if (!ok) return say("I couldn't start it. Check the Kindle Fridge Screen in Arise To Do.");
      return say(`Started ${label === "Timer" ? "a" : `the ${label}`} timer for ${minutes} minute${minutes === 1 ? "" : "s"} on your Kindle.`);
    }
    case "HomeButtonIntent": {
      const button = clean(slot(intent, "button"), 60);
      if (!button) { const names = await deps.kindle.buttons(who.userId); return say(names.length ? `Which one? ${list(names)}.` : "You don't have any Home buttons yet. Add them in the Kindle Fridge Screen, under Connect.", !names.length, names.length ? "Which button?" : undefined); }
      const r = await deps.kindle.press(who.userId, button);
      if (r === "missing") { const names = await deps.kindle.buttons(who.userId); return say(names.length ? `I couldn't find ${button}. Your buttons are ${list(names)}.` : "You don't have any Home buttons yet. Add them in the Kindle Fridge Screen, under Connect."); }
      if (r === "slow") return say("That's a lot of presses. Wait a minute and try again.");
      return say(r === "ok" ? `Done. ${cap(button)}.` : `${cap(button)} didn't work. Check its address in the Kindle Fridge Screen.`);
    }
  }
  return say(`Sorry, I can't do that yet. ${HELP}`, false, "What would you like to do?");
}

export function registerAlexaSkill(app: Express, check: (headers: any, raw: Buffer | undefined, body: any) => Promise<string>, deps: SkillDeps): void {
  app.post("/api/alexa", async (req: any, res) => {
    const raw: Buffer | undefined = req.rawBody;
    const why = await check(req.headers || {}, raw, req.body).catch(() => "check failed");
    if (why) { console.warn("[alexa] refused:", why); return res.status(400).json({ message: "Bad request" }); }
    try {
      const out = await answer(req.body, deps);
      res.set("Cache-Control", "no-store").json(out ?? { version: "1.0", response: {} });
    } catch (e: any) {
      console.error("[alexa]", e?.message);
      res.json(say("Sorry, something went wrong. Try again in a moment."));
    }
  });
}

/** The Echo's time zone from Alexa's Settings API (the request's own apiAccessToken, good for this request only). */
export async function alexaZone(body: any): Promise<string> {
  const sys = body?.context?.System, dev = sys?.device?.deviceId, api = sys?.apiEndpoint, tok = sys?.apiAccessToken;
  if (!dev || !api || !tok || !/^https:\/\/api(\.[a-z]{2})?\.amazonalexa\.com$/.test(String(api))) return "";
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 1500);
  try {
    const r = await fetch(`${api}/v2/devices/${encodeURIComponent(dev)}/settings/System.timeZone`, { headers: { Authorization: `Bearer ${tok}` }, signal: ctl.signal });
    if (!r.ok) return "";
    const z = await r.json();
    return typeof z === "string" && /^[A-Za-z_]+(\/[A-Za-z_+-]+)*$/.test(z) ? z : "";
  } catch { return ""; } finally { clearTimeout(t); }
}

/** Amazon's certificate chain (only ever from an address certUrlOk allowed), at most 64 KB. */
export async function fetchAmazonCert(url: string): Promise<string> {
  if (!certUrlOk(url)) throw new Error("bad address");
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 4000);
  try {
    const r = await fetch(url, { redirect: "error", signal: ctl.signal });
    if (!r.ok) throw new Error(String(r.status));
    const s = await r.text();
    if (s.length > 65536) throw new Error("too big");
    return s;
  } finally { clearTimeout(t); }
}
