// Drake Quotes (Dec 28, 2026; the owner's pick, prototype "3B · Quiet list"): black, white and greys only. Home is a
// quiet list: the morning notification as it looks on the phone, then the topics, his story, what you saved and your
// own quotes. Each topic is his quotes with where he said them and the lesson in each. A free plugin in every hub
// (#/pro?app=drake, opened by pages/ProApps.tsx), full screen like Arise CRM. Saved to the account (app data "drake").
// The quotes and rules: shared/drakeQuotes.ts. The phone's morning notification: lib/drakeNotify.ts. Look: drake.css.
import "./drake.css";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useAppData } from "@/lib/cloudDocs";
import { haptic } from "@/lib/haptics";
import { Sheet, newId, useToast } from "@/components/premium-kit/kit";
import { allowDrakeNotify, drakeNotifyAvailable, scheduleDrake } from "@/lib/drakeNotify";
import { lockPageScroll } from "@/lib/scrollLock";
import {
  DRAKE_STORY, DRAKE_TOPICS, NOTIFY_HOURS, addOwn, allQuotes, cleanDrake, fromLabel, hourLabel, hourShort, quoteOfDay, quotesIn, removeOwn, searchDrake, toggleSaved,
  type DrakeData, type DrakeQuote, type DrakeTopic,
} from "@shared/drakeQuotes";

type View = { kind: "home" } | { kind: "topic"; id: DrakeTopic } | { kind: "story" } | { kind: "saved" } | { kind: "own" };
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const Chevron = () => <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="dq-chev"><path d="M9 6l6 6-6 6" /></svg>;
const Back = () => <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M15 6l-6 6 6 6" /></svg>;

export default function DrakeQuotesApp({ onClose, inline }: { onClose?: () => void; inline?: boolean } = {}) {
  const body = <DrakeScreen onClose={onClose} />;
  useEffect(() => {
    if (inline) return;
    return lockPageScroll({ fixed: true }); // the shared lock: closing in any order never leaves the page locked
  }, [inline]);
  if (inline || typeof document === "undefined") return body;
  return createPortal(body, document.body);
}

function DrakeScreen({ onClose }: { onClose?: () => void }) {
  const { data, setData } = useAppData<DrakeData>("drake", cleanDrake);
  const [view, setView] = useState<View>({ kind: "home" });
  const [q, setQ] = useState("");
  const [sheet, setSheet] = useState<"notify" | "add" | null>(null);
  const { say: toast, node: toastNode } = useToast();
  const day = today();
  const todays = quoteOfDay(day, data.notify.topic);
  // The phone's week of morning quotes follows the settings (and is topped up each time the plugin opens).
  useEffect(() => { void scheduleDrake(data.notify); }, [data.notify.on, data.notify.hour, data.notify.topic]); // eslint-disable-line react-hooks/exhaustive-deps
  const go = (v: View) => { haptic("light"); setView(v); setQ(""); document.querySelector(".dq-root")?.scrollTo({ top: 0 }); };
  const save = (id: string) => { haptic("light"); const was = data.saved.includes(id); setData((d) => toggleSaved(d, id)); toast(was ? "Removed from Saved" : "Saved"); };
  const found = useMemo(() => searchDrake(data, q), [data, q]);

  const card = (x: DrakeQuote & { own?: boolean }) => <article key={x.id} className="dq-card" data-testid="dq-quote">
    <p className="dq-text">“{x.text}”</p>
    <p className="dq-from">{x.own ? x.source : fromLabel(x)}</p>
    {x.lesson && <div className="dq-lesson"><p className="dq-label">The lesson</p><p>{x.lesson}</p></div>}
    <div className="dq-card-acts">
      <button type="button" className="dq-pill" aria-pressed={data.saved.includes(x.id)} onClick={() => save(x.id)} data-testid="dq-save">{data.saved.includes(x.id) ? "Saved" : "Save"}</button>
      {x.own && <button type="button" className="dq-pill" onClick={() => { setData((d) => removeOwn(d, x.id)); toast("Quote deleted"); }} data-testid="dq-delete">Delete</button>}
    </div>
  </article>;

  const head = (title: string, sub?: string) => <header className="dq-head">
    <button type="button" className="dq-round" aria-label={view.kind === "home" ? "Close Drake Quotes" : "Back to Lessons"} onClick={() => (view.kind === "home" ? onClose?.() : go({ kind: "home" }))} data-testid={view.kind === "home" ? "dq-close" : "dq-back"}><Back /></button>
    <div className="dq-head-words"><p className="dq-kicker">{view.kind === "home" ? "Drake Quotes" : "Lessons"}</p><h1>{title}</h1>{sub && <p className="dq-sub">{sub}</p>}</div>
  </header>;

  let page: ReactNode;
  if (view.kind === "topic") {
    const t = DRAKE_TOPICS.find((x) => x.id === view.id)!;
    const mine = allQuotes(data).filter((x) => x.own && x.topic === view.id);
    page = <>{head(t.name, t.line)}<div className="dq-list">{[...quotesIn(view.id), ...mine].map(card)}</div></>;
  } else if (view.kind === "story") {
    page = <>{head("How he came up", "From a TV kid in Toronto to Iceman.")}
      <ol className="dq-story" data-testid="dq-story">{DRAKE_STORY.map((m) => <li key={m.id}>
        <p className="dq-year">{m.year}</p>
        <div><p className="dq-moment">{m.title}</p><p className="dq-what">{m.what}</p><p className="dq-moment-lesson">{m.lesson}</p></div>
      </li>)}</ol></>;
  } else if (view.kind === "saved") {
    const list = allQuotes(data).filter((x) => data.saved.includes(x.id)).sort((a, b) => data.saved.indexOf(a.id) - data.saved.indexOf(b.id));
    page = <>{head("Saved", list.length ? `${list.length} quote${list.length === 1 ? "" : "s"}` : undefined)}
      <div className="dq-list">{list.length ? list.map(card) : <p className="dq-empty">Tap Save on any quote and it shows up here.</p>}</div></>;
  } else if (view.kind === "own") {
    const list = allQuotes(data).filter((x) => x.own);
    page = <>{head("Your quotes", "Lines you want to keep, in your own words or from anywhere.")}
      <button type="button" className="dq-primary" onClick={() => setSheet("add")} data-testid="dq-add">Add a quote</button>
      <div className="dq-list">{list.length ? list.map(card) : <p className="dq-empty">Nothing added yet.</p>}</div></>;
  } else {
    const rows: { key: string; name: string; count: number; open: () => void }[] = [
      ...DRAKE_TOPICS.map((t) => ({ key: t.id, name: t.name, count: quotesIn(t.id).length + data.own.filter((o) => o.topic === t.id).length, open: () => go({ kind: "topic", id: t.id }) })),
      { key: "story", name: "How he came up", count: DRAKE_STORY.length, open: () => go({ kind: "story" }) },
      { key: "saved", name: "Saved", count: data.saved.length, open: () => go({ kind: "saved" }) },
      { key: "own", name: "Your quotes", count: data.own.length, open: () => go({ kind: "own" }) },
    ];
    page = <>
      {head("Lessons")}
      <label className="dq-search"><svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search quotes, years, topics" aria-label="Search quotes" enterKeyHint="search" data-testid="dq-search" /></label>
      {q.trim() ? <div className="dq-list" data-testid="dq-results">
        {found.quotes.map(card)}
        {found.moments.map((m) => <button key={m.id} type="button" className="dq-card dq-card-moment" onClick={() => go({ kind: "story" })}><p className="dq-from">{m.year} · {m.title}</p><p className="dq-what">{m.what}</p></button>)}
        {!found.quotes.length && !found.moments.length && <p className="dq-empty">Nothing matches “{q.trim()}”.</p>}
      </div> : <>
        <button type="button" className="dq-notice" onClick={() => setSheet("notify")} data-testid="dq-today">
          <span className="dq-notice-icon" aria-hidden>“</span>
          <span className="dq-notice-words">
            <span className="dq-notice-top"><span>Drake Quotes</span><span>{data.notify.on ? hourLabel(data.notify.hour) : "Today"}</span></span>
            <span className="dq-notice-body">“{todays.text}” {fromLabel(todays)}.</span>
          </span>
        </button>
        <button type="button" className="dq-pill dq-notify-pill" onClick={() => setSheet("notify")} data-testid="dq-notify">{data.notify.on ? `Daily at ${hourLabel(data.notify.hour)} · Change` : "Turn on a daily quote"}</button>
        <p className="dq-section">Topics</p>
        <ul className="dq-rows" data-testid="dq-topics">{rows.map((r) => <li key={r.key}><button type="button" onClick={r.open} data-testid={`dq-row-${r.key}`}><span className="dq-row-name">{r.name}</span><span className="dq-row-count">{r.count}</span><Chevron /></button></li>)}</ul>
        <p className="dq-foot">Quotes from his interviews, speeches and posts, each with where he said it. No song lyrics. Not affiliated with Drake.</p>
      </>}
    </>;
  }

  return <div className="dq-root" data-testid="pro-app-drake">
    <div className="dq-page">{page}</div>
    {sheet === "notify" && <NotifySheet data={data} setData={setData} onClose={() => setSheet(null)} toast={toast} />}
    {sheet === "add" && <AddSheet onClose={() => setSheet(null)} onAdd={(x) => { setData((d) => addOwn(d, { id: `dq-${newId()}`, ...x }, new Date().toISOString())); toast("Quote added"); setSheet(null); }} />}
    {toastNode}
  </div>;
}

function NotifySheet({ data, setData, onClose, toast }: { data: DrakeData; setData: (f: (d: DrakeData) => DrakeData) => void; onClose: () => void; toast: (t: string) => void }) {
  const [hour, setHour] = useState(data.notify.hour);
  const [topic, setTopic] = useState<DrakeTopic | "all">(data.notify.topic);
  const [busy, setBusy] = useState(false);
  const phone = drakeNotifyAvailable();
  const preview = quoteOfDay(today(), topic);
  const turnOn = async () => {
    setBusy(true);
    const ok = phone ? await allowDrakeNotify() : true;
    setBusy(false);
    setData((d) => ({ ...d, notify: { on: ok, hour, topic } }));
    if (phone && !ok) { toast("Turn on notifications for Todo Super App in iPhone Settings"); return; }
    haptic("success");
    toast(phone ? `A quote every morning at ${hourLabel(hour)}` : "Saved. The morning quote comes on the iPhone app");
    onClose();
  };
  return <Sheet title="Daily quote" onClose={onClose} testId="dq-notify-sheet">
    <div className="dq-sheet">
      <h2>A quote every morning</h2>
      <p className="dq-sub">One real quote, where he said it, and the lesson in it.</p>
      <div className="dq-notice dq-notice-static" aria-label="What it looks like">
        <span className="dq-notice-icon" aria-hidden>“</span>
        <span className="dq-notice-words"><span className="dq-notice-top"><span>Drake Quotes</span><span>{hourLabel(hour)}</span></span>
          <span className="dq-notice-body">“{preview.text}” {fromLabel(preview)}. Tap for the lesson.</span></span>
      </div>
      <p className="dq-section">When</p>
      <div className="dq-chips" role="radiogroup" aria-label="Time">{NOTIFY_HOURS.map((h) => <button key={h} type="button" role="radio" aria-checked={hour === h} onClick={() => setHour(h)} data-testid={`dq-hour-${h}`}>{hourShort(h)}</button>)}</div>
      <p className="dq-section">From</p>
      <div className="dq-chips dq-chips-wrap" role="radiogroup" aria-label="Topics">
        {[{ id: "all" as const, name: "All topics" }, ...DRAKE_TOPICS].map((t) => <button key={t.id} type="button" role="radio" aria-checked={topic === t.id} onClick={() => setTopic(t.id)}>{t.name}</button>)}
      </div>
      <button type="button" className="dq-primary" disabled={busy} onClick={() => void turnOn()} data-testid="dq-notify-on">{data.notify.on ? "Save" : "Turn on daily quote"}</button>
      {data.notify.on && <button type="button" className="dq-quiet" onClick={() => { setData((d) => ({ ...d, notify: { ...d.notify, on: false } })); toast("Daily quote turned off"); onClose(); }} data-testid="dq-notify-off">Turn off</button>}
      {!phone && <p className="dq-foot">The morning notification comes on the Todo Super App for iPhone. Your choice is saved to your account.</p>}
    </div>
  </Sheet>;
}

function AddSheet({ onClose, onAdd }: { onClose: () => void; onAdd: (x: { text: string; source: string; topic: DrakeTopic | "" }) => void }) {
  const [text, setText] = useState("");
  const [source, setSource] = useState("");
  const [topic, setTopic] = useState<DrakeTopic | "">("");
  return <Sheet title="Add a quote" onClose={onClose} testId="dq-add-sheet">
    <form className="dq-sheet" onSubmit={(e) => { e.preventDefault(); if (text.trim()) onAdd({ text, source, topic }); }}>
      <label className="dq-field"><span>Quote</span><textarea value={text} onChange={(e) => setText(e.target.value)} rows={4} maxLength={600} placeholder="Type the line you want to keep" data-testid="dq-add-text" /></label>
      <label className="dq-field"><span>Where it's from</span><input value={source} onChange={(e) => setSource(e.target.value)} maxLength={120} placeholder="An interview, a song, a post" data-testid="dq-add-source" /></label>
      <p className="dq-section">Topic</p>
      <div className="dq-chips dq-chips-wrap" role="radiogroup" aria-label="Topic">
        {[{ id: "" as const, name: "None" }, ...DRAKE_TOPICS].map((t) => <button key={t.id || "none"} type="button" role="radio" aria-checked={topic === t.id} onClick={() => setTopic(t.id)}>{t.name}</button>)}
      </div>
      <button type="submit" className="dq-primary" disabled={!text.trim()} data-testid="dq-add-save">Add quote</button>
    </form>
  </Sheet>;
}
