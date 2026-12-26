// Arise Local's Deals tab (Dec 13, 2026; shared/localDeals.ts, server/local.ts): deals businesses post, coupon codes
// people found ("worked" / "didn't work"), what you saved and used with a running total, and what's ending soon.
// Real offers only: nothing here is made up, and a deal says it was posted by the business.
import { useEffect, useMemo, useState } from "react";
import { Bookmark, BookmarkCheck, Check, Copy, ExternalLink, Flag, MapPin, Plus, ThumbsDown, ThumbsUp, Trash2 } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { API_BASE } from "@/lib/queryClient";
import { LOCAL_CATS, milesText, type LocalCat, type LocalData } from "@shared/local";
import {
  REPORT_REASONS, couponLabel, dealSaves, endingSoon, endsSoon, endsText, money, offText, rankCoupons, rankDeals, savingsSummary,
  type Coupon, type Deal, type DealSort, type SavedOffer, type UsedOffer,
} from "@shared/localDeals";
import { QpButton, QpCard, QpChips, QpEmpty, QpField, QpRow, QpSection, QpSheet, QpStat, QpTabs, QpTag } from "@/components/quiet-plugin/QuietKit";

type Where = { lat: number; lon: number; label: string };
type Page = "deals" | "coupons" | "mine";
const todayKey = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const makeId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

function useApi() {
  const { token } = useAuth();
  return async <T,>(path: string, init: RequestInit = {}): Promise<T> => {
    let res: Response, body: any;
    try {
      res = await fetch(`${API_BASE}${path}`, { ...init, headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(init.headers || {}) } });
      body = await res.json().catch(() => ({}));
    } catch { throw new Error("Can't reach Arise right now. Check your connection and try again."); }
    if (!res.ok) throw new Error(body?.message || "Something went wrong. Try again.");
    return body as T;
  };
}

export default function LocalDeals({ where, data, setData, onPickWhere }: { where?: Where; data: LocalData; setData: (fn: (d: LocalData) => LocalData) => void; onPickWhere: () => void }) {
  const api = useApi();
  const today = todayKey();
  const [page, setPage] = useState<Page>("deals");
  const [deals, setDeals] = useState<Deal[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [ready, setReady] = useState(true);
  const [admin, setAdmin] = useState(false);
  const [busy, setBusy] = useState(true);
  const [err, setErr] = useState("");
  const [note, setNote] = useState("");
  const [cat, setCat] = useState<LocalCat | "all">("all");
  const [sort, setSort] = useState<DealSort>("near");
  const [open, setOpen] = useState<Deal | null>(null);
  const [posting, setPosting] = useState<"deal" | "coupon" | null>(null);
  const [using, setUsing] = useState<{ id: string; kind: UsedOffer["kind"]; title: string; where: string; saved?: number } | null>(null);
  const [reporting, setReporting] = useState<{ kind: "deal" | "coupon"; id: string; title: string } | null>(null);
  const [moderating, setModerating] = useState(false);
  const [copied, setCopied] = useState("");

  const load = async () => {
    setBusy(true); setErr("");
    try {
      const r = await api<{ ready: boolean; message?: string; deals: Deal[]; coupons: Coupon[]; admin: boolean }>(`/api/local/deals${where ? `?lat=${where.lat}&lon=${where.lon}` : ""}`);
      setReady(r.ready); setDeals(r.deals); setCoupons(r.coupons); setAdmin(r.admin);
      if (!r.ready) setErr(r.message || "Deals aren't switched on yet.");
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  useEffect(() => { void load(); }, [where?.lat, where?.lon]); // eslint-disable-line react-hooks/exhaustive-deps
  const say = (t: string) => { setNote(t); window.setTimeout(() => setNote((n) => (n === t ? "" : n)), 3200); };

  const savedIds = new Set(data.offers.map((o) => o.id));
  const toggleSave = (o: SavedOffer) => setData((d) => (d.offers.some((x) => x.id === o.id) ? { ...d, offers: d.offers.filter((x) => x.id !== o.id) } : { ...d, offers: [o, ...d.offers] }));
  const saveDeal = (x: Deal) => toggleSave({ id: x.id, kind: "deal", title: x.title, where: x.business, expires: x.expires, ...(x.code ? { code: x.code } : {}), savedAt: new Date().toISOString() });
  const saveCoupon = (x: Coupon) => toggleSave({ id: x.id, kind: "coupon", title: x.what, where: x.store, ...(x.expires ? { expires: x.expires } : {}), code: x.code, savedAt: new Date().toISOString() });
  const copy = async (code: string) => { try { await navigator.clipboard.writeText(code); setCopied(code); window.setTimeout(() => setCopied(""), 1800); } catch { say(`The code is ${code}`); } };
  const vote = async (c: Coupon, v: 1 | -1) => {
    const next = c.myVote === v ? 0 : v;
    try {
      const r = await api<{ works: number; fails: number; myVote: 1 | -1 | 0 }>(`/api/local/coupons/${c.id}/vote`, { method: "POST", body: JSON.stringify({ vote: next }) });
      setCoupons((list) => list.map((x) => (x.id === c.id ? { ...x, works: r.works, fails: r.fails, myVote: r.myVote } : x)));
      if (next === 1) setUsing({ id: c.id, kind: "coupon", title: c.what, where: c.store });
    } catch (e: any) { say(e.message); }
  };
  const remove = async (kind: "deal" | "coupon", id: string) => {
    try { await api(`/api/local/${kind === "deal" ? "deals" : "coupons"}/${id}`, { method: "DELETE" }); if (kind === "deal") { setDeals((l) => l.filter((x) => x.id !== id)); setOpen(null); } else setCoupons((l) => l.filter((x) => x.id !== id)); say("Taken down"); }
    catch (e: any) { say(e.message); }
  };

  const shownDeals = useMemo(() => rankDeals(deals.filter((d) => cat === "all" || d.cat === cat), today, sort), [deals, cat, sort, today]);
  const shownCoupons = useMemo(() => rankCoupons(coupons, today), [coupons, today]);
  const sums = savingsSummary(data.used, today);
  const soon = endingSoon(data.offers, today);

  return <div data-testid="local-deals">
    <div className="ld-summary">
      <QpStat label="Saved with Arise" value={money(sums.total)} note={sums.count ? `${sums.count} ${sums.count === 1 ? "time" : "times"}` : "Mark a deal you used"} testId="local-savings-total" />
      <QpStat label="This month" value={money(sums.month)} />
      <QpStat label="Ending soon" value={String(soon.length)} note={soon[0] ? `${soon[0].where}: ${endsText(soon[0].expires, today)}` : "Of the ones you saved"} />
    </div>
    <QpTabs value={page} onChange={setPage} label="Deals" tabs={[
      { id: "deals", label: "Deals", count: shownDeals.length, testId: "local-deals-tab-deals" },
      { id: "coupons", label: "Coupon codes", count: shownCoupons.length, testId: "local-deals-tab-coupons" },
      { id: "mine", label: "Yours", count: data.offers.length, testId: "local-deals-tab-mine" },
    ]} />
    {note && <p className="qp-note ld-note" role="status">{note}</p>}

    {page === "deals" && <>
      <div className="ld-bar">
        <QpChips scroll label="Kinds of deals" value={cat} onChange={setCat} options={[["all", "All"], ...LOCAL_CATS.map((c) => [c.id, c.label] as [LocalCat, string])]} />
      </div>
      <div className="ld-bar">
        <QpChips label="Sort deals" value={sort} onChange={setSort} options={[["near", "Nearest"], ["ending", "Ending soon"], ["saves", "Biggest savings"], ["new", "Newest"]]} />
        <span className="qp-grow" />
        <QpButton kind="main" onClick={() => setPosting("deal")} disabled={!ready} testId="local-post-deal"><Plus size={15} />Post a deal</QpButton>
      </div>
      {!where && <QpCard tight><p className="qp-sub">Pick a place to see deals near it. <button type="button" className="ld-link" onClick={onPickWhere}>Pick a place</button></p></QpCard>}
      {busy ? <p className="qp-sub" role="status">Looking for deals…</p>
        : err ? <QpEmpty title={ready ? "Deals couldn't load" : "Not switched on yet"} action={ready ? <QpButton onClick={() => void load()}>Try again</QpButton> : undefined}>{err}</QpEmpty>
        : shownDeals.length ? <div className="ld-grid">{shownDeals.map((d) => <DealCard key={d.id} d={d} today={today} saved={savedIds.has(d.id)} onOpen={() => setOpen(d)} onSave={() => saveDeal(d)} />)}</div>
        : <QpEmpty title="No deals here yet">Businesses post their own deals on Arise. Own a business? Post yours, and it shows to everyone nearby.</QpEmpty>}
    </>}

    {page === "coupons" && <>
      <div className="ld-bar"><p className="qp-sub" style={{ margin: 0 }}>Codes people found. Say if one worked, so the best go first.</p><span className="qp-grow" />
        <QpButton kind="main" onClick={() => setPosting("coupon")} disabled={!ready} testId="local-add-coupon"><Plus size={15} />Add a code</QpButton></div>
      {busy ? <p className="qp-sub" role="status">Looking for codes…</p>
        : err ? <QpEmpty title={ready ? "Codes couldn't load" : "Not switched on yet"}>{err}</QpEmpty>
        : shownCoupons.length ? <div className="ld-list">{shownCoupons.map((c) => <QpRow key={c.id} testId="local-coupon"
            title={<><b>{c.store}</b> · {c.what}</>}
            sub={[couponLabel(c), endsText(c.expires, today)].filter(Boolean).join(" · ")}
            tags={<>{endsSoon(c.expires, today) && <QpTag tone="warn">{endsText(c.expires, today)}</QpTag>}{c.works + c.fails >= 3 && c.works / (c.works + c.fails) >= 0.75 && <QpTag tone="ok">Works</QpTag>}</>}
            end={<span className="ld-actions">
              <button type="button" className="ld-code" onClick={() => void copy(c.code)} aria-label={`Copy code ${c.code}`}>{copied === c.code ? <Check size={14} /> : <Copy size={14} />}{c.code}</button>
              <button type="button" className={`ld-icon ${c.myVote === 1 ? "is-on" : ""}`} onClick={() => void vote(c, 1)} aria-label="It worked" aria-pressed={c.myVote === 1}><ThumbsUp size={15} /></button>
              <button type="button" className={`ld-icon ${c.myVote === -1 ? "is-on" : ""}`} onClick={() => void vote(c, -1)} aria-label="It didn't work" aria-pressed={c.myVote === -1}><ThumbsDown size={15} /></button>
              <button type="button" className="ld-icon" onClick={() => saveCoupon(c)} aria-label={savedIds.has(c.id) ? "Saved" : "Save"} aria-pressed={savedIds.has(c.id)}>{savedIds.has(c.id) ? <BookmarkCheck size={15} /> : <Bookmark size={15} />}</button>
              {c.mine || admin ? <button type="button" className="ld-icon" onClick={() => void remove("coupon", c.id)} aria-label="Take it down"><Trash2 size={15} /></button>
                : <button type="button" className="ld-icon" onClick={() => setReporting({ kind: "coupon", id: c.id, title: c.code })} aria-label="Report"><Flag size={15} /></button>}
            </span>} />)}</div>
        : <QpEmpty title="No codes yet">Found a code that works? Add it, and help everyone save.</QpEmpty>}
    </>}

    {page === "mine" && <>
      <QpSection title="Saved" end={<span className="qp-sub">{data.offers.length}</span>}>
        {data.offers.length ? <div className="ld-list">{[...data.offers].sort((a, b) => (a.expires || "9999").localeCompare(b.expires || "9999")).map((o) => <QpRow key={o.id}
          title={<><b>{o.where}</b> · {o.title}</>} sub={[o.code ? `Code ${o.code}` : "", endsText(o.expires, today)].filter(Boolean).join(" · ")}
          tags={endsSoon(o.expires, today) ? <QpTag tone="warn">{endsText(o.expires, today)}</QpTag> : undefined}
          end={<span className="ld-actions">
            <QpButton onClick={() => setUsing({ id: o.id, kind: o.kind, title: o.title, where: o.where, saved: o.kind === "deal" ? dealSaves(deals.find((d) => d.id === o.id) || {}) : undefined })}>I used it</QpButton>
            <button type="button" className="ld-icon" onClick={() => toggleSave(o)} aria-label="Remove from saved"><Trash2 size={15} /></button>
          </span>} />)}</div>
          : <QpEmpty>Save a deal or code to keep it here. The ones ending in {3} days or less show at the top.</QpEmpty>}
      </QpSection>
      <QpSection title="What you saved" end={<QpButton onClick={() => setUsing({ id: makeId(), kind: "own", title: "", where: "" })} testId="local-log-saving"><Plus size={15} />Add a saving</QpButton>}>
        <div className="ld-summary">
          <QpStat label="All time" value={money(sums.total)} />
          <QpStat label="This year" value={money(sums.year)} />
          <QpStat label="Most at" value={sums.top[0]?.where || "–"} note={sums.top[0] ? money(sums.top[0].saved) : undefined} />
        </div>
        {data.used.length ? <div className="ld-list">{[...data.used].reverse().slice(0, 40).map((u, i) => <QpRow key={`${u.id}-${i}`} title={<><b>{u.where || "Saved"}</b>{u.title ? ` · ${u.title}` : ""}</>}
          sub={new Date(`${u.date}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}
          end={<span className="ld-actions"><b>{money(u.saved)}</b><button type="button" className="ld-icon" onClick={() => setData((d) => ({ ...d, used: d.used.filter((x) => x !== u) }))} aria-label="Remove"><Trash2 size={15} /></button></span>} />)}</div>
          : <QpEmpty>Each time you use a deal or a code, say what it saved you. Arise keeps the total.</QpEmpty>}
      </QpSection>
      {admin && <QpSection title="Admin"><QpButton onClick={() => setModerating(true)} testId="local-moderation">Reported deals and codes</QpButton></QpSection>}
    </>}

    {open && <QpSheet title={open.title} onClose={() => setOpen(null)} testId="local-deal-sheet">
      <p className="qp-sub" style={{ marginTop: 0 }}><b>{open.business}</b>{open.km !== undefined ? ` · ${milesText(open.km)}` : ""}</p>
      <div className="ld-price">{open.price !== undefined && <b>{money(open.price)}</b>}{open.was !== undefined && <s>{money(open.was)}</s>}{offText(open) && <QpTag tone="accent">{offText(open)}</QpTag>}</div>
      {dealSaves(open) !== undefined && <p className="qp-sub">You save {money(dealSaves(open)!)}.</p>}
      {open.terms && <p className="ld-terms">{open.terms}</p>}
      <p className="qp-sub">{[endsText(open.expires, today), open.limit].filter(Boolean).join(" · ")}</p>
      {open.code && <p><button type="button" className="ld-code" onClick={() => void copy(open.code!)}>{copied === open.code ? <Check size={14} /> : <Copy size={14} />}{open.code}</button></p>}
      <div className="ld-bar">
        <QpButton kind="main" onClick={() => setUsing({ id: open.id, kind: "deal", title: open.title, where: open.business, saved: dealSaves(open) })}>I used it</QpButton>
        <QpButton onClick={() => saveDeal(open)}>{savedIds.has(open.id) ? <><BookmarkCheck size={15} />Saved</> : <><Bookmark size={15} />Save</>}</QpButton>
        {open.url && <a className="qp-btn" href={open.url} target="_blank" rel="noopener noreferrer"><ExternalLink size={15} />Website</a>}
        {open.lat !== undefined && open.lon !== undefined && <a className="qp-btn" href={`https://maps.apple.com/?daddr=${open.lat},${open.lon}&q=${encodeURIComponent(open.business)}`} target="_blank" rel="noopener noreferrer"><MapPin size={15} />Directions</a>}
        <span className="qp-grow" />
        {open.mine || admin ? <QpButton kind="danger" onClick={() => void remove("deal", open.id)}><Trash2 size={15} />Take down</QpButton>
          : <QpButton kind="plain" onClick={() => setReporting({ kind: "deal", id: open.id, title: open.title })}><Flag size={15} />Report</QpButton>}
      </div>
      <p className="qp-sub" style={{ fontSize: 12 }}>Posted by {open.business}. Arise doesn't sell or check deals: the business sets the price and terms.</p>
    </QpSheet>}

    {posting === "deal" && <PostDeal where={where} onClose={() => setPosting(null)} onDone={(d) => { setDeals((l) => [d, ...l]); setPosting(null); say("Your deal is up"); }} />}
    {posting === "coupon" && <PostCoupon onClose={() => setPosting(null)} onDone={(c) => { setCoupons((l) => [c, ...l]); setPosting(null); say("Code added"); }} />}
    {using && <UsedSheet start={using} onClose={() => setUsing(null)} onDone={(u) => { setData((d) => ({ ...d, used: [...d.used, u] })); setUsing(null); say(`${money(u.saved)} saved. Nice.`); }} />}
    {reporting && <ReportSheet item={reporting} onClose={() => setReporting(null)} onDone={(hidden) => { setReporting(null); say(hidden ? "Thanks. It's hidden until we look." : "Thanks for the report."); if (hidden) { setDeals((l) => l.filter((x) => x.id !== reporting.id)); setCoupons((l) => l.filter((x) => x.id !== reporting.id)); setOpen(null); } }} />}
    {moderating && <Moderation onClose={() => { setModerating(false); void load(); }} />}
  </div>;
}

function DealCard({ d, today, saved, onOpen, onSave }: { d: Deal; today: string; saved: boolean; onOpen: () => void; onSave: () => void }) {
  const off = offText(d);
  return <QpCard className="ld-card" testId="local-deal">
    <button type="button" className="ld-card-main" onClick={onOpen}>
      <span className="ld-biz">{d.business}{d.km !== undefined ? ` · ${milesText(d.km)}` : ""}</span>
      <span className="ld-title">{d.title}</span>
      <span className="ld-price">{d.price !== undefined && <b>{money(d.price)}</b>}{d.was !== undefined && <s>{money(d.was)}</s>}{off && <QpTag tone="accent">{off}</QpTag>}</span>
      <span className="ld-ends">{endsSoon(d.expires, today) ? <QpTag tone="warn">{endsText(d.expires, today)}</QpTag> : endsText(d.expires, today)}</span>
    </button>
    <button type="button" className="ld-icon ld-save" onClick={onSave} aria-label={saved ? "Saved" : "Save"} aria-pressed={saved}>{saved ? <BookmarkCheck size={16} /> : <Bookmark size={16} />}</button>
  </QpCard>;
}

function PostDeal({ where, onClose, onDone }: { where?: Where; onClose: () => void; onDone: (d: Deal) => void }) {
  const api = useApi();
  const [f, setF] = useState({ business: "", title: "", price: "", was: "", pctOff: "", terms: "", code: "", url: "", expires: "", limit: "", cat: "food" as LocalCat, here: !!where, owner: false });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  const send = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr("");
    try {
      const r = await api<{ deal: Deal }>("/api/local/deals", { method: "POST", body: JSON.stringify({ ...f, ...(f.here && where ? { lat: where.lat, lon: where.lon } : {}) }) });
      onDone(r.deal);
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  return <QpSheet title="Post a deal" onClose={onClose} testId="local-post-deal-sheet">
    <form onSubmit={send} className="qp-form ld-form">
      <QpField label="Business"><input className="qp-field" value={f.business} onChange={(e) => set({ business: e.target.value })} maxLength={80} placeholder="Your business's name" /></QpField>
      <QpField label="The deal"><input className="qp-field" value={f.title} onChange={(e) => set({ title: e.target.value })} maxLength={80} placeholder="Two tacos and a drink" /></QpField>
      <div className="ld-row3">
        <QpField label="Deal price"><input className="qp-field" inputMode="decimal" value={f.price} onChange={(e) => set({ price: e.target.value })} placeholder="$9" /></QpField>
        <QpField label="Usual price"><input className="qp-field" inputMode="decimal" value={f.was} onChange={(e) => set({ was: e.target.value })} placeholder="$15" /></QpField>
        <QpField label="Or % off"><input className="qp-field" inputMode="numeric" value={f.pctOff} onChange={(e) => set({ pctOff: e.target.value })} placeholder="20" /></QpField>
      </div>
      <div className="ld-row3">
        <QpField label="Ends"><input className="qp-field" type="date" value={f.expires} onChange={(e) => set({ expires: e.target.value })} /></QpField>
        <QpField label="Kind"><select className="qp-field" value={f.cat} onChange={(e) => set({ cat: e.target.value as LocalCat })}>{LOCAL_CATS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select></QpField>
        <QpField label="Limit"><input className="qp-field" value={f.limit} onChange={(e) => set({ limit: e.target.value })} maxLength={80} placeholder="One per person" /></QpField>
      </div>
      <QpField label="Terms"><textarea className="qp-field" rows={3} value={f.terms} onChange={(e) => set({ terms: e.target.value })} maxLength={600} placeholder="Dine in only. Not with other offers." /></QpField>
      <div className="ld-row3">
        <QpField label="Code (if any)"><input className="qp-field" value={f.code} onChange={(e) => set({ code: e.target.value })} maxLength={40} /></QpField>
        <QpField label="Website (if any)"><input className="qp-field" value={f.url} onChange={(e) => set({ url: e.target.value })} maxLength={300} inputMode="url" /></QpField>
      </div>
      {where && <label className="ld-check"><input type="checkbox" checked={f.here} onChange={(e) => set({ here: e.target.checked })} />Show it to people near {where.label}</label>}
      <label className="ld-check"><input type="checkbox" checked={f.owner} onChange={(e) => set({ owner: e.target.checked })} data-testid="local-deal-owner" />I'm the business, or have its OK to post this deal. It's a real offer.</label>
      {err && <p className="ld-err" role="alert">{err}</p>}
      <div className="ld-bar"><QpButton kind="main" type="submit" disabled={busy}>{busy ? "Posting…" : "Post deal"}</QpButton><QpButton onClick={onClose}>Cancel</QpButton></div>
    </form>
  </QpSheet>;
}

function PostCoupon({ onClose, onDone }: { onClose: () => void; onDone: (c: Coupon) => void }) {
  const api = useApi();
  const [f, setF] = useState({ store: "", code: "", what: "", url: "", expires: "" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  const send = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr("");
    try { const r = await api<{ coupon: Coupon }>("/api/local/coupons", { method: "POST", body: JSON.stringify(f) }); onDone(r.coupon); }
    catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  return <QpSheet title="Add a coupon code" onClose={onClose} testId="local-add-coupon-sheet">
    <form onSubmit={send} className="qp-form ld-form">
      <QpField label="Store or site"><input className="qp-field" value={f.store} onChange={(e) => set({ store: e.target.value })} maxLength={80} /></QpField>
      <QpField label="Code"><input className="qp-field" value={f.code} onChange={(e) => set({ code: e.target.value })} maxLength={40} autoCapitalize="characters" /></QpField>
      <QpField label="What it gets you"><input className="qp-field" value={f.what} onChange={(e) => set({ what: e.target.value })} maxLength={140} placeholder="20% off orders over $50" /></QpField>
      <div className="ld-row3">
        <QpField label="Ends (if known)"><input className="qp-field" type="date" value={f.expires} onChange={(e) => set({ expires: e.target.value })} /></QpField>
        <QpField label="Website (if any)"><input className="qp-field" value={f.url} onChange={(e) => set({ url: e.target.value })} inputMode="url" maxLength={300} /></QpField>
      </div>
      {err && <p className="ld-err" role="alert">{err}</p>}
      <div className="ld-bar"><QpButton kind="main" type="submit" disabled={busy}>{busy ? "Adding…" : "Add code"}</QpButton><QpButton onClick={onClose}>Cancel</QpButton></div>
    </form>
  </QpSheet>;
}

function UsedSheet({ start, onClose, onDone }: { start: { id: string; kind: UsedOffer["kind"]; title: string; where: string; saved?: number }; onClose: () => void; onDone: (u: UsedOffer) => void }) {
  const [where, setWhere] = useState(start.where);
  const [title, setTitle] = useState(start.title);
  const [amount, setAmount] = useState(start.saved !== undefined ? (start.saved / 100).toFixed(2) : "");
  const [date, setDate] = useState(todayKey());
  const cents = Math.round(Number(amount.replace(/[$,\s]/g, "")) * 100);
  const ok = Number.isFinite(cents) && cents > 0 && cents <= 10_000_000 && where.trim().length > 0;
  return <QpSheet title="What did it save you?" onClose={onClose} testId="local-used-sheet">
    <form onSubmit={(e) => { e.preventDefault(); if (ok) onDone({ id: start.id, kind: start.kind, title: title.trim().slice(0, 80), where: where.trim().slice(0, 80), saved: cents, date }); }} className="qp-form ld-form">
      <QpField label="Where"><input className="qp-field" value={where} onChange={(e) => setWhere(e.target.value)} maxLength={80} /></QpField>
      <QpField label="What (optional)"><input className="qp-field" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} /></QpField>
      <div className="ld-row3">
        <QpField label="You saved"><input className="qp-field" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="$6.00" autoFocus /></QpField>
        <QpField label="When"><input className="qp-field" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></QpField>
      </div>
      <div className="ld-bar"><QpButton kind="main" type="submit" disabled={!ok}>Add to my savings</QpButton><QpButton onClick={onClose}>Cancel</QpButton></div>
    </form>
  </QpSheet>;
}

function ReportSheet({ item, onClose, onDone }: { item: { kind: "deal" | "coupon"; id: string; title: string }; onClose: () => void; onDone: (hidden: boolean) => void }) {
  const api = useApi();
  const [reason, setReason] = useState<string>(REPORT_REASONS[0]);
  const [err, setErr] = useState("");
  return <QpSheet title={`Report “${item.title}”`} onClose={onClose}>
    <div className="qp-form ld-form">
      {REPORT_REASONS.map((r) => <label key={r} className="ld-check"><input type="radio" name="ld-reason" checked={reason === r} onChange={() => setReason(r)} />{r}</label>)}
      {err && <p className="ld-err" role="alert">{err}</p>}
      <div className="ld-bar"><QpButton kind="danger" onClick={async () => { try { const r = await api<{ hidden: boolean }>("/api/local/report", { method: "POST", body: JSON.stringify({ kind: item.kind, id: item.id, reason }) }); onDone(r.hidden); } catch (e: any) { setErr(e.message); } }}>Send report</QpButton><QpButton onClick={onClose}>Cancel</QpButton></div>
    </div>
  </QpSheet>;
}

type ModItem = { id: string; kind: "deal" | "coupon"; title?: string; business?: string; store?: string; code?: string; what?: string; hidden: boolean; reports: number; reasons: string[] };
function Moderation({ onClose }: { onClose: () => void }) {
  const api = useApi();
  const [items, setItems] = useState<ModItem[] | null>(null);
  const [err, setErr] = useState("");
  const load = async () => { try { const r = await api<{ deals: ModItem[]; coupons: ModItem[] }>("/api/local/moderation"); setItems([...r.deals, ...r.coupons]); } catch (e: any) { setErr(e.message); } };
  useEffect(() => { void load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const act = async (it: ModItem, action: "show" | "hide" | "delete") => { try { await api("/api/local/moderation", { method: "POST", body: JSON.stringify({ kind: it.kind, id: it.id, action }) }); await load(); } catch (e: any) { setErr(e.message); } };
  return <QpSheet title="Reported deals and codes" onClose={onClose} wide testId="local-moderation-sheet">
    {err && <p className="ld-err" role="alert">{err}</p>}
    {!items ? <p className="qp-sub">Loading…</p> : items.length ? <div className="ld-list">{items.map((it) => <QpRow key={it.id}
      title={it.kind === "deal" ? <><b>{it.business}</b> · {it.title}</> : <><b>{it.store}</b> · {it.code} · {it.what}</>}
      sub={`${it.reports} report${it.reports === 1 ? "" : "s"}${it.reasons.length ? `: ${Array.from(new Set(it.reasons)).join(", ")}` : ""}`}
      tags={it.hidden ? <QpTag tone="bad">Hidden</QpTag> : undefined}
      end={<span className="ld-actions">{it.hidden ? <QpButton onClick={() => void act(it, "show")}>Show</QpButton> : <QpButton onClick={() => void act(it, "hide")}>Hide</QpButton>}<QpButton kind="danger" onClick={() => void act(it, "delete")}>Delete</QpButton></span>} />)}</div>
      : <QpEmpty>Nothing reported.</QpEmpty>}
  </QpSheet>;
}
