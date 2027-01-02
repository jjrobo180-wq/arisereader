// Famous Quotes & Life Lessons (Dec 29, 2026; was Drake Quotes, the owner's pick "3B · Quiet list"): black, white and
// greys only. Home: the daily notification as it looks on the phone, then people by field, topics, what you saved and
// your own quotes. A person's page is their quotes, then how they came up. A free plugin in every hub
// (#/pro?app=drake, opened by pages/ProApps.tsx), full screen. Saved to the account (app data "drake", kept so saved
// quotes survive the rename). Quotes and rules: shared/legends.ts. Notification: lib/legendsNotify.ts. Look: legends.css.
import "./legends.css";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useAppData } from "@/lib/cloudDocs";
import { haptic } from "@/lib/haptics";
import { Sheet, newId, useToast } from "@/components/premium-kit/kit";
import { allowLegendsNotify, legendsNotifyAvailable, scheduleLegends } from "@/lib/legendsNotify";
import { lockPageScroll } from "@/lib/scrollLock";
import {
  LEGEND_FIELDS, LEGEND_TOPICS, NOTIFY_HOURS, addOwn, allQuotes, byLine, cleanLegends, fromLabel, hourLabel, hourShort, nameOf, notifyFromLabel, peopleIn, personOf,
  quoteOfDay, quotesBy, quotesIn, quotesInField, removeOwn, searchLegends, toggleSaved,
  type LegendField, type LegendNotify, type LegendQuote, type LegendTopic, type LegendsData,
} from "@shared/legends";

type View = { kind: "home" } | { kind: "topic"; id: LegendTopic } | { kind: "field"; id: LegendField } | { kind: "person"; id: string } | { kind: "saved" } | { kind: "own" };
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const Chevron = () => <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="dq-chev"><path d="M9 6l6 6-6 6" /></svg>;
const Back = () => <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M15 6l-6 6 6 6" /></svg>;

export default function LegendsApp({ onClose, inline }: { onClose?: () => void; inline?: boolean } = {}) {
  const body = <LegendsScreen onClose={onClose} inline={inline} />;
  useEffect(() => {
    if (inline) return;
    return lockPageScroll({ fixed: true }); // the shared lock: closing in any order never leaves the page locked
  }, [inline]);
  if (inline || typeof document === "undefined") return body;
  return createPortal(body, document.body);
}

function LegendsScreen({ onClose, inline }: { onClose?: () => void; inline?: boolean }) {
  const { data, setData } = useAppData<LegendsData>("drake", cleanLegends);
  const [view, setView] = useState<View>({ kind: "home" });
  const [trail, setTrail] = useState<View[]>([]);
  const [q, setQ] = useState("");
  const [sheet, setSheet] = useState<"notify" | "add" | null>(null);
  const { say: toast, node: toastNode } = useToast();
  const day = today();
  const todays = quoteOfDay(day, data.notify);
  // The phone's week of morning quotes follows the settings (and is topped up each time the plugin opens).
  useEffect(() => { void scheduleLegends(data.notify); }, [data.notify.on, data.notify.hour, data.notify.topic, data.notify.field, data.notify.person]); // eslint-disable-line react-hooks/exhaustive-deps
  const scrollTop = () => { if (inline) window.scrollTo({ top: 0 }); else document.querySelector(".dq-root")?.scrollTo({ top: 0 }); };
  const go = (v: View) => { haptic("light"); setTrail((t) => (v.kind === "home" ? [] : [...t, view])); setView(v); setQ(""); scrollTop(); };
  const save = (id: string) => { haptic("light"); const was = data.saved.includes(id); setData((d) => toggleSaved(d, id)); toast(was ? "Removed from Saved" : "Saved"); };
  const found = useMemo(() => searchLegends(data, q), [data, q]);
  const back = () => { haptic("light"); const prev = trail[trail.length - 1] ?? { kind: "home" as const }; setTrail((t) => t.slice(0, -1)); setView(prev); scrollTop(); };
  const personRow = (id: string) => { const p = personOf(id)!; return <li key={id}><button type="button" className="dq-row-two" onClick={() => go({ kind: "person", id })} data-testid={`dq-person-${id}`}>
    <span className="dq-row-words"><span className="dq-row-name">{p.name}</span><span className="dq-row-who">{p.who}</span></span><span className="dq-row-count">{quotesBy(id).length}</span><Chevron /></button></li>; };

  const card = (x: LegendQuote & { own?: boolean }, showName = true) => <article key={x.id} className="dq-card" data-testid="dq-quote">
    {showName && !x.own && nameOf(x) && <p className="dq-said"><button type="button" className="dq-said-btn" onClick={() => go({ kind: "person", id: x.person })}>{nameOf(x)}</button></p>}
    <p className="dq-text">“{x.text}”</p>
    <p className="dq-from">{x.own ? x.source : fromLabel(x)}</p>
    {x.lesson && <div className="dq-lesson"><p className="dq-label">The lesson</p><p>{x.lesson}</p></div>}
    <div className="dq-card-acts">
      <button type="button" className="dq-pill" aria-pressed={data.saved.includes(x.id)} onClick={() => save(x.id)} data-testid="dq-save">{data.saved.includes(x.id) ? "Saved" : "Save"}</button>
      {x.own && <button type="button" className="dq-pill" onClick={() => { setData((d) => removeOwn(d, x.id)); toast("Quote deleted"); }} data-testid="dq-delete">Delete</button>}
    </div>
  </article>;

  const head = (title: string, sub?: string) => <header className="dq-head">
    <div className="dq-head-main">
      {view.kind === "home"
        ? <p className="dq-trail">{inline ? "Plugins" : <button type="button" className="dq-trail-btn" onClick={() => onClose?.()} data-testid="dq-close"><Back />Famous Quotes</button>}</p>
        : <p className="dq-trail"><button type="button" className="dq-trail-btn" onClick={back} data-testid="dq-back"><Back />Back</button></p>}
      <h1>{title}</h1>
      {sub && <p className="dq-sub">{sub}</p>}
    </div>
    {view.kind === "home" && <button type="button" className="dq-add-btn" onClick={() => setSheet("add")} data-testid="dq-head-add">+ Add quote</button>}
  </header>;

  const tabs = <nav className="dq-tabs" role="tablist" aria-label="Quotes pages">
    <button type="button" role="tab" className="dq-tab" aria-selected={view.kind === "home"} onClick={() => go({ kind: "home" })}>Discover</button>
    <button type="button" role="tab" className="dq-tab" aria-selected={view.kind === "saved"} onClick={() => go({ kind: "saved" })}>Saved{data.saved.length > 0 && <span className="dq-tab-count">{data.saved.length}</span>}</button>
    <button type="button" role="tab" className="dq-tab" aria-selected={view.kind === "own"} onClick={() => go({ kind: "own" })}>Your quotes{data.own.length > 0 && <span className="dq-tab-count">{data.own.length}</span>}</button>
  </nav>;

  let page: ReactNode;
  if (view.kind === "topic") {
    const t = LEGEND_TOPICS.find((x) => x.id === view.id)!;
    const mine = allQuotes(data).filter((x) => x.own && x.topic === view.id);
    page = <>{head(t.name, t.line)}<div className="dq-list">{[...quotesIn(view.id), ...mine].map((x) => card(x))}</div></>;
  } else if (view.kind === "field") {
    const f = LEGEND_FIELDS.find((x) => x.id === view.id)!;
    page = <>{head(f.name, f.line)}<ul className="dq-rows" data-testid="dq-people">{peopleIn(view.id).map((p) => personRow(p.id))}</ul></>;
  } else if (view.kind === "person") {
    const p = personOf(view.id)!;
    page = <>{head(p.name, p.who)}
      <div className="dq-list">{quotesBy(p.id).map((x) => card(x, false))}</div>
      <p className="dq-section">How they came up</p>
      <ol className="dq-story" data-testid="dq-story">{p.story.map((m) => <li key={m.id}>
        <p className="dq-year">{m.year}</p>
        <div><p className="dq-moment">{m.title}</p><p className="dq-what">{m.what}</p><p className="dq-moment-lesson">{m.lesson}</p></div>
      </li>)}</ol></>;
  } else if (view.kind === "saved") {
    const list = allQuotes(data).filter((x) => data.saved.includes(x.id)).sort((a, b) => data.saved.indexOf(a.id) - data.saved.indexOf(b.id));
    page = <>{head("Saved", list.length ? `${list.length} quote${list.length === 1 ? "" : "s"}` : undefined)}{tabs}
      <div className="dq-list">{list.length ? list.map((x) => card(x)) : <p className="dq-empty">Tap Save on any quote and it shows up here.</p>}</div></>;
  } else if (view.kind === "own") {
    const list = allQuotes(data).filter((x) => x.own);
    page = <>{head("Your quotes", "Lines you want to keep, in your own words or from anywhere.")}{tabs}
      <button type="button" className="dq-primary" onClick={() => setSheet("add")} data-testid="dq-add">Add a quote</button>
      <div className="dq-list">{list.length ? list.map((x) => card(x)) : <p className="dq-empty">Nothing added yet.</p>}</div></>;
  } else {
    const row = (key: string, name: string, count: number, open: () => void) => <li key={key}><button type="button" onClick={open} data-testid={`dq-row-${key}`}><span className="dq-row-name">{name}</span><span className="dq-row-count">{count}</span><Chevron /></button></li>;
    page = <>
      {head("Famous Quotes", "Real quotes and the lessons behind them")}
      {tabs}
      <label className="dq-search"><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search people, quotes, topics" aria-label="Search quotes" enterKeyHint="search" data-testid="dq-search" /></label>
      {q.trim() ? <div className="dq-list" data-testid="dq-results">
        {found.people.length > 0 && <ul className="dq-rows">{found.people.map((p) => personRow(p.id))}</ul>}
        {found.quotes.map((x) => card(x))}
        {!found.quotes.length && !found.people.length && <p className="dq-empty">Nothing matches “{q.trim()}”.</p>}
      </div> : <>
        <div className="dq-hero">
          <button type="button" className="dq-notice" onClick={() => setSheet("notify")} data-testid="dq-today">
            <span className="dq-notice-top">
              <span className="dq-notice-who">{nameOf(todays)}</span>
              <span className="dq-notice-time">{data.notify.on ? hourLabel(data.notify.hour) : "Today"}</span>
            </span>
            <span className="dq-notice-body">“{todays.text}”</span>
            <span className="dq-notice-source">{fromLabel(todays)}</span>
          </button>
          <button type="button" className="dq-notice-foot" onClick={() => setSheet("notify")} data-testid="dq-notify">
            <span className="dq-notice-foot-text">{data.notify.on ? `Daily at ${hourLabel(data.notify.hour)} · ${notifyFromLabel(data.notify)} · Change` : "Turn on a daily quote"}</span>
            <Chevron />
          </button>
        </div>
        <p className="dq-section">People</p>
        <ul className="dq-rows" data-testid="dq-fields">{LEGEND_FIELDS.map((f) => row(f.id, f.name, quotesInField(f.id).length, () => go({ kind: "field", id: f.id })))}</ul>
        <p className="dq-section">Topics</p>
        <ul className="dq-rows" data-testid="dq-topics">{LEGEND_TOPICS.map((t) => row(t.id, t.name, quotesIn(t.id).length + data.own.filter((o) => o.topic === t.id).length, () => go({ kind: "topic", id: t.id })))}</ul>
        <p className="dq-section">Yours</p>
        <ul className="dq-rows">{row("saved", "Saved", data.saved.length, () => go({ kind: "saved" }))}{row("own", "Your quotes", data.own.length, () => go({ kind: "own" }))}</ul>
        <p className="dq-foot">Quotes from interviews, speeches, books and posts, each with where it was said. No song lyrics or lines from movie roles. Not affiliated with or endorsed by anyone quoted.</p>
      </>}
    </>;
  }

  return <div className={inline ? "dq-root is-inline" : "dq-root"} data-testid="pro-app-drake">
    <div className="dq-page">{page}</div>
    {sheet === "notify" && <NotifySheet data={data} setData={setData} onClose={() => setSheet(null)} toast={toast} />}
    {sheet === "add" && <AddSheet onClose={() => setSheet(null)} onAdd={(x) => { setData((d) => addOwn(d, { id: `dq-${newId()}`, ...x }, new Date().toISOString())); toast("Quote added"); setSheet(null); }} />}
    {toastNode}
  </div>;
}

function NotifySheet({ data, setData, onClose, toast }: { data: LegendsData; setData: (f: (d: LegendsData) => LegendsData) => void; onClose: () => void; toast: (t: string) => void }) {
  const [hour, setHour] = useState(data.notify.hour);
  const [topic, setTopic] = useState<LegendTopic | "all">(data.notify.topic);
  const [field, setField] = useState<LegendField | "all">(data.notify.person ? "all" : data.notify.field);
  const [person, setPerson] = useState(data.notify.person);
  const [busy, setBusy] = useState(false);
  const phone = legendsNotifyAvailable();
  const next: LegendNotify = { on: true, hour, topic, field: person ? "all" : field, person };
  const preview = quoteOfDay(today(), next);
  const turnOn = async () => {
    setBusy(true);
    const ok = phone ? await allowLegendsNotify() : true;
    setBusy(false);
    setData((d) => ({ ...d, notify: { ...next, on: ok } }));
    if (phone && !ok) { toast("Turn on notifications for Todo Super App in iPhone Settings"); return; }
    haptic("success");
    toast(phone ? `A quote every day at ${hourLabel(hour)}` : "Saved. The daily quote comes on the iPhone app");
    onClose();
  };
  const people = field === "all" ? [] : peopleIn(field);
  return <Sheet title="Daily quote" onClose={onClose} testId="dq-notify-sheet">
    <div className="dq-sheet">
      <h2>A quote every day</h2>
      <p className="dq-sub">One real quote, who said it and where, and the lesson in it.</p>
      <div className="dq-notice dq-notice-static" aria-label="What it looks like">
        <span className="dq-notice-icon" aria-hidden>“</span>
        <span className="dq-notice-words"><span className="dq-notice-top"><span>{nameOf(preview)}</span><span>{hourLabel(hour)}</span></span>
          <span className="dq-notice-body">“{preview.text}” {fromLabel(preview)}. Tap for the lesson.</span></span>
      </div>
      <p className="dq-section">When</p>
      <div className="dq-chips" role="radiogroup" aria-label="Time">{NOTIFY_HOURS.map((h) => <button key={h} type="button" role="radio" aria-checked={hour === h} onClick={() => setHour(h)} data-testid={`dq-hour-${h}`}>{hourShort(h)}</button>)}</div>
      <p className="dq-section">Who</p>
      <div className="dq-chips dq-chips-wrap" role="radiogroup" aria-label="Who">
        {[{ id: "all" as const, name: "Everyone" }, ...LEGEND_FIELDS].map((f) => <button key={f.id} type="button" role="radio" aria-checked={field === f.id && !person} onClick={() => { setField(f.id); setPerson(""); }} data-testid={`dq-field-${f.id}`}>{f.name}</button>)}
      </div>
      {people.length > 0 && <div className="dq-chips dq-chips-wrap" role="radiogroup" aria-label="One person" style={{ marginTop: 8 }}>
        {people.map((p) => <button key={p.id} type="button" role="radio" aria-checked={person === p.id} onClick={() => setPerson(person === p.id ? "" : p.id)} data-testid={`dq-only-${p.id}`}>{p.name}</button>)}
      </div>}
      <p className="dq-section">About</p>
      <div className="dq-chips dq-chips-wrap" role="radiogroup" aria-label="Topics">
        {[{ id: "all" as const, name: "All topics" }, ...LEGEND_TOPICS].map((t) => <button key={t.id} type="button" role="radio" aria-checked={topic === t.id} onClick={() => setTopic(t.id)}>{t.name}</button>)}
      </div>
      <button type="button" className="dq-primary" disabled={busy} onClick={() => void turnOn()} data-testid="dq-notify-on">{data.notify.on ? "Save" : "Turn on daily quote"}</button>
      {data.notify.on && <button type="button" className="dq-quiet" onClick={() => { setData((d) => ({ ...d, notify: { ...d.notify, on: false } })); toast("Daily quote turned off"); onClose(); }} data-testid="dq-notify-off">Turn off</button>}
      {!phone && <p className="dq-foot">The daily notification comes on the Todo Super App for iPhone. Your choice is saved to your account.</p>}
    </div>
  </Sheet>;
}

function AddSheet({ onClose, onAdd }: { onClose: () => void; onAdd: (x: { text: string; source: string; topic: LegendTopic | "" }) => void }) {
  const [text, setText] = useState("");
  const [source, setSource] = useState("");
  const [topic, setTopic] = useState<LegendTopic | "">("");
  return <Sheet title="Add a quote" onClose={onClose} testId="dq-add-sheet">
    <form className="dq-sheet" onSubmit={(e) => { e.preventDefault(); if (text.trim()) onAdd({ text, source, topic }); }}>
      <label className="dq-field"><span>Quote</span><textarea value={text} onChange={(e) => setText(e.target.value)} rows={4} maxLength={600} placeholder="Type the line you want to keep" data-testid="dq-add-text" /></label>
      <label className="dq-field"><span>Where it's from</span><input value={source} onChange={(e) => setSource(e.target.value)} maxLength={120} placeholder="An interview, a song, a post" data-testid="dq-add-source" /></label>
      <p className="dq-section">Topic</p>
      <div className="dq-chips dq-chips-wrap" role="radiogroup" aria-label="Topic">
        {[{ id: "" as const, name: "None" }, ...LEGEND_TOPICS].map((t) => <button key={t.id || "none"} type="button" role="radio" aria-checked={topic === t.id} onClick={() => setTopic(t.id)}>{t.name}</button>)}
      </div>
      <button type="submit" className="dq-primary" disabled={!text.trim()} data-testid="dq-add-save">Add quote</button>
    </form>
  </Sheet>;
}
