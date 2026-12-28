// Plugins people make and sell in the Plugin Gallery (the rules and money are explained in shared/creatorStore.ts).
// Everything is small JSON in the settings table (server/fitKv.ts):
//   creator:plugin:<id>      a plugin               creator:index           [id, owner, status] of every plugin
//   creator:me:<uid>         handle, bio, follows, blocked                 creator:handle:<h> → uid
//   creator:wallet:<uid>     credits and their history                     creator:tx:<id>   an Apple or card purchase, counted once
//   creator:owned:<uid>      plugins someone has                           creator:records:<uid>:<id>  what they keep in one
//   creator:earn:<uid>       a creator's earnings, sales and payouts       creator:connect:<uid>  their Stripe payout account
//   creator:reviews:<id>     ratings and reviews                           creator:followers:<uid>  how many follow them
// A template's files (kind "files", Dec 10, 2026) are in the private "creator-files" Storage bucket at
// u/<maker's id>/<random>.<ext>, put there by the maker's browser through a signed upload link and fetched through
// short signed links only by the maker, people who got the template, and admins checking it.
// Students can't buy, sell or use plugins people make. Admins check every plugin before it's listed.
import { randomBytes, randomUUID } from "node:crypto";
import type { Express, RequestHandler } from "express";
import {
  CREDIT_PACKS, FOUNDERS_SPECIAL, PAYOUT_MIN_CENTS, TIP_CHOICES, bundlePrice, sellerGets, cleanCreatorDef, cleanHandle, cleanIconImg, cleanSite, cleanPrice, CREATOR_COLORS, creatorCut, creatorFileProblem, fileExt, isCreatorId, packOfProduct, publicDef, rating, shelf, toKitDef,
  type CreatorDef, type CreatorPlugin, type Shelf,
} from "../shared/creatorStore";
import { cleanKit } from "../shared/pluginKit";
import { cleanRecords as cleanMakerRecords } from "../shared/pluginMaker";
import { APPLE_APPS, AppleVerifyError, verifyAppleJws, type AppleTransaction, type VerifyOptions } from "./appleStore";
import { createSupabaseKv, type FitKv } from "./fitKv";

/** Where template files are kept (Supabase Storage; tests pass their own). */
export type CreatorFiles = {
  uploadUrl(key: string): Promise<string>;
  /** A short link that downloads the file under its own name. */
  downloadUrl(key: string, name: string): Promise<string>;
};
export const CREATOR_FILES_BUCKET = "creator-files";
export function supabaseCreatorFiles(): CreatorFiles {
  let ready: Promise<unknown> | null = null;
  const from = async () => {
    const db = (await import("./supabase")).getAdminSupabase();
    await (ready ??= Promise.resolve(db.storage.createBucket(CREATOR_FILES_BUCKET, { public: false, fileSizeLimit: "50MB" })).catch(() => null));
    return db.storage.from(CREATOR_FILES_BUCKET);
  };
  return {
    async uploadUrl(key) { const { data, error } = await (await from()).createSignedUploadUrl(key); if (error || !data) throw error ?? new Error("no upload link"); return data.signedUrl; },
    async downloadUrl(key, name) { const { data, error } = await (await from()).createSignedUrl(key, 3600, { download: name }); if (error || !data) throw error ?? new Error("no download link"); return data.signedUrl; },
  };
}

/** What a visitor to arisetodo.com/plugin-store/ sees of the Marketplace (Dec 10, 2026): each listed plugin and
 *  template, made safe the same way as the gallery (publicDef: file names and sizes, never where files are kept or the
 *  Google link), newest first, without signing in. */
export type PublicMarketItem = {
  id: string; name: string; tagline: string; description: string; features: string[]; icon: string; color: string; category: string;
  handle: string; cents: number; kind: string; files: { name: string; size: number }[]; linkKind: string; buyers: number; rating: number;
};
export async function publicMarket(kv: FitKv = createSupabaseKv(), max = 300): Promise<PublicMarketItem[]> {
  const idx = ((await kv.get("creator:index")) as { id: string; status: string }[] | null) ?? [];
  const live = idx.filter((x) => x.status === "live" && isCreatorId(x.id)).slice(-max);
  const all = (await Promise.all(live.map((x) => kv.get(`creator:plugin:${x.id}`) as Promise<CreatorPlugin | null>))).filter((p): p is CreatorPlugin => !!p && p.status === "live");
  return all.sort((a, b) => (b.publishedAt ?? 0) - (a.publishedAt ?? 0)).map((p) => {
    const d = publicDef(p.def);
    return { id: p.id, name: d.name, tagline: d.tagline, description: d.description, features: d.features, icon: d.icon, color: d.color, category: d.category,
      handle: p.handle, cents: p.price, kind: d.kind, files: (d.files ?? []).map((f) => ({ name: f.name, size: f.size })), linkKind: d.linkKind ?? "", buyers: p.buyers, rating: rating(p) };
  });
}

export type CreatorDeps = {
  kv?: FitKv;
  files?: CreatorFiles;
  stripeKey?: () => Promise<string>;
  appUrl?: string;
  isAdmin?: (req: any) => boolean;
  /** A note to the admin's phones when something is sent to be checked (the owner, Dec 22, 2026). */
  notifyAdmins?: (message: { title: string; body: string; url: string; tag: string }) => Promise<unknown>;
  appleVerify?: VerifyOptions;
  fetch?: typeof fetch;
  now?: () => number;
};
type Me = { handle: string; bio: string; follows: number[]; blocked: number[]; createdAt: number; about?: string; avatar?: string; site?: string; color?: string };
type Wallet = { credits: number; log: { at: number; credits: number; what: string }[] };
type Earn = { cents: number; total: number; sales: { at: number; plugin: string; name: string; credits: number; cents: number; tip?: boolean }[]; payouts: { at: number; cents: number; id: string }[] };
type Review = { uid: number; handle: string; stars: number; text: string; at: number; reply?: string };
type Index = { id: string; owner: number; status: CreatorPlugin["status"] }[];

class Refused extends Error { constructor(message: string, public status = 400) { super(message); } }
const SITE = "https://arisetodo.com";
const stripeForm = (o: Record<string, unknown>, prefix = ""): string[] =>
  Object.entries(o).flatMap(([k, v]) => { const key = prefix ? `${prefix}[${k}]` : k; return v && typeof v === "object" ? stripeForm(v as Record<string, unknown>, key) : v === undefined ? [] : [`${encodeURIComponent(key)}=${encodeURIComponent(String(v))}`]; });

export function registerCreatorRoutes(app: Express, auth: RequestHandler, deps: CreatorDeps = {}) {
  const kv = deps.kv ?? createSupabaseKv();
  const now = deps.now ?? Date.now;
  const doFetch = deps.fetch ?? fetch;
  let chain: Promise<unknown> = Promise.resolve();
  /** One change at a time, so two purchases at once can't spend the same credits. */
  const serial = <T,>(fn: () => Promise<T>): Promise<T> => { const run = chain.then(fn, fn); chain = run.catch(() => {}); return run; };
  const K = {
    plugin: (id: string) => `creator:plugin:${id}`, index: "creator:index", me: (u: number) => `creator:me:${u}`, handle: (h: string) => `creator:handle:${h}`,
    wallet: (u: number) => `creator:wallet:${u}`, tx: (t: string) => `creator:tx:${t}`, owned: (u: number) => `creator:owned:${u}`, records: (u: number, id: string) => `creator:records:${u}:${id}`,
    earn: (u: number) => `creator:earn:${u}`, connect: (u: number) => `creator:connect:${u}`, reviews: (id: string) => `creator:reviews:${id}`, followers: (u: number) => `creator:followers:${u}`,
    appleToken: (u: number) => `creator:apple-token:${u}`, appleTokenOwner: (t: string) => `creator:apple-owner:${t}`, pend: (u: number) => `creator:pend:${u}`,
    buyPend: (u: number) => `creator:buy-pend:${u}`,
  };
  const get = async <T,>(k: string, d: T): Promise<T> => ((await kv.get(k)) as T) ?? d;
  const wrap = (fn: (req: any, res: any) => Promise<unknown>) => async (req: any, res: any) => {
    try { res.set?.("Cache-Control", "no-store"); res.json(await fn(req, res)); }
    catch (e: any) { if (e instanceof Refused) res.status(e.status).json({ message: e.message }); else { console.error("[creator]", e?.message || e); res.status(500).json({ message: "Something went wrong. Nothing was charged." }); } }
  };
  const uid = (req: any) => { const id = Number(req.user?.id); if (!id || req.adminPreview) throw new Refused("Sign in to your own account.", 403); return id; };
  const adult = (req: any) => { const id = uid(req); if (req.user?.role === "student" || !req.user?.role) throw new Refused("Plugins people make aren't available on student accounts.", 403); return id; };
  const isAdmin = (req: any) => !!deps.isAdmin?.(req);

  const meOf = (u: number) => get<Me | null>(K.me(u), null);
  const pluginOf = (id: string) => (isCreatorId(id) ? get<CreatorPlugin | null>(K.plugin(id), null) : Promise.resolve(null));
  const savePlugin = async (p: CreatorPlugin) => {
    await kv.set(K.plugin(p.id), p);
    const idx = await get<Index>(K.index, []);
    const at = idx.findIndex((x) => x.id === p.id);
    const row = { id: p.id, owner: p.owner, status: p.status };
    if (at < 0) idx.push(row); else idx[at] = row;
    await kv.set(K.index, idx);
  };
  const allPlugins = async (status?: CreatorPlugin["status"][]) => {
    const idx = await get<Index>(K.index, []);
    const ids = idx.filter((x) => !status || status.includes(x.status)).map((x) => x.id);
    return (await Promise.all(ids.map((id) => pluginOf(id)))).filter((p): p is CreatorPlugin => !!p);
  };
  const owns = async (u: number, id: string) => (await get<{ id: string }[]>(K.owned(u), [])).some((o) => o.id === id);
  /** What a buyer sees: the listed version, its creator, rating and price. */
  const view = (p: CreatorPlugin, extra: Record<string, unknown> = {}, full = false) => ({
    id: p.id, handle: p.handle, def: full ? p.def : publicDef(p.def), price: p.price, status: p.status, buyers: p.buyers, rating: rating(p), ratings: p.ratingCount, publishedAt: p.publishedAt ?? null, kit: toKitDef(p.id, p.def), ...extra,
  });

  // ——— You as a creator ———————————————————————————————————————————————————————————————————————————————————
  app.get("/api/creator/me", auth, wrap(async (req) => {
    const u = adult(req);
    const [me, wallet, earn, connect, mine] = await Promise.all([meOf(u), get<Wallet>(K.wallet(u), { credits: 0, log: [] }), get<Earn>(K.earn(u), { cents: 0, total: 0, sales: [], payouts: [] }), get<any>(K.connect(u), null), allPlugins()]);
    const owned = await get<{ id: string; at: number }[]>(K.owned(u), []);
    return {
      me, credits: wallet.credits, history: wallet.log.slice(0, 30), earnings: { ...earn, sales: earn.sales.slice(0, 50) }, payouts: { started: !!connect?.account, ready: !!connect?.ready, min: PAYOUT_MIN_CENTS, configured: !!(await deps.stripeKey?.().catch(() => "")) },
      mine: mine.filter((p) => p.owner === u && p.status !== "removed").map((p) => ({ ...view(p, {}, true), pending: p.pending ?? null, note: p.note ?? "" })),
      owned: owned.map((o) => o.id), packs: CREDIT_PACKS, founders: FOUNDERS_SPECIAL,
    };
  }));
  app.put("/api/creator/me", auth, wrap(async (req) => {
    const u = adult(req);
    const handle = cleanHandle(req.body?.handle);
    if (!handle) throw new Refused("Pick a name of 3 to 20 letters, numbers, dots or underscores.");
    return serial(async () => {
      const me = (await meOf(u)) ?? { handle: "", bio: "", follows: [], blocked: [], createdAt: now() };
      if (handle !== me.handle) {
        const taken = Number(await kv.get(K.handle(handle)));
        if (taken && taken !== u) throw new Refused("That name is taken. Try another.", 409);
        if (me.handle) await kv.set(K.handle(me.handle), null);
        await kv.set(K.handle(handle), u);
      }
      // Their page (Dec 10, 2026): a line, a longer "about", a picture, a color and a link to their own site or shop.
      const has = (k: string) => req.body && Object.prototype.hasOwnProperty.call(req.body, k);
      const about = has("about") ? String(req.body.about ?? "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, 800) : me.about ?? "";
      const next: Me = {
        ...me, handle, bio: String(req.body?.bio ?? me.bio).replace(/\s+/g, " ").trim().slice(0, 160), about,
        avatar: has("avatar") ? cleanIconImg(req.body.avatar) : me.avatar ?? "",
        site: has("site") ? cleanSite(req.body.site) : me.site ?? "",
        color: has("color") ? ((CREATOR_COLORS as readonly string[]).includes(req.body.color) ? req.body.color : CREATOR_COLORS[0]) : me.color ?? CREATOR_COLORS[0],
      };
      await kv.set(K.me(u), next);
      // The new name shows on their plugins too.
      for (const p of (await allPlugins()).filter((p) => p.owner === u && p.handle !== handle)) await savePlugin({ ...p, handle });
      return { me: next };
    });
  }));

  // ——— Making and sending a plugin for review ——————————————————————————————————————————————————————————————
  /** A template keeps only files its maker put up (their own u/<id>/ folder). */
  const ownFiles = (def: CreatorDef, u: number): CreatorDef => (def.kind === "files" ? { ...def, files: (def.files ?? []).filter((f) => f.key.startsWith(`u/${u}/`)) } : def);
  const files = deps.files ?? supabaseCreatorFiles();
  const uploads = new Map<number, number[]>();
  /** Somewhere to put one of a template's files. Body { name, size }. Up to 60 an hour. */
  app.post("/api/creator/upload-url", auth, wrap(async (req) => {
    const u = adult(req);
    if (!(await meOf(u))?.handle) throw new Refused("Pick your creator name first.");
    const name = String(req.body?.name ?? "").trim().slice(0, 120);
    const size = Math.round(Number(req.body?.size) || 0);
    const problem = creatorFileProblem(name, size);
    if (problem) throw new Refused(problem);
    const recent = (uploads.get(u) ?? []).filter((t) => t > now() - 3_600_000);
    if (recent.length >= 60) throw new Refused("That's a lot of files in an hour. Try again a little later.", 429);
    uploads.set(u, [...recent, now()]);
    const key = `u/${u}/${randomBytes(8).toString("hex")}.${fileExt(name)}`;
    return { url: await files.uploadUrl(key), key };
  }));
  /** A template's files as short download links, and its Google copy link: for its maker, people who got it, and
   *  admins (?pending=1: the change waiting for the check). */
  app.get("/api/creator/files/:id", auth, wrap(async (req) => {
    const u = uid(req); const id = String(req.params.id);
    const p = await pluginOf(id);
    const admin = isAdmin(req);
    if (!p || (p.owner !== u && !admin && !(req.user?.role !== "student" && (await owns(u, id))))) throw new Refused("Get this template first.", 403);
    const def = (p.owner === u || (admin && req.query.pending === "1")) ? p.pending?.def ?? p.def : p.def;
    if (def.kind !== "files") return { files: [], link: "" };
    const out = await Promise.all((def.files ?? []).map(async (f) => ({ name: f.name, size: f.size, url: await files.downloadUrl(f.key, f.name).catch(() => "") })));
    return { files: out, link: def.link ?? "", linkKind: def.linkKind ?? "" };
  }));

  app.post("/api/creator/plugins", auth, wrap(async (req) => {
    const u = adult(req);
    const me = await meOf(u);
    if (!me?.handle) throw new Refused("Pick your creator name first.");
    const mine = (await allPlugins()).filter((p) => p.owner === u && p.status !== "removed");
    if (mine.length >= 50) throw new Refused("You can have up to 50 plugins.");
    const def = ownFiles(cleanCreatorDef(req.body?.def).def, u);
    const p: CreatorPlugin = { id: `u-${randomBytes(6).toString("hex")}`, owner: u, handle: me.handle, def, price: cleanPrice(req.body?.price), status: "draft", createdAt: now(), updatedAt: now(), buyers: 0, ratingSum: 0, ratingCount: 0, reports: [] };
    await serial(() => savePlugin(p));
    return { plugin: view(p, {}, true) };
  }));
  app.put("/api/creator/plugins/:id", auth, wrap(async (req) => {
    const u = adult(req);
    return serial(async () => {
      const p = await pluginOf(String(req.params.id));
      if (!p || p.owner !== u || p.status === "removed") throw new Refused("That plugin wasn't found.", 404);
      const def = ownFiles(cleanCreatorDef(req.body?.def).def, u);
      const price = cleanPrice(req.body?.price);
      // A listed plugin keeps selling as it is while the change waits for Arise's check.
      const next: CreatorPlugin = p.status === "live" || p.status === "hidden" ? { ...p, pending: { def, price }, updatedAt: now() } : { ...p, def, price, status: p.status === "review" ? "draft" : p.status, updatedAt: now() };
      await savePlugin(next);
      return { plugin: { ...view(next, {}, true), pending: next.pending ?? null } };
    });
  }));
  app.post("/api/creator/plugins/:id/submit", auth, wrap(async (req) => {
    const u = adult(req);
    return serial(async () => {
      const p = await pluginOf(String(req.params.id));
      if (!p || p.owner !== u || p.status === "removed") throw new Refused("That plugin wasn't found.", 404);
      const { problems } = cleanCreatorDef(p.pending?.def ?? p.def);
      if (problems.length) throw new Refused(`Before it can be checked, it needs ${problems.join(", ")}.`);
      if (p.price > 0 && !(await get<any>(K.connect(u), null))?.account) throw new Refused("To sell it, set up payouts first so we can pay you. Or make it free.");
      // The admin is the one who checks: the admin's own plugin goes live for everyone at once, with no queue
      // (the owner, Dec 28, 2026: new plugins "pushed directly to the users' app", no app update).
      if (isAdmin(req)) {
        const live: CreatorPlugin = { ...p, ...(p.pending ? { def: p.pending.def, price: p.pending.price, pending: null } : {}), status: "live", note: "", publishedAt: p.publishedAt ?? now(), updatedAt: now() };
        await savePlugin(live);
        return { plugin: view(live), message: "It's live in the Plugin Store for everyone now." };
      }
      const next: CreatorPlugin = p.status === "live" || p.status === "hidden" ? { ...p, updatedAt: now() } : { ...p, status: "review", note: "", updatedAt: now() };
      await savePlugin(next);
      const def = p.pending?.def ?? p.def;
      void Promise.resolve(deps.notifyAdmins?.({ title: def.kind === "maker" ? "A plugin to check" : "Something to check in the Marketplace", body: `@${p.handle} sent ${def.name}${p.status === "live" ? " (a change)" : ""} to be checked.`,
        url: def.kind === "maker" ? "/#/lifehub?go=pro&app=plugin-maker&maker=check" : "/#/lifehub?go=store", tag: `creator-check-${p.id}` })).catch(() => {});
      return { plugin: view(next), message: "Sent to Arise for a check. Most are done within a day." };
    });
  }));
  app.delete("/api/creator/plugins/:id", auth, wrap(async (req) => {
    const u = uid(req);
    return serial(async () => {
      const p = await pluginOf(String(req.params.id));
      if (!p || (p.owner !== u && !isAdmin(req))) throw new Refused("That plugin wasn't found.", 404);
      await savePlugin({ ...p, status: "removed", pending: null, updatedAt: now() });
      return { ok: true, message: "Taken down. People who already have it keep it." };
    });
  }));

  // ——— The gallery ————————————————————————————————————————————————————————————————————————————————————————
  app.get("/api/creator/gallery", auth, wrap(async (req) => {
    const u = adult(req);
    const me = await meOf(u);
    const which = (["trending", "paid", "free", "new"].includes(String(req.query.shelf)) ? req.query.shelf : "trending") as Shelf;
    const q = String(req.query.q || "").trim().toLowerCase().slice(0, 60);
    let list = shelf(await allPlugins(["live"]), which, now()).filter((p) => !me?.blocked.includes(p.owner));
    if (q) list = list.filter((p) => `${p.def.name} ${p.def.tagline} ${p.handle} ${p.def.category}`.toLowerCase().includes(q));
    const owned = new Set((await get<{ id: string }[]>(K.owned(u), [])).map((o) => o.id));
    return { plugins: list.slice(0, 60).map((p) => view(p, { owned: owned.has(p.id) || p.owner === u })) };
  }));
  app.get("/api/creator/plugins/:id", auth, wrap(async (req) => {
    const u = adult(req);
    const p = await pluginOf(String(req.params.id));
    if (!p || (p.status !== "live" && p.owner !== u && !isAdmin(req) && !(await owns(u, p.id)))) throw new Refused("That plugin isn't available.", 404);
    const reviews = (await get<Review[]>(K.reviews(p.id), [])).slice(0, 30).map(({ uid: _u, ...r }) => r);
    return { plugin: view(p, { owned: p.owner === u || (await owns(u, p.id)), mine: p.owner === u }), reviews };
  }));
  /** Get a plugin: free ones right away, paid ones with credits (70% to the creator). */
  app.post("/api/creator/plugins/:id/get", auth, wrap(async (req) => {
    const u = adult(req);
    return serial(async () => {
      const p = await pluginOf(String(req.params.id));
      if (!p || p.status !== "live") throw new Refused("That plugin isn't available.", 404);
      if (p.owner === u || (await owns(u, p.id))) return { owned: true, credits: (await get<Wallet>(K.wallet(u), { credits: 0, log: [] })).credits };
      const wallet = await get<Wallet>(K.wallet(u), { credits: 0, log: [] });
      if (wallet.credits < p.price) throw new Refused(`You need ${p.price - wallet.credits} more credits for this one.`, 402);
      if (p.price > 0) {
        await kv.set(K.wallet(u), { credits: wallet.credits - p.price, log: [{ at: now(), credits: -p.price, what: `Bought ${p.def.name}` }, ...wallet.log].slice(0, 200) });
        const earn = await get<Earn>(K.earn(p.owner), { cents: 0, total: 0, sales: [], payouts: [] });
        const cents = creatorCut(p.price);
        await kv.set(K.earn(p.owner), { ...earn, cents: earn.cents + cents, total: earn.total + cents, sales: [{ at: now(), plugin: p.id, name: p.def.name, credits: p.price, cents }, ...earn.sales].slice(0, 500) });
      }
      const owned = await get<{ id: string; at: number; credits: number }[]>(K.owned(u), []);
      await kv.set(K.owned(u), [{ id: p.id, at: now(), credits: p.price }, ...owned].slice(0, 2000));
      await savePlugin({ ...p, buyers: p.buyers + 1 });
      return { owned: true, credits: wallet.credits - p.price };
    });
  }));
  app.post("/api/creator/plugins/:id/review", auth, wrap(async (req) => {
    const u = adult(req);
    return serial(async () => {
      const p = await pluginOf(String(req.params.id));
      if (!p || !(await owns(u, p.id))) throw new Refused("Get the plugin before you rate it.", 403);
      const stars = Math.round(Number(req.body?.stars));
      if (!(stars >= 1 && stars <= 5)) throw new Refused("Pick 1 to 5 stars.");
      const me = await meOf(u);
      const list = await get<Review[]>(K.reviews(p.id), []);
      const had = list.find((r) => r.uid === u);
      const r: Review = { uid: u, handle: me?.handle || "someone", stars, text: String(req.body?.text ?? "").replace(/\s+/g, " ").trim().slice(0, 500), at: now() };
      await kv.set(K.reviews(p.id), [r, ...list.filter((x) => x.uid !== u)].slice(0, 1000));
      await savePlugin({ ...p, ratingSum: p.ratingSum - (had?.stars ?? 0) + stars, ratingCount: p.ratingCount + (had ? 0 : 1) });
      return { ok: true };
    });
  }));
  /** Anyone can report a plugin; three reports hide it until an admin looks. */
  app.post("/api/creator/plugins/:id/report", auth, wrap(async (req) => {
    const u = uid(req);
    return serial(async () => {
      const p = await pluginOf(String(req.params.id));
      if (!p) throw new Refused("That plugin wasn't found.", 404);
      if (!p.reports.includes(u)) {
        const reports = [...p.reports, u];
        await savePlugin({ ...p, reports, status: p.status === "live" && reports.length >= 3 ? "hidden" : p.status, note: `Reported: ${String(req.body?.reason ?? "").slice(0, 200)}` });
      }
      return { ok: true, message: "Thanks. Arise will take a look." };
    });
  }));
  app.post("/api/creator/block/:uid", auth, wrap(async (req) => {
    const u = adult(req); const them = Number(req.params.uid);
    if (!them || them === u) throw new Refused("Who?");
    return serial(async () => {
      const me = (await meOf(u)) ?? { handle: "", bio: "", follows: [], blocked: [], createdAt: now() };
      const blocked = req.body?.on === false ? me.blocked.filter((x) => x !== them) : [...new Set([...me.blocked, them])];
      await kv.set(K.me(u), { ...me, blocked, follows: me.follows.filter((x) => !blocked.includes(x)) });
      return { blocked: blocked.includes(them) };
    });
  }));

  // ——— Creator pages: follow and tip ———————————————————————————————————————————————————————————————————————
  const ownerOfHandle = async (h: string) => { const handle = cleanHandle(h); const n = handle ? Number(await kv.get(K.handle(handle))) : 0; if (!n) throw new Refused("That creator wasn't found.", 404); return n; };
  app.get("/api/creator/c/:handle", auth, wrap(async (req) => {
    const u = adult(req);
    const owner = await ownerOfHandle(String(req.params.handle));
    const [them, me, followers] = await Promise.all([meOf(owner), meOf(u), get<number>(K.followers(owner), 0)]);
    const plugins = (await allPlugins(["live"])).filter((p) => p.owner === owner);
    const owned = new Set((await get<{ id: string }[]>(K.owned(u), [])).map((o) => o.id));
    return { uid: owner, handle: them?.handle ?? "", bio: them?.bio ?? "", about: them?.about ?? "", avatar: them?.avatar ?? "", site: them?.site ?? "", color: them?.color ?? "", since: them?.createdAt ?? null, followers, following: !!me?.follows.includes(owner), blocked: !!me?.blocked.includes(owner), plugins: plugins.map((p) => view(p, { owned: owned.has(p.id) || p.owner === u })), tips: TIP_CHOICES };
  }));
  app.post("/api/creator/c/:handle/follow", auth, wrap(async (req) => {
    const u = adult(req); const owner = await ownerOfHandle(String(req.params.handle));
    return serial(async () => {
      const me = (await meOf(u)) ?? { handle: "", bio: "", follows: [], blocked: [], createdAt: now() };
      const on = req.body?.on !== false;
      const was = me.follows.includes(owner);
      if (on === was) return { following: was, followers: await get<number>(K.followers(owner), 0) };
      await kv.set(K.me(u), { ...me, follows: on ? [...me.follows, owner].slice(-2000) : me.follows.filter((x) => x !== owner) });
      const n = Math.max(0, (await get<number>(K.followers(owner), 0)) + (on ? 1 : -1));
      await kv.set(K.followers(owner), n);
      return { following: on, followers: n };
    });
  }));
  app.post("/api/creator/c/:handle/tip", auth, wrap(async (req) => {
    const u = adult(req); const owner = await ownerOfHandle(String(req.params.handle));
    const credits = Number(req.body?.credits);
    if (!(TIP_CHOICES as readonly number[]).includes(credits)) throw new Refused("Pick a tip.");
    if (owner === u) throw new Refused("You can't tip yourself.");
    return serial(async () => {
      const wallet = await get<Wallet>(K.wallet(u), { credits: 0, log: [] });
      if (wallet.credits < credits) throw new Refused(`You need ${credits - wallet.credits} more credits for that tip.`, 402);
      const them = await meOf(owner);
      await kv.set(K.wallet(u), { credits: wallet.credits - credits, log: [{ at: now(), credits: -credits, what: `Tip for @${them?.handle ?? "a creator"}` }, ...wallet.log].slice(0, 200) });
      const earn = await get<Earn>(K.earn(owner), { cents: 0, total: 0, sales: [], payouts: [] });
      const cents = creatorCut(credits);
      await kv.set(K.earn(owner), { ...earn, cents: earn.cents + cents, total: earn.total + cents, sales: [{ at: now(), plugin: "", name: "Tip", credits, cents, tip: true }, ...earn.sales].slice(0, 500) });
      return { ok: true, credits: wallet.credits - credits };
    });
  }));

  /** A creator's bundle: several of their paid plugins at once, 15% off two, 30% off three or more. */
  app.post("/api/creator/c/:handle/bundle", auth, wrap(async (req) => {
    const u = adult(req); const owner = await ownerOfHandle(String(req.params.handle));
    if (owner === u) throw new Refused("These are your own plugins.");
    const asked: string[] = Array.isArray(req.body?.ids) ? Array.from(new Set<string>(req.body.ids.map(String))).slice(0, 20) : [];
    return serial(async () => {
      const owned = await get<{ id: string; at: number; credits: number }[]>(K.owned(u), []);
      const have = new Set(owned.map((o) => o.id));
      const picked = (await Promise.all(asked.map((id) => pluginOf(id)))).filter((p): p is CreatorPlugin => !!p && p.owner === owner && p.status === "live" && p.price > 0 && !have.has(p.id));
      if (picked.length < 2) throw new Refused("Pick at least 2 of their paid plugins you don't have yet.");
      const { price, full } = bundlePrice(picked.map((p) => p.price));
      const wallet = await get<Wallet>(K.wallet(u), { credits: 0, log: [] });
      if (wallet.credits < price) throw new Refused(`You need ${price - wallet.credits} more credits for this bundle.`, 402);
      const names = picked.map((p) => p.def.name).join(", ");
      await kv.set(K.wallet(u), { credits: wallet.credits - price, log: [{ at: now(), credits: -price, what: `Bundle: ${names}`.slice(0, 120) }, ...wallet.log].slice(0, 200) });
      const earn = await get<Earn>(K.earn(owner), { cents: 0, total: 0, sales: [], payouts: [] });
      const cents = creatorCut(price);
      await kv.set(K.earn(owner), { ...earn, cents: earn.cents + cents, total: earn.total + cents, sales: [{ at: now(), plugin: picked[0].id, name: `Bundle: ${names}`.slice(0, 120), credits: price, cents }, ...earn.sales].slice(0, 500) });
      await kv.set(K.owned(u), [...picked.map((p, i) => ({ id: p.id, at: now(), credits: i === 0 ? price : 0 })), ...owned].slice(0, 2000));
      for (const p of picked) await savePlugin({ ...p, buyers: p.buyers + 1 });
      return { owned: picked.map((p) => p.id), credits: wallet.credits - price, price, saved: full - price };
    });
  }));

  // ——— Using a plugin you have: what you keep in it, on every device ————————————————————————————————————————————
  app.get("/api/creator/records/:id", auth, wrap(async (req) => {
    const u = adult(req); const id = String(req.params.id);
    const p = await pluginOf(id);
    if (!p || (p.owner !== u && !(await owns(u, id)))) throw new Refused("Get this plugin first.", 403);
    // A Plugin Maker plugin keeps its own kind of records (shared/pluginMaker.ts), and comes with the plugin itself.
    if (p.def.kind === "maker") return { records: cleanMakerRecords(await get<unknown>(K.records(u, id), [])), kit: toKitDef(p.id, p.def), kind: p.def.kind, maker: p.def.maker };
    return { records: cleanKit(await get<unknown>(K.records(u, id), [])).filter((r) => r.plugin === id), kit: toKitDef(p.id, p.def), kind: p.def.kind };
  }));
  app.put("/api/creator/records/:id", auth, wrap(async (req) => {
    const u = adult(req); const id = String(req.params.id);
    const p = await pluginOf(id);
    if (!p || (p.owner !== u && !(await owns(u, id)))) throw new Refused("Get this plugin first.", 403);
    const records = p.def.kind === "maker" ? cleanMakerRecords(req.body?.records) : cleanKit(req.body?.records, 3000).filter((r) => r.plugin === id);
    if (p.def.kind === "maker" && Buffer.byteLength(JSON.stringify(records)) > 4_000_000) throw new Refused("This plugin is full. Delete some photos or older things to save more.", 413);
    await kv.set(K.records(u, id), records);
    return { ok: true, count: records.length };
  }));

  // ——— Credits: Apple in the iPhone app, a card on the website ——————————————————————————————————————————————————
  const addCredits = (u: number, tx: string, credits: number, what: string) => serial(async () => {
    if (await kv.get(K.tx(tx))) return { added: 0, credits: (await get<Wallet>(K.wallet(u), { credits: 0, log: [] })).credits };
    const wallet = await get<Wallet>(K.wallet(u), { credits: 0, log: [] });
    const next = { credits: wallet.credits + credits, log: [{ at: now(), credits, what }, ...wallet.log].slice(0, 200) };
    await kv.set(K.wallet(u), next);
    await kv.set(K.tx(tx), { u, credits, at: now() });
    return { added: credits, credits: next.credits };
  });
  app.get("/api/credits/apple-token", auth, wrap(async (req) => {
    const u = adult(req);
    return serial(async () => {
      let t = await kv.get(K.appleToken(u));
      if (!t) { t = randomUUID().toLowerCase(); await kv.set(K.appleToken(u), t); await kv.set(K.appleTokenOwner(String(t)), u); }
      return { token: t };
    });
  }));
  /** Apple's signed purchases of a credit pack. Each is counted once, for the account that bought it. */
  app.post("/api/credits/apple", auth, wrap(async (req) => {
    const u = adult(req);
    const list: unknown[] = Array.isArray(req.body?.transactions) ? req.body.transactions.slice(0, 10) : [];
    let added = 0, credits = (await get<Wallet>(K.wallet(u), { credits: 0, log: [] })).credits;
    for (const jws of list) {
      let t: AppleTransaction;
      try { t = verifyAppleJws<AppleTransaction>(jws, { now: now(), ...(deps.appleVerify ?? {}) }); } catch (e) { if (e instanceof AppleVerifyError) continue; throw e; }
      const pack = packOfProduct(t.productId);
      if (!pack || !(APPLE_APPS as readonly string[]).includes(t.bundleId) || t.productId !== `${t.bundleId}.credits.${pack.id}` || t.revocationDate) continue;
      if (t.appAccountToken) { const owner = Number(await kv.get(K.appleTokenOwner(String(t.appAccountToken).toLowerCase()))); if (owner && owner !== u) throw new Refused("That purchase belongs to a different Arise account.", 403); }
      const r = await addCredits(u, `apple:${t.transactionId}`, pack.credits, `${pack.credits} credits from the App Store`);
      added += r.added; credits = r.credits;
    }
    return { added, credits };
  }));
  async function stripe(method: "GET" | "POST", path: string, params?: Record<string, unknown>): Promise<any> {
    const key = (await deps.stripeKey?.().catch(() => "")) || "";
    if (!key) throw new Refused("Card payments aren't set up yet. Try again soon.", 409);
    const res = await doFetch(`https://api.stripe.com/v1${path}`, { method, headers: { Authorization: `Bearer ${key}`, ...(method === "POST" ? { "Content-Type": "application/x-www-form-urlencoded" } : {}) }, body: method === "POST" && params ? stripeForm(params).join("&") : undefined });
    const data: any = await res.json().catch(() => ({}));
    if (!res.ok) { console.error("[creator] Stripe refused", res.status, data?.error?.code); throw new Refused("The payment service couldn't do that. Nothing was charged.", 502); }
    return data;
  }
  const back = (req: any) => {
    const asked = String(req.body?.returnTo || "");
    try { const x = new URL(asked); if (x.protocol === "https:" && [new URL(deps.appUrl || SITE).host, "arisetodo.com", "www.arisetodo.com", "todosuperapp.com", "www.todosuperapp.com"].includes(x.host)) return x.origin + x.pathname; } catch { /* default */ }
    return (deps.appUrl || SITE).replace(/\/$/, "") + "/";
  };
  /** A card checkout for a pack (the website; the iPhone app sells packs with Apple). */
  app.post("/api/credits/checkout", auth, wrap(async (req) => {
    const u = adult(req);
    const pack = CREDIT_PACKS.find((p) => p.id === String(req.body?.pack));
    if (!pack) throw new Refused("Pick a pack.");
    const base = back(req);
    const s = await stripe("POST", "/checkout/sessions", {
      mode: "payment", client_reference_id: String(u), success_url: `${base}?credits={CHECKOUT_SESSION_ID}`, cancel_url: base,
      line_items: { 0: { quantity: 1, price_data: { currency: "usd", unit_amount: pack.cents, product_data: { name: `${pack.credits} Arise Credits`, description: "For plugins people make in the Plugin Gallery" } } } },
      metadata: { arise_credits: String(pack.credits), arise_user: String(u) },
    });
    const pend = await get<{ sid: string; at: number }[]>(K.pend(u), []);
    await kv.set(K.pend(u), [{ sid: String(s.id), at: now() }, ...pend].slice(0, 20));
    return { url: s.url };
  }));
  const settleCard = async (u: number, sid: string) => {
    const s = await stripe("GET", `/checkout/sessions/${encodeURIComponent(sid)}`);
    if (String(s?.metadata?.arise_user) !== String(u)) throw new Refused("That payment belongs to someone else.", 403);
    if (s?.status !== "complete" || s?.payment_status !== "paid") return null;
    const credits = CREDIT_PACKS.find((p) => p.credits === Number(s?.metadata?.arise_credits))?.credits ?? 0;
    return credits ? addCredits(u, `card:${sid}`, credits, `${credits} credits by card`) : null;
  };
  app.post("/api/credits/confirm", auth, wrap(async (req) => {
    const u = adult(req); const sid = String(req.body?.session || "");
    if (!/^cs_[A-Za-z0-9_]{8,200}$/.test(sid)) throw new Refused("That payment wasn't found.");
    const r = await settleCard(u, sid);
    if (!r) throw new Refused("The payment hasn't gone through yet.", 409);
    await kv.set(K.pend(u), (await get<{ sid: string; at: number }[]>(K.pend(u), [])).filter((p) => p.sid !== sid));
    return r;
  }));
  /** Card checkouts that never came back to the app (closed the tab): counted the next time credits are looked at. */
  app.get("/api/credits", auth, wrap(async (req) => {
    const u = adult(req);
    const pend = await get<{ sid: string; at: number }[]>(K.pend(u), []);
    if (pend.length) {
      const keep: typeof pend = [];
      for (const p of pend) { if (now() - p.at > 2 * 864e5) continue; const r = await settleCard(u, p.sid).catch(() => null); if (!r) keep.push(p); }
      await kv.set(K.pend(u), keep);
    }
    const w = await get<Wallet>(K.wallet(u), { credits: 0, log: [] });
    return { credits: w.credits, history: w.log.slice(0, 30), packs: CREDIT_PACKS };
  }));

  // ——— Buying by card (Dec 10, 2026): a template, a creator's bundle, or a tip, one Stripe Checkout each ————————————
  // In the iPhone app the checkout opens in Safari (US App Store customers only; CreatorShelf decides), then comes back
  // to arisetodo.com/bought/; the purchase is counted when the app or site settles it (or the next time it looks).
  type Pend = { sid: string; at: number };
  app.post("/api/creator/checkout", auth, wrap(async (req) => {
    const u = adult(req);
    const me = await meOf(u);
    let cents = 0, name = "", ids: string[] = [], tipTo = 0;
    if (req.body?.tip) {
      const owner = await ownerOfHandle(String(req.body.tip.handle ?? ""));
      cents = Number(req.body.tip.cents);
      if (!(TIP_CHOICES as readonly number[]).includes(cents)) throw new Refused("Pick a tip.");
      if (owner === u) throw new Refused("You can't tip yourself.");
      if (!(await get<any>(K.connect(owner), null))?.account) throw new Refused("This creator can't take tips yet.");
      tipTo = owner; name = `A tip for @${(await meOf(owner))?.handle ?? "a creator"}`;
    } else {
      ids = [...new Set((Array.isArray(req.body?.ids) ? req.body.ids : []).map(String))].filter(isCreatorId).slice(0, 20);
      const picked = (await Promise.all(ids.map((id) => pluginOf(id)))).filter((p): p is CreatorPlugin => !!p && p.status === "live" && p.price > 0);
      if (!picked.length || picked.length !== ids.length) throw new Refused("That isn't available to buy.", 404);
      if (new Set(picked.map((p) => p.owner)).size > 1) throw new Refused("A bundle is one creator's.");
      if (picked.some((p) => p.owner === u) || me?.blocked.includes(picked[0].owner)) throw new Refused("That isn't available to buy.");
      for (const p of picked) if (await owns(u, p.id)) throw new Refused(`You already have ${p.def.name}.`, 409);
      cents = picked.length > 1 ? bundlePrice(picked.map((p) => p.price)).price : picked[0].price;
      name = picked.length > 1 ? `Bundle: ${picked.map((p) => p.def.name).join(", ")}`.slice(0, 120) : picked[0].def.name;
    }
    const site = (deps.appUrl && /(arisetodo|todosuperapp)\.com/.test(deps.appUrl) ? deps.appUrl : SITE).replace(/\/$/, "");
    const s = await stripe("POST", "/checkout/sessions", {
      mode: "payment", client_reference_id: String(u), success_url: `${site}/bought/?session={CHECKOUT_SESSION_ID}`, cancel_url: `${site}/bought/?canceled=1`,
      line_items: { 0: { quantity: 1, price_data: { currency: "usd", unit_amount: cents, product_data: { name, description: tipTo ? "Thanks for what they make" : "From the Todo Super App Marketplace" } } } },
      metadata: { arise_user: String(u), arise_buy: ids.join(","), arise_tip_to: tipTo ? String(tipTo) : "", arise_cents: String(cents) },
    });
    await kv.set(K.buyPend(u), [{ sid: String(s.id), at: now() }, ...(await get<Pend[]>(K.buyPend(u), []))].slice(0, 20));
    return { url: s.url };
  }));
  /** A paid checkout, counted once: what was bought becomes theirs, and the seller is paid (sellerGets). */
  const settleBuy = (u: number, sid: string) => serial(async () => {
    if (await kv.get(K.tx(`buy:${sid}`))) return { done: true, owned: [] as string[] };
    const s = await stripe("GET", `/checkout/sessions/${encodeURIComponent(sid)}`);
    if (String(s?.metadata?.arise_user) !== String(u)) throw new Refused("That payment belongs to someone else.", 403);
    if (s?.status === "expired") return { done: true, owned: [] as string[] };
    if (s?.status !== "complete" || s?.payment_status !== "paid") return { done: false, owned: [] as string[] };
    const cents = Number(s.amount_total) || Number(s.metadata.arise_cents) || 0;
    const ids = String(s.metadata.arise_buy || "").split(",").filter(isCreatorId);
    const tipTo = Number(s.metadata.arise_tip_to) || 0;
    const picked = (await Promise.all(ids.map((id) => pluginOf(id)))).filter((p): p is CreatorPlugin => !!p);
    const seller = tipTo || picked[0]?.owner;
    await kv.set(K.tx(`buy:${sid}`), { u, cents, at: now() });
    if (seller) {
      const earn = await get<Earn>(K.earn(seller), { cents: 0, total: 0, sales: [], payouts: [] });
      const got = sellerGets(cents);
      const label = tipTo ? "Tip" : picked.length > 1 ? `Bundle: ${picked.map((p) => p.def.name).join(", ")}`.slice(0, 120) : picked[0]?.def.name ?? "Sale";
      await kv.set(K.earn(seller), { ...earn, cents: earn.cents + got, total: earn.total + got, sales: [{ at: now(), plugin: picked[0]?.id ?? "", name: label, credits: cents, cents: got, ...(tipTo ? { tip: true } : {}) }, ...earn.sales].slice(0, 500) });
    }
    if (picked.length) {
      const owned = await get<{ id: string; at: number; credits: number }[]>(K.owned(u), []);
      const have = new Set(owned.map((o) => o.id));
      const add = picked.filter((p) => !have.has(p.id));
      await kv.set(K.owned(u), [...add.map((p, i) => ({ id: p.id, at: now(), credits: i === 0 ? cents : 0 })), ...owned].slice(0, 2000));
      for (const p of add) await savePlugin({ ...p, buyers: p.buyers + 1 });
    }
    return { done: true, owned: picked.map((p) => p.id), tip: !!tipTo };
  });
  /** Count any card checkouts this person finished (after Safari or the checkout page). Body { session } (optional). */
  app.post("/api/creator/checkout/settle", auth, wrap(async (req) => {
    const u = adult(req);
    const one = String(req.body?.session || "");
    const pend = await get<Pend[]>(K.buyPend(u), []);
    const sids = [...new Set([...(/^cs_[A-Za-z0-9_]{8,200}$/.test(one) ? [one] : []), ...pend.filter((p) => now() - p.at < 2 * 864e5).map((p) => p.sid)])];
    const owned: string[] = []; let tips = 0; const keep = new Set<string>();
    for (const sid of sids) {
      const r = await settleBuy(u, sid).catch((e) => { if (e instanceof Refused && e.status === 403) return { done: true, owned: [] as string[] }; return { done: false, owned: [] as string[] }; });
      owned.push(...r.owned); if ((r as any).tip) tips++;
      if (!r.done) keep.add(sid);
    }
    await kv.set(K.buyPend(u), (await get<Pend[]>(K.buyPend(u), [])).filter((p) => keep.has(p.sid)));
    return { owned, tips };
  }));

  // ——— Payouts (Stripe Connect, like trainers' payments) ————————————————————————————————————————————————————————
  type Connect = { account: string; ready: boolean; checked: number };
  const connectReady = async (u: number): Promise<Connect | null> => {
    const c = await get<Connect | null>(K.connect(u), null); if (!c) return null;
    if (c.ready && now() - c.checked < 10 * 60_000) return c;
    const a = await stripe("GET", `/accounts/${encodeURIComponent(c.account)}`);
    const next = { ...c, ready: !!a?.payouts_enabled, checked: now() };
    await kv.set(K.connect(u), next);
    return next;
  };
  app.post("/api/creator/payouts/setup", auth, wrap(async (req) => {
    const u = adult(req);
    const me = await meOf(u);
    if (!me?.handle) throw new Refused("Pick your creator name first.");
    let c = await get<Connect | null>(K.connect(u), null);
    if (!c) {
      const a = await stripe("POST", "/accounts", { type: "express", country: "US", business_type: "individual", capabilities: { transfers: { requested: true } },
        business_profile: { product_description: "Plugins sold in the Arise Plugin Gallery", mcc: "5734" }, metadata: { arise_creator: String(u) } });
      c = { account: String(a.id), ready: false, checked: 0 }; await kv.set(K.connect(u), c);
    }
    const base = back(req);
    const link = await stripe("POST", "/account_links", { account: c.account, type: "account_onboarding", refresh_url: `${base}?payouts=retry`, return_url: `${base}?payouts=done` });
    return { url: link.url };
  }));
  app.get("/api/creator/payouts", auth, wrap(async (req) => {
    const u = adult(req);
    const c = await connectReady(u).catch(() => get<Connect | null>(K.connect(u), null));
    const earn = await get<Earn>(K.earn(u), { cents: 0, total: 0, sales: [], payouts: [] });
    return { started: !!c, ready: !!c?.ready, cents: earn.cents, total: earn.total, min: PAYOUT_MIN_CENTS, payouts: earn.payouts.slice(0, 20) };
  }));
  app.post("/api/creator/payouts/dashboard", auth, wrap(async (req) => {
    const c = await get<Connect | null>(K.connect(adult(req)), null); if (!c) throw new Refused("Set up payouts first.");
    const l = await stripe("POST", `/accounts/${encodeURIComponent(c.account)}/login_links`, {});
    return { url: l.url };
  }));
  /** Sends what you've earned to your bank (through your Stripe account), once it's at least $10. */
  app.post("/api/creator/payouts/withdraw", auth, wrap(async (req) => {
    const u = adult(req);
    return serial(async () => {
      const c = await connectReady(u);
      if (!c?.ready) throw new Refused("Finish setting up payouts first.", 409);
      const earn = await get<Earn>(K.earn(u), { cents: 0, total: 0, sales: [], payouts: [] });
      if (earn.cents < PAYOUT_MIN_CENTS) throw new Refused(`Payouts start at $${(PAYOUT_MIN_CENTS / 100).toFixed(2)}.`);
      const t = await stripe("POST", "/transfers", { amount: earn.cents, currency: "usd", destination: c.account, description: "Arise Plugin Gallery earnings", metadata: { arise_creator: String(u) } });
      const next: Earn = { ...earn, cents: 0, payouts: [{ at: now(), cents: earn.cents, id: String(t.id) }, ...earn.payouts].slice(0, 200) };
      await kv.set(K.earn(u), next);
      return { sent: earn.cents };
    });
  }));

  // ——— Arise's check (admins) ———————————————————————————————————————————————————————————————————————————————
  app.get("/api/creator/admin/queue", auth, wrap(async (req) => {
    if (!isAdmin(req)) throw new Refused("Only the site owner can do that.", 403);
    const all = await allPlugins(["review", "live", "hidden"]);
    const waiting = all.filter((p) => p.status === "review" || p.status === "hidden" || p.pending);
    return { plugins: waiting.map((p) => ({ ...view(p), pending: p.pending ?? null, reports: p.reports.length, note: p.note ?? "" })) };
  }));
  app.post("/api/creator/admin/:id/decide", auth, wrap(async (req) => {
    if (!isAdmin(req)) throw new Refused("Only the site owner can do that.", 403);
    return serial(async () => {
      const p = await pluginOf(String(req.params.id));
      if (!p) throw new Refused("That plugin wasn't found.", 404);
      const ok = req.body?.ok === true;
      const note = String(req.body?.note ?? "").replace(/\s+/g, " ").trim().slice(0, 300);
      let next: CreatorPlugin;
      if (p.pending) next = ok ? { ...p, def: p.pending.def, price: p.pending.price, pending: null, note: "" } : { ...p, pending: null, note: note || "That change wasn't approved." };
      else if (p.status === "hidden") next = ok ? { ...p, status: "live", reports: [], note: "" } : { ...p, status: "removed", note: note || "Removed after reports." };
      else next = ok ? { ...p, status: "live", note: "", publishedAt: p.publishedAt ?? now() } : { ...p, status: "rejected", note: note || "It isn't ready to list yet." };
      await savePlugin({ ...next, updatedAt: now() });
      return { plugin: view(next) };
    });
  }));
}
