// The plugin maker in "Marketplace" (CreatorShelf.tsx): your creator name, what you've earned and your
// payouts (Stripe), your plugins and where each one is (draft, being checked, listed, sent back), and the
// editor: pick a kind (checklist, list, daily tracker, card deck, template files), fill it in, see it live, set a
// price, send it to Arise for a check. Everything is checked the same way on the server (shared/creatorStore.ts).
// Template files (Dec 10, 2026) go straight from the browser to storage through a signed upload link.
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CircleDollarSign, Eye, ImagePlus, Link2, Loader2, Pencil, Plus, Send, Trash2, Upload } from "lucide-react";
import { isNativeApp, openOutside } from "@/lib/nativeApp";
import KitPlugin from "@/components/plugin-kit/KitPlugin";
import { SuperBoundary } from "@/components/super-apps/SuperBoundary";
import { kitIcon } from "@/components/plugin-kit/kitIcons";
import type { KitRecord } from "@shared/pluginKit";
import {
  CREATOR_CATEGORIES, CREATOR_COLORS, CREATOR_FILES_MAX, CREATOR_FILE_MAX_MB, CREATOR_FILE_TYPES, CREATOR_ICONS, CREATOR_KINDS, KIND_INFO, PRICE_MAX_CENTS, PRICE_MIN_PAID_CENTS, PRICE_TIERS, cleanCreatorDef, cleanTemplateLink, cleanSite,
  FOUNDERS_SPECIAL, cardFee, creatorFileProblem, dollars, priceFromText, priceLabel, priceProblem, sellerGets, toKitDef, type CreatorDef, type CreatorKind,
} from "@shared/creatorStore";
import { smallSquareImage } from "@/lib/smallImage";
import { Back, CTile, FileRows, card, field, ring, softBtn, solid, btn, type Api, type CView } from "./CreatorShelf";

type Me = {
  me: { handle: string; bio: string; about?: string; avatar?: string; site?: string; color?: string } | null; credits: number; founders?: boolean;
  earnings: { cents: number; total: number; sales: { at: number; name: string; credits: number; cents: number; tip?: boolean }[]; payouts: { at: number; cents: number }[] };
  payouts: { started: boolean; ready: boolean; min: number; configured: boolean };
  mine: CView[];
};
const STATUS: Record<string, [string, string]> = {
  draft: ["Draft", "bg-[var(--s-raised)] text-[var(--s-sub)]"], review: ["Being checked", "bg-amber-100 text-amber-800"], live: ["Listed", "bg-emerald-100 text-emerald-800"],
  rejected: ["Sent back", "bg-rose-100 text-rose-800"], hidden: ["Hidden after reports", "bg-rose-100 text-rose-800"],
};
const blank = (kind: CreatorKind): CreatorDef => ({ kind, name: "", tagline: "", description: "", features: [], category: "Everyday", icon: kind === "files" ? "FileSpreadsheet" : "ListChecks", color: CREATOR_COLORS[0], ...(kind === "list" ? { fields: [{ label: "Name", type: "text" }], statuses: [] } : {}), ...(kind === "cards" ? { noun: "card", cards: [] } : {}), ...(kind === "checklist" ? { items: [] } : {}), ...(kind === "files" ? { files: [], link: "" } : {}) });
// "New plugin" opens Plugin Maker, the new maker (its own Sell sends it to the same check and the Marketplace).
const MakerApp = lazy(() => import("@/components/plugin-maker/MakerApp"));
const backTo = () => (isNativeApp() ? "https://arisetodo.com/" : window.location.href.split("#")[0].split("?")[0]);

export default function CreatorStudio({ api, say, today, openPlugin, openCreator }: { api: Api; say: (m: string) => void; today: string; openPlugin: (id: string) => void; openCreator: (handle: string) => void }) {
  const [me, setMe] = useState<Me | null>(null);
  const [editing, setEditing] = useState<{ id?: string; def: CreatorDef; price: number } | null>(null);
  const [page, setPage] = useState(false);
  const [making, setMaking] = useState(false);
  const load = useCallback(() => api<Me>("/api/creator/me").then(setMe).catch((e) => say(e.message)), [api, say]);
  useEffect(() => { void load(); }, [load]);
  if (!me) return <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-[var(--s-faint)]" /></div>;
  if (!me.me?.handle) return <Handle api={api} say={say} onDone={load} />;
  if (making) return <div className="space-y-4" data-testid="creator-maker">
    <Back onClick={() => { setMaking(false); void load(); }} />
    <SuperBoundary name="Plugin Maker"><Suspense fallback={<div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-[var(--s-faint)]" /></div>}><MakerApp /></Suspense></SuperBoundary>
  </div>;
  if (page) return <PageEditor api={api} say={say} start={me.me} onDone={() => { setPage(false); void load(); }} />;
  if (editing) return <Editor api={api} say={say} today={today} start={editing} payoutsReady={me.payouts.started} founders={me.founders ?? FOUNDERS_SPECIAL} onDone={() => { setEditing(null); void load(); }} />;
  return <div className="space-y-6" data-testid="creator-studio">
    <header>
      <p className="text-[12px] font-bold uppercase tracking-[.12em] text-[var(--s-accent-text)]">Your creator page</p>
      <h1 className="text-[28px] font-bold leading-tight tracking-[-.02em] text-[var(--s-text)]">@{me.me.handle}</h1>
      {me.me.bio && <p className="text-[15px] text-[var(--s-sub)]">{me.me.bio}</p>}
      <p className="mt-1 text-[13.5px] text-[var(--s-faint)]">This is the page other people see when they tap your name: your picture, what you make and what you tell them about you.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={() => setPage(true)} className={softBtn} data-testid="creator-edit-page"><Pencil className="h-4 w-4" />Edit your page</button>
        <button type="button" onClick={() => openCreator(me.me!.handle)} className={`${btn} bg-[var(--s-raised)] text-[var(--s-text)]`} data-testid="creator-see-page"><Eye className="h-4 w-4" />See it as others do</button>
      </div>
    </header>
    <Earnings api={api} say={say} me={me} reload={load} />
    <section aria-labelledby="st-mine" className="space-y-3">
      <div className="flex items-end justify-between gap-3">
        <h2 id="st-mine" className="text-[22px] font-bold text-[var(--s-text)]">Your plugins and templates</h2>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setEditing({ def: blank("files"), price: 0 })} className={solid} data-testid="creator-new-template"><Upload className="h-4 w-4" />Upload a template or GPT</button>
          <button type="button" onClick={() => setMaking(true)} className={softBtn} data-testid="creator-new"><Plus className="h-4 w-4" />New plugin</button>
        </div>
      </div>
      {me.mine.length ? <ul className="space-y-3">{me.mine.map((p) => {
        const [label, tone] = STATUS[p.status] ?? STATUS.draft;
        return <li key={p.id} className={`p-4 ${card}`}>
          <div className="flex items-center gap-3"><CTile def={p.pending?.def ?? p.def} />
            <div className="min-w-0 flex-1"><p className="truncate text-[16px] font-bold text-[var(--s-text)]">{(p.pending?.def ?? p.def).name || "Untitled"}</p>
              <p className="flex flex-wrap items-center gap-2 text-[13px] text-[var(--s-faint)]"><span className={`rounded-full px-2 py-0.5 text-[12px] font-bold ${tone}`}>{label}</span>{p.pending && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[12px] font-bold text-amber-800">Change being checked</span>}{priceLabel(p.pending?.price ?? p.price)} · {p.buyers} {p.buyers === 1 ? "person" : "people"}</p></div></div>
          {p.note && <p className="mt-2 rounded-xl bg-rose-50 px-3 py-2 text-[13.5px] text-rose-800">From Arise: {p.note}</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={() => setEditing({ id: p.id, def: p.pending?.def ?? p.def, price: p.pending?.price ?? p.price })} className={softBtn}>Edit</button>
            {p.status === "live" && <button type="button" onClick={() => openPlugin(p.id)} className={`${btn} bg-[var(--s-raised)] text-[var(--s-text)]`}><Eye className="h-4 w-4" />See its page</button>}
            {(p.status === "draft" || p.status === "rejected") && <button type="button" onClick={async () => { try { const r = await api<{ message: string }>(`/api/creator/plugins/${p.id}/submit`, "POST", {}); say(r.message); void load(); } catch (e: any) { say(e.message); } }} className={solid}><Send className="h-4 w-4" />Send for review</button>}
            <button type="button" onClick={async () => { if (!window.confirm(`Take down ${p.def.name || "this plugin"}? People who have it keep it.`)) return; try { const r = await api<{ message: string }>(`/api/creator/plugins/${p.id}`, "DELETE"); say(r.message); void load(); } catch (e: any) { say(e.message); } }} className={`${btn} text-[var(--s-sub)]`}><Trash2 className="h-4 w-4" />Take down</button>
          </div>
        </li>;
      })}</ul> : <p className={`p-6 text-center text-[15px] text-[var(--s-sub)] ${card}`}>Nothing yet. Upload a template (Google Sheets, Excel, docs, slides, pictures and more), or make a plugin: a checklist, a list, a daily tracker or a deck of cards.</p>}
    </section>
    {(me.founders ?? FOUNDERS_SPECIAL)
      ? <p className="rounded-xl bg-[var(--s-accent-soft)] px-3 py-2 text-[13.5px] text-[var(--s-accent-text)]" data-testid="creator-founders"><b>Founders special:</b> for a limited time Arise takes no fee. You get every sale and tip, less the card company's fee (2.9% + 30¢).</p>
      : <p className="text-[12.5px] text-[var(--s-faint)]">You keep 70% of every sale and tip; Arise keeps 30%, which covers the card company's fee.</p>}
    <p className="text-[12.5px] text-[var(--s-faint)]">Buyers pay by card. Arise checks every plugin and template before it's listed and can remove one that breaks the rules. Only sell what you made or have the right to sell.</p>
  </div>;
}

function Handle({ api, say, onDone }: { api: Api; say: (m: string) => void; onDone: () => void }) {
  const [handle, setHandle] = useState(""); const [bio, setBio] = useState(""); const [busy, setBusy] = useState(false);
  return <form className={`space-y-4 p-5 ${card}`} onSubmit={async (e) => { e.preventDefault(); setBusy(true); try { await api("/api/creator/me", "PUT", { handle, bio }); onDone(); } catch (x: any) { say(x.message); } finally { setBusy(false); } }} data-testid="creator-handle">
    <div><h1 className="text-[24px] font-bold text-[var(--s-text)]">Pick your creator name</h1><p className="mt-1 text-[14.5px] text-[var(--s-sub)]">It shows on your plugins and your creator page. 3 to 20 letters, numbers, dots or underscores.</p></div>
    <label className="block text-[13px] font-bold text-[var(--s-sub)]">Creator name<span className="mt-1 flex items-center gap-1"><span className="text-[18px] font-bold text-[var(--s-faint)]">@</span><input value={handle} onChange={(e) => setHandle(e.target.value.replace(/\s/g, ""))} maxLength={20} autoCapitalize="none" autoCorrect="off" className={field} required /></span></label>
    <label className="block text-[13px] font-bold text-[var(--s-sub)]">A line about you (optional)<input value={bio} onChange={(e) => setBio(e.target.value)} maxLength={160} className={`${field} mt-1`} /></label>
    <button type="submit" disabled={busy || handle.length < 3} className={solid}>Save</button>
  </form>;
}

/** Their public page: a photo, a line, a longer "about", a color and a link to their own site or shop. */
function PageEditor({ api, say, start, onDone }: { api: Api; say: (m: string) => void; start: NonNullable<Me["me"]>; onDone: () => void }) {
  const [bio, setBio] = useState(start.bio ?? ""); const [about, setAbout] = useState(start.about ?? ""); const [site, setSite] = useState(start.site ?? "");
  const [avatar, setAvatar] = useState(start.avatar ?? ""); const [color, setColor] = useState(start.color || CREATOR_COLORS[0]); const [busy, setBusy] = useState(false);
  const label = "block text-[13px] font-bold text-[var(--s-sub)]";
  const badSite = !!site.trim() && !cleanSite(site);
  return <form className="space-y-4" data-testid="creator-page-editor" onSubmit={async (e) => { e.preventDefault(); setBusy(true); try { await api("/api/creator/me", "PUT", { handle: start.handle, bio, about, site: site.trim() ? cleanSite(site) : "", avatar, color }); say("Your page is saved."); onDone(); } catch (x: any) { say(x.message); } finally { setBusy(false); } }}>
    <Back onClick={onDone} label="Your plugins" />
    <h1 className="text-[26px] font-bold text-[var(--s-text)]">Your creator page</h1>
    <div className={`flex items-center gap-4 p-4 ${card}`}>
      {avatar ? <img src={avatar} alt="" className="h-20 w-20 shrink-0 rounded-full object-cover" /> : <span className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full text-[30px] font-black uppercase text-white" style={{ background: color }} aria-hidden>{start.handle.slice(0, 1)}</span>}
      <div className="space-y-2">
        <input type="file" accept="image/*" id="creator-avatar-input" className="sr-only" data-testid="creator-avatar-input" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; try { setAvatar(await smallSquareImage(f)); } catch (x: any) { say(x.message); } }} />
        <label htmlFor="creator-avatar-input" className={`${softBtn} cursor-pointer`}><ImagePlus className="h-4 w-4" />{avatar ? "Change photo" : "Add a photo or logo"}</label>
        {avatar && <button type="button" onClick={() => setAvatar("")} className={`${btn} min-h-9 px-3 text-[13px] text-[var(--s-sub)]`}>Remove photo</button>}
      </div>
    </div>
    <label className={label}>One line about you<input value={bio} onChange={(e) => setBio(e.target.value)} maxLength={160} placeholder="Teacher in Denver. I make planners and classroom sheets." className={`${field} mt-1`} /></label>
    <label className={label}>About you and what you make<textarea value={about} onChange={(e) => setAbout(e.target.value)} maxLength={800} rows={6} placeholder="Tell people who you are and what your templates are good for." className={`${field} mt-1`} data-testid="creator-about-input" /></label>
    <label className={label}><span className="flex items-center gap-1.5"><Link2 className="h-4 w-4" />Your own site or shop (optional)</span><input value={site} onChange={(e) => setSite(e.target.value)} inputMode="url" autoCapitalize="none" autoCorrect="off" placeholder="yourname.com" className={`${field} mt-1`} /></label>
    {badSite && <p className="text-[12.5px] text-rose-600">That doesn't look like a web address.</p>}
    <fieldset><legend className={label}>Color (shows when you have no photo)</legend><div className="mt-1 flex flex-wrap gap-2">{CREATOR_COLORS.map((c) => <button key={c} type="button" onClick={() => setColor(c)} aria-pressed={color === c} aria-label={c} className={`h-9 w-9 rounded-full ${ring} ${color === c ? "ring-2 ring-[var(--s-text)] ring-offset-2 ring-offset-[var(--s-bg)]" : ""}`} style={{ background: c }} />)}</div></fieldset>
    <button type="submit" disabled={busy || badSite} className={solid} data-testid="creator-page-save">Save your page</button>
  </form>;
}

function Earnings({ api, say, me, reload }: { api: Api; say: (m: string) => void; me: Me; reload: () => void }) {
  const [busy, setBusy] = useState(false);
  const e = me.earnings, p = me.payouts;
  const go = async (path: string) => { setBusy(true); try { const r = await api<{ url: string }>(path, "POST", { returnTo: backTo() }); openOutside(r.url); } catch (x: any) { say(x.message); } finally { setBusy(false); } };
  return <section className={`space-y-3 p-5 ${card}`} aria-labelledby="st-earn" data-testid="creator-earnings">
    <h2 id="st-earn" className="flex items-center gap-2 text-[17px] font-bold text-[var(--s-text)]"><CircleDollarSign className="h-5 w-5 text-[var(--s-accent-text)]" />What you've earned</h2>
    <div className="grid grid-cols-2 gap-3">
      <div className="rounded-xl bg-[var(--s-raised)] p-3"><p className="text-[12px] font-bold uppercase tracking-wide text-[var(--s-faint)]">Ready to pay out</p><p className="text-[26px] font-black tabular-nums text-[var(--s-text)]">{dollars(e.cents)}</p></div>
      <div className="rounded-xl bg-[var(--s-raised)] p-3"><p className="text-[12px] font-bold uppercase tracking-wide text-[var(--s-faint)]">All time</p><p className="text-[26px] font-black tabular-nums text-[var(--s-text)]">{dollars(e.total)}</p></div>
    </div>
    {!p.configured ? <p className="text-[14px] text-[var(--s-sub)]">Payouts open soon. You can make free plugins now.</p>
      : !p.started ? <><p className="text-[14px] text-[var(--s-sub)]">To sell plugins, set up payouts: Stripe sends what you earn to your bank.</p><button type="button" disabled={busy} onClick={() => go("/api/creator/payouts/setup")} className={solid} data-testid="creator-payouts-setup">Set up payouts</button></>
      : !p.ready ? <><p className="text-[14px] text-[var(--s-sub)]">Stripe still needs a few details before it can pay you.</p><button type="button" disabled={busy} onClick={() => go("/api/creator/payouts/setup")} className={solid}>Finish setting up</button></>
      : <div className="flex flex-wrap gap-2">
          <button type="button" disabled={busy || e.cents < p.min} onClick={async () => { setBusy(true); try { const r = await api<{ sent: number }>("/api/creator/payouts/withdraw", "POST", {}); say(`${dollars(r.sent)} is on its way to your bank.`); reload(); } catch (x: any) { say(x.message); } finally { setBusy(false); } }} className={solid} data-testid="creator-withdraw">Pay me {dollars(e.cents)}</button>
          <button type="button" disabled={busy} onClick={() => go("/api/creator/payouts/dashboard")} className={softBtn}>Bank and payout details</button>
          {e.cents < p.min && <p className="w-full text-[13px] text-[var(--s-faint)]">Payouts start at {dollars(p.min)}.</p>}
        </div>}
    {e.sales.length > 0 && <details className="text-[14px] text-[var(--s-sub)]"><summary className="cursor-pointer font-semibold text-[var(--s-text)]">Recent sales and tips</summary>
      <ul className="mt-2 divide-y divide-[var(--s-line)]">{e.sales.slice(0, 20).map((s, i) => <li key={i} className="flex justify-between gap-3 py-2"><span className="truncate">{s.tip ? "Tip" : s.name} · {new Date(s.at).toLocaleDateString()}</span><span className="shrink-0 font-bold tabular-nums">+{dollars(s.cents)}</span></li>)}</ul></details>}
  </section>;
}

const lines = (s: string) => s.split("\n").map((x) => x.trim()).filter(Boolean);
function Editor({ api, say, today, start, payoutsReady, founders, onDone }: { api: Api; say: (m: string) => void; today: string; start: { id?: string; def: CreatorDef; price: number }; payoutsReady: boolean; founders: boolean; onDone: () => void }) {
  const [def, setDef] = useState<CreatorDef>(start.def);
  const [price, setPrice] = useState(start.price);
  const [priceText, setPriceText] = useState(start.price ? (start.price / 100).toFixed(2) : "");
  const priceBad = priceFromText(priceText) === null ? "Type a price like 4.99." : priceProblem(price);
  const [busy, setBusy] = useState(false);
  const [id, setId] = useState(start.id);
  const [records, setRecords] = useState<KitRecord[]>([]);
  const set = (patch: Partial<CreatorDef>) => setDef((d) => ({ ...d, ...patch }));
  const { problems } = useMemo(() => cleanCreatorDef(def), [def]);
  const kit = useMemo(() => toKitDef(id || "u-preview0000", cleanCreatorDef(def).def), [def, id]);
  const save = async (send: boolean) => {
    setBusy(true);
    try {
      let pid = id;
      if (pid) await api(`/api/creator/plugins/${pid}`, "PUT", { def, price });
      else { pid = (await api<{ plugin: CView }>("/api/creator/plugins", "POST", { def, price })).plugin.id; setId(pid); }
      if (send) { const r = await api<{ message: string }>(`/api/creator/plugins/${pid}/submit`, "POST", {}); say(r.message); onDone(); }
      else say(start.id && def !== start.def ? "Saved. A change to a listed plugin goes live after Arise checks it." : "Saved.");
    } catch (e: any) { say(e.message); } finally { setBusy(false); }
  };
  const label = "block text-[13px] font-bold text-[var(--s-sub)]";
  return <div className="space-y-5" data-testid="creator-editor">
    <Back onClick={onDone} label="Your plugins" />
    <h1 className="text-[26px] font-bold text-[var(--s-text)]">{def.kind === "files" ? (start.id ? "Edit template" : "Upload a template") : start.id ? "Edit plugin" : "New plugin"}</h1>
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="space-y-4">
        {!start.id && <fieldset><legend className={label}>What kind?</legend>
          <div className="mt-1 grid grid-cols-2 gap-2">{CREATOR_KINDS.map((k) => <button key={k} type="button" aria-pressed={def.kind === k} onClick={() => setDef({ ...blank(k), name: def.name, tagline: def.tagline, description: def.description, features: def.features, category: def.category, icon: def.icon === blank(def.kind).icon ? blank(k).icon : def.icon, color: def.color })}
            className={`rounded-xl border p-3 text-left ${ring} ${def.kind === k ? "border-[var(--s-accent)] bg-[var(--s-accent-soft)]" : "border-[var(--s-line)] bg-[var(--s-surface)]"}`}>
            <span className="block text-[15px] font-bold text-[var(--s-text)]">{KIND_INFO[k].label}</span><span className="text-[12.5px] text-[var(--s-sub)]">{KIND_INFO[k].blurb}</span></button>)}</div></fieldset>}
        <label className={label}>Name<input value={def.name} onChange={(e) => set({ name: e.target.value })} maxLength={40} className={`${field} mt-1`} data-testid="creator-name" /></label>
        <label className={label}>Tagline (one line)<input value={def.tagline} onChange={(e) => set({ tagline: e.target.value })} maxLength={80} className={`${field} mt-1`} /></label>
        <label className={label}>Description<textarea value={def.description} onChange={(e) => set({ description: e.target.value })} maxLength={600} rows={3} className={`${field} mt-1`} /></label>
        <label className={label}>What it does (one per line, 2 to 5)<textarea value={def.features.join("\n")} onChange={(e) => set({ features: e.target.value.split("\n").slice(0, 5) })} rows={3} className={`${field} mt-1`} /></label>

        {def.kind === "checklist" && <label className={label}>Checklist items (one per line, at least 3)<textarea value={(def.items ?? []).join("\n")} onChange={(e) => set({ items: e.target.value.split("\n") })} rows={6} className={`${field} mt-1`} /></label>}
        {def.kind === "list" && <fieldset className="space-y-2"><legend className={label}>Fields (up to 6)</legend>
          {(def.fields ?? []).map((f, i) => <div key={i} className="flex gap-2">
            <input value={f.label} onChange={(e) => set({ fields: def.fields!.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })} maxLength={30} placeholder="Field name" className={field} aria-label={`Field ${i + 1}`} />
            <select value={f.type} onChange={(e) => set({ fields: def.fields!.map((x, j) => (j === i ? { ...x, type: e.target.value as any } : x)) })} className={`${field} w-32`} aria-label={`Field ${i + 1} type`}><option value="text">Text</option><option value="number">Number</option><option value="money">Money</option><option value="date">Date</option></select>
            <button type="button" onClick={() => set({ fields: def.fields!.filter((_, j) => j !== i) })} className={`${btn} px-3 text-[var(--s-sub)]`} aria-label="Remove field"><Trash2 className="h-4 w-4" /></button></div>)}
          {(def.fields ?? []).length < 6 && <button type="button" onClick={() => set({ fields: [...(def.fields ?? []), { label: "", type: "text" }] })} className={softBtn}><Plus className="h-4 w-4" />Add a field</button>}
          <label className={label}>Stages to move things through (optional, one per line)<textarea value={(def.statuses ?? []).join("\n")} onChange={(e) => set({ statuses: e.target.value.split("\n").slice(0, 5) })} rows={3} placeholder={"To do\nDoing\nDone"} className={`${field} mt-1`} /></label>
        </fieldset>}
        {def.kind === "log" && <div className="grid grid-cols-2 gap-3">
          <label className={label}>What's counted<input value={def.unit ?? ""} onChange={(e) => set({ unit: e.target.value })} maxLength={20} placeholder="cups, minutes, pages" className={`${field} mt-1`} /></label>
          <label className={label}>Daily goal (optional)<input value={def.goal ?? ""} onChange={(e) => set({ goal: Number(e.target.value) || undefined })} inputMode="decimal" className={`${field} mt-1`} /></label>
          <label className={`${label} col-span-2`}>The question each day<input value={def.ask ?? ""} onChange={(e) => set({ ask: e.target.value })} maxLength={80} placeholder="How many cups of water today?" className={`${field} mt-1`} /></label>
        </div>}
        {def.kind === "files" && <FilesEditor api={api} say={say} def={def} set={set} />}
        {def.kind === "cards" && <>
          <label className={label}>Each one is a…<input value={def.noun ?? ""} onChange={(e) => set({ noun: e.target.value })} maxLength={20} placeholder="question, tip, prompt" className={`${field} mt-1`} /></label>
          <label className={label}>Cards (one per line, at least 5; add " | " and an answer to hide it until tapped)<textarea value={(def.cards ?? []).map((c) => (c.a ? `${c.t} | ${c.a}` : c.t)).join("\n")} onChange={(e) => set({ cards: e.target.value.split("\n").map((l) => { const [t, ...a] = l.split(" | "); return a.length ? { t, a: a.join(" | ") } : { t }; }) })} rows={8} className={`${field} mt-1`} /></label>
        </>}

        <label className={label}>Category<select value={def.category} onChange={(e) => set({ category: e.target.value as any })} className={`${field} mt-1`}>{CREATOR_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></label>
        <fieldset><legend className={label}>Icon</legend><div className="mt-1 flex max-h-40 flex-wrap gap-1.5 overflow-y-auto">{CREATOR_ICONS.map((ic) => { const I = kitIcon(ic); return <button key={ic} type="button" onClick={() => set({ icon: ic })} aria-pressed={def.icon === ic} aria-label={ic} className={`flex h-10 w-10 items-center justify-center rounded-xl ${ring} ${def.icon === ic ? "bg-[var(--s-chip-on)] text-[var(--s-chip-on-text)]" : "bg-[var(--s-raised)] text-[var(--s-sub)]"}`}><I className="h-5 w-5" /></button>; })}</div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <input type="file" accept="image/*" id="creator-icon-input" className="sr-only" data-testid="creator-icon-input" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; try { set({ iconImg: await smallSquareImage(f) }); } catch (x: any) { say(x.message); } }} />
            <label htmlFor="creator-icon-input" className={`${softBtn} min-h-10 cursor-pointer px-4 text-[14px]`}><ImagePlus className="h-4 w-4" />{def.iconImg ? "Change my own icon" : "Upload your own icon"}</label>
            {def.iconImg && <><img src={def.iconImg} alt="Your icon" className="h-10 w-10 rounded-xl object-cover" /><button type="button" onClick={() => set({ iconImg: undefined })} className={`${btn} min-h-9 px-3 text-[13px] text-[var(--s-sub)]`}>Use a drawn icon instead</button></>}
          </div></fieldset>
        <fieldset><legend className={label}>Color</legend><div className="mt-1 flex flex-wrap gap-2">{CREATOR_COLORS.map((c) => <button key={c} type="button" onClick={() => set({ color: c })} aria-pressed={def.color === c} aria-label={c} className={`h-9 w-9 rounded-full ${ring} ${def.color === c ? "ring-2 ring-[var(--s-text)] ring-offset-2 ring-offset-[var(--s-bg)]" : ""}`} style={{ background: c }} />)}</div></fieldset>

        <fieldset><legend className={label}>Price</legend>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1 rounded-xl border border-[var(--s-line)] bg-[var(--s-raised)] px-3"><span className="text-[18px] font-bold text-[var(--s-faint)]" aria-hidden>$</span>
              <input value={priceText} onChange={(e) => { const t = e.target.value.replace(/[^\d.,]/g, "").slice(0, 7); setPriceText(t); const c = priceFromText(t); if (c !== null) setPrice(c); }} inputMode="decimal" placeholder="0 = free" aria-label="Your price in dollars" className="w-28 bg-transparent py-2.5 text-[18px] font-bold tabular-nums text-[var(--s-text)] outline-none" data-testid="creator-price-input" /></label>
            {PRICE_TIERS.map((t) => <button key={t} type="button" onClick={() => { setPrice(t); setPriceText(t ? (t / 100).toFixed(2) : ""); }} aria-pressed={price === t} className={`inline-flex h-10 items-center rounded-full px-4 text-[14px] font-bold ${ring} ${price === t ? "bg-[var(--s-chip-on)] text-[var(--s-chip-on-text)]" : "bg-[var(--s-raised)] text-[var(--s-text)]"}`} data-testid="creator-price">{priceLabel(t)}</button>)}
          </div>
          <p className="mt-1.5 text-[13px] text-[var(--s-faint)]">Set any price: free, or from {priceLabel(PRICE_MIN_PAID_CENTS)} up to {priceLabel(PRICE_MAX_CENTS)}.</p>
          {priceBad && <p className="mt-1 text-[13px] font-semibold text-rose-600" data-testid="creator-price-problem">{priceBad}</p>}
          <p className="mt-1.5 text-[13px] text-[var(--s-faint)]">{price && !priceBad ? `You get ${dollars(sellerGets(price, founders))} each time it's bought${founders ? ` (the price less the card company's ${dollars(cardFee(price))}; no Arise fee during the founders special)` : ""}.${payoutsReady ? "" : " Set up payouts before you send a paid plugin for review."}` : !price ? "Free plugins can be listed right away after the check." : ""}</p>
        </fieldset>
      </div>

      <aside className="space-y-3 lg:sticky lg:top-4 lg:self-start" aria-label="Preview">
        <div className={`flex items-center gap-3 p-4 ${card}`}><CTile def={def} size="lg" /><div className="min-w-0"><p className="truncate text-[17px] font-bold text-[var(--s-text)]">{def.name || "Your plugin"}</p><p className="truncate text-[13.5px] text-[var(--s-sub)]">{def.tagline || "Its tagline"}</p><p className="text-[13px] font-bold text-[var(--s-accent-text)]">{priceLabel(price)}</p></div></div>
        {def.kind === "files"
          ? <div className={`p-4 ${card}`}><p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-[var(--s-faint)]">What people get</p><FileRows files={def.files ?? []} linkKind={cleanTemplateLink(def.link) ? (cleanCreatorDef(def).def.linkKind ?? "") : ""} empty="Add files or a Google link." /></div>
          : <div className="rounded-2xl bg-white p-4 text-slate-900"><p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-slate-400">Try it: this is what people get</p><SuperBoundary key={JSON.stringify(kit)} name="The preview"><KitPlugin def={kit} records={records} setRecords={(u) => setRecords(u)} today={today} makeId={() => Math.random().toString(36).slice(2, 12)} say={say} /></SuperBoundary></div>}
        {problems.length > 0 && <p className="rounded-xl bg-amber-50 px-3 py-2 text-[13.5px] text-amber-900" data-testid="creator-problems">Before it can be checked, it needs {problems.join(", ")}.</p>}
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={busy || def.name.trim().length < 1 || !!priceBad} onClick={() => save(false)} className={softBtn}>Save</button>
          <button type="button" disabled={busy || problems.length > 0 || !!priceBad} onClick={() => save(true)} className={solid} data-testid="creator-submit"><Send className="h-4 w-4" />Save and send for review</button>
        </div>
      </aside>
    </div>
  </div>;
}

const ACCEPT = Object.keys(CREATOR_FILE_TYPES).map((e) => `.${e}`).join(",");
/** A template's files and Google link. Each file goes from this device straight to storage (a signed link from
 *  POST /api/creator/upload-url); the server only keeps files in the maker's own folder. */
function FilesEditor({ api, say, def, set }: { api: Api; say: (m: string) => void; def: CreatorDef; set: (patch: Partial<CreatorDef>) => void }) {
  const [busy, setBusy] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const label = "block text-[13px] font-bold text-[var(--s-sub)]";
  const add = async (chosen: File[]) => {
    let next = [...(def.files ?? [])];
    for (const f of chosen) {
      if (next.length >= CREATOR_FILES_MAX) { say(`A template can hold up to ${CREATOR_FILES_MAX} files.`); break; }
      const problem = creatorFileProblem(f.name, f.size);
      if (problem) { say(problem); continue; }
      setBusy(`Uploading ${f.name}…`);
      try {
        const u = await api<{ url: string; key: string }>("/api/creator/upload-url", "POST", { name: f.name, size: f.size });
        const r = await fetch(u.url, { method: "PUT", headers: { "Content-Type": f.type || "application/octet-stream", "x-upsert": "false" }, body: f });
        if (!r.ok) throw new Error(`${f.name} didn't upload. Check your connection and try again.`);
        next = [...next, { key: u.key, name: f.name.slice(0, 120), size: f.size }];
        set({ files: next });
      } catch (e: any) { say(e.message); }
    }
    setBusy("");
    if (input.current) input.current.value = "";
  };
  const badLink = !!def.link?.trim() && !cleanTemplateLink(def.link);
  const isGpt = /chatgpt\.com|chat\.openai\.com/i.test(def.link ?? "");
  return <div className="space-y-3" data-testid="creator-files-editor">
    <fieldset className="space-y-2"><legend className={label}>Files (up to {CREATOR_FILES_MAX}, {CREATOR_FILE_MAX_MB} MB each)</legend>
      {(def.files ?? []).length > 0 && <FileRows files={def.files ?? []} onRemove={(i) => set({ files: (def.files ?? []).filter((_, j) => j !== i) })} />}
      <input ref={input} type="file" multiple accept={ACCEPT} className="sr-only" id="creator-file-input" onChange={(e) => void add(Array.from(e.target.files ?? []))} data-testid="creator-file-input" />
      <label htmlFor="creator-file-input" className={`${softBtn} cursor-pointer ${busy ? "pointer-events-none opacity-60" : ""}`}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}{busy || "Add files"}</label>
      <p className="text-[12.5px] text-[var(--s-faint)]">Excel, Numbers, CSV, Word, Pages, PowerPoint, Keynote, PDF, pictures, Photoshop, Illustrator, Figma, Procreate, audio, video, fonts or a zip.</p>
    </fieldset>
    <label className={label}><span className="flex items-center gap-1.5"><Link2 className="h-4 w-4" />Google Sheets, Docs or Slides link, or a custom GPT link (optional)</span>
      <input value={def.link ?? ""} onChange={(e) => set({ link: e.target.value })} inputMode="url" autoCapitalize="none" autoCorrect="off" placeholder="https://docs.google.com/spreadsheets/d/… or https://chatgpt.com/g/g-…" className={`${field} mt-1`} data-testid="creator-google-link" /></label>
    <p className={`text-[12.5px] ${badLink ? "text-rose-600" : "text-[var(--s-faint)]"}`}>{badLink ? "That isn't a Google Sheets, Docs or Slides link, or a custom GPT link (chatgpt.com/g/g-…)." : isGpt ? "Selling a custom GPT: paste its ChatGPT link. In ChatGPT, set the GPT to \"Anyone with the link\". People only get the link after they buy it, and you can sell it with or without files." : "In Google, set Share to \"Anyone with the link can view\". People who get your template get a \"Make a copy\" link, so your own stays yours. You can also paste a custom GPT link from ChatGPT (chatgpt.com/g/g-…)."}</p>
  </div>;
}
