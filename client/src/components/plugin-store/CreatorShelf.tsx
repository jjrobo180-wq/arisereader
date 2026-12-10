// "Marketplace" in the Plugin Store: plugins and templates other people make and sell (server/creatorStore.ts,
// the rules and money in shared/creatorStore.ts). Shown in every hub's gallery (LifeHub, FamilyHub, WorkHub)
// for everyone but students. Screens: the shelves, a plugin's page, a creator's page (follow, tip, bundle),
// the maker (CreatorStudio), Arise Credits, using a plugin you have, and Arise's review queue (admins).
// A plugin someone makes is data the Plugin Kit's own tools draw (KitPlugin), never code (App Store 2.5.2). A template
// (kind "files", Dec 10, 2026) is files to download and/or a Google "Make a copy" link (FilesView).
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, BadgeCheck, Ban, Coins, Copy, Download, FileText, Flag, Gift, Hammer, Heart, Loader2, Package, Search, ShieldCheck, Star, Store, Trash2, Upload, UserPlus, Users } from "lucide-react";
import { API_BASE } from "@/lib/queryClient";
import { isNativeApp, openOutside } from "@/lib/nativeApp";
import { appleStoreReady, buyCreditsWithApple, creditPackApplePrice } from "@/lib/appleStore";
import KitPlugin from "@/components/plugin-kit/KitPlugin";
import { kitIcon } from "@/components/plugin-kit/kitIcons";
import type { KitDef, KitRecord } from "@shared/pluginKit";
import { KIND_INFO, bundlePrice, creditsLabel, dollars, fileKindLabel, fileSizeLabel, type CreatorDef, type CreatorFile, type CreditPack } from "@shared/creatorStore";
import CreatorStudio from "./CreatorStudio";
import PluginShots from "./PluginShots";
import type { Plugin } from "@shared/pluginStore";

export type CView = {
  id: string; handle: string; def: CreatorDef; price: number; status: string; buyers: number; rating: number; ratings: number;
  publishedAt: number | null; kit: KitDef; owned?: boolean; mine?: boolean; pending?: { def: CreatorDef; price: number } | null; note?: string; reports?: number;
};
type Review = { handle: string; stars: number; text: string; at: number; reply?: string };
type Screen =
  | { k: "home" } | { k: "plugin"; id: string } | { k: "creator"; handle: string } | { k: "studio" }
  | { k: "wallet"; need?: number } | { k: "use"; id: string } | { k: "queue" };

export const ring = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--s-accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--s-bg)]";
export const btn = `inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 text-[15px] font-bold transition-opacity active:opacity-70 disabled:opacity-50 ${ring}`;
export const solid = `${btn} bg-[var(--s-accent)] text-[var(--s-on-accent)]`;
export const softBtn = `${btn} bg-[var(--s-accent-soft)] text-[var(--s-accent-text)]`;
export const card = "rounded-2xl border border-[var(--s-line)] bg-[var(--s-surface)]";
export const field = `w-full rounded-xl border border-[var(--s-line)] bg-[var(--s-raised)] px-3 py-2.5 text-base text-[var(--s-text)] outline-none placeholder:text-[var(--s-faint)] ${ring}`;
const h2 = "text-[22px] font-bold leading-tight tracking-[-.01em] text-[var(--s-text)]";

export type Api = <T = any>(path: string, method?: "GET" | "POST" | "PUT" | "DELETE", body?: unknown) => Promise<T>;
export function useCreatorApi(token: string | null): Api {
  return useCallback(async (path, method = "GET", body) => {
    const r = await fetch(`${API_BASE}${path}`, { method, headers: { Authorization: `Bearer ${token ?? ""}`, "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body), cache: "no-store" });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { const e: any = new Error(d?.message || "That didn't work. Please try again."); e.status = r.status; throw e; }
    return d;
  }, [token]);
}

export function CTile({ def, size = "md" }: { def: Pick<CreatorDef, "icon" | "color">; size?: "md" | "lg" | "xl" }) {
  const Icon = kitIcon(def.icon);
  const box = size === "xl" ? "h-20 w-20 rounded-[1.35rem]" : size === "lg" ? "h-16 w-16 rounded-[1.1rem]" : "h-14 w-14 rounded-[0.95rem]";
  return <span className={`flex shrink-0 items-center justify-center text-white ${box}`} style={{ background: def.color }} aria-hidden>
    <Icon className={size === "xl" ? "h-10 w-10" : size === "lg" ? "h-8 w-8" : "h-7 w-7"} strokeWidth={1.9} />
  </span>;
}
const Stars = ({ n, count }: { n: number; count?: number }) => <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-[var(--s-sub)]">
  <Star className="h-3.5 w-3.5 fill-current" aria-hidden />{n ? n.toFixed(1) : "New"}{count ? <span className="text-[var(--s-faint)]">({count})</span> : null}
</span>;
const Spin = () => <div className="flex justify-center py-16" role="status" aria-label="Loading"><Loader2 className="h-6 w-6 animate-spin text-[var(--s-faint)]" /></div>;
export function Back({ onClick, label = "Back" }: { onClick: () => void; label?: string }) {
  return <button type="button" onClick={onClick} className={`-ml-2 mb-3 inline-flex min-h-11 items-center gap-1 rounded-full pl-1 pr-3 text-[16px] font-semibold text-[var(--s-accent-text)] ${ring}`}><ArrowLeft className="h-5 w-5" />{label}</button>;
}
/** What's in a plugin, in a few words (shown before you buy it). */
const inside = (d: CreatorDef) => d.kind === "files" ? [d.files?.length ? `${d.files.length} file${d.files.length === 1 ? "" : "s"}` : "", d.linkKind ?? ""].filter(Boolean).join(" and a ") || "Template files"
  : d.kind === "checklist" ? `${d.items?.length ?? 0} checklist items`
  : d.kind === "cards" ? `${d.cards?.length ?? 0} ${d.noun || "card"}s`
  : d.kind === "log" ? `A daily ${d.unit || "count"} tracker${d.goal ? `, goal ${d.goal}` : ""}`
  : `A list with ${(d.fields ?? []).map((f) => f.label).join(", ") || "your fields"}`;

/** Open a download or Google link: Safari in the iPhone app, a new tab on the web. */
const openLink = (url: string) => { if (isNativeApp()) openOutside(url); else window.open(url, "_blank", "noopener"); };
/** A template's files (name, kind, size), with download or remove buttons when given. */
export function FileRows({ files, linkKind, empty, onOpen, onRemove }: { files: Pick<CreatorFile, "name" | "size">[]; linkKind?: string; empty?: string; onOpen?: (i: number) => void; onRemove?: (i: number) => void }) {
  if (!files.length && !linkKind) return empty ? <p className="text-[14px] text-[var(--s-faint)]">{empty}</p> : null;
  return <ul className="divide-y divide-[var(--s-line)]" data-testid="creator-file-rows">
    {files.map((f, i) => <li key={`${f.name}${i}`} className="flex items-center gap-3 py-2.5">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--s-raised)] text-[var(--s-accent-text)]"><FileText className="h-[18px] w-[18px]" aria-hidden /></span>
      <span className="min-w-0 flex-1"><span className="block truncate text-[14.5px] font-semibold text-[var(--s-text)]">{f.name}</span><span className="text-[12.5px] text-[var(--s-faint)]">{fileKindLabel(f.name)} · {fileSizeLabel(f.size)}</span></span>
      {onOpen && <button type="button" onClick={() => onOpen(i)} className={`${softBtn} min-h-9 shrink-0 px-4 text-[13px]`}><Download className="h-4 w-4" />Download</button>}
      {onRemove && <button type="button" onClick={() => onRemove(i)} className={`${btn} min-h-9 shrink-0 px-3 text-[var(--s-sub)]`} aria-label={`Remove ${f.name}`}><Trash2 className="h-4 w-4" /></button>}
    </li>)}
    {linkKind && <li className="flex items-center gap-3 py-2.5"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--s-raised)] text-[var(--s-accent-text)]"><Copy className="h-[18px] w-[18px]" aria-hidden /></span><span className="min-w-0 flex-1 text-[14.5px] font-semibold text-[var(--s-text)]">{linkKind}<span className="block text-[12.5px] font-normal text-[var(--s-faint)]">Your own copy in Google</span></span></li>}
  </ul>;
}
type FilesOf = { files: { name: string; size: number; url: string }[]; link: string; linkKind: string };
/** A template you have (or are checking): download each file, or make your own copy of its Google file. */
function FilesView({ id, api, say, pending }: { id: string; api: Api; say: (m: string) => void; pending?: boolean }) {
  const [d, setD] = useState<FilesOf | null>(null);
  const load = useCallback(() => api<FilesOf>(`/api/creator/files/${id}${pending ? "?pending=1" : ""}`).then(setD).catch((e) => say(e.message)), [api, id, pending, say]);
  useEffect(() => { void load(); }, [load]);
  if (!d) return <Spin />;
  return <div className="space-y-3" data-testid="creator-files">
    {d.files.length > 0 && <FileRows files={d.files} onOpen={(i) => (d.files[i].url ? openLink(d.files[i].url) : say("That file isn't available right now. Try again in a minute."))} />}
    {d.link && <button type="button" onClick={() => openLink(d.link)} className={solid} data-testid="creator-google-copy"><Copy className="h-4 w-4" />Make my own copy ({d.linkKind || "Google"})</button>}
    {!d.files.length && !d.link && <p className="text-[14px] text-[var(--s-faint)]">Nothing to download.</p>}
    <p className="text-[12.5px] text-[var(--s-faint)]">Download links last an hour; come back here any time for new ones.</p>
  </div>;
}

export default function CreatorShelf({ token, isAdmin, say, today, startOn }: { token: string | null; isAdmin: boolean; say: (m: string) => void; today: string; startOn?: "studio" }) {
  const api = useCreatorApi(token);
  const [stack, setStack] = useState<Screen[]>([startOn === "studio" ? { k: "studio" } : { k: "home" }]);
  const screen = stack[stack.length - 1];
  const go = (s: Screen) => setStack((x) => [...x, s]);
  const back = () => setStack((x) => (x.length > 1 ? x.slice(0, -1) : x));
  const [credits, setCredits] = useState<number | null>(null);
  const refreshCredits = useCallback(() => api<{ credits: number }>("/api/credits").then((d) => setCredits(d.credits)).catch(() => {}), [api]);
  useEffect(() => { void refreshCredits(); }, [refreshCredits]);
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => { top.current?.scrollIntoView({ block: "start" }); }, [stack.length]);

  const common = { api, token, say, go, back, credits, setCredits, refreshCredits };
  return <div ref={top} className="scroll-mt-40" data-testid="creator-shelf">
    {screen.k === "home" && <Home {...common} isAdmin={isAdmin} />}
    {screen.k === "plugin" && <PluginPage key={screen.id} id={screen.id} {...common} />}
    {screen.k === "creator" && <CreatorPage key={screen.handle} handle={screen.handle} {...common} />}
    {screen.k === "studio" && <><Back onClick={back} /><CreatorStudio api={api} say={say} today={today} openPlugin={(id) => go({ k: "plugin", id })} /></>}
    {screen.k === "wallet" && <Wallet {...common} need={screen.need} />}
    {screen.k === "use" && <UsePlugin key={screen.id} id={screen.id} {...common} today={today} />}
    {screen.k === "queue" && <Queue {...common} />}
  </div>;
}

type Common = { api: Api; token: string | null; say: (m: string) => void; go: (s: Screen) => void; back: () => void; credits: number | null; setCredits: (n: number) => void; refreshCredits: () => Promise<void> };

function CreditsChip({ credits, go }: Pick<Common, "credits" | "go">) {
  return <button type="button" onClick={() => go({ k: "wallet" })} className={`${btn} min-h-10 bg-[var(--s-raised)] px-4 text-[14px] text-[var(--s-text)]`} data-testid="creator-credits">
    <Coins className="h-4 w-4 text-[var(--s-accent-text)]" />{credits === null ? "Credits" : `${credits.toLocaleString("en-US")} credits`}
  </button>;
}

function PluginRow({ p, onOpen, action }: { p: CView; onOpen: () => void; action?: ReactNode }) {
  return <div className={`flex items-center gap-3 p-3 ${card}`}>
    <button type="button" onClick={onOpen} className={`flex min-w-0 flex-1 items-center gap-3 rounded-xl text-left ${ring}`} data-testid="creator-plugin">
      <CTile def={p.def} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[16px] font-bold text-[var(--s-text)]">{p.def.name}</span>
        <span className="block truncate text-[13px] text-[var(--s-sub)]">{p.def.tagline}</span>
        <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[12.5px] text-[var(--s-faint)]">@{p.handle}<Stars n={p.rating} count={p.ratings} /></span>
      </span>
    </button>
    {action ?? <button type="button" onClick={onOpen} className={`${softBtn} min-h-9 shrink-0 px-4 text-[13px]`}>{p.owned ? "Open" : p.price ? creditsLabel(p.price) : "Get"}</button>}
  </div>;
}

const SHELVES = [["trending", "Trending"], ["paid", "Top paid"], ["free", "Top free"], ["new", "New"]] as const;
function Home({ api, say, go, credits, isAdmin }: Common & { isAdmin: boolean }) {
  const [which, setWhich] = useState<(typeof SHELVES)[number][0]>("trending");
  const [q, setQ] = useState("");
  const [list, setList] = useState<CView[] | null>(null);
  const [mine, setMine] = useState<CView[]>([]);
  useEffect(() => {
    let gone = false; setList(null);
    const t = setTimeout(() => api<{ plugins: CView[] }>(`/api/creator/gallery?shelf=${which}&q=${encodeURIComponent(q.trim())}`).then((d) => { if (!gone) setList(d.plugins); }).catch((e) => { if (!gone) { setList([]); say(e.message); } }), q ? 250 : 0);
    return () => { gone = true; clearTimeout(t); };
  }, [api, which, q, say]);
  useEffect(() => {
    api<{ owned: string[] }>("/api/creator/me").then(async (d) => {
      const got = await Promise.all(d.owned.slice(0, 30).map((id) => api<{ plugin: CView }>(`/api/creator/plugins/${id}`).then((x) => x.plugin).catch(() => null)));
      setMine(got.filter((x): x is CView => !!x));
    }).catch(() => {});
  }, [api]);
  return <div className="space-y-7">
    <section className={`overflow-hidden p-5 sm:p-6 ${card}`} style={{ background: "linear-gradient(135deg, var(--s-accent-soft), var(--s-surface))" }}>
      <p className="text-[12px] font-bold uppercase tracking-[.12em] text-[var(--s-accent-text)]">Marketplace</p>
      <h2 className="mt-1 text-[26px] font-bold leading-tight tracking-[-.02em] text-[var(--s-text)]">Plugins and templates from people like you</h2>
      <p className="mt-1.5 max-w-lg text-[15px] text-[var(--s-sub)]">Templates (Google Sheets, Excel, docs, slides, pictures and more), checklists, trackers and card decks other people made. Every one is checked by Arise before it's listed. Sell your own: you keep 70%.</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" onClick={() => go({ k: "studio" })} className={solid} data-testid="creator-make"><Upload className="h-4 w-4" />Sell a template or plugin</button>
        <CreditsChip credits={credits} go={go} />
        {isAdmin && <button type="button" onClick={() => go({ k: "queue" })} className={softBtn} data-testid="creator-queue-open"><ShieldCheck className="h-4 w-4" />Review queue</button>}
      </div>
    </section>

    {mine.length > 0 && <section aria-labelledby="cs-yours">
      <h2 id="cs-yours" className={`mb-3 ${h2}`}>Yours</h2>
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">{mine.map((p) => <li key={p.id}><PluginRow p={{ ...p, owned: true }} onOpen={() => go({ k: "use", id: p.id })} /></li>)}</ul>
    </section>}

    <section aria-labelledby="cs-browse" className="space-y-3">
      <h2 id="cs-browse" className={h2}>Browse</h2>
      <label className="relative block">
        <span className="sr-only">Search plugins and templates people made</span>
        <Search className="pointer-events-none absolute left-3 top-3 h-[18px] w-[18px] text-[var(--s-faint)]" />
        <input value={q} onChange={(e) => setQ(e.target.value)} inputMode="search" placeholder="Search by name, creator or category" className={`${field} pl-10`} data-testid="creator-search" />
      </label>
      <div className="flex gap-2 overflow-x-auto [scrollbar-width:none]" role="group" aria-label="Shelf">
        {SHELVES.map(([id, label]) => <button key={id} type="button" onClick={() => setWhich(id)} aria-pressed={which === id}
          className={`inline-flex h-9 shrink-0 items-center rounded-full px-4 text-[13.5px] font-semibold ${ring} ${which === id ? "bg-[var(--s-chip-on)] text-[var(--s-chip-on-text)]" : "bg-[var(--s-raised)] text-[var(--s-text)]"}`}>{label}</button>)}
      </div>
      {list === null ? <Spin /> : list.length
        ? <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">{list.map((p) => <li key={p.id}><PluginRow p={p} onOpen={() => go(p.owned ? { k: "use", id: p.id } : { k: "plugin", id: p.id })} /></li>)}</ul>
        : <div className={`p-8 text-center ${card}`}>
            <Store className="mx-auto h-8 w-8 text-[var(--s-faint)]" />
            <p className="mt-2 font-bold text-[var(--s-text)]">{q ? "Nothing matches that yet." : "Nothing here yet."}</p>
            <p className="mt-1 text-sm text-[var(--s-sub)]">Be the first: upload a template or make a plugin, and it can be listed here once Arise checks it.</p>
          </div>}
    </section>
  </div>;
}

function PluginPage({ id, api, say, go, back, credits, setCredits }: Common & { id: string }) {
  const [p, setP] = useState<CView | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [busy, setBusy] = useState(false);
  const [stars, setStars] = useState(0);
  const [text, setText] = useState("");
  const [reporting, setReporting] = useState(false);
  const load = useCallback(() => api<{ plugin: CView; reviews: Review[] }>(`/api/creator/plugins/${id}`).then((d) => { setP(d.plugin); setReviews(d.reviews); }).catch((e) => { say(e.message); back(); }), [api, id, say, back]);
  useEffect(() => { void load(); }, [load]);
  if (!p) return <><Back onClick={back} /><Spin /></>;
  const get = async () => {
    setBusy(true);
    try {
      const r = await api<{ owned: boolean; credits: number }>(`/api/creator/plugins/${id}/get`, "POST", {});
      setCredits(r.credits); setP({ ...p, owned: true });
      say(p.price ? `${p.def.name} is yours.` : `Got ${p.def.name}.`);
    } catch (e: any) { if (e.status === 402) go({ k: "wallet", need: p.price - (credits ?? 0) }); say(e.message); }
    finally { setBusy(false); }
  };
  const rate = async () => {
    try { await api(`/api/creator/plugins/${id}/review`, "POST", { stars, text }); say("Thanks for the review."); setText(""); void load(); } catch (e: any) { say(e.message); }
  };
  const report = async (reason: string) => {
    try { const r = await api<{ message: string }>(`/api/creator/plugins/${id}/report`, "POST", { reason }); say(r.message); setReporting(false); } catch (e: any) { say(e.message); }
  };
  const d = p.def;
  return <div className="space-y-6" data-testid="creator-plugin-page">
    <Back onClick={back} />
    <header className="flex items-start gap-4">
      <CTile def={d} size="xl" />
      <div className="min-w-0 flex-1">
        <h1 className="text-[26px] font-bold leading-tight tracking-[-.02em] text-[var(--s-text)]">{d.name}</h1>
        <p className="text-[15px] text-[var(--s-sub)]">{d.tagline}</p>
        <button type="button" onClick={() => go({ k: "creator", handle: p.handle })} className={`mt-1 rounded text-[14px] font-semibold text-[var(--s-accent-text)] ${ring}`} data-testid="creator-link">@{p.handle}</button>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {p.owned
            ? <button type="button" onClick={() => go({ k: "use", id })} className={solid} data-testid="creator-open">Open</button>
            : <button type="button" onClick={get} disabled={busy} className={solid} data-testid="creator-get">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}{p.price ? `Buy · ${creditsLabel(p.price)}` : "Get · Free"}</button>}
          {!p.owned && p.price > 0 && <span className="text-[13px] text-[var(--s-faint)]">You have {credits ?? 0} credits</span>}
        </div>
      </div>
    </header>
    <dl className="grid grid-cols-3 divide-x divide-[var(--s-line)] rounded-2xl bg-[var(--s-raised)] py-3 text-center">
      <div><dt className="text-[11px] font-bold uppercase tracking-wide text-[var(--s-faint)]">Rating</dt><dd className="mt-0.5"><Stars n={p.rating} count={p.ratings} /></dd></div>
      <div><dt className="text-[11px] font-bold uppercase tracking-wide text-[var(--s-faint)]">Kind</dt><dd className="mt-0.5 text-[13px] font-semibold text-[var(--s-sub)]">{KIND_INFO[d.kind].label}</dd></div>
      <div><dt className="text-[11px] font-bold uppercase tracking-wide text-[var(--s-faint)]">People</dt><dd className="mt-0.5 text-[13px] font-semibold text-[var(--s-sub)]">{p.buyers.toLocaleString("en-US")}</dd></div>
    </dl>
    {/* App Store-style screenshots, like every plugin in the gallery (shared/pluginShots.ts); a template shows its files. */}
    {d.kind === "files" ? <section className={`p-5 ${card}`} aria-labelledby="cs-included"><h2 id="cs-included" className="mb-1 text-[17px] font-bold text-[var(--s-text)]">What's included</h2><FileRows files={d.files ?? []} linkKind={d.linkKind} /></section> : <PluginShots plugin={{ id: p.id, hub: "life", name: d.name, tagline: d.tagline, description: d.description, features: d.features, category: d.category, icon: d.icon, color: d.color, target: { kind: "section", section: "home" } } as unknown as Plugin} icon={(() => { const I = kitIcon(d.icon); return <I strokeWidth={2.2} />; })()} />}
    <section className={`space-y-3 p-5 ${card}`}>
      <p className="text-[15px] leading-relaxed text-[var(--s-text)]">{d.description}</p>
      <ul className="space-y-1.5">{d.features.map((f) => <li key={f} className="flex gap-2 text-[14.5px] text-[var(--s-sub)]"><BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--s-accent-text)]" />{f}</li>)}</ul>
      <p className="flex items-center gap-2 border-t border-[var(--s-line)] pt-3 text-[13.5px] font-semibold text-[var(--s-sub)]"><Package className="h-4 w-4" />{inside(d)} · {d.category}</p>
      <p className="flex items-center gap-2 text-[12.5px] text-[var(--s-faint)]"><ShieldCheck className="h-4 w-4" />{d.kind === "files" ? "Checked by Arise before it was listed. Download it any time after you get it." : "Checked by Arise before it was listed. What you keep in it stays private to you."}</p>
    </section>

    <section aria-labelledby="cs-reviews" className="space-y-3">
      <h2 id="cs-reviews" className={h2}>Ratings & reviews</h2>
      {p.owned && !p.mine && <div className={`space-y-2 p-4 ${card}`} data-testid="creator-review-form">
        <div className="flex gap-1" role="radiogroup" aria-label="Your rating">
          {[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" role="radio" aria-checked={stars === n} aria-label={`${n} star${n > 1 ? "s" : ""}`} onClick={() => setStars(n)} className={`rounded p-1 ${ring}`}><Star className={`h-7 w-7 ${n <= stars ? "fill-amber-400 text-amber-400" : "text-[var(--s-faint)]"}`} /></button>)}
        </div>
        <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={500} rows={2} placeholder="What do you think? (optional)" className={field} aria-label="Your review" />
        <button type="button" onClick={rate} disabled={!stars} className={softBtn}>Post review</button>
      </div>}
      {reviews.length ? <ul className="space-y-2">{reviews.map((r, i) => <li key={i} className={`p-4 ${card}`}>
        <div className="flex items-center justify-between gap-2"><span className="text-[14px] font-bold text-[var(--s-text)]">@{r.handle}</span><span className="text-amber-500" aria-label={`${r.stars} stars`}>{"★".repeat(r.stars)}<span className="text-[var(--s-line)]">{"★".repeat(5 - r.stars)}</span></span></div>
        {r.text && <p className="mt-1 text-[14.5px] text-[var(--s-sub)]">{r.text}</p>}
      </li>)}</ul> : <p className="text-[14px] text-[var(--s-faint)]">No reviews yet.</p>}
    </section>

    {!p.mine && <section className="flex flex-wrap gap-2 border-t border-[var(--s-line)] pt-4">
      {reporting
        ? <div className="w-full space-y-2"><p className="text-[14px] font-semibold text-[var(--s-text)]">What's wrong with it?</p>
            <div className="flex flex-wrap gap-2">{["It's spam or a copy", "It isn't theirs to sell", "It's offensive", "It doesn't work", "It's misleading"].map((r) => <button key={r} type="button" onClick={() => report(r)} className={`${btn} min-h-10 bg-[var(--s-raised)] text-[14px] text-[var(--s-text)]`}>{r}</button>)}
              <button type="button" onClick={() => setReporting(false)} className={`${btn} min-h-10 text-[14px] text-[var(--s-sub)]`}>Cancel</button></div></div>
        : <button type="button" onClick={() => setReporting(true)} className={`${btn} min-h-10 bg-[var(--s-raised)] text-[14px] text-[var(--s-sub)]`} data-testid="creator-report"><Flag className="h-4 w-4" />Report</button>}
    </section>}
  </div>;
}

function CreatorPage({ handle, api, say, go, back, credits, setCredits }: Common & { handle: string }) {
  const [c, setC] = useState<{ uid: number; handle: string; bio: string; followers: number; following: boolean; blocked: boolean; plugins: CView[]; tips: number[] } | null>(null);
  const [busy, setBusy] = useState("");
  const load = useCallback(() => api(`/api/creator/c/${encodeURIComponent(handle)}`).then(setC).catch((e) => { say(e.message); back(); }), [api, handle, say, back]);
  useEffect(() => { void load(); }, [load]);
  const bundle = useMemo(() => (c ? c.plugins.filter((p) => p.price > 0 && !p.owned) : []), [c]);
  if (!c) return <><Back onClick={back} /><Spin /></>;
  const deal = bundlePrice(bundle.map((p) => p.price));
  const act = async (what: string, fn: () => Promise<void>) => { setBusy(what); try { await fn(); } catch (e: any) { if (e.status === 402) go({ k: "wallet" }); say(e.message); } finally { setBusy(""); } };
  return <div className="space-y-6" data-testid="creator-page">
    <Back onClick={back} />
    <header className={`p-5 ${card}`}>
      <div className="flex items-center gap-3">
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[var(--s-accent-soft)] text-[22px] font-black uppercase text-[var(--s-accent-text)]" aria-hidden>{c.handle.slice(0, 1)}</span>
        <div className="min-w-0"><h1 className="truncate text-[22px] font-bold text-[var(--s-text)]">@{c.handle}</h1><p className="flex items-center gap-1 text-[13.5px] text-[var(--s-sub)]"><Users className="h-4 w-4" />{c.followers} follower{c.followers === 1 ? "" : "s"} · {c.plugins.length} plugin{c.plugins.length === 1 ? "" : "s"}</p></div>
      </div>
      {c.bio && <p className="mt-3 text-[15px] text-[var(--s-sub)]">{c.bio}</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" disabled={!!busy} onClick={() => act("follow", async () => { const r = await api(`/api/creator/c/${c.handle}/follow`, "POST", { on: !c.following }); setC({ ...c, following: r.following, followers: r.followers }); })} className={c.following ? softBtn : solid} data-testid="creator-follow">
          {c.following ? <><Heart className="h-4 w-4 fill-current" />Following</> : <><UserPlus className="h-4 w-4" />Follow</>}
        </button>
        <button type="button" disabled={!!busy} onClick={() => act("block", async () => { const r = await api(`/api/creator/block/${c.uid}`, "POST", { on: !c.blocked }); setC({ ...c, blocked: r.blocked, following: false }); say(r.blocked ? `You won't see @${c.handle}'s plugins.` : "Unblocked."); })} className={`${btn} bg-[var(--s-raised)] text-[14px] text-[var(--s-sub)]`}><Ban className="h-4 w-4" />{c.blocked ? "Unblock" : "Block"}</button>
      </div>
    </header>

    <section className={`p-5 ${card}`} aria-labelledby="cs-tip">
      <h2 id="cs-tip" className="flex items-center gap-2 text-[17px] font-bold text-[var(--s-text)]"><Gift className="h-5 w-5 text-[var(--s-accent-text)]" />Tip @{c.handle}</h2>
      <p className="mt-1 text-[14px] text-[var(--s-sub)]">Say thanks with credits. They get 70% of it.</p>
      <div className="mt-3 flex flex-wrap gap-2">{c.tips.map((t) => <button key={t} type="button" disabled={!!busy} onClick={() => act(`tip${t}`, async () => { const r = await api(`/api/creator/c/${c.handle}/tip`, "POST", { credits: t }); setCredits(r.credits); say(`Sent @${c.handle} a ${t}-credit tip.`); })} className={softBtn} data-testid="creator-tip">{t} credits</button>)}</div>
    </section>

    {bundle.length >= 2 && <section className={`p-5 ${card}`} aria-labelledby="cs-bundle" data-testid="creator-bundle">
      <h2 id="cs-bundle" className="flex items-center gap-2 text-[17px] font-bold text-[var(--s-text)]"><Package className="h-5 w-5 text-[var(--s-accent-text)]" />Bundle: all {bundle.length} for {creditsLabel(deal.price)}</h2>
      <p className="mt-1 text-[14px] text-[var(--s-sub)]">{Math.round(deal.off * 100)}% off: <s>{creditsLabel(deal.full)}</s>. {bundle.map((p) => p.def.name).join(", ")}.</p>
      <button type="button" disabled={!!busy} onClick={() => act("bundle", async () => { const r = await api(`/api/creator/c/${c.handle}/bundle`, "POST", { ids: bundle.map((p) => p.id) }); setCredits(r.credits); say(`Got all ${r.owned.length}. You saved ${r.saved} credits.`); void load(); })} className={`${solid} mt-3`}>Buy the bundle</button>
      <p className="mt-2 text-[12.5px] text-[var(--s-faint)]">You have {credits ?? 0} credits.</p>
    </section>}

    <section aria-labelledby="cs-their" className="space-y-3">
      <h2 id="cs-their" className={h2}>Plugins</h2>
      {c.plugins.length ? <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">{c.plugins.map((p) => <li key={p.id}><PluginRow p={p} onOpen={() => go(p.owned ? { k: "use", id: p.id } : { k: "plugin", id: p.id })} /></li>)}</ul>
        : <p className="text-[14px] text-[var(--s-faint)]">Nothing listed yet.</p>}
    </section>
  </div>;
}

function Wallet({ api, token, say, back, credits, setCredits, refreshCredits, need }: Common & { need?: number }) {
  const [packs, setPacks] = useState<CreditPack[]>([]);
  const [history, setHistory] = useState<{ at: number; credits: number; what: string }[]>([]);
  const [prices, setPrices] = useState<Record<string, string | null>>({});
  const [busy, setBusy] = useState("");
  const native = isNativeApp();
  const apple = native && appleStoreReady();
  useEffect(() => { api<{ credits: number; history: typeof history; packs: CreditPack[] }>("/api/credits").then((d) => { setCredits(d.credits); setHistory(d.history); setPacks(d.packs); }).catch((e) => say(e.message)); }, [api, say, setCredits]);
  useEffect(() => { if (!apple) return; for (const p of packs) void creditPackApplePrice(p.id).then((price) => setPrices((x) => ({ ...x, [p.id]: price }))); }, [apple, packs]);
  const buy = async (p: CreditPack) => {
    setBusy(p.id);
    try {
      if (apple) {
        const r = await buyCreditsWithApple(token ?? "", p.id);
        if (r.status === "purchased") { say(`${p.credits} credits added.`); await refreshCredits(); }
        else if (r.status === "pending") say("Waiting for approval. The credits arrive once it's approved.");
      } else {
        const r = await api<{ url: string }>("/api/credits/checkout", "POST", { pack: p.id, returnTo: window.location.href.split("#")[0].split("?")[0] });
        window.location.href = r.url;
      }
    } catch (e: any) { say(e.message); } finally { setBusy(""); }
  };
  return <div className="space-y-6" data-testid="creator-wallet">
    <Back onClick={back} />
    <header className={`p-5 ${card}`}>
      <p className="text-[12px] font-bold uppercase tracking-[.12em] text-[var(--s-accent-text)]">Arise Credits</p>
      <p className="mt-1 text-[40px] font-black leading-none tabular-nums text-[var(--s-text)]">{(credits ?? 0).toLocaleString("en-US")}</p>
      <p className="mt-2 text-[14px] text-[var(--s-sub)]">For plugins people make and tips. 100 credits is $1.{need && need > 0 ? ` You need ${need} more for that one.` : ""}</p>
    </header>
    <section aria-labelledby="cs-packs" className="space-y-3">
      <h2 id="cs-packs" className={h2}>Get credits</h2>
      {native && !apple ? <p className={`p-4 text-[14px] text-[var(--s-sub)] ${card}`}>Update the app to get credits here.</p>
        : <ul className="grid grid-cols-1 gap-3 sm:grid-cols-3">{packs.map((p) => {
            const price = apple ? prices[p.id] : dollars(p.cents);
            return <li key={p.id}><button type="button" onClick={() => buy(p)} disabled={!!busy || (apple && !price)} className={`flex w-full items-center justify-between gap-3 p-4 text-left ${card} ${ring}`} data-testid="creator-pack">
              <span><span className="block text-[18px] font-black text-[var(--s-text)]">{p.credits.toLocaleString("en-US")} credits</span><span className="text-[13px] text-[var(--s-faint)]">{apple ? "With your Apple ID" : "With a card"}</span></span>
              <span className={`${softBtn} min-h-9 px-4 text-[14px]`}>{busy === p.id ? <Loader2 className="h-4 w-4 animate-spin" /> : price ?? "…"}</span>
            </button></li>;
          })}</ul>}
      <p className="text-[12.5px] text-[var(--s-faint)]">Credits can't be cashed out or moved to another account.</p>
    </section>
    {history.length > 0 && <section aria-labelledby="cs-hist" className="space-y-2">
      <h2 id="cs-hist" className="text-[17px] font-bold text-[var(--s-text)]">History</h2>
      <ul className={`divide-y divide-[var(--s-line)] ${card}`}>{history.map((h, i) => <li key={i} className="flex items-center justify-between gap-3 px-4 py-3 text-[14px]">
        <span className="min-w-0"><span className="block truncate text-[var(--s-text)]">{h.what}</span><span className="text-[12px] text-[var(--s-faint)]">{new Date(h.at).toLocaleDateString()}</span></span>
        <span className={`shrink-0 font-bold tabular-nums ${h.credits > 0 ? "text-emerald-600" : "text-[var(--s-sub)]"}`}>{h.credits > 0 ? "+" : ""}{h.credits}</span>
      </li>)}</ul>
    </section>}
  </div>;
}

function UsePlugin({ id, api, say, back, today }: Common & { id: string; today: string }) {
  const [kit, setKit] = useState<KitDef | null>(null);
  const [kind, setKind] = useState("");
  const [records, setRecordsState] = useState<KitRecord[]>([]);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => { api<{ records: KitRecord[]; kit: KitDef; kind?: string }>(`/api/creator/records/${id}`).then((d) => { setKit(d.kit); setKind(d.kind ?? ""); setRecordsState(d.records); }).catch((e) => { say(e.message); back(); }); }, [api, id, say, back]);
  const setRecords = (update: (all: KitRecord[]) => KitRecord[]) => setRecordsState((all) => {
    const next = update(all);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => { api(`/api/creator/records/${id}`, "PUT", { records: next }).catch(() => say("Couldn't save. Check your connection.")); }, 600);
    return next;
  });
  if (!kit) return <><Back onClick={back} /><Spin /></>;
  if (kind === "files") return <div data-testid="creator-use"><Back onClick={back} />
    <h1 className="mb-3 text-[24px] font-bold text-[var(--s-text)]">{kit.name}</h1>
    <div className={`p-4 sm:p-5 ${card}`}><FilesView id={id} api={api} say={say} /></div>
  </div>;
  return <div data-testid="creator-use"><Back onClick={back} />
    <div className="rounded-2xl bg-white p-4 text-slate-900 sm:p-6"><KitPlugin def={kit} records={records} setRecords={setRecords} today={today} makeId={() => Math.random().toString(36).slice(2, 12)} say={say} /></div>
  </div>;
}

function Queue({ api, say, back }: Common) {
  const [list, setList] = useState<CView[] | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const load = useCallback(() => api<{ plugins: CView[] }>("/api/creator/admin/queue").then((d) => setList(d.plugins)).catch((e) => { say(e.message); setList([]); }), [api, say]);
  useEffect(() => { void load(); }, [load]);
  const decide = async (id: string, ok: boolean) => { try { await api(`/api/creator/admin/${id}/decide`, "POST", { ok, note: notes[id] || "" }); say(ok ? "Approved." : "Sent back."); void load(); } catch (e: any) { say(e.message); } };
  return <div className="space-y-4" data-testid="creator-queue">
    <Back onClick={back} />
    <h1 className="text-[26px] font-bold text-[var(--s-text)]">Review queue</h1>
    {list === null ? <Spin /> : !list.length ? <p className="text-[15px] text-[var(--s-sub)]">Nothing waiting. All caught up.</p>
      : list.map((p) => { const d = p.pending?.def ?? p.def; const price = p.pending?.price ?? p.price; return <article key={p.id} className={`space-y-3 p-5 ${card}`}>
          <div className="flex items-start gap-3"><CTile def={d} />
            <div className="min-w-0 flex-1"><h2 className="text-[17px] font-bold text-[var(--s-text)]">{d.name} <span className="text-[13px] font-semibold text-[var(--s-faint)]">@{p.handle} · {creditsLabel(price)}</span></h2>
              <p className="text-[13px] font-semibold text-[var(--s-accent-text)]">{p.pending ? "A change to a listed plugin" : p.status === "hidden" ? `Hidden after ${p.reports} reports. ${p.note ?? ""}` : "New, waiting for its first check"}</p>
              <p className="mt-1 text-[14px] text-[var(--s-sub)]">{d.tagline}</p></div></div>
          <p className="text-[14px] text-[var(--s-text)]">{d.description}</p>
          <ul className="list-disc pl-5 text-[13.5px] text-[var(--s-sub)]">{d.features.map((f) => <li key={f}>{f}</li>)}</ul>
          {d.kind === "files" ? <details className="rounded-xl bg-[var(--s-raised)] p-3 text-[13.5px] text-[var(--s-sub)]"><summary className="cursor-pointer font-semibold text-[var(--s-text)]">Open the files ({inside(d)})</summary>
            <div className="mt-2"><FilesView id={p.id} api={api} say={say} pending /></div></details>
          : <details className="rounded-xl bg-[var(--s-raised)] p-3 text-[13.5px] text-[var(--s-sub)]"><summary className="cursor-pointer font-semibold text-[var(--s-text)]">Everything in it ({inside(d)})</summary>
            <pre className="mt-2 max-h-72 overflow-auto whitespace-pre-wrap font-sans">{(d.items ?? []).join("\n") || (d.cards ?? []).map((c) => c.a ? `${c.t} | ${c.a}` : c.t).join("\n") || (d.fields ?? []).map((f) => `${f.label} (${f.type})`).join("\n") || `${d.unit ?? ""} ${d.ask ?? ""}`}</pre></details>}
          <input value={notes[p.id] ?? ""} onChange={(e) => setNotes({ ...notes, [p.id]: e.target.value })} maxLength={300} placeholder="Why it's being sent back (they see this)" className={field} aria-label="Note to the creator" />
          <div className="flex flex-wrap gap-2"><button type="button" onClick={() => decide(p.id, true)} className={solid} data-testid="creator-approve">Approve</button><button type="button" onClick={() => decide(p.id, false)} className={softBtn}>{p.status === "hidden" && !p.pending ? "Take it down" : "Send back"}</button></div>
        </article>; })}
  </div>;
}

/** Marketplace, before it opens (shared/creatorStore.ts CREATOR_STORE_OPEN): what's coming, in plain words. Admins
 *  can open the real thing to check it. */
export function CreatorComingSoon({ isAdmin, onPreview }: { isAdmin: boolean; onPreview: () => void }) {
  const points: [ReactNode, string, string][] = [
    [<Hammer key="h" className="h-5 w-5" />, "Make a plugin, no code", "A checklist, list, daily tracker or card deck, with a live preview as you go."],
    [<Coins key="c" className="h-5 w-5" />, "Price it", "Free, or $0.99 to $9.99. You keep 70% of every sale and tip."],
    [<ShieldCheck key="s" className="h-5 w-5" />, "Checked by Arise", "Every plugin is reviewed before it's listed, so the gallery stays safe."],
    [<Store key="t" className="h-5 w-5" />, "Sold to everyone on Arise", "People find it in the Plugin Store, rate it, follow you and tip you."],
  ];
  return <section className="space-y-5" data-testid="creator-coming-soon" aria-labelledby="creator-soon-title">
    <div className="overflow-hidden rounded-3xl border border-[var(--s-line)] p-6 sm:p-8" style={{ background: "linear-gradient(135deg, var(--s-accent-soft), var(--s-surface))" }}>
      <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--s-accent)] px-3 py-1 text-[12px] font-bold uppercase tracking-wider text-[var(--s-on-accent)]">Coming soon</span>
      <h2 id="creator-soon-title" className="mt-3 text-[26px] font-bold leading-tight tracking-tight text-[var(--s-text)] sm:text-[30px]">Make a plugin. Sell it. Get paid.</h2>
      <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-[var(--s-sub)]">Soon anyone with an Arise account will be able to make their own plugin and sell it here to everyone who uses Arise. We're putting the finishing touches on it.</p>
    </div>
    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">{points.map(([icon, t, d]) => <li key={t} className={`flex gap-3 p-4 ${card}`}>
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--s-accent-soft)] text-[var(--s-accent-text)]">{icon}</span>
      <span className="min-w-0"><span className="block text-[15px] font-bold text-[var(--s-text)]">{t}</span><span className="block text-[13.5px] leading-snug text-[var(--s-sub)]">{d}</span></span>
    </li>)}</ul>
    {isAdmin && <div className={`flex flex-wrap items-center gap-3 p-4 ${card}`}>
      <span className="min-w-0 flex-1 text-[13.5px] text-[var(--s-sub)]">Only admins see this button. Everyone else sees Coming soon.</span>
      <button type="button" onClick={onPreview} className={`${btn} bg-[var(--s-raised)] text-[var(--s-text)]`} data-testid="creator-preview">Preview it as admin</button>
    </div>}
  </section>;
}
