// Arise Bank (shared/bankFeed.ts): connecting bank and card accounts through Plaid, in every hub.
//
// People connect through Plaid's hosted page (Hosted Link), opened in the browser, so the iPhone app never loads
// code from the internet (App Store rule, see CLAUDE.md). When they finish, Plaid sends them back (on the web) or
// they come back to the app, and the server picks the connection up with /link/token/get, then exchanges it.
// Balances come from /accounts/get (a refresh tap: /accounts/balance/get, straight from the bank) and transactions from /transactions/sync (the newest 8,000 are kept).
//
// Kept in a private Supabase Storage bucket ("arise-bank"): u/<id>/bank.json holds the person's connections (the
// Plaid access tokens only encrypted), accounts, transactions, which hubs' Budget & bills it fills, and which charges
// each hub already got. The Plaid keys come from PLAID_CLIENT_ID / PLAID_SECRET / PLAID_ENV, or the admin's setup.
import crypto from "node:crypto";
import type { Express, RequestHandler } from "express";
import { BANK_LIMITS, BANK_REVIEW_FOCUS, cleanTx, findSubscriptions, type BankAccount, type BankCash, type BankItemView, type BankTx, cashBalances } from "../shared/bankFeed";
import { serial, type MailStore } from "./ariseMail";
import { decryptSecret, encryptSecret } from "./teacherMailbox";

export const BANK_BUCKET = "arise-bank";
export const PLAID_KEY = "plaid_config";
export type PlaidEnv = "sandbox" | "production";
export type PlaidConfig = { clientId: string; secret: string; env: PlaidEnv };

// `pulling`: Plaid hasn't finished getting the bank's history yet. `hook`: Plaid tells us when new transactions are ready.
type Item = { id: string; institution: string; token: string; cursor: string; accounts: BankAccount[]; added: string; lastSync?: string; error?: string; reconnect?: boolean; pulling?: boolean; hook?: boolean };
/** `review`: new purchases waiting for the person's OK (key: the charge's id, or the pending charge's id it started as).
 *  `denied`: charges they said not to count, never sent to Money again (nor the posted charge a denied pending one
 *  becomes). `noticed`: charges already alerted about. `alerts`: false when they turned purchase alerts off (Dec 11, 2026). */
type Bank = { items: Item[]; tx: BankTx[]; feedHubs: string[]; fed: Record<string, string[]>; pending: { token: string; at: string; update?: string }[];
  review: { key: string; at: string }[]; denied: string[]; noticed: string[]; alerts: boolean };

export type BankDeps = {
  store: MailStore;
  key: Buffer;
  appUrl: string;
  getSetting(key: string): Promise<string | null | undefined>;
  saveSetting(key: string, value: string): Promise<unknown>;
  env?: Record<string, string | undefined>;
  fetch?: typeof fetch;
  now(): number;
  /** Runs fn later (the follow-up checks after a new connection). Tests pass their own. */
  later?(ms: number, fn: () => void): void;
  /** Sends a notification to the person's phone and browsers (server/pushNotifications.ts notifyUser). */
  notify?(u: number, message: { title: string; body: string; url: string; tag?: string }): Promise<unknown>;
};

const path = (u: number) => `u/${u}/bank.json`;
const USERS = "bank-users.json";
const base = (env: PlaidEnv) => (env === "production" ? "https://production.plaid.com" : "https://sandbox.plaid.com");

export async function plaidConfig(deps: BankDeps): Promise<PlaidConfig | null> {
  const env = deps.env ?? process.env;
  if (env.PLAID_CLIENT_ID && env.PLAID_SECRET) return { clientId: env.PLAID_CLIENT_ID, secret: env.PLAID_SECRET, env: env.PLAID_ENV === "production" ? "production" : "sandbox" };
  try {
    const j = JSON.parse((await deps.getSetting(PLAID_KEY)) || "null");
    if (j?.clientId && j?.secret) return { clientId: String(j.clientId), secret: decryptSecret(String(j.secret), deps.key), env: j.env === "production" ? "production" : "sandbox" };
  } catch { /* not set up */ }
  return null;
}

class PlaidError extends Error { constructor(message: string, public code = "", public reconnect = false, public requestId = "") { super(message); } }

async function plaid<T = any>(deps: BankDeps, cfg: PlaidConfig, route: string, body: Record<string, unknown>): Promise<T> {
  const res = await (deps.fetch ?? fetch)(`${base(cfg.env)}${route}`, {
    method: "POST", headers: { "Content-Type": "application/json", "PLAID-CLIENT-ID": cfg.clientId, "PLAID-SECRET": cfg.secret, "Plaid-Version": "2020-09-14" },
    body: JSON.stringify(body), signal: AbortSignal.timeout(30_000),
  });
  const j: any = await res.json().catch(() => ({}));
  if (!res.ok) {
    const code = String(j.error_code || "");
    const reconnect = /ITEM_LOGIN_REQUIRED|PENDING_EXPIRATION|ACCESS_NOT_GRANTED|USER_PERMISSION_REVOKED|NO_ACCOUNTS/.test(code);
    throw new PlaidError(reconnect ? "Your bank asks you to log in again." : String(j.display_message || j.error_message || `Plaid said ${res.status}`).slice(0, 300), code, reconnect, String(j.request_id || "").slice(0, 60));
  }
  return j as T;
}

async function readBank(deps: BankDeps, u: number): Promise<Bank> {
  const b = await deps.store.getJson<Bank>(path(u));
  return { items: Array.isArray(b?.items) ? b!.items : [], tx: Array.isArray(b?.tx) ? b!.tx : [], feedHubs: Array.isArray(b?.feedHubs) ? b!.feedHubs : ["life"], fed: b?.fed && typeof b.fed === "object" ? b.fed : {}, pending: Array.isArray(b?.pending) ? b!.pending : [],
    review: Array.isArray(b?.review) ? b!.review : [], denied: Array.isArray(b?.denied) ? b!.denied : [], noticed: Array.isArray(b?.noticed) ? b!.noticed : [], alerts: b?.alerts !== false };
}
async function writeBank(deps: BankDeps, u: number, bank: Bank) {
  bank.tx = bank.tx.sort((a, b) => b.date.localeCompare(a.date)).slice(0, BANK_LIMITS.tx);
  for (const h of Object.keys(bank.fed)) bank.fed[h] = bank.fed[h].slice(-BANK_LIMITS.fed);
  bank.pending = bank.pending.filter((p) => Date.parse(p.at) > deps.now() - 6 * 3600e3);
  bank.review = bank.review.filter((r) => Date.parse(r.at) > deps.now() - REVIEW_DAYS * 864e5).slice(-BANK_LIMITS.review);
  bank.denied = bank.denied.slice(-BANK_LIMITS.fed);
  bank.noticed = bank.noticed.slice(-BANK_LIMITS.noticed);
  await deps.store.putJson(path(u), bank);
  await serial("bank-users", async () => {
    const users = new Set((await deps.store.getJson<number[]>(USERS)) ?? []);
    if (bank.items.length) users.add(u); else users.delete(u);
    await deps.store.putJson(USERS, Array.from(users));
  });
}
const change = <T,>(deps: BankDeps, u: number, fn: (b: Bank) => T | Promise<T>) => serial(`bank${u}`, async () => { const b = await readBank(deps, u); const r = await fn(b); await writeBank(deps, u, b); return r; });

const view = (i: Item): BankItemView => ({ id: i.id, institution: i.institution, accounts: i.accounts, added: i.added, ...(i.lastSync ? { lastSync: i.lastSync } : {}), ...(i.error ? { error: i.error } : {}), ...(i.reconnect ? { reconnect: true } : {}), ...(i.pulling ? { pulling: true } : {}) });

/** Where Plaid tells the server a bank has new transactions (Dec 6, 2026: a new Chime connection showed no
 *  charges, because Plaid sends a new bank's history over minutes to hours and the app only asked once). */
export const webhookUrl = (deps: Pick<BankDeps, "appUrl">) => `${deps.appUrl.replace(/\/+$/, "")}/api/bank/webhook`;
/** After a new connection, check again at these times until Plaid has the whole history. */
export const FOLLOW_UPS_MS = [60_000, 3 * 60_000, 10 * 60_000, 30 * 60_000, 2 * 3600e3, 6 * 3600e3];
const runLater = (deps: BankDeps, ms: number, fn: () => void) => {
  if (deps.later) return deps.later(ms, fn);
  const t = setTimeout(fn, ms); (t as any).unref?.();
};
function followUp(deps: BankDeps, u: number, id: string, step = 0) {
  if (step >= FOLLOW_UPS_MS.length) return;
  runLater(deps, FOLLOW_UPS_MS[step], () => {
    void (async () => {
      const item = (await readBank(deps, u)).items.find((i) => i.id === id);
      if (!item || item.reconnect) return;
      await syncItem(deps, u, id).catch(() => undefined);
      const after = (await readBank(deps, u)).items.find((i) => i.id === id);
      if (after?.pulling) followUp(deps, u, id, step + 1);
    })().catch(() => undefined);
  });
}

const accountOf = (itemId: string, a: any): BankAccount => ({
  id: String(a.account_id), itemId, name: String(a.name || a.official_name || "Account").slice(0, 80), mask: String(a.mask || "").slice(0, 8), type: String(a.type || ""), subtype: String(a.subtype || ""),
  current: typeof a.balances?.current === "number" ? a.balances.current : null, available: typeof a.balances?.available === "number" ? a.balances.available : null,
  limit: typeof a.balances?.limit === "number" ? a.balances.limit : null, currency: String(a.balances?.iso_currency_code || "USD"),
});

/** Starts connecting a bank: Plaid's hosted page to open. `update` reconnects one that asks to log in again. */
export async function startLink(deps: BankDeps, u: number, opts: { app?: boolean; update?: string } = {}): Promise<{ url: string }> {
  const cfg = await plaidConfig(deps);
  if (!cfg) throw new PlaidError("Bank connections aren't set up on the site yet.");
  const bank = await readBank(deps, u);
  const item = opts.update ? bank.items.find((i) => i.id === opts.update) : null;
  if (opts.update && !item) throw new PlaidError("That bank isn't connected.");
  if (!item && bank.items.length >= BANK_LIMITS.items) throw new PlaidError(`You can connect up to ${BANK_LIMITS.items} banks.`);
  const back = `${deps.appUrl.replace(/\/+$/, "")}/bank-done.html`;
  const r = await plaid<{ link_token: string; hosted_link_url?: string }>(deps, cfg, "/link/token/create", {
    client_name: "Arise", user: { client_user_id: String(u) }, country_codes: ["US"], language: "en",
    ...(item ? { access_token: decryptSecret(item.token, deps.key) } : { products: ["transactions"], transactions: { days_requested: 180 } }),
    webhook: webhookUrl(deps),
    hosted_link: { ...(opts.app ? {} : { completion_redirect_uri: back }), url_lifetime_seconds: 1800 },
  });
  if (!r.hosted_link_url) throw new PlaidError("Plaid didn't give a page to connect on. Try again.");
  await change(deps, u, (b) => { b.pending = b.pending.filter((p) => p.token !== r.link_token); b.pending.push({ token: r.link_token, at: new Date(deps.now()).toISOString(), ...(item ? { update: item.id } : {}) }); });
  return { url: r.hosted_link_url };
}

/** Picks up connections finished on Plaid's page, and brings their accounts and transactions in. */
export async function finishLinks(deps: BankDeps, u: number): Promise<{ added: number }> {
  const cfg = await plaidConfig(deps);
  if (!cfg) return { added: 0 };
  const bank = await readBank(deps, u);
  let added = 0;
  for (const p of bank.pending) {
    const got = await plaid<any>(deps, cfg, "/link/token/get", { link_token: p.token }).catch(() => null);
    const sessions: any[] = got?.link_sessions ?? [];
    const done = sessions.some((s) => s.finished_at);
    const tokens: { token: string; institution: string }[] = [];
    for (const s of sessions) {
      for (const r of s.results?.item_add_results ?? []) if (r.public_token) tokens.push({ token: r.public_token, institution: String(r.institution?.name || "") });
      if (!s.results?.item_add_results?.length && s.on_success?.public_token) tokens.push({ token: s.on_success.public_token, institution: String(s.on_success.metadata?.institution?.name || "Bank") });
    }
    if (p.update && done) {
      await change(deps, u, (b) => { const i = b.items.find((x) => x.id === p.update); if (i) { delete i.reconnect; delete i.error; } b.pending = b.pending.filter((x) => x.token !== p.token); });
      void syncItem(deps, u, p.update);
      continue;
    }
    for (const t of tokens) {
      const ex = await plaid<{ access_token: string; item_id: string }>(deps, cfg, "/item/public_token/exchange", { public_token: t.token }).catch(() => null);
      if (!ex) continue;
      let institution = t.institution;
      if (!institution || institution === "Bank") {
        const it = await plaid<any>(deps, cfg, "/item/get", { access_token: ex.access_token }).catch(() => null);
        const inst = it?.item?.institution_id ? await plaid<any>(deps, cfg, "/institutions/get_by_id", { institution_id: it.item.institution_id, country_codes: ["US"] }).catch(() => null) : null;
        institution = String(inst?.institution?.name || institution || "Bank");
      }
      const item: Item = { id: ex.item_id, institution: institution.slice(0, 80), token: encryptSecret(ex.access_token, deps.key), cursor: "", accounts: [], added: new Date(deps.now()).toISOString(), pulling: true, hook: true };
      const fresh = await change(deps, u, (b) => { if (b.items.some((i) => i.id === item.id)) return false; b.items.push(item); return true; });
      if (!fresh) continue;
      added++;
      await syncItem(deps, u, item.id).catch(() => undefined);
      followUp(deps, u, item.id);
    }
    if (done) await change(deps, u, (b) => { b.pending = b.pending.filter((x) => x.token !== p.token); });
  }
  return { added };
}

/** Fresh balances and new transactions for one connection. */
/** `live`: a tap on refresh asks the bank itself for today's balances (/accounts/balance/get); the hourly check
 *  takes Plaid's saved ones (/accounts/get), which can be a day old (Dec 5, 2026). */
export async function syncItem(deps: BankDeps, u: number, id: string, opts: { live?: boolean; tz?: string } = {}): Promise<{ error?: string; note?: string }> {
  return serial(`banksync${u}:${id}`, async () => {
    const cfg = await plaidConfig(deps);
    const item = (await readBank(deps, u)).items.find((i) => i.id === id);
    if (!cfg || !item) return { error: "That bank isn't connected." };
    const token = decryptSecret(item.token, deps.key);
    // Already had transactions before this check: what's new now is a new purchase (not the history of a new connection).
    const known = !!item.cursor && !item.pulling;
    try {
      // A live balance that can't be had (the bank gives none, or Plaid's Balance isn't on for this app) falls back to
      // Plaid's saved one, and says why instead of quietly showing the old number (Dec 5, 2026).
      let note: string | undefined;
      const acc = opts.live
        ? await plaid<any>(deps, cfg, "/accounts/balance/get", { access_token: token }).catch((e: any) => {
          console.warn("[arise-bank] live balance", e?.code, e?.message);
          note = /PRODUCT|NOT_AUTHORIZED/i.test(`${e?.code || ""} ${e?.message || ""}`)
            ? "Live balances aren't turned on for Arise Bank in Plaid yet, so this is the balance Plaid last saved."
            : `Your bank didn't give a live balance just now (${String(e?.message || "no reason given").slice(0, 120)}), so this is the balance Plaid last saved.`;
          return plaid<any>(deps, cfg, "/accounts/get", { access_token: token });
        })
        : await plaid<any>(deps, cfg, "/accounts/get", { access_token: token });
      // Connections made before Plaid could tell us about new transactions get the webhook now.
      let hook = item.hook;
      if (!hook) hook = await plaid(deps, cfg, "/item/webhook/update", { access_token: token, webhook: webhookUrl(deps) }).then(() => true, (e: any) => { console.warn("[arise-bank] webhook", e?.code, e?.message); return false; });
      // A refresh tap also asks Plaid to get new purchases from the bank now (Dec 11, 2026): the balance came straight
      // from the bank, but purchases only arrived when Plaid next checked the bank on its own, a few times a day, so
      // the balance changed and spending didn't. Plaid tells the webhook when they're in; the server also looks again.
      const asked = opts.live ? await askForNewPurchases(deps, cfg, u, id, token) : "";
      let cursor = item.cursor;
      let status = "";
      const added: BankTx[] = [], removed = new Set<string>(), brandNew: BankTx[] = [];
      for (let page = 0; page < 20; page++) {
        const r = await plaid<any>(deps, cfg, "/transactions/sync", { access_token: token, cursor: cursor || undefined, count: 500 });
        if (page === 0) status = String(r.transactions_update_status || "");
        for (const t of [...(r.added ?? []), ...(r.modified ?? [])]) { const c = cleanTx(t); if (c) added.push(c); }
        for (const t of r.added ?? []) { const c = cleanTx(t); if (c) brandNew.push(c); }
        for (const t of r.removed ?? []) if (t?.transaction_id) removed.add(String(t.transaction_id));
        cursor = r.next_cursor || cursor;
        if (!r.has_more) break;
      }
      // When Plaid last got purchases from the bank (and whether its last try failed), so a refresh that brings
      // nothing new can say why: Plaid hadn't been back to the bank yet (Dec 11, 2026).
      const seen = opts.live ? await plaidUpdates(deps, cfg, token) : null;
      const alert = await change(deps, u, (b) => {
        const i = b.items.find((x) => x.id === id);
        if (!i) return [] as BankTx[];
        i.accounts = (acc.accounts ?? []).map((a: any) => accountOf(id, a));
        i.cursor = cursor; i.lastSync = new Date(deps.now()).toISOString(); delete i.error; delete i.reconnect;
        if (hook) i.hook = true;
        // NOT_READY: nothing yet. INITIAL_UPDATE_COMPLETE: the last 30 days, the rest still coming.
        if (/^(NOT_READY|INITIAL_UPDATE_COMPLETE)$/.test(status)) i.pulling = true; else delete i.pulling;
        const fresh = new Set(added.map((t) => t.id));
        b.tx = [...added, ...b.tx.filter((t) => !fresh.has(t.id) && !removed.has(t.id))];
        return known ? queueForReview(b, brandNew, deps.now()) : [];
      });
      if (alert.length) await sendPurchaseAlert(deps, u, alert);
      // What the bank actually sent, without amounts or names: tells "no balance given" apart from a real $0 (Dec 7, 2026).
      console.log("[arise-bank] synced", JSON.stringify({ env: cfg.env, live: !!opts.live, note: note ? note.slice(0, 60) : undefined, status, tx: added.length, plaidGot: seen?.ok, plaidFailed: seen?.failed,
        accounts: (acc.accounts ?? []).map((a: any) => ({ type: a.type, subtype: a.subtype, current: a.balances?.current === null || a.balances?.current === undefined ? "none" : a.balances.current === 0 ? "zero" : "set",
          available: a.balances?.available === null || a.balances?.available === undefined ? "none" : a.balances.available === 0 ? "zero" : "set", updated: a.balances?.last_updated_datetime ?? null })) }));
      if (!note && status === "NOT_READY") note = `${item.institution} is still sending your transactions to Plaid. They show up here by themselves, usually within a few minutes.`;
      if (!note && opts.live && !added.length) {
        const got = seen?.ok ? ` Plaid last got purchases from ${item.institution} ${whenFor(seen.ok, deps.now(), opts.tz)}.` : "";
        const failed = seen?.failed && (!seen.ok || seen.failed > seen.ok) ? ` Plaid's last try to reach ${item.institution} (${whenFor(seen.failed, deps.now(), opts.tz)}) didn't work; it tries again by itself.` : "";
        note = asked === "yes"
          ? `Your balance is up to date. ${item.institution} is sending Plaid your newest purchases now; they show up in Money by themselves in a minute or two.`
          : `Your balance is up to date, but there are no new purchases yet.${got}${failed} Newer ones show up in Money by themselves when Plaid next gets them, a few times a day${asked === "off" ? " (Plaid's on-demand refresh isn't turned on for Arise, so a tap can't ask for them sooner)" : ""}.`;
      }
      return note ? { note } : {};
    } catch (e: any) {
      await change(deps, u, (b) => { const i = b.items.find((x) => x.id === id); if (i) { i.error = String(e?.message || "Couldn't reach your bank."); if (e?.reconnect) i.reconnect = true; } });
      return { error: String(e?.message || "Couldn't reach your bank.") };
    }
  });
}

// ─── Plaid's webhooks are checked (Dec 12, 2026) ──────────────────────────────
// Plaid signs each webhook: the Plaid-Verification header is a JWT (ES256) whose key comes from
// /webhook_verification_key/get, issued in the last 5 minutes, with the SHA-256 of the exact body it was sent with.
const hookKeys = new Map<string, { key: crypto.KeyObject; at: number }>();
const b64url = (s: string) => Buffer.from(s.replace(/-/g, "+").replace(/_/g, "/"), "base64");
export async function verifyPlaidWebhook(deps: BankDeps, cfg: PlaidConfig, jwt: string, rawBody: Buffer): Promise<boolean> {
  try {
    const parts = jwt.split(".");
    if (parts.length !== 3 || jwt.length > 4096) return false;
    const head = JSON.parse(b64url(parts[0]).toString("utf8"));
    if (head?.alg !== "ES256" || typeof head.kid !== "string" || !/^[\w-]{1,200}$/.test(head.kid)) return false;
    let cached = hookKeys.get(head.kid);
    if (!cached || cached.at < deps.now() - 24 * 3600e3) {
      const r = await plaid<any>(deps, cfg, "/webhook_verification_key/get", { key_id: head.kid });
      const k = r?.key;
      if (!k || k.kty !== "EC" || k.crv !== "P-256" || (k.expired_at !== null && k.expired_at !== undefined)) return false;
      cached = { key: crypto.createPublicKey({ key: { kty: "EC", crv: "P-256", x: String(k.x), y: String(k.y) }, format: "jwk" }), at: deps.now() };
      hookKeys.set(head.kid, cached);
      if (hookKeys.size > 20) hookKeys.delete(hookKeys.keys().next().value as string);
    }
    const signed = crypto.verify("sha256", Buffer.from(`${parts[0]}.${parts[1]}`), { key: cached.key, dsaEncoding: "ieee-p1363" }, b64url(parts[2]));
    if (!signed) return false;
    const claims = JSON.parse(b64url(parts[1]).toString("utf8"));
    const iat = Number(claims?.iat);
    if (!Number.isFinite(iat) || iat * 1000 < deps.now() - 5 * 60_000 || iat * 1000 > deps.now() + 60_000) return false;
    const want = Buffer.from(String(claims?.request_body_sha256 || ""), "utf8");
    const got = Buffer.from(crypto.createHash("sha256").update(rawBody).digest("hex"), "utf8");
    return want.length === got.length && crypto.timingSafeEqual(want, got);
  } catch (e: any) {
    console.warn("[arise-bank] webhook check", e?.code, e?.message);
    return false;
  }
}

/** Plaid's /item/get: when it last got transactions from the bank, and when its last try failed (ISO times). */
async function plaidUpdates(deps: BankDeps, cfg: PlaidConfig, token: string): Promise<{ ok?: string; failed?: string } | null> {
  try {
    const r = await plaid<any>(deps, cfg, "/item/get", { access_token: token });
    const t = r?.status?.transactions ?? {};
    const iso = (v: unknown) => (typeof v === "string" && !Number.isNaN(Date.parse(v)) ? new Date(v).toISOString() : undefined);
    return { ok: iso(t.last_successful_update), failed: iso(t.last_failed_update) };
  } catch (e: any) {
    console.warn("[arise-bank] item get", e?.code, e?.message);
    return null;
  }
}
/** "today at 6:12 AM", "yesterday at 9:40 PM" or "on Dec 9 at 8:05 AM", in the person's own time zone. */
export function whenFor(iso: string, now: number, tz?: string): string {
  let zone: string | undefined;
  try { if (tz) { new Intl.DateTimeFormat("en-US", { timeZone: tz }); zone = tz; } } catch { zone = undefined; }
  const day = (ms: number) => new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).format(ms);
  const at = Date.parse(iso);
  const time = new Intl.DateTimeFormat("en-US", { timeZone: zone, hour: "numeric", minute: "2-digit" }).format(at);
  if (day(at) === day(now)) return `today at ${time}`;
  if (day(at) === day(now - 864e5)) return `yesterday at ${time}`;
  return `on ${new Intl.DateTimeFormat("en-US", { timeZone: zone, month: "short", day: "numeric" }).format(at)} at ${time}`;
}

/** The refresh tap's /transactions/refresh. Plaid's on-demand refresh is a product Plaid turns on per app: without it the
 *  call fails, and it isn't tried again for 10 minutes. When it works, the server looks again a few times by itself too,
 *  in case Plaid's webhook doesn't get through. */
const refreshOff = new Map<string, number>();
export const REFRESH_LOOKS_MS = [20_000, 60_000, 3 * 60_000, 8 * 60_000];
async function askForNewPurchases(deps: BankDeps, cfg: PlaidConfig, u: number, id: string, token: string): Promise<"yes" | "off" | ""> {
  if ((refreshOff.get(cfg.clientId) ?? 0) > deps.now()) return "off";
  try {
    await plaid(deps, cfg, "/transactions/refresh", { access_token: token });
  } catch (e: any) {
    // Everything Plaid support needs to look it up: the environment, which Plaid app (the client id's last 4), and the request id.
    console.warn("[arise-bank] transactions refresh", JSON.stringify({ env: cfg.env, client: cfg.clientId.slice(-4), code: e?.code, message: String(e?.message || "").slice(0, 200), request: e?.requestId }));
    // Not turned on: not asked again for 10 minutes, so turning it on in Plaid works on the next tap after that.
    if (/PRODUCT|NOT_AUTHORIZED|NOT_ENABLED|INVALID_PRODUCT|ADDON/i.test(`${e?.code || ""} ${e?.message || ""}`)) { refreshOff.set(cfg.clientId, deps.now() + 10 * 60_000); return "off"; }
    return "";
  }
  for (const ms of REFRESH_LOOKS_MS) runLater(deps, ms, () => { void syncItem(deps, u, id).catch(() => undefined); });
  return "yes";
}

/** Money out that's worth an alert: a purchase or a bill paid, not money moved between your own accounts or a card payment. */
export const isPurchase = (t: BankTx) => t.amount > 0 && !/^(TRANSFER_IN|TRANSFER_OUT|INCOME|LOAN_PAYMENTS)$/.test(t.category);
const REVIEW_DAYS = 30;

/** New purchases from the last 3 days go on the list to check, each once: a pending charge that posts is the same
 *  purchase, so it isn't alerted again. Returns the ones to alert about. */
export function queueForReview(b: Pick<Bank, "review" | "noticed" | "denied">, list: BankTx[], now: number): BankTx[] {
  const since = new Date(now - 3 * 864e5).toISOString().slice(0, 10);
  const noticed = new Set(b.noticed), denied = new Set(b.denied);
  const out: BankTx[] = [];
  for (const t of list) {
    if (!isPurchase(t) || t.date < since || noticed.has(t.id) || denied.has(t.id)) continue;
    noticed.add(t.id); b.noticed.push(t.id);
    if (t.pendingId && (noticed.has(t.pendingId) || denied.has(t.pendingId))) continue;
    b.review.push({ key: t.id, at: new Date(now).toISOString() });
    out.push(t);
  }
  return out;
}

const hubLink = (hub: string) => (hub === "family" ? "/#/familyhub" : "/#/lifehub");
/** One notification for the new purchases: tapping it opens Money on the list to confirm or deny them. */
async function sendPurchaseAlert(deps: BankDeps, u: number, list: BankTx[]): Promise<void> {
  if (!deps.notify) return;
  const bank = await readBank(deps, u);
  if (!bank.alerts) return;
  const usd = (n: number) => `$${n.toFixed(2)}`;
  const t = list[0];
  const where = (t.merchant || t.name).slice(0, 60);
  const message = list.length === 1
    ? { title: `New purchase: ${usd(t.amount)}`, body: `${where}. Tap to confirm it and pick its category, or deny it.` }
    : { title: `${list.length} new purchases: ${usd(list.reduce((s, x) => s + x.amount, 0))}`, body: `${where} and ${list.length - 1} more. Tap to confirm them and pick their categories, or deny them.` };
  await deps.notify(u, { ...message, url: `${hubLink(bank.feedHubs[0] ?? "life")}?go=money&focus=${BANK_REVIEW_FOCUS}`, tag: "arise-bank" }).catch((e: any) => console.warn("[arise-bank] alert", e?.message));
}

/** The purchases waiting for an OK, each with the charge as the bank has it now (the posted one once a pending one posts). */
export async function reviewList(deps: BankDeps, u: number): Promise<{ on: boolean; alerts: boolean; items: { key: string; tx: BankTx }[] }> {
  const bank = await readBank(deps, u);
  const items: { key: string; tx: BankTx }[] = [];
  for (const r of bank.review) {
    const tx = bank.tx.find((t) => t.id === r.key) ?? bank.tx.find((t) => t.pendingId === r.key);
    if (tx) items.push({ key: r.key, tx });
  }
  return { on: bank.items.length > 0, alerts: bank.alerts, items: items.reverse() };
}

/** Confirmed (it stays in Money, where they put it) or denied (it's taken out and never sent to Money again). */
export async function answerReview(deps: BankDeps, u: number, key: string, action: "confirm" | "deny"): Promise<boolean> {
  return change(deps, u, (b) => {
    const had = b.review.some((r) => r.key === key);
    b.review = b.review.filter((r) => r.key !== key);
    if (action === "deny") {
      const tx = b.tx.find((t) => t.id === key) ?? b.tx.find((t) => t.pendingId === key);
      b.denied = Array.from(new Set([...b.denied, key, ...(tx ? [tx.id] : [])]));
    }
    return had;
  });
}

export async function syncAllBanks(deps: BankDeps): Promise<void> {
  for (const u of (await deps.store.getJson<number[]>(USERS)) ?? []) {
    for (const i of (await readBank(deps, u)).items) if (!i.reconnect) await syncItem(deps, u, i.id).catch(() => undefined);
  }
}

/** What a hub's Money hasn't had yet from the bank (the last 90 days): charges (spending, and bills paid), pay that
 *  came in, and the checking and savings balances, for Money in (shared/bankFeed.ts syncMoney, Dec 8, 2026). */
export async function feedFor(deps: BankDeps, u: number, hub: string): Promise<{ on: boolean; tx: BankTx[]; cash: BankCash[]; pendingIds: string[]; connected?: boolean; feedHubs?: string[] }> {
  const bank = await readBank(deps, u);
  // The checking and savings balances go to every hub, whichever hubs get the charges (the owner, Dec 14, 2026: Money
  // showed $3,669.21 while the Bank app showed $1,138.83, an old copy in a hub the bank no longer filled). They're the
  // very numbers the Bank app shows, from cashBalances, so the two can never differ.
  const cash = cashBalances(bank.items);
  // Off for this hub: no charges, but the balances, whether a bank is connected and which hubs it fills, so a hub that
  // Money was moved to can take the feed over from the hub it left (client/src/lib/bankBridge.tsx, Dec 13, 2026).
  if (!bank.items.length || !bank.feedHubs.includes(hub)) return { on: false, tx: [], cash, pendingIds: [], connected: bank.items.length > 0, feedHubs: bank.feedHubs };
  const fed = new Set(bank.fed[hub] ?? []);
  const denied = new Set(bank.denied);
  const since = new Date(deps.now() - BANK_LIMITS.feedDays * 864e5).toISOString().slice(0, 10);
  // Card purchases count while still pending (Dec 11, 2026): Money takes them back if they're cancelled and swaps in
  // the posted charge when it posts, so it needs every charge still pending, sent or not.
  return {
    on: true, cash, pendingIds: bank.tx.filter((t) => t.pending).map((t) => t.id),
    tx: bank.tx.filter((t) => (!t.pending || t.amount > 0) && t.amount !== 0 && t.date >= since && !fed.has(t.id) && t.category !== "TRANSFER_IN" && t.category !== "TRANSFER_OUT"
      && !denied.has(t.id) && !(t.pendingId && denied.has(t.pendingId))),
  };
}

const hubId = (v: unknown) => (/^(life|family|custom:[\w-]{1,60})$/.test(String(v ?? "")) ? String(v) : "");

export function registerBankRoutes(app: Express, auth: RequestHandler, deps: BankDeps & { sweep?: boolean }): void {
  const who = (req: any, res: any) => {
    const u = Number(req.user?.id);
    if (!Number.isSafeInteger(u) || u <= 0 || req.adminPreview) { res.status(403).json({ message: "Sign in to your own account to connect a bank." }); return 0; }
    return u;
  };
  const fail = (res: any, e: any) => { const m = e instanceof PlaidError ? e.message : "That didn't work. Try again."; if (!(e instanceof PlaidError)) console.error("[arise-bank]", e?.message); res.status(e instanceof PlaidError ? 400 : 500).json({ message: m }); };

  /** Everything the Bank app shows. Banks not checked for an hour are checked in the background. */
  app.get("/api/bank", auth, async (req: any, res) => {
    const u = who(req, res); if (!u) return;
    try {
      const [bank, cfg] = await Promise.all([readBank(deps, u), plaidConfig(deps)]);
      // A bank still sending its history is checked every 2 minutes while the app is open; the others hourly.
      const stale = bank.items.filter((i) => !i.reconnect && (!i.lastSync || Date.parse(i.lastSync) < deps.now() - (i.pulling ? 120e3 : 3600e3)));
      for (const i of stale) void syncItem(deps, u, i.id);
      if (bank.pending.length) void finishLinks(deps, u); // Plaid's page lasts 30 minutes; after that the app stops saying it's waiting
      const today = new Date(deps.now()).toISOString().slice(0, 10);
      res.set("Cache-Control", "no-store").json({
        ready: !!cfg, sandbox: cfg?.env === "sandbox", admin: !!req.user?.isAdmin, items: bank.items.map(view), tx: bank.tx.slice(0, 3000),
        subscriptions: findSubscriptions(bank.tx, today), feedHubs: bank.feedHubs, waiting: bank.pending.some((p) => Date.parse(p.at) > deps.now() - 35 * 60_000), syncing: stale.length > 0,
      });
    } catch (e) { fail(res, e); }
  });
  app.post("/api/bank/link", auth, async (req: any, res) => {
    const u = who(req, res); if (!u) return;
    try { res.json(await startLink(deps, u, { app: req.body?.app === true, update: typeof req.body?.update === "string" ? req.body.update : undefined })); } catch (e) { fail(res, e); }
  });
  app.post("/api/bank/finish", auth, async (req: any, res) => {
    const u = who(req, res); if (!u) return;
    try { res.json(await finishLinks(deps, u)); } catch (e) { fail(res, e); }
  });
  app.post("/api/bank/items/:id/sync", auth, async (req: any, res) => {
    const u = who(req, res); if (!u) return;
    const tz = typeof req.body?.tz === "string" ? req.body.tz.slice(0, 64) : undefined;
    const r = await syncItem(deps, u, String(req.params.id), { live: true, tz });
    res.status(r.error ? 502 : 200).json(r.error ? { message: r.error } : { ok: true, ...(r.note ? { note: r.note } : {}) });
  });
  app.delete("/api/bank/items/:id", auth, async (req: any, res) => {
    const u = who(req, res); if (!u) return;
    try {
      const id = String(req.params.id);
      const cfg = await plaidConfig(deps);
      const item = (await readBank(deps, u)).items.find((i) => i.id === id);
      if (item && cfg) await plaid(deps, cfg, "/item/remove", { access_token: decryptSecret(item.token, deps.key) }).catch(() => undefined);
      await change(deps, u, (b) => { const accts = new Set(item?.accounts.map((a) => a.id)); b.items = b.items.filter((i) => i.id !== id); b.tx = b.tx.filter((t) => !accts.has(t.accountId)); });
      res.json({ ok: true });
    } catch (e) { fail(res, e); }
  });
  /** Which hubs' Budget & bills get bank spending. */
  app.put("/api/bank/feed-hubs", auth, async (req: any, res) => {
    const u = who(req, res); if (!u) return;
    const hubs = Array.from(new Set((Array.isArray(req.body?.hubs) ? req.body.hubs : []).map(hubId).filter(Boolean))).slice(0, 30) as string[];
    await change(deps, u, (b) => { b.feedHubs = hubs; });
    res.json({ feedHubs: hubs });
  });
  app.get("/api/bank/feed", auth, async (req: any, res) => {
    const u = who(req, res); if (!u) return;
    const hub = hubId(req.query.hub);
    if (!hub) return res.status(400).json({ message: "Which hub?" });
    try {
      // Money asks every 2 minutes: a bank not checked for an hour is checked now, like when the Bank app opens, so
      // Money's balance never waits for the Bank app to be opened (Dec 14, 2026).
      const bank = await readBank(deps, u);
      for (const i of bank.items.filter((x) => !x.reconnect && (!x.lastSync || Date.parse(x.lastSync) < deps.now() - (x.pulling ? 120e3 : 3600e3)))) void syncItem(deps, u, i.id);
      res.set("Cache-Control", "no-store").json(await feedFor(deps, u, hub));
    } catch (e) { fail(res, e); }
  });
  /** The hub took these charges (or already had them): they aren't sent again, even if deleted there later. */
  app.post("/api/bank/fed", auth, async (req: any, res) => {
    const u = who(req, res); if (!u) return;
    const hub = hubId(req.body?.hub);
    const ids = (Array.isArray(req.body?.ids) ? req.body.ids : []).map(String).filter((x: string) => x.length <= 80).slice(0, 5000);
    if (!hub) return res.status(400).json({ message: "Which hub?" });
    await change(deps, u, (b) => { b.fed[hub] = Array.from(new Set([...(b.fed[hub] ?? []), ...ids])); });
    res.json({ ok: true });
  });

  /** New purchases to confirm or deny (Money's list, and the alert a purchase sends). */
  app.get("/api/bank/review", auth, async (req: any, res) => {
    const u = who(req, res); if (!u) return;
    try { res.set("Cache-Control", "no-store").json(await reviewList(deps, u)); } catch (e) { fail(res, e); }
  });
  app.post("/api/bank/review/:key", auth, async (req: any, res) => {
    const u = who(req, res); if (!u) return;
    const key = String(req.params.key), action = req.body?.action;
    if (key.length > 80 || (action !== "confirm" && action !== "deny")) return res.status(400).json({ message: "Confirm or deny?" });
    try { await answerReview(deps, u, key, action); res.json({ ok: true }); } catch (e) { fail(res, e); }
  });
  /** Purchase alerts on or off. */
  app.put("/api/bank/alerts", auth, async (req: any, res) => {
    const u = who(req, res); if (!u) return;
    const on = req.body?.on !== false;
    await change(deps, u, (b) => { b.alerts = on; });
    res.json({ alerts: on });
  });

  // Plaid says a bank has new transactions (or the first ones are ready): check that bank now. No sign-in: Plaid
  // calls it. It only starts a check with the server's own Plaid keys, never takes data from the call, and each
  // bank is checked at most once in 20 seconds this way.
  const lastHook = new Map<string, number>();
  app.post("/api/bank/webhook", async (req: any, res) => {
    // Only a message Plaid really signed is acted on (Dec 12, 2026): anyone can post to this address.
    const cfg = await plaidConfig(deps).catch(() => null);
    const raw: Buffer | undefined = Buffer.isBuffer(req.rawBody) ? req.rawBody : undefined;
    if (!cfg || !raw || !(await verifyPlaidWebhook(deps, cfg, String(req.get?.("plaid-verification") || req.headers?.["plaid-verification"] || ""), raw))) {
      console.warn("[arise-bank] webhook not from Plaid, ignored");
      return res.status(401).json({ message: "Not verified." });
    }
    res.json({ ok: true });
    const type = String(req.body?.webhook_type || ""), code = String(req.body?.webhook_code || ""), id = String(req.body?.item_id || "");
    if (!/^[\w-]{6,120}$/.test(id) || !(type === "TRANSACTIONS" || (type === "ITEM" && /ERROR|LOGIN_REPAIRED|PENDING_EXPIRATION/.test(code)))) return;
    if ((lastHook.get(id) ?? 0) > deps.now() - 20_000) return;
    lastHook.set(id, deps.now());
    try {
      for (const u of (await deps.store.getJson<number[]>(USERS)) ?? []) {
        if ((await readBank(deps, u)).items.some((i) => i.id === id)) { await syncItem(deps, u, id); break; }
      }
    } catch (e: any) { console.warn("[arise-bank] webhook sync", e?.message); }
  });

  // The admin's Plaid keys (environment variables win when they're set).
  app.get("/api/admin/plaid", auth, async (req: any, res) => {
    if (!req.user?.isAdmin) return res.status(403).json({ message: "Admin access required." });
    const env = deps.env ?? process.env;
    try { const cfg = await plaidConfig(deps); res.json({ set: !!cfg, env: cfg?.env ?? "sandbox", fromEnv: !!(env.PLAID_CLIENT_ID && env.PLAID_SECRET), clientId: cfg ? `${cfg.clientId.slice(0, 6)}…` : "" }); } catch (e) { fail(res, e); }
  });
  app.put("/api/admin/plaid", auth, async (req: any, res) => {
    if (!req.user?.isAdmin) return res.status(403).json({ message: "Admin access required." });
    const clientId = String(req.body?.clientId || "").trim(), secret = String(req.body?.secret || "").trim();
    const env: PlaidEnv = req.body?.env === "production" ? "production" : "sandbox";
    if (!/^[a-z0-9]{10,64}$/i.test(clientId) || !/^[a-z0-9]{10,80}$/i.test(secret)) return res.status(400).json({ message: "Paste the client ID and the secret from Plaid's Keys page (they're letters and numbers)." });
    const cfg = { clientId, secret, env };
    try { await plaid(deps, cfg, "/institutions/get", { count: 1, offset: 0, country_codes: ["US"] }); }
    catch (e: any) { return res.status(400).json({ message: `Plaid didn't accept those keys${env === "production" ? " for Production" : " for Sandbox"}: ${e?.message || ""}`.trim() }); }
    await deps.saveSetting(PLAID_KEY, JSON.stringify({ clientId, secret: encryptSecret(secret, deps.key), env }));
    res.json({ ok: true, message: "Saved. Bank connections are on." });
  });

  if (deps.sweep) {
    let running = false;
    const timer = setInterval(() => {
      if (running) return;
      running = true;
      void syncAllBanks(deps).catch((e) => console.error("[arise-bank] sync:", e?.message)).finally(() => { running = false; });
    }, 6 * 3600e3);
    timer.unref?.();
  }
}

/** The key that protects Plaid access tokens and the admin's Plaid secret. */
export function bankKey(env: Record<string, string | undefined> = process.env): Buffer {
  const source = env.MAILBOX_ENCRYPTION_KEY || env.SUPABASE_SERVICE_ROLE_KEY || "";
  if (!source) throw new Error("No secret available to protect bank connections");
  return Buffer.from(crypto.hkdfSync("sha256", source, "arise-bank", "plaid-tokens-v1", 32));
}
