// Arise Sites (Dec 11, 2026): build a real website in any hub (#/pro?app=sites, shared/ariseSites.ts). Pick a
// template, fill in your name, pictures, an Order or Book now section, links and how people pay, and publish it at
// arisetodo.com/s/<name> (with a link-in-bio page at /links) or on your own domain. Pictures come from a photo or
// from Designs; bookings land on the LifeHub or WorkHub calendar; paid orders go into Money. The preview is the
// very page visitors get (sitePage), so what you see is what they see. The look follows the hub's day or night.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AlertCircle, ArrowDown, ArrowUp, CalendarDays, Check, Clock, Copy, ExternalLink, Globe, HelpCircle, ImagePlus, Inbox, LayoutList, Link2, Loader2, Mail, Megaphone, Palette, Plus, Search, ShoppingBag, Star, Timer, Trash2, Users, Video, Wallet, X } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { API_BASE } from "@/lib/queryClient";
import { isNativeApp, openOutside } from "@/lib/nativeApp";
import { docsApi, type DocEntry } from "@/lib/cloudDocs";
import { sitesApi, siteAsset, type MySite } from "@/lib/sitesApi";
import { cleanDesign, type Design } from "@shared/office/designModel";
import {
  SECTION_NAMES, SECTION_TITLES, SITE_ACCENTS, SITE_LIMITS, SITE_TEMPLATES, SLOT_MINUTES, WEEK_DAYS, cleanSite, payOptions, publicView, sitePage, slugify, starterSite, templateOf, videoEmbed,
  type HoursWindow, type InboxEntry, type SectionId, type SiteConfig, type SiteItem, type SiteTemplate,
} from "@shared/ariseSites";
import "./sites.css";

type Tab = "design" | "content" | "sections" | "offer" | "links" | "settings" | "inbox" | "preview";
const TABS: { id: Tab; label: string; icon: ReactNode }[] = [
  { id: "design", label: "Design", icon: <Palette size={15} /> },
  { id: "content", label: "Content", icon: <ImagePlus size={15} /> },
  { id: "sections", label: "Sections", icon: <LayoutList size={15} /> },
  { id: "offer", label: "Order & Book", icon: <ShoppingBag size={15} /> },
  { id: "links", label: "Links", icon: <Link2 size={15} /> },
  { id: "settings", label: "Pay, book & domain", icon: <Wallet size={15} /> },
  { id: "inbox", label: "Inbox", icon: <Inbox size={15} /> },
];
const newId = () => Math.random().toString(36).slice(2, 10);
const deviceZone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Denver"; } catch { return "America/Denver"; } };

/** A starting point for each template (shared/ariseSites.ts starterSite), so a new site isn't empty. */
const starter = (t: SiteTemplate, name: string): SiteConfig => starterSite(t, name, { timeZone: deviceZone(), newId });

export default function SitesApp() {
  const { token } = useAuth();
  const api = useMemo(() => sitesApi(token), [token]);
  const [data, setData] = useState<MySite | null>(null);
  const [problem, setProblem] = useState("");
  const load = useCallback(async () => { try { setProblem(""); setData(await api.mine()); } catch (e: any) { setProblem(e.message); } }, [api]);
  useEffect(() => { void load(); }, [load]);
  if (!data) return <div className="asites asites-center" data-testid="arise-sites">{problem ? <><AlertCircle size={22} /><p>{problem}</p><button type="button" className="as-btn" onClick={() => void load()}>Try again</button></> : <><Loader2 className="as-spin" size={22} /><p>Opening Arise Website Maker…</p></>}</div>;
  if (!data.site.name && !data.site.slug) return <Start onStart={async (s) => { const r = await api.save(s); setData(r); }} />;
  return <Editor api={api} initial={data} />;
}

function Start({ onStart }: { onStart: (s: SiteConfig) => Promise<void> }) {
  const [name, setName] = useState("");
  const [pick, setPick] = useState<SiteTemplate>("studio");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  return <div className="asites" data-testid="arise-sites">
    <header className="as-head"><div><h2>Arise Website Maker</h2><p className="as-muted">A real website with your own address, a contact form, Book now or Order, and a link-in-bio page.</p></div></header>
    <label className="as-field as-wide"><span>What's it called?</span><input value={name} onChange={(e) => setName(e.target.value)} placeholder="Maya's Hair Studio" maxLength={80} data-testid="sites-start-name" /></label>
    <h3>Pick a template</h3>
    <div className="as-templates">{SITE_TEMPLATES.map((t) => <button key={t.id} type="button" aria-pressed={pick === t.id} onClick={() => setPick(t.id)} className="as-template" data-testid={`sites-template-${t.id}`}>
      <span className="as-swatch" style={{ background: `linear-gradient(135deg, ${t.light.surface} 0 50%, ${t.dark.surface} 50% 100%)` }}><i style={{ background: t.accent }} /></span>
      <b>{t.name}</b><span className="as-faint">{t.for}</span><span className="as-muted">{t.blurb}</span>
    </button>)}</div>
    {err && <p className="as-note as-bad"><AlertCircle size={15} />{err}</p>}
    <div className="as-row"><button type="button" className="as-btn as-primary" disabled={busy || !name.trim()} onClick={async () => { setBusy(true); setErr(""); try { await onStart(starter(pick, name.trim())); } catch (e: any) { setErr(e.message); setBusy(false); } }} data-testid="sites-start">{busy ? <Loader2 className="as-spin" size={15} /> : <Plus size={15} />}Make my site</button></div>
  </div>;
}

function Editor({ api, initial }: { api: ReturnType<typeof sitesApi>; initial: MySite }) {
  const { token } = useAuth();
  const [site, setSiteState] = useState<SiteConfig>(initial.site);
  const [saved, setSaved] = useState<MySite>(initial);
  const [state, setState] = useState<"saved" | "saving" | "unsaved" | "error">("saved");
  const [err, setErr] = useState("");
  const [tab, setTab] = useState<Tab>("design");
  const [toast, setToast] = useState("");
  const [picking, setPicking] = useState<null | ((url: string) => void)>(null);
  const [inbox, setInbox] = useState<InboxEntry[] | null>(null);
  const timer = useRef(0);
  const latest = useRef(site);
  const say = (t: string) => { setToast(t); window.setTimeout(() => setToast((x) => (x === t ? "" : x)), 2600); };

  const save = useCallback(async (s: SiteConfig) => {
    setState("saving");
    try { const r = await api.save(s); setSaved(r); setErr(""); setState(latest.current === s ? "saved" : "unsaved"); return r; }
    catch (e: any) { setErr(e.message); setState("error"); return null; }
  }, [api]);
  const setSite = (change: (s: SiteConfig) => SiteConfig) => setSiteState((s) => {
    const next = change(s); latest.current = next; setState("unsaved");
    window.clearTimeout(timer.current); timer.current = window.setTimeout(() => void save(next), 900);
    return next;
  });
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const loadInbox = useCallback(async () => { try { setInbox(await api.inbox()); } catch (e: any) { say(e.message); } }, [api]);
  useEffect(() => { if (tab === "inbox" && !inbox) void loadInbox(); }, [tab, inbox, loadInbox]);

  const publish = async (on: boolean) => {
    window.clearTimeout(timer.current);
    const next = { ...latest.current, published: on }; latest.current = next; setSiteState(next);
    const r = await save(next);
    if (!r) { const back = { ...next, published: !on }; latest.current = back; setSiteState(back); return; }
    say(on ? "Your site is live." : "Your site is hidden.");
  };
  const open = (url: string) => { if (!url) return; if (isNativeApp()) openOutside(url); else window.open(url, "_blank", "noopener"); };
  const copy = async (url: string) => { try { await navigator.clipboard.writeText(url); say("Copied"); } catch { say(url); } };

  const preview = useMemo(() => sitePage(publicView(cleanSite(site)), { mode: "site", api: "", home: "#", preview: true, assets: API_BASE }), [site]);
  const waiting = (inbox ?? []).filter((e) => e.status === "new").length || (inbox ? 0 : saved.waiting || 0);

  return <div className="asites" data-testid="arise-sites">
    <header className="as-head">
      <div className="as-grow"><h2>{site.name || "Arise Website Maker"}</h2>
        <p className="as-muted">{site.published ? <span className="as-live"><i />Live</span> : <span className="as-draft">Draft</span>}{saved.url && <> · <button type="button" className="as-link" onClick={() => open(saved.url)} data-testid="sites-open">{saved.url.replace(/^https?:\/\//, "")}<ExternalLink size={12} /></button></>}</p>
      </div>
      <span className="as-faint as-state" aria-live="polite">{state === "saving" ? "Saving…" : state === "unsaved" ? "Unsaved" : state === "error" ? "Not saved" : "Saved"}</span>
      <button type="button" className={`as-btn ${site.published ? "" : "as-primary"}`} onClick={() => void publish(!site.published)} data-testid="sites-publish">{site.published ? "Unpublish" : "Publish"}</button>
    </header>
    {err && <p className="as-note as-bad" data-testid="sites-error"><AlertCircle size={15} />{err}</p>}
    {!site.published && saved.problems.length > 0 && <p className="as-note"><AlertCircle size={15} />Before you publish: {saved.problems.join(" ")}</p>}
    <nav className="as-tabs" role="tablist">{[...TABS, { id: "preview" as Tab, label: "Preview", icon: <Globe size={15} /> }].map((t) => <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={t.id === "preview" ? "as-only-phone" : ""} onClick={() => setTab(t.id)} data-testid={`sites-tab-${t.id}`}>{t.icon}{t.label}{t.id === "inbox" && waiting > 0 && <span className="as-count">{waiting}</span>}</button>)}</nav>
    <div className="as-split">
      <div className={`as-body ${tab === "preview" ? "as-hide-phone" : ""}`}>
        {(tab === "design" || tab === "preview") && <DesignTab site={site} setSite={setSite} />}
        {tab === "content" && <ContentTab site={site} setSite={setSite} pick={(cb) => setPicking(() => cb)} />}
        {tab === "sections" && <SectionsTab site={site} setSite={setSite} pick={(cb) => setPicking(() => cb)} />}
        {tab === "offer" && <OfferTab site={site} setSite={setSite} pick={(cb) => setPicking(() => cb)} />}
        {tab === "links" && <LinksTab site={site} setSite={setSite} linksUrl={saved.linksUrl} open={open} copy={copy} />}
        {tab === "settings" && <SettingsTab site={site} setSite={setSite} />}
        {tab === "inbox" && <InboxTab api={api} entries={inbox} reload={loadInbox} setEntries={setInbox} say={say} />}
      </div>
      <div className={`as-preview ${tab === "preview" ? "as-show-phone" : ""}`}>
        <div className="as-preview-bar"><span className="as-dots"><i /><i /><i /></span><span className="as-faint">{saved.url ? saved.url.replace(/^https?:\/\//, "") : "Preview"}</span></div>
        <iframe title="Your site" srcDoc={preview} sandbox="allow-scripts allow-popups allow-modals" data-testid="sites-preview" />
      </div>
    </div>
    {picking && <PicturePicker api={api} token={token} onClose={() => setPicking(null)} onPick={(url) => { picking(url); setPicking(null); }} />}
    {toast && <div className="as-toast" role="status">{toast}<button type="button" aria-label="Close" onClick={() => setToast("")}><X size={14} /></button></div>}
  </div>;
}

type SetSite = (change: (s: SiteConfig) => SiteConfig) => void;
const Field = ({ label, children, hint, wide }: { label: string; children: ReactNode; hint?: string; wide?: boolean }) => <label className={`as-field ${wide ? "as-wide" : ""}`}><span>{label}</span>{children}{hint && <em className="as-faint">{hint}</em>}</label>;

function DesignTab({ site, setSite }: { site: SiteConfig; setSite: SetSite }) {
  return <section>
    <h3>Template</h3>
    <div className="as-templates">{SITE_TEMPLATES.map((t) => <button key={t.id} type="button" aria-pressed={site.template === t.id} onClick={() => setSite((s) => ({ ...s, template: t.id, accent: s.accent === templateOf(s.template).accent ? t.accent : s.accent }))} className="as-template" data-testid={`sites-template-${t.id}`}>
      <span className="as-swatch" style={{ background: `linear-gradient(135deg, ${t.light.surface} 0 50%, ${t.dark.surface} 50% 100%)` }}><i style={{ background: t.accent }} /></span>
      <b>{t.name}</b><span className="as-muted">{t.blurb}</span>
    </button>)}</div>
    <h3>Colour</h3>
    <div className="as-row as-wrap">{SITE_ACCENTS.map((c) => <button key={c} type="button" aria-label={`Colour ${c}`} aria-pressed={site.accent === c} className="as-dot" style={{ background: c }} onClick={() => setSite((s) => ({ ...s, accent: c }))} />)}
      <label className="as-dot as-custom" title="Any colour"><input type="color" value={site.accent} onChange={(e) => setSite((s) => ({ ...s, accent: e.target.value }))} aria-label="Any colour" /></label></div>
    <h3>Page order</h3>
    <p className="as-faint">The order of the sections on your site. Empty ones don't show.</p>
    <ol className="as-order" data-testid="sites-order">{site.order.map((id, i) => <li key={id}>
      <span className="as-grow">{id === "offer" ? site.sectionTitle || SECTION_NAMES.offer : SECTION_NAMES[id]}{!filled(site, id) && <em className="as-faint"> · empty</em>}</span>
      <button type="button" className="as-icon" aria-label={`Move ${SECTION_NAMES[id]} up`} disabled={i === 0} onClick={() => setSite((s) => ({ ...s, order: move(s.order, i, -1) }))}><ArrowUp size={15} /></button>
      <button type="button" className="as-icon" aria-label={`Move ${SECTION_NAMES[id]} down`} disabled={i === site.order.length - 1} onClick={() => setSite((s) => ({ ...s, order: move(s.order, i, 1) }))}><ArrowDown size={15} /></button>
    </li>)}</ol>
    <h3>Light or dark</h3>
    <div className="as-seg" role="radiogroup">{(["auto", "light", "dark"] as const).map((v) => <button key={v} type="button" role="radio" aria-checked={site.scheme === v} onClick={() => setSite((s) => ({ ...s, scheme: v }))} data-testid={`sites-scheme-${v}`}>{v === "auto" ? "Match the visitor's device" : v === "light" ? "Always light" : "Always dark"}</button>)}</div>
  </section>;
}

const move = <T,>(list: T[], i: number, by: number): T[] => { const j = i + by; if (j < 0 || j >= list.length) return list; const out = [...list]; [out[i], out[j]] = [out[j], out[i]]; return out; };
const filled = (s: SiteConfig, id: SectionId) => ({ highlights: s.highlights.length > 0, about: !!s.about, team: s.team.length > 0, offer: s.items.length > 0, events: s.events.length > 0, reviews: s.reviews.length > 0, photos: s.gallery.length > 0, video: !!videoEmbed(s.video), hours: s.openHours.length > 0, faq: s.faq.length > 0, signup: s.signup.on, links: s.links.length > 0, contact: !!(s.contactForm || s.phone || s.email || s.address) })[id];

/** Hours for each day of the week, one window a day (used for opening hours). */
function WeekHours({ hours, onChange, label }: { hours: HoursWindow[]; onChange: (h: HoursWindow[]) => void; label: string }) {
  const of = (day: number) => hours.find((h) => h.day === day);
  const set = (day: number, w: HoursWindow | null) => onChange([...hours.filter((h) => h.day !== day), ...(w ? [w] : [])]);
  return <ul className="as-hours" aria-label={label}>{WEEK_DAYS.map((d, day) => { const h = of(day); return <li key={d}>
    <label className="as-check"><input type="checkbox" checked={!!h} onChange={(e) => set(day, e.target.checked ? { day, start: "09:00", end: "17:00" } : null)} />{d}</label>
    {h ? <span className="as-row"><input type="time" value={h.start} onChange={(e) => set(day, { ...h, start: e.target.value })} aria-label={`${d} from`} /><span className="as-faint">to</span><input type="time" value={h.end} onChange={(e) => set(day, { ...h, end: e.target.value })} aria-label={`${d} until`} /></span> : <span className="as-faint">Closed</span>}
  </li>; })}</ul>;
}

/** The extra sections: announcement bar, highlights, reviews, questions, opening hours. */
function SectionsTab({ site, setSite, pick }: { site: SiteConfig; setSite: SetSite; pick: (cb: (url: string) => void) => void }) {
  const upd = <K extends "highlights" | "reviews" | "faq" | "team" | "events">(key: K, id: string, patch: Partial<SiteConfig[K][number]>) => setSite((s) => ({ ...s, [key]: (s[key] as any[]).map((x) => (x.id === id ? { ...x, ...patch } : x)) }));
  const del = (key: "highlights" | "reviews" | "faq" | "team" | "events", id: string) => setSite((s) => ({ ...s, [key]: (s[key] as any[]).filter((x) => x.id !== id) }));
  return <section>
    <h3><Megaphone size={15} />Announcement bar</h3>
    <div className="as-grid">
      <Field label="Across the top of your site" wide hint="Leave empty to hide it."><input value={site.announce} maxLength={140} placeholder="Closed Dec 24 to 26. Happy holidays!" onChange={(e) => setSite((s) => ({ ...s, announce: e.target.value }))} data-testid="sites-announce" /></Field>
      <Field label="Link (optional)" wide><input value={site.announceLink} maxLength={500} inputMode="url" placeholder="https://…" onChange={(e) => setSite((s) => ({ ...s, announceLink: e.target.value }))} /></Field>
    </div>

    <h3><Star size={15} />Highlights <span className="as-faint">{site.highlights.length} of {SITE_LIMITS.highlights}</span></h3>
    <p className="as-faint">Short facts under the top of your site, like "10 years" and "Same-week appointments".</p>
    <ul className="as-links">{site.highlights.map((h) => <li key={h.id}>
      <input value={h.value} maxLength={24} placeholder="10 years" onChange={(e) => upd("highlights", h.id, { value: e.target.value })} aria-label="Big words" />
      <input value={h.label} maxLength={60} placeholder="cutting hair in Denver" onChange={(e) => upd("highlights", h.id, { label: e.target.value })} aria-label="Small words" />
      <button type="button" className="as-icon" aria-label="Remove highlight" onClick={() => del("highlights", h.id)}><Trash2 size={15} /></button>
    </li>)}</ul>
    {site.highlights.length < SITE_LIMITS.highlights && <button type="button" className="as-btn" onClick={() => setSite((s) => ({ ...s, highlights: [...s.highlights, { id: newId(), value: "", label: "" }] }))} data-testid="sites-add-highlight"><Plus size={15} />Add a highlight</button>}

    <h3><Star size={15} />Reviews <span className="as-faint">{site.reviews.length} of {SITE_LIMITS.reviews}</span></h3>
    <p className="as-faint">Copy in what real customers said (from a text, Google or Yelp), with their permission.</p>
    <ul className="as-items">{site.reviews.map((r) => <li key={r.id} className="as-item" data-testid="sites-review">
      <div className="as-grid">
        <Field label="What they said" wide><textarea rows={2} maxLength={400} value={r.quote} onChange={(e) => upd("reviews", r.id, { quote: e.target.value })} /></Field>
        <Field label="Name"><input value={r.name} maxLength={60} placeholder="Jasmine R." onChange={(e) => upd("reviews", r.id, { name: e.target.value })} /></Field>
        <Field label="Detail (optional)"><input value={r.detail} maxLength={60} placeholder="Client since 2024" onChange={(e) => upd("reviews", r.id, { detail: e.target.value })} /></Field>
        <Field label="Stars"><select value={r.stars} onChange={(e) => upd("reviews", r.id, { stars: Number(e.target.value) })}>{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{"★".repeat(n)}</option>)}</select></Field>
      </div>
      <div className="as-row"><span className="as-grow" /><button type="button" className="as-icon" aria-label="Remove review" onClick={() => del("reviews", r.id)}><Trash2 size={15} /></button></div>
    </li>)}</ul>
    {site.reviews.length < SITE_LIMITS.reviews && <button type="button" className="as-btn" onClick={() => setSite((s) => ({ ...s, reviews: [...s.reviews, { id: newId(), quote: "", name: "", detail: "", stars: 5 }] }))} data-testid="sites-add-review"><Plus size={15} />Add a review</button>}

    <h3><HelpCircle size={15} />Questions <span className="as-faint">{site.faq.length} of {SITE_LIMITS.faq}</span></h3>
    <ul className="as-items">{site.faq.map((f) => <li key={f.id} className="as-item" data-testid="sites-faq">
      <div className="as-grid">
        <Field label="Question" wide><input value={f.q} maxLength={160} onChange={(e) => upd("faq", f.id, { q: e.target.value })} /></Field>
        <Field label="Answer" wide><textarea rows={2} maxLength={800} value={f.a} onChange={(e) => upd("faq", f.id, { a: e.target.value })} /></Field>
      </div>
      <div className="as-row"><span className="as-grow" /><button type="button" className="as-icon" aria-label="Remove question" onClick={() => del("faq", f.id)}><Trash2 size={15} /></button></div>
    </li>)}</ul>
    {site.faq.length < SITE_LIMITS.faq && <button type="button" className="as-btn" onClick={() => setSite((s) => ({ ...s, faq: [...s.faq, { id: newId(), q: "", a: "" }] }))} data-testid="sites-add-faq"><Plus size={15} />Add a question</button>}

    <h3><Clock size={15} />Opening hours</h3>
    <p className="as-faint">When you're open. Visitors see the week, today in bold, and Open now or Closed now. Leave every day off to hide it.</p>
    <WeekHours hours={site.openHours} label="Opening hours" onChange={(h) => setSite((s) => ({ ...s, openHours: h }))} />
    {site.hours.length > 0 && <button type="button" className="as-btn as-mt" onClick={() => setSite((s) => ({ ...s, openHours: s.hours.map((h) => ({ ...h })) }))}>Same as my booking hours</button>}

    <h3><CalendarDays size={15} />Events <span className="as-faint">{site.events.length} of {SITE_LIMITS.events}</span></h3>
    <p className="as-faint">Classes, shows, services, open houses. Visitors can add them to their calendar. Past ones hide on their own.</p>
    <ul className="as-items">{site.events.map((v) => <li key={v.id} className="as-item" data-testid="sites-event">
      <div className="as-grid">
        <Field label="What" wide><input value={v.title} maxLength={100} placeholder="Holiday open house" onChange={(e) => upd("events", v.id, { title: e.target.value })} /></Field>
        <Field label="Day"><input type="date" value={v.date} onChange={(e) => upd("events", v.id, { date: e.target.value })} /></Field>
        <Field label="Time (optional)"><input type="time" value={v.time} onChange={(e) => upd("events", v.id, { time: e.target.value })} /></Field>
        <Field label="Where (optional)" wide><input value={v.place} maxLength={120} placeholder="123 Main St, Denver" onChange={(e) => upd("events", v.id, { place: e.target.value })} /></Field>
        <Field label="Details (optional)" wide><textarea rows={2} maxLength={500} value={v.text} onChange={(e) => upd("events", v.id, { text: e.target.value })} /></Field>
        <Field label="Link for tickets or details (optional)" wide><input value={v.link} maxLength={500} inputMode="url" placeholder="https://…" onChange={(e) => upd("events", v.id, { link: e.target.value })} /></Field>
      </div>
      <div className="as-row"><span className="as-grow" /><button type="button" className="as-icon" aria-label="Remove event" onClick={() => del("events", v.id)}><Trash2 size={15} /></button></div>
    </li>)}</ul>
    {site.events.length < SITE_LIMITS.events && <button type="button" className="as-btn" onClick={() => setSite((s) => ({ ...s, events: [...s.events, { id: newId(), date: "", time: "", title: "", place: "", text: "", link: "" }] }))} data-testid="sites-add-event"><Plus size={15} />Add an event</button>}

    <h3><Users size={15} />Team <span className="as-faint">{site.team.length} of {SITE_LIMITS.team}</span></h3>
    <p className="as-faint">The people behind your business, with a picture, their role and a line about them.</p>
    <ul className="as-items">{site.team.map((m) => <li key={m.id} className="as-item" data-testid="sites-team">
      <div className="as-grid">
        <Field label="Name"><input value={m.name} maxLength={60} onChange={(e) => upd("team", m.id, { name: e.target.value })} /></Field>
        <Field label="Role"><input value={m.role} maxLength={60} placeholder="Owner, stylist" onChange={(e) => upd("team", m.id, { role: e.target.value })} /></Field>
        <Field label="About them (optional)" wide><textarea rows={2} maxLength={300} value={m.bio} onChange={(e) => upd("team", m.id, { bio: e.target.value })} /></Field>
      </div>
      <div className="as-row"><PictureSlot label="Picture" value={m.photo} round onChange={(v) => upd("team", m.id, { photo: v })} pick={pick} /><span className="as-grow" /><button type="button" className="as-icon" aria-label={`Remove ${m.name || "person"}`} onClick={() => del("team", m.id)}><Trash2 size={15} /></button></div>
    </li>)}</ul>
    {site.team.length < SITE_LIMITS.team && <button type="button" className="as-btn" onClick={() => setSite((s) => ({ ...s, team: [...s.team, { id: newId(), name: "", role: "", bio: "", photo: "" }] }))} data-testid="sites-add-team"><Plus size={15} />Add a person</button>}

    <h3><Video size={15} />Video</h3>
    <Field label="A YouTube or Vimeo link" wide hint={site.video && !videoEmbed(site.video) ? "That link isn't a YouTube or Vimeo video." : "It plays right on your site."}><input value={site.video} maxLength={500} inputMode="url" placeholder="https://youtu.be/…" onChange={(e) => setSite((s) => ({ ...s, video: e.target.value }))} data-testid="sites-video" /></Field>

    <h3><Mail size={15} />Join the list</h3>
    <label className="as-check"><input type="checkbox" checked={site.signup.on} onChange={(e) => setSite((s) => ({ ...s, signup: { ...s.signup, on: e.target.checked } }))} data-testid="sites-signup" />Let visitors join your email list (they come to your Inbox, where you can copy every email)</label>
    {site.signup.on && <div className="as-grid">
      <Field label="Title"><input value={site.signup.title} maxLength={60} onChange={(e) => setSite((s) => ({ ...s, signup: { ...s.signup, title: e.target.value } }))} /></Field>
      <Field label="A line under it" wide><input value={site.signup.text} maxLength={200} onChange={(e) => setSite((s) => ({ ...s, signup: { ...s.signup, text: e.target.value } }))} /></Field>
    </div>}

    <h3><Timer size={15} />Countdown</h3>
    <p className="as-faint">A countdown at the top of your site, like "12 days to our grand opening". It hides after the day.</p>
    <div className="as-grid">
      <Field label="Day"><input type="date" value={site.countdown.date} onChange={(e) => setSite((s) => ({ ...s, countdown: { ...s.countdown, date: e.target.value } }))} data-testid="sites-countdown" /></Field>
      <Field label="To what"><input value={site.countdown.label} maxLength={60} placeholder="our grand opening" onChange={(e) => setSite((s) => ({ ...s, countdown: { ...s.countdown, label: e.target.value } }))} /></Field>
    </div>
    {site.countdown.date && <button type="button" className="as-btn" onClick={() => setSite((s) => ({ ...s, countdown: { date: "", label: "" } }))}>Remove the countdown</button>}
  </section>;
}

function PictureSlot({ label, value, onChange, pick, round }: { label: string; value: string; onChange: (v: string) => void; pick: (cb: (url: string) => void) => void; round?: boolean }) {
  return <div className="as-pic">
    <span className="as-pic-label">{label}</span>
    {value ? <img src={siteAsset(value)} alt="" className={round ? "as-round" : ""} /> : <span className={`as-pic-empty ${round ? "as-round" : ""}`}><ImagePlus size={20} /></span>}
    <span className="as-row"><button type="button" className="as-btn" onClick={() => pick(onChange)}>{value ? "Change" : "Add"}</button>{value && <button type="button" className="as-icon" aria-label={`Remove ${label}`} onClick={() => onChange("")}><Trash2 size={15} /></button>}</span>
  </div>;
}

function ContentTab({ site, setSite, pick }: { site: SiteConfig; setSite: SetSite; pick: (cb: (url: string) => void) => void }) {
  return <section>
    <div className="as-grid">
      <Field label="Name" wide><input value={site.name} maxLength={80} onChange={(e) => setSite((s) => ({ ...s, name: e.target.value }))} data-testid="sites-name" /></Field>
      <Field label="One line about you" wide><input value={site.tagline} maxLength={160} onChange={(e) => setSite((s) => ({ ...s, tagline: e.target.value }))} placeholder="Fresh cuts and color in downtown Denver" /></Field>
      <Field label="About" wide hint="A blank line starts a new paragraph."><textarea value={site.about} maxLength={SITE_LIMITS.text} rows={6} onChange={(e) => setSite((s) => ({ ...s, about: e.target.value }))} /></Field>
    </div>
    <h3>Pictures</h3>
    <div className="as-pics">
      <PictureSlot label="Logo" value={site.logo} round onChange={(v) => setSite((s) => ({ ...s, logo: v }))} pick={pick} />
      <PictureSlot label="Big picture at the top" value={site.hero} onChange={(v) => setSite((s) => ({ ...s, hero: v }))} pick={pick} />
    </div>
    <h3>Photos <span className="as-faint">{site.gallery.length} of {SITE_LIMITS.gallery}</span></h3>
    <div className="as-gallery">{site.gallery.map((g, i) => <span key={g + i} className="as-thumb"><img src={siteAsset(g)} alt="" /><button type="button" aria-label="Remove photo" onClick={() => setSite((s) => ({ ...s, gallery: s.gallery.filter((_, j) => j !== i) }))}><X size={13} /></button></span>)}
      {site.gallery.length < SITE_LIMITS.gallery && <button type="button" className="as-thumb as-add" onClick={() => pick((url) => setSite((s) => ({ ...s, gallery: [...s.gallery, url].slice(0, SITE_LIMITS.gallery) })))} data-testid="sites-add-photo"><Plus size={18} />Add</button>}</div>
    <h3>How people reach you <span className="as-faint">shown on the site when filled in</span></h3>
    <div className="as-grid">
      <Field label="Phone"><input value={site.phone} type="tel" maxLength={30} onChange={(e) => setSite((s) => ({ ...s, phone: e.target.value }))} /></Field>
      <Field label="Email"><input value={site.email} type="email" maxLength={120} onChange={(e) => setSite((s) => ({ ...s, email: e.target.value }))} /></Field>
      <Field label="Address" wide><input value={site.address} maxLength={200} onChange={(e) => setSite((s) => ({ ...s, address: e.target.value }))} /></Field>
      <label className="as-check as-wide"><input type="checkbox" checked={site.contactForm} onChange={(e) => setSite((s) => ({ ...s, contactForm: e.target.checked }))} />Contact form (messages come to your Inbox here)</label>
      <label className="as-check as-wide"><input type="checkbox" checked={site.showMap} onChange={(e) => setSite((s) => ({ ...s, showMap: e.target.checked }))} />Show a map of my address</label>
      <label className="as-check as-wide"><input type="checkbox" checked={site.actionBar} onChange={(e) => setSite((s) => ({ ...s, actionBar: e.target.checked }))} data-testid="sites-action-bar" />On phones, keep Call, Directions and {site.sectionTitle || "Book now"} buttons at the bottom</label>
    </div>
  </section>;
}

function OfferTab({ site, setSite, pick }: { site: SiteConfig; setSite: SetSite; pick: (cb: (url: string) => void) => void }) {
  const change = (id: string, patch: Partial<SiteItem>) => setSite((s) => ({ ...s, items: s.items.map((i) => (i.id === id ? { ...i, ...patch } : i)) }));
  const add = (kind: "order" | "book") => setSite((s) => ({ ...s, items: [...s.items, { id: newId(), kind, name: kind === "book" ? "New service" : "New item", text: "", price: 0, priceNote: "", minutes: kind === "book" ? 30 : 0, image: "" }].slice(0, SITE_LIMITS.items) }));
  return <section>
    <Field label="Section title" hint="What the button and section are called on your site."><select value={(SECTION_TITLES as readonly string[]).includes(site.sectionTitle) ? site.sectionTitle : "Book now"} onChange={(e) => setSite((s) => ({ ...s, sectionTitle: e.target.value }))}>{SECTION_TITLES.map((t) => <option key={t}>{t}</option>)}</select></Field>
    <datalist id="as-groups">{Array.from(new Set(site.items.map((x) => x.group).filter(Boolean))).map((g) => <option key={g} value={g} />)}</datalist>
    {site.items.length === 0 && <p className="as-note">Add what people can book (a haircut, a lesson, a session) or order (a cake, a print, a T-shirt).</p>}
    <ul className="as-items">{site.items.map((i) => <li key={i.id} className="as-item" data-testid="sites-item">
      <div className="as-item-top"><span className="as-tag">{i.kind === "book" ? <><CalendarDays size={12} />Booked</> : <><ShoppingBag size={12} />Ordered</>}</span><span className="as-grow" /><button type="button" className="as-icon" aria-label={`Remove ${i.name}`} onClick={() => setSite((s) => ({ ...s, items: s.items.filter((x) => x.id !== i.id) }))}><Trash2 size={15} /></button></div>
      <div className="as-grid">
        <Field label="Name" wide><input value={i.name} maxLength={80} onChange={(e) => change(i.id, { name: e.target.value })} /></Field>
        <Field label="Price ($)"><input type="number" min={0} step="0.01" inputMode="decimal" value={i.price || ""} placeholder="0" onChange={(e) => change(i.id, { price: Math.max(0, Number(e.target.value) || 0) })} /></Field>
        {i.kind === "book" ? <Field label="How long (minutes)"><input type="number" min={5} max={480} step={5} value={i.minutes} onChange={(e) => change(i.id, { minutes: Math.max(5, Number(e.target.value) || 30) })} /></Field>
          : <Field label="Or price words" hint="Like From $30, or Ask"><input value={i.priceNote} maxLength={40} onChange={(e) => change(i.id, { priceNote: e.target.value })} /></Field>}
        <Field label="Group (optional)" hint="A heading it goes under, like Breakfast or Haircuts."><input value={i.group ?? ""} maxLength={40} list="as-groups" onChange={(e) => change(i.id, { group: e.target.value })} data-testid="sites-item-group" /></Field>
        <Field label="Details" wide><textarea rows={2} maxLength={600} value={i.text} onChange={(e) => change(i.id, { text: e.target.value })} /></Field>
      </div>
      <PictureSlot label="Picture" value={i.image} onChange={(v) => change(i.id, { image: v })} pick={pick} />
    </li>)}</ul>
    <div className="as-row as-wrap"><button type="button" className="as-btn" onClick={() => add("book")} data-testid="sites-add-book"><CalendarDays size={15} />Add something to book</button><button type="button" className="as-btn" onClick={() => add("order")} data-testid="sites-add-order"><ShoppingBag size={15} />Add something to order</button></div>
  </section>;
}

function LinksTab({ site, setSite, linksUrl, open, copy }: { site: SiteConfig; setSite: SetSite; linksUrl: string; open: (u: string) => void; copy: (u: string) => void }) {
  const change = (id: string, patch: Partial<{ label: string; url: string }>) => setSite((s) => ({ ...s, links: s.links.map((l) => (l.id === id ? { ...l, ...patch } : l)) }));
  return <section>
    <p className="as-note"><Link2 size={15} /><span>Your link-in-bio page shows your logo, name and every link below as big buttons. Put its address in your Instagram or TikTok bio.</span></p>
    {linksUrl && <div className="as-row as-wrap as-gap"><code className="as-code">{linksUrl.replace(/^https?:\/\//, "")}</code><button type="button" className="as-btn" onClick={() => copy(linksUrl)}><Copy size={14} />Copy</button><button type="button" className="as-btn" onClick={() => open(linksUrl)} disabled={!site.published}><ExternalLink size={14} />Open</button></div>}
    <ul className="as-links">{site.links.map((l) => <li key={l.id}>
      <input value={l.label} maxLength={60} placeholder="Label (Instagram, My podcast…)" onChange={(e) => change(l.id, { label: e.target.value })} aria-label="Label" />
      <input value={l.url} maxLength={500} placeholder="https://…" onChange={(e) => change(l.id, { url: e.target.value })} aria-label="Address" inputMode="url" />
      <button type="button" className="as-icon" aria-label={`Remove ${l.label || "link"}`} onClick={() => setSite((s) => ({ ...s, links: s.links.filter((x) => x.id !== l.id) }))}><Trash2 size={15} /></button>
    </li>)}</ul>
    {site.links.length < SITE_LIMITS.links && <button type="button" className="as-btn" onClick={() => setSite((s) => ({ ...s, links: [...s.links, { id: newId(), label: "", url: "" }] }))} data-testid="sites-add-link"><Plus size={15} />Add a link</button>}
    <p className="as-faint as-mt">A link without a label or a real web address isn't shown.</p>
  </section>;
}

function SettingsTab({ site, setSite }: { site: SiteConfig; setSite: SetSite }) {
  const [slugText, setSlugText] = useState(site.slug);
  useEffect(() => setSlugText(site.slug), [site.slug]);
  const hoursFor = (day: number) => site.hours.filter((h) => h.day === day);
  const setDay = (day: number, on: boolean) => setSite((s) => ({ ...s, hours: on ? [...s.hours.filter((h) => h.day !== day), { day, start: "09:00", end: "17:00" }] : s.hours.filter((h) => h.day !== day) }));
  const setTimes = (day: number, start: string, end: string) => setSite((s) => ({ ...s, hours: [...s.hours.filter((h) => h.day !== day), { day, start, end }] }));
  const ways = payOptions(site.pay, 0, "");
  return <section>
    <h3><Globe size={15} />Address</h3>
    <div className="as-row as-wrap as-gap"><span className="as-faint">arisetodo.com/s/</span><input className="as-inline" value={slugText} maxLength={40} onChange={(e) => setSlugText(slugify(e.target.value))} onBlur={() => slugText !== site.slug && setSite((s) => ({ ...s, slug: slugText }))} aria-label="Site address" data-testid="sites-slug" /></div>
    <h3><Wallet size={15} />How people pay you</h3>
    <p className="as-faint">Visitors pay you directly. Arise never takes or holds a card. Fill in the ways you use.</p>
    <div className="as-grid">
      <Field label="Venmo username"><input value={site.pay.venmo} maxLength={40} placeholder="maya-hair" onChange={(e) => setSite((s) => ({ ...s, pay: { ...s.pay, venmo: e.target.value } }))} /></Field>
      <Field label="Cash App $cashtag"><input value={site.pay.cashapp} maxLength={30} placeholder="$mayahair" onChange={(e) => setSite((s) => ({ ...s, pay: { ...s.pay, cashapp: e.target.value } }))} /></Field>
      <Field label="PayPal.me name"><input value={site.pay.paypal} maxLength={40} onChange={(e) => setSite((s) => ({ ...s, pay: { ...s.pay, paypal: e.target.value } }))} /></Field>
      <Field label="Your own payment link" hint="A Stripe, Square or Shopify payment link (https)"><input value={site.pay.link} maxLength={500} inputMode="url" onChange={(e) => setSite((s) => ({ ...s, pay: { ...s.pay, link: e.target.value } }))} /></Field>
      <label className="as-check as-wide"><input type="checkbox" checked={site.pay.inPerson} onChange={(e) => setSite((s) => ({ ...s, pay: { ...s.pay, inPerson: e.target.checked } }))} />People can pay in person</label>
    </div>
    {ways.length > 0 && <p className="as-faint">Shown after an order or booking: {ways.map((w) => w.label).join(", ")}{site.pay.inPerson ? ", or in person" : ""}. Mark it paid in your Inbox to log it in Money.</p>}
    <h3><CalendarDays size={15} />Booking hours</h3>
    <ul className="as-hours">{WEEK_DAYS.map((d, day) => { const h = hoursFor(day)[0]; return <li key={d}>
      <label className="as-check"><input type="checkbox" checked={!!h} onChange={(e) => setDay(day, e.target.checked)} />{d}</label>
      {h ? <span className="as-row"><input type="time" value={h.start} onChange={(e) => setTimes(day, e.target.value, h.end)} aria-label={`${d} from`} /><span className="as-faint">to</span><input type="time" value={h.end} onChange={(e) => setTimes(day, h.start, e.target.value)} aria-label={`${d} until`} /></span> : <span className="as-faint">Closed</span>}
    </li>; })}</ul>
    <div className="as-grid">
      <Field label="Times start every"><select value={site.slotMinutes} onChange={(e) => setSite((s) => ({ ...s, slotMinutes: Number(e.target.value) }))}>{SLOT_MINUTES.map((m) => <option key={m} value={m}>{m} minutes</option>)}</select></Field>
      <Field label="Book at least"><select value={site.noticeHours} onChange={(e) => setSite((s) => ({ ...s, noticeHours: Number(e.target.value) }))}>{[0, 1, 2, 4, 12, 24, 48].map((h) => <option key={h} value={h}>{h === 0 ? "Any time" : `${h} hour${h === 1 ? "" : "s"} ahead`}</option>)}</select></Field>
      <Field label="Up to"><select value={site.daysAhead} onChange={(e) => setSite((s) => ({ ...s, daysAhead: Number(e.target.value) }))}>{[7, 14, 30, 60, 90].map((d) => <option key={d} value={d}>{d} days ahead</option>)}</select></Field>
      <Field label="Calendar" hint="Bookings go on it, and its busy times stay closed."><select value={site.calendar} onChange={(e) => setSite((s) => ({ ...s, calendar: e.target.value as SiteConfig["calendar"] }))} data-testid="sites-calendar"><option value="life">LifeHub calendar</option><option value="work">WorkHub calendar</option><option value="none">Don't use a calendar</option></select></Field>
      <label className="as-check as-wide"><input type="checkbox" checked={site.approveBookings} onChange={(e) => setSite((s) => ({ ...s, approveBookings: e.target.checked }))} />I'll approve each booking before it's confirmed</label>
    </div>
    <p className="as-faint">Times are in {site.timeZone.replace(/_/g, " ")}.{site.timeZone !== deviceZone() && <> <button type="button" className="as-link" onClick={() => setSite((s) => ({ ...s, timeZone: deviceZone() }))}>Use {deviceZone().replace(/_/g, " ")}</button></>}</p>
    <h3><Search size={15} />How you show up on Google</h3>
    <p className="as-faint">Leave these empty to use your name and the line about you.</p>
    <div className="as-grid">
      <Field label="Title" wide hint={`${site.seoTitle.length} of 70`}><input value={site.seoTitle} maxLength={70} placeholder={site.name ? `${site.name}${site.tagline ? ` · ${site.tagline}` : ""}` : "Maya's Hair Studio · Denver hair salon"} onChange={(e) => setSite((s) => ({ ...s, seoTitle: e.target.value }))} data-testid="sites-seo-title" /></Field>
      <Field label="Description" wide hint={`${site.seoDescription.length} of 160`}><textarea rows={2} maxLength={160} value={site.seoDescription} placeholder={site.tagline || "What you do, where, and for whom."} onChange={(e) => setSite((s) => ({ ...s, seoDescription: e.target.value }))} /></Field>
    </div>
    <div className="as-google" aria-label="How it could look on Google"><span className="as-faint">arisetodo.com › s › {site.slug || "…"}</span><b>{(site.seoTitle || `${site.name}${site.tagline ? ` · ${site.tagline}` : ""}`) || "Your site"}</b><span className="as-muted">{site.seoDescription || site.tagline || site.about.slice(0, 150)}</span></div>
    <h3><Globe size={15} />Your own domain</h3>
    <Field label="Domain" hint="Like www.mayashair.com. You keep your arisetodo.com/s/ address too." wide><input value={site.domain} maxLength={120} placeholder="www.example.com" onChange={(e) => setSite((s) => ({ ...s, domain: e.target.value.trim().toLowerCase() }))} data-testid="sites-domain" /></Field>
    {site.domain && <p className="as-note"><Globe size={15} /><span>Your site shows on {site.domain} once the domain is connected to Arise and its DNS points to Arise. Until then, share your arisetodo.com/s/{site.slug || "…"} address.</span></p>}
  </section>;
}

const STATUS_WORDS: Record<InboxEntry["status"], string> = { new: "New", confirmed: "Confirmed", done: "Done", cancelled: "Cancelled" };
function InboxTab({ api, entries, reload, setEntries, say }: { api: ReturnType<typeof sitesApi>; entries: InboxEntry[] | null; reload: () => Promise<void>; setEntries: (f: (l: InboxEntry[] | null) => InboxEntry[] | null) => void; say: (t: string) => void }) {
  const act = async (run: () => Promise<{ entry?: InboxEntry; message?: string } | { ok: true }>, id: string) => {
    try { const r: any = await run(); if (r.entry) setEntries((l) => l?.map((e) => (e.id === id ? r.entry : e)) ?? l); else setEntries((l) => l?.filter((e) => e.id !== id) ?? l); if (r.message) say(r.message); } catch (e: any) { say(e.message); }
  };
  if (!entries) return <p className="as-muted as-row"><Loader2 className="as-spin" size={15} />Loading…</p>;
  return <section>
    <div className="as-row"><span className="as-grow as-muted">{entries.length ? `${entries.filter((e) => e.status === "new").length} new` : ""}</span><button type="button" className="as-btn" onClick={() => void reload()}>Refresh</button></div>
    {!entries.length && <p className="as-note"><Inbox size={15} />Messages, orders, bookings and people who join your list show up here, and you get a notification.</p>}
    {entries.some((e) => e.kind === "signup") && <p className="as-row as-wrap as-gap"><span className="as-muted">{entries.filter((e) => e.kind === "signup").length} on your list</span><button type="button" className="as-btn" onClick={async () => { const list = Array.from(new Set(entries.filter((e) => e.kind === "signup" && e.status !== "cancelled").map((e) => e.email))).join(", "); try { await navigator.clipboard.writeText(list); say("Emails copied"); } catch { say(list); } }} data-testid="sites-copy-list"><Copy size={14} />Copy every email</button></p>}
    <ul className="as-inbox">{entries.map((e) => <li key={e.id} className={e.status === "new" ? "as-new" : ""} data-testid="sites-inbox-entry">
      <div className="as-row as-wrap"><span className="as-tag">{e.kind === "message" ? "Message" : e.kind === "order" ? "Order" : e.kind === "signup" ? "Joined your list" : "Booking"}</span><b>{e.name || e.email}</b><span className="as-faint">{new Date(e.at).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</span><span className="as-grow" /><span className={`as-status as-${e.status}`}>{STATUS_WORDS[e.status]}</span></div>
      {(e.kind === "order" || e.kind === "booking") && <p><b>{e.kind === "order" ? `${e.qty} × ${e.itemName}` : e.itemName}</b>{e.kind === "booking" && e.date && <> · {new Date(`${e.date}T12:00:00Z`).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" })} at {e.time}</>}{e.total ? ` · $${e.total.toFixed(2).replace(/\.00$/, "")}` : ""}{e.paid ? " · Paid" : ""}{e.inCalendar ? " · On calendar" : ""}{e.inMoney ? " · In Money" : ""}</p>}
      {e.message && <p className="as-msg">{e.message}</p>}
      <p className="as-row as-wrap as-gap">{e.phone && <a className="as-link" href={`tel:${e.phone.replace(/[^0-9+]/g, "")}`}>{e.phone}</a>}{e.email && <a className="as-link" href={`mailto:${e.email}`}>{e.email}</a>}</p>
      <div className="as-row as-wrap as-gap">
        {e.status === "new" && (e.kind === "order" || e.kind === "booking") && <button type="button" className="as-btn as-primary" onClick={() => void act(() => api.update(e.id, { status: "confirmed" }), e.id)}><Check size={14} />Confirm</button>}
        {e.status !== "done" && e.status !== "cancelled" && <button type="button" className="as-btn" onClick={() => void act(() => api.update(e.id, { status: "done" }), e.id)}>Done</button>}
        {(e.kind === "order" || e.kind === "booking") && <button type="button" className="as-btn" onClick={() => void act(() => api.update(e.id, { paid: !e.paid }), e.id)}>{e.paid ? "Mark not paid" : "Mark paid"}</button>}
        {(e.kind === "order" || e.kind === "booking") && e.paid && !e.inMoney && (e.total ?? 0) > 0 && <button type="button" className="as-btn" onClick={() => void act(() => api.toMoney(e.id), e.id)} data-testid="sites-to-money"><Wallet size={14} />Add to Money</button>}
        {e.status !== "cancelled" && (e.kind === "order" || e.kind === "booking") && <button type="button" className="as-btn" onClick={() => void act(() => api.update(e.id, { status: "cancelled" }), e.id)}>Cancel</button>}
        <button type="button" className="as-icon" aria-label="Delete" onClick={() => void act(() => api.remove(e.id), e.id)}><Trash2 size={15} /></button>
      </div>
    </li>)}</ul>
  </section>;
}

async function asJpeg(src: string): Promise<Blob> {
  const img = await new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error("That picture couldn't be opened.")); i.src = src; });
  const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
  const ctx = c.getContext("2d")!; ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(img, 0, 0);
  return new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("That picture couldn't be saved."))), "image/jpeg", 0.85));
}

/** Pick a picture: a photo from the device, or one of your Designs drawn as a picture. */
function PicturePicker({ api, token, onPick, onClose }: { api: ReturnType<typeof sitesApi>; token: string | null; onPick: (url: string) => void; onClose: () => void }) {
  const [designs, setDesigns] = useState<DocEntry[] | null>(null);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const file = useRef<HTMLInputElement>(null);
  useEffect(() => { docsApi(token).list("design").then(setDesigns).catch(() => setDesigns([])); }, [token]);
  const upload = async (blob: Blob) => { const r = await api.image(blob); onPick(r.url); };
  const fromFile = async (f: File) => {
    setBusy("photo"); setErr("");
    try {
      const { shrinkImage } = await import("@/components/office/designRender");
      const small = await shrinkImage(f, 1800);
      let blob = await (await fetch(small.src)).blob();
      if (blob.size > 3_500_000) blob = await asJpeg(small.src); // a big PNG photo goes up as a JPEG
      await upload(blob);
    } catch (e: any) { setErr(e.message); } finally { setBusy(""); }
  };
  const fromDesign = async (d: DocEntry) => {
    setBusy(d.id); setErr("");
    try {
      const full = await docsApi(token).open<Design>(d.id);
      const design = cleanDesign(full.content);
      if (!design.pages.length) throw new Error("That design has no pages.");
      const { renderPage } = await import("@/components/office/designRender");
      const scale = Math.min(1, 1800 / Math.max(design.w, design.h));
      const canvas = await renderPage(design, design.pages[0], scale);
      const blob = await new Promise<Blob>((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error("That design couldn't be drawn."))), "image/jpeg", 0.88));
      await upload(blob);
    } catch (e: any) { setErr(e.message); } finally { setBusy(""); }
  };
  return <div className="as-sheet" role="dialog" aria-modal="true" aria-label="Add a picture" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
    <div className="as-sheet-in">
      <div className="as-row"><h3 className="as-grow">Add a picture</h3><button type="button" className="as-icon" aria-label="Close" onClick={onClose}><X size={16} /></button></div>
      {err && <p className="as-note as-bad"><AlertCircle size={15} />{err}</p>}
      <input ref={file} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void fromFile(f); }} />
      <button type="button" className="as-btn as-primary" disabled={!!busy} onClick={() => file.current?.click()} data-testid="sites-upload-photo">{busy === "photo" ? <Loader2 className="as-spin" size={15} /> : <ImagePlus size={15} />}Upload a photo</button>
      <h3>From Designs</h3>
      {designs === null ? <p className="as-muted as-row"><Loader2 className="as-spin" size={15} />Loading your designs…</p>
        : designs.length === 0 ? <p className="as-faint">Make a logo, flyer or banner in Designs and it shows up here.</p>
          : <ul className="as-designs">{designs.slice(0, 40).map((d) => <li key={d.id}><button type="button" disabled={!!busy} onClick={() => void fromDesign(d)} data-testid="sites-design">{busy === d.id ? <Loader2 className="as-spin" size={16} /> : <Palette size={16} />}<span>{d.name}</span></button></li>)}</ul>}
    </div>
  </div>;
}

