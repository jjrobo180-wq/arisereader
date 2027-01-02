// Kindle Fridge Screen (the owner, Jan 1, 2027: "a kindle plugin where users can change the layout of their kindle,
// leave note, etc"), a premium plugin in LifeHub, FamilyHub and WorkHub (#/pro?app=kindle). Layout D, "Focus", from the
// last prototypes: a big live preview of the Kindle on top (the real page the Kindle shows, made by the server from your
// data: /api/kindle/preview), and a sheet with Layout, Notes, Settings and Set up. Saved to the account as the plugin's
// data (shared/kindleSettings.ts), which the Kindle pages at arisetodo.com/kindle read (server/kindle.ts).
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Pin, Plus, Trash2 } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useAppData } from "@/lib/cloudDocs";
import { API_BASE } from "@/lib/queryClient";
import { IosButton, IosCard, IosChips, IosGroup, IosHeader, IosHero, IosPage, IosRow, IosSeg, IosSheet, IosSwitch, IosTabs } from "@/components/ios/IosKit";
import {
  KINDLE_CARDS, KINDLE_GROUPS, TAP_ZONE_PLACES, KINDLE_LAYOUTS, KINDLE_REFRESH, KINDLE_SIZES, KINDLE_ZONES, POISON_CONTROL, WORK_CARDS, addNote, addTimer, cleanKindle, moveShown, notesFor, setCard, showCard, timersNow,
  type CardSize, type KindleCard, type KindleLayout, type KindleLook, type KindleSettings, type NoteHub,
} from "@shared/kindleSettings";

// Connect (components/kindle/KindleConnect.tsx, server/kindleLink.ts): sign-in, people, Announce, Photos, Camera, Home.
const KindleConnect = lazy(() => import("./KindleConnect"));
const ACCENT = { day: "#18181B", night: "#F4F4F5", onNight: "#000000" };
// Five tabs so they all fit on a phone: the Cards details sit under Boxes, and Set up sits under Settings.
type Tab = "layout" | "boxes" | "notes" | "connect" | "settings";
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
/** The boxes that need something typed in below the boxes (Boxes tab), and what to say until it is. */
const NEEDS: Partial<Record<KindleCard, (s: KindleSettings) => string>> = {
  wifi: (s) => (s.wifi.name ? "" : "Add your Wi-Fi below"),
  emergency: (s) => (s.emergency.address || s.emergency.doctor || s.emergency.vet || s.emergency.poison || s.emergency.lines.length ? "" : "Add numbers below"),
  trash: (s) => (s.trash.trash.length || s.trash.recycle.length ? "" : "Pick pickup days below"),
  timers: (s) => (s.timers.length ? "" : "Start one below"),
};
type Hub = "life" | "family" | "work";
const HUB_NAME: Record<Hub, string> = { life: "LifeHub", family: "FamilyHub", work: "WorkHub" };

/** The hub this was opened in (the address says so). */
function hubHere(): Hub {
  const h = window.location.hash;
  const q = /[?&]hub=(life|family|work)\b/.exec(h);
  if (/^#\/(workhub|teacher-hub)/.test(h) || q?.[1] === "work") return "work";
  if (/^#\/familyhub/.test(h) || q?.[1] === "family") return "family";
  return "life";
}
const dayPlus = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString("en-CA"); };
const zoneHere = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch { return ""; } };
const b64url = (s: string) => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
/** The next date that falls on a weekday (0 Sunday), for "every other week" to count from. */
const nextDayOf = (wd: number) => { const d = new Date(); d.setDate(d.getDate() + ((wd - d.getDay() + 7) % 7)); return d.toLocaleDateString("en-CA"); };
const timeWords = (t: string) => new Date(`2026-01-01T${t}:00`).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

/** The Kindle itself: its dark frame and the page it shows, scaled to fit. The page runs no script (sandboxed). */
function KindlePreview({ html, busy, err }: { html: string; busy: boolean; err: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(300);
  useEffect(() => {
    const el = box.current; if (!el) return;
    const fit = () => setW(el.clientWidth);
    fit();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(fit) : null; ro?.observe(el);
    return () => ro?.disconnect();
  }, []);
  const scale = w / 600;
  return <div className="kd-frame" data-testid="kindle-preview">
    <div ref={box} className="kd-screen" style={{ height: Math.round(800 * scale) }}>
      {html ? <iframe title="What your Kindle shows" sandbox="" srcDoc={html} style={{ width: 600, height: 800, transform: `scale(${scale})`, transformOrigin: "0 0", border: 0, background: "#d2d2d2", pointerEvents: "none" }} />
        : <div className="kd-wait">{err || "Making the preview…"}</div>}
      {busy && html && <span className="kd-busy" aria-hidden />}
    </div>
  </div>;
}

export default function KindleApp() {
  const { token, user } = useAuth() as { token: string | null; user?: { displayName?: string; username?: string; role?: string; isAdmin?: boolean } | null };
  const { data, setData } = useAppData<KindleSettings>("kindle", cleanKindle);
  const hub = useMemo(hubHere, []);
  const [tab, setTab] = useState<Tab>("layout");
  const [screen, setScreen] = useState<"today" | "fridge">("fridge");
  const [bump, setBump] = useState(0);
  const [html, setHtml] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [text, setText] = useState("");
  const [pinned, setPinned] = useState(false);
  const [until, setUntil] = useState<"" | "0" | "1" | "7">("");
  const [noteHub, setNoteHub] = useState<NoteHub>(hub === "work" ? "work" : "all");
  const [open, setOpen] = useState<KindleCard | "">("");
  const [timerLabel, setTimerLabel] = useState("");
  const [timerMin, setTimerMin] = useState("15");
  const [, tickNow] = useState(0);
  useEffect(() => { const t = window.setInterval(() => tickNow((n) => n + 1), 30_000); return () => window.clearInterval(t); }, []);
  const me = (user?.displayName || user?.username || "").split(" ")[0];
  const teacher = hub === "work";

  // The preview follows every change, a moment after the last one.
  const key = JSON.stringify([data, screen, hub, bump]);
  useEffect(() => {
    if (!token) { setErr("Sign in to see your Kindle here."); return; }
    let alive = true;
    const t = window.setTimeout(async () => {
      setBusy(true);
      try {
        const r = await fetch(`${API_BASE}/api/kindle/preview?hub=${hub}&fridge=${screen === "fridge" ? 1 : 0}&zone=${encodeURIComponent(zoneHere())}&s=${b64url(JSON.stringify(data))}`, { headers: { Authorization: `Bearer ${token}` } });
        const j = await r.json().catch(() => ({}));
        if (!alive) return;
        if (r.ok && typeof j.html === "string") { setHtml(j.html); setErr(""); } else setErr(j.message || "The preview can't be made right now.");
      } catch { if (alive) setErr("The preview needs the internet."); }
      finally { if (alive) setBusy(false); }
    }, 400);
    return () => { alive = false; window.clearTimeout(t); };
  }, [key, token]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (f: (s: KindleSettings) => KindleSettings) => setData((s) => cleanKindle(f(s)));
  const setLook = (change: Partial<KindleLook>) => set((s) => ({ ...s, look: { ...s.look, ...change } }));
  const shown = data.cards.filter((c) => c.on && (!teacher || WORK_CARDS.includes(c.id)));
  const post = () => {
    if (!text.trim()) return;
    set((s) => addNote(s, { text, by: me, pinned, until: until === "" ? "" : dayPlus(Number(until)), hub: noteHub }));
    setText(""); setPinned(false); setUntil(""); setScreen("fridge");
  };
  const today = dayPlus(0);
  const showing = new Set(notesFor(data, hub, today).map((n) => n.id));

  return <IosPage accent={ACCENT} testId="kindle-app">
    <IosHero height={0} style={{ height: "auto", padding: "8px 16px 44px" }}>
      <div style={{ textAlign: "center", margin: "4px 0 12px" }}>
        <div style={{ fontSize: 13, color: "var(--sec)", fontWeight: 600 }}>{HUB_NAME[hub]}</div>
        <h2 style={{ fontSize: 22, fontWeight: 700, margin: "2px 0 0" }}>Kindle Fridge Screen</h2>
      </div>
      <div style={{ maxWidth: 300, margin: "0 auto" }}><KindlePreview html={html} busy={busy} err={err} /></div>
      <div style={{ maxWidth: 260, margin: "14px auto 0" }}><IosSeg value={screen} onChange={setScreen} label="Which page" options={[["fridge", "Fridge screen"], ["today", "Today"]]} /></div>
    </IosHero>
    <IosSheet testId="kindle-sheet">
      <IosTabs value={tab} onChange={setTab} label="Kindle" tabs={[{ id: "layout", label: "Layout", testId: "kindle-tab-layout" }, { id: "boxes", label: "Boxes", testId: "kindle-tab-boxes" }, { id: "notes", label: `Notes${showing.size ? ` · ${showing.size}` : ""}`, testId: "kindle-tab-notes" }, { id: "connect", label: "Connect", testId: "kindle-tab-connect" }, { id: "settings", label: "Settings", testId: "kindle-tab-settings" }]} />

      {tab === "layout" && <div data-testid="kindle-layout">
        <IosHeader>Layout</IosHeader>
        <div className="kd-layouts" role="radiogroup" aria-label="Layout">{KINDLE_LAYOUTS.map((l) => <button key={l.id} type="button" role="radio" aria-checked={data.layout === l.id} className="kd-lay" data-testid={`kindle-layout-${l.id}`}
          onClick={() => set((s) => ({ ...s, layout: l.id as KindleLayout }))}><LayoutIcon id={l.id} on={data.layout === l.id} /><b>{l.name}</b></button>)}</div>
        <p className="kd-foot" style={{ paddingTop: 0 }}>{KINDLE_LAYOUTS.find((l) => l.id === data.layout)?.about}</p>
        {data.layout === "split" && !teacher && <>
          <IosHeader>Split into</IosHeader>
          <div style={{ padding: "0 16px" }}><IosSeg value={data.look.splitBy} onChange={(v) => setLook({ splitBy: v })} label="Split into" options={[["columns", "Left and right boxes"], ["hubs", "FamilyHub + LifeHub"]]} /></div>
          <p className="kd-foot">{data.look.splitBy === "hubs" ? "FamilyHub's day on the left, your LifeHub day on the right, each with its own to-dos, chores and shopping." : "Pick Left or Right for each box on the Boxes tab."}</p>
        </>}
        <IosHeader>Look</IosHeader>
        <IosGroup>
          <IosRow title="Date box shows" end={<select className="kd-select" value={data.look.header} onChange={(e) => setLook({ header: e.target.value as KindleLook["header"] })} aria-label="Date box shows" data-testid="kindle-header">
            <option value="date">The date, big</option><option value="clock">The time, big</option><option value="hub">The hub's name</option></select>} />
          <IosRow title="Corners" end={<select className="kd-select" value={data.look.corners} onChange={(e) => setLook({ corners: e.target.value as KindleLook["corners"] })} aria-label="Corners" data-testid="kindle-corners">
            <option value="round">Rounded</option><option value="square">Square</option></select>} />
          <IosRow title="Extra bold" sub="Darker type and borders, for older Kindles" wrap end={<IosSwitch on={data.look.contrast === "bold"} onChange={(v) => setLook({ contrast: v ? "bold" : "normal" })} label="Extra bold" testId="kindle-bold" />} />
        </IosGroup>
        <p className="kd-foot">Text size, how often it refreshes and the night clock are under Settings.</p>
      </div>}

      {tab === "boxes" && <div data-testid="kindle-boxes">
        <IosHeader>On the Kindle</IosHeader>
        {shown.length ? <IosGroup>{shown.map((c, i) => {
          const meta = KINDLE_CARDS.find((x) => x.id === c.id)!, need = NEEDS[c.id]?.(data) || "";
          return <div key={c.id} data-testid={`kindle-card-${c.id}`}>
            <IosRow title={meta.name} sub={need || (open === c.id ? meta.about : undefined)} wrap onClick={() => setOpen(open === c.id ? "" : c.id)} chev={false}
              end={<span style={{ display: "flex", alignItems: "center", gap: 2 }} onClick={(e) => e.stopPropagation()}>
                <button type="button" className="kd-move" aria-label={`Move ${meta.name} up`} disabled={i === 0} onClick={() => set((s) => moveShown(s, c.id, -1))}><ChevronUp size={18} /></button>
                <button type="button" className="kd-move" aria-label={`Move ${meta.name} down`} disabled={i === shown.length - 1} onClick={() => set((s) => moveShown(s, c.id, 1))}><ChevronDown size={18} /></button>
                <IosSwitch on onChange={() => set((s) => showCard(s, c.id, false))} label={`Show ${meta.name}`} />
              </span>} />
            {open === c.id && <div className="kd-opts">
              <span className="kd-label">Size</span><IosChips value={c.size} onChange={(v) => set((s) => setCard(s, c.id, { size: v as CardSize }))} label={`${meta.name} size`} options={[["s", "Small"], ["m", "Normal"], ["l", "Large"]]} />
              {data.layout === "split" && data.look.splitBy === "columns" && <><span className="kd-label">Column</span><IosChips value={String(c.col)} onChange={(v) => set((s) => setCard(s, c.id, { col: v === "1" ? 1 : 0 }))} label={`${meta.name} column`} options={[["0", "Left"], ["1", "Right"]]} /></>}
            </div>}
          </div>;
        })}</IosGroup> : <p className="kd-foot" style={{ textAlign: "center" }}>Nothing is showing. Switch boxes on below.</p>}
        <p className="kd-foot">Tap a box for its size{data.layout === "split" ? " and column" : ""}. Small boxes sit two across. Boxes with nothing in them don't show.</p>
        {KINDLE_GROUPS.map((g) => {
          const off = data.cards.filter((c) => !c.on && (!teacher || WORK_CARDS.includes(c.id)) && KINDLE_CARDS.find((x) => x.id === c.id)?.group === g.id);
          if (!off.length) return null;
          return <div key={g.id}><IosHeader>{g.name}</IosHeader><IosGroup>{off.map((c) => {
            const meta = KINDLE_CARDS.find((x) => x.id === c.id)!;
            return <IosRow key={c.id} title={meta.name} sub={meta.about} wrap testId={`kindle-add-${c.id}`}
              end={<IosSwitch on={false} onChange={() => set((s) => showCard(s, c.id, true))} label={`Show ${meta.name}`} />} />;
          })}</IosGroup></div>;
        })}
        <p className="kd-foot">{teacher ? "WorkHub's Kindle shows to-dos and the calendar only, so nothing about a student is on a screen anyone can read." : "Everything on LifeHub's and FamilyHub's Kindle. WorkHub's Kindle shows to-dos and the calendar only."}</p>
      </div>}

      {tab === "notes" && <div data-testid="kindle-notes">
        <IosHeader>Leave a note</IosHeader>
        <div style={{ padding: "0 16px" }}>
          <IosCard>
            <textarea value={text} onChange={(e) => setText(e.target.value.slice(0, 280))} rows={3} placeholder="Dentist at 3! Love you." aria-label="Note" className="kd-text" data-testid="kindle-note-text" />
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", margin: "8px 0" }}>
              <span style={{ fontSize: 15 }}>Pin it (black, always on top)</span>
              <IosSwitch on={pinned} onChange={setPinned} label="Pin it" testId="kindle-note-pin" />
            </div>
            <div className="kd-label">Show</div>
            <IosChips value={until} onChange={setUntil} label="Show until" options={[["", "Until taken down"], ["0", "Today"], ["1", "Tomorrow"], ["7", "A week"]]} />
            {!teacher && <><div className="kd-label">On</div><IosChips value={noteHub} onChange={setNoteHub} label="Which Kindle" options={[["all", "Life + Family"], ["life", "LifeHub"], ["family", "FamilyHub"], ["work", "WorkHub"]]} /></>}
            <IosButton onClick={post} disabled={!text.trim()} testId="kindle-note-post" style={{ marginTop: 12, width: "100%" }}>Put it on the Kindle</IosButton>
          </IosCard>
        </div>
        <IosHeader>Notes</IosHeader>
        {data.notes.length ? <IosGroup>{[...data.notes].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.at.localeCompare(a.at)).map((n) => {
          const on = showing.has(n.id), ended = !!n.until && n.until < today;
          return <IosRow key={n.id} wrap title={n.text} testId={`kindle-note-${n.id}`}
            sub={[n.by, new Date(n.at).toLocaleDateString(undefined, { month: "short", day: "numeric" }), ended ? "Ended" : n.until ? `Until ${new Date(`${n.until}T12:00:00`).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}` : "", n.hub === "all" ? "" : HUB_NAME[n.hub as Hub], on ? "On this Kindle" : ""].filter(Boolean).join(" · ")}
            end={<span style={{ display: "flex", gap: 4 }}>
              <button type="button" className={`kd-move${n.pinned ? " on" : ""}`} aria-label={n.pinned ? "Unpin" : "Pin"} aria-pressed={n.pinned} onClick={() => set((s) => ({ ...s, notes: s.notes.map((x) => (x.id === n.id ? { ...x, pinned: !x.pinned } : x)) }))}><Pin size={17} /></button>
              <button type="button" className="kd-move" aria-label="Take it down" onClick={() => set((s) => ({ ...s, notes: s.notes.filter((x) => x.id !== n.id) }))} data-testid="kindle-note-remove"><Trash2 size={17} /></button>
            </span>} />;
        })}</IosGroup> : <p className="kd-foot" style={{ textAlign: "center", padding: "12px 24px" }}>Notes you leave show big on the Kindle's Fridge screen and Today page.</p>}
      </div>}

      {tab === "boxes" && !teacher && <div data-testid="kindle-cards">
        <IosHeader>Timers</IosHeader>
        <div style={{ padding: "0 16px" }}><IosCard>
          <input className="kd-input" value={timerLabel} onChange={(e) => setTimerLabel(e.target.value.slice(0, 60))} placeholder="Bus, cookies, screen time…" aria-label="Timer name" data-testid="kindle-timer-name" />
          <IosChips value={timerMin} onChange={setTimerMin} label="Minutes" options={[["5", "5 min"], ["10", "10 min"], ["15", "15 min"], ["20", "20 min"], ["30", "30 min"], ["45", "45 min"], ["60", "1 hr"]]} />
          <IosButton onClick={() => { set((s) => showCard(addTimer(s, timerLabel || "Timer", Number(timerMin), Date.now()), "timers", true)); setTimerLabel(""); }} testId="kindle-timer-start" style={{ width: "100%" }}>Start on the Kindle</IosButton>
        </IosCard></div>
        {timersNow(data, Date.now()).length > 0 && <IosGroup>{timersNow(data, Date.now()).map((t) => <IosRow key={t.id} title={t.label} sub={t.done ? "Done" : t.minutes < 60 ? `${t.minutes} min left` : `${Math.floor(t.minutes / 60)} h ${t.minutes % 60} min left`}
          end={<button type="button" className="kd-move" aria-label={`Stop ${t.label}`} onClick={() => set((s) => ({ ...s, timers: s.timers.filter((x) => x.id !== t.id) }))}><Trash2 size={17} /></button>} />)}</IosGroup>}
        <p className="kd-foot">The Kindle counts down by the minute and shows Done in black when it's up. It has no sound.</p>

        <IosHeader>Guest Wi-Fi</IosHeader>
        <IosGroup>
          <IosRow title="Network" end={<input className="kd-field" value={data.wifi.name} onChange={(e) => set((s) => ({ ...s, wifi: { ...s.wifi, name: e.target.value } }))} placeholder="Name" aria-label="Wi-Fi network" data-testid="kindle-wifi-name" />} />
          {data.wifi.security !== "nopass" && <IosRow title="Password" end={<input className="kd-field" value={data.wifi.password} onChange={(e) => set((s) => ({ ...s, wifi: { ...s.wifi, password: e.target.value } }))} placeholder="Password" aria-label="Wi-Fi password" autoCapitalize="off" autoCorrect="off" data-testid="kindle-wifi-password" />} />}
          <IosRow title="Security" end={<select className="kd-select" value={data.wifi.security} onChange={(e) => set((s) => ({ ...s, wifi: { ...s.wifi, security: e.target.value as KindleSettings["wifi"]["security"] } }))} aria-label="Security">
            <option value="WPA">WPA / WPA2 / WPA3</option><option value="WEP">WEP</option><option value="nopass">No password</option></select>} />
          <IosRow title="Hidden network" end={<IosSwitch on={data.wifi.hidden} onChange={(v) => set((s) => ({ ...s, wifi: { ...s.wifi, hidden: v } }))} label="Hidden network" />} />
        </IosGroup>
        <p className="kd-foot">Guests scan the code on the Kindle with their phone's camera to join. Anyone who can see the fridge can read the password.</p>

        <IosHeader>Emergency info</IosHeader>
        <IosGroup>
          {([["address", "Address", "12 Elm St"], ["doctor", "Doctor", "Dr. Lee 555-0100"], ["poison", "Poison control", POISON_CONTROL], ["vet", "Vet", "Name and number"]] as const).map(([k, t, ph]) =>
            <IosRow key={k} title={t} end={<input className="kd-field" value={data.emergency[k]} onChange={(e) => set((s) => ({ ...s, emergency: { ...s.emergency, [k]: e.target.value } }))} placeholder={ph} aria-label={t} data-testid={`kindle-em-${k}`} />} />)}
          {data.emergency.lines.map((l, i) => <IosRow key={i} title={<input className="kd-field left" value={l.label} onChange={(e) => set((s) => ({ ...s, emergency: { ...s.emergency, lines: s.emergency.lines.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) } }))} placeholder="Who" aria-label="Who" />}
            end={<span style={{ display: "flex", alignItems: "center" }}><input className="kd-field" value={l.value} onChange={(e) => set((s) => ({ ...s, emergency: { ...s.emergency, lines: s.emergency.lines.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)) } }))} placeholder="Number" aria-label="Number" />
              <button type="button" className="kd-move" aria-label="Remove" onClick={() => set((s) => ({ ...s, emergency: { ...s.emergency, lines: s.emergency.lines.filter((_, j) => j !== i) } }))}><Trash2 size={16} /></button></span>} />)}
          {data.emergency.lines.length < 4 && <IosRow title="Add a person or number" lead={<Plus size={18} color="var(--a)" />} onClick={() => set((s) => ({ ...s, emergency: { ...s.emergency, lines: [...s.emergency.lines, { label: "Neighbor", value: "" }] } }))} chev={false} />}
        </IosGroup>
        <p className="kd-foot">Shown with "Call 911" on top, for babysitters and guests.</p>

        <IosHeader>Trash and recycling</IosHeader>
        <div style={{ padding: "0 16px" }}><IosCard>
          <div className="kd-label" style={{ marginTop: 0 }}>Trash goes out</div>
          <div className="kd-days">{WEEKDAYS.map((w, i) => <button key={w} type="button" aria-pressed={data.trash.trash.includes(i)} onClick={() => set((s) => ({ ...s, trash: { ...s.trash, trash: s.trash.trash.includes(i) ? s.trash.trash.filter((x) => x !== i) : [...s.trash.trash, i] } }))}>{w}</button>)}</div>
          <div className="kd-label">Recycling goes out</div>
          <div className="kd-days">{WEEKDAYS.map((w, i) => <button key={w} type="button" aria-pressed={data.trash.recycle.includes(i)} onClick={() => set((s) => ({ ...s, trash: { ...s.trash, recycle: s.trash.recycle.includes(i) ? s.trash.recycle.filter((x) => x !== i) : [...s.trash.recycle, i] } }))}>{w}</button>)}</div>
          <div className="kd-label">Recycling is</div>
          <IosSeg value={String(data.trash.recycleEvery)} onChange={(v) => set((s) => ({ ...s, trash: { ...s.trash, recycleEvery: v === "2" ? 2 : 1, recycleFrom: v === "2" && !s.trash.recycleFrom ? nextDayOf(s.trash.recycle[0] ?? 4) : s.trash.recycleFrom } }))} label="Recycling is" options={[["1", "Every week"], ["2", "Every other week"]]} />
          {data.trash.recycleEvery === 2 && <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 10 }}><span style={{ fontSize: 15 }}>A day it goes out</span>
            <input type="date" className="kd-select" value={data.trash.recycleFrom} onChange={(e) => set((s) => ({ ...s, trash: { ...s.trash, recycleFrom: e.target.value } }))} aria-label="A day recycling goes out" /></div>}
        </IosCard></div>
        <p className="kd-foot">The day before, the Kindle says "Recycling goes out tomorrow"; on the day, it's in black.</p>
        <p className="kd-foot">Switch each of these on under Boxes. The family's message board is FamilyHub's board: what anyone posts there shows with their name.</p>
      </div>}

      {tab === "settings" && <div data-testid="kindle-settings">
        <IosHeader>Text size</IosHeader>
        <div style={{ padding: "0 16px" }}><IosSeg value={String(data.size)} onChange={(v) => set((s) => ({ ...s, size: Number(v) }))} label="Text size" options={[["-1", "Kindle's"], ...KINDLE_SIZES.map((n, i) => [String(i), n === "Extra large" ? "XL" : n] as [string, string])]} /></div>
        <IosHeader>Refreshes every</IosHeader>
        <div style={{ padding: "0 16px" }}><IosSeg value={String(data.refresh)} onChange={(v) => set((s) => ({ ...s, refresh: Number(v) as KindleSettings["refresh"] }))} label="Refreshes every" options={KINDLE_REFRESH.map((m) => [String(m), m === 60 ? "1 hr" : `${m} min`] as [string, string])} /></div>
        <IosHeader>Time zone</IosHeader>
        <IosGroup><IosRow title="Time zone" end={<select className="kd-select" value={data.zone} onChange={(e) => set((s) => ({ ...s, zone: e.target.value }))} aria-label="Time zone" data-testid="kindle-zone">
          <option value="">The Kindle's own</option>{KINDLE_ZONES.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select>} /></IosGroup>
        <IosHeader>Night hours</IosHeader>
        <IosGroup>
          <IosRow title="Quiet at night" sub="The fridge screen goes quiet: the clock, the clock and tomorrow, or nothing" wrap end={<IosSwitch on={data.night.on} onChange={(v) => set((s) => ({ ...s, night: { ...s.night, on: v } }))} label="Quiet clock at night" testId="kindle-night" />} />
          {data.night.on && <>
            <IosRow title="From" end={<input type="time" className="kd-select" value={data.night.from} onChange={(e) => set((s) => ({ ...s, night: { ...s.night, from: e.target.value } }))} aria-label="From" />} />
            <IosRow title="To" end={<input type="time" className="kd-select" value={data.night.to} onChange={(e) => set((s) => ({ ...s, night: { ...s.night, to: e.target.value } }))} aria-label="To" />} />
            <IosRow title="At night it shows" end={<select className="kd-select" value={data.look.nightShows} onChange={(e) => setLook({ nightShows: e.target.value as KindleLook["nightShows"] })} aria-label="At night it shows" data-testid="kindle-night-shows">
              <option value="clock">The clock</option><option value="tomorrow">Clock and tomorrow</option><option value="blank">Nothing</option></select>} />
          </>}
        </IosGroup>
        <p className="kd-foot">{data.night.on ? `Quiet from ${timeWords(data.night.from)} to ${timeWords(data.night.to)}. ` : ""}A time zone or text size chosen on the Kindle itself wins on that Kindle.</p>
      </div>}

      {tab === "connect" && <Suspense fallback={<p className="kd-foot">Opening…</p>}><KindleConnect teacher={teacher} onChanged={() => setBump((n) => n + 1)} /></Suspense>}

      {tab === "settings" && <div data-testid="kindle-setup">
        <IosHeader>Set up your Kindle</IosHeader>
        <IosGroup>{[
          ["1", "Open the browser", "On the Kindle, tap the three dots, then Web Browser (Experimental browser on older Kindles)."],
          ["2", "Go to arisetodo.com/kindle", "Type it in the address bar once. Bookmark it to come back."],
          ["3", "Sign in with your phone", "Tap Sign in with your phone, then scan the QR code with your phone's camera. Or go to arisetodo.com/tv and type the code, or sign in with your email and password."],
          ["4", "Open the Fridge screen", "Keep the Kindle plugged in. It updates itself, and what you set here shows on it."],
        ].map(([n, t, d]) => <IosRow key={n} wrap lead={<span className="kd-step">{n}</span>} title={t} sub={d} />)}</IosGroup>
        <p className="kd-foot">Any Kindle e-reader with Wi-Fi works, old or new. {teacher ? "WorkHub's Kindle shows your to-dos and calendar only." : "Switch it between LifeHub and FamilyHub on the Kindle, under More."}</p>
        {/* Keeping the Kindle awake (the owner, Jan 2, 2027: "find other ways other than jail breaking"). A Kindle sleeps
            after a while with no touch, whatever the page does; these are the ways that work without changing the Kindle. */}
        <IosHeader>Keep your Kindle awake</IosHeader>
        <IosGroup>
          <IosRow wrap title="Ask the Kindle to stay awake" sub="Newer Kindles may keep the screen on while the fridge screen is open. Older ones ignore it, and it does no harm." end={<IosSwitch on={data.awake.wakeLock} onChange={(v) => set((s) => ({ ...s, awake: { ...s.awake, wakeLock: v } }))} label="Ask the Kindle to stay awake" testId="kindle-wakelock" />} />
          <IosRow wrap title="Tap zone" sub="A blank square on the fridge screen for a clip-on auto-tapper to press. It isn't a button, so nothing happens when it's tapped." end={<IosSwitch on={data.awake.tapZone} onChange={(v) => set((s) => ({ ...s, awake: { ...s.awake, tapZone: v } }))} label="Tap zone" testId="kindle-tapzone" />} />
          {data.awake.tapZone && <div style={{ padding: "4px 16px 12px" }}><IosSeg value={data.awake.tapAt} options={TAP_ZONE_PLACES} onChange={(v) => set((s) => ({ ...s, awake: { ...s.awake, tapAt: v } }))} label="Where the tap zone goes" /></div>}
        </IosGroup>
        <div style={{ height: 12 }} />
        <IosGroup>{[
          ["1", "Check your Kindle's software", "On the Kindle: Settings, Device options, Device info. Look at the Firmware Version."],
          ["2", "Set the Sleep timer to 1 hour", "On 5.16.8 or newer: Settings, Device options, Sleep timer, 1 hour. It stays awake an hour after each tap."],
          ["3", "Add an auto-tapper", "A clip-on \"screen auto clicker\" (sold for phone games). Set it to tap every 30 to 50 minutes, turn on the Tap zone above, and aim it at the square."],
          ["4", "Older Kindles: type ~ds", "Below 5.14.2: in the Kindle's search bar, type ~ds and press Enter. Nothing shows, but it stops sleeping until it restarts. Keep it plugged in."],
        ].map(([n, t, d]) => <IosRow key={`awake-${n}`} wrap lead={<span className="kd-step">{n}</span>} title={t} sub={d} />)}</IosGroup>
        <p className="kd-foot">Want a screen that's always on with none of this? An Amazon Fire tablet runs the full app: turn on Developer options, then Stay awake while charging. An old iPad works too, with Auto-Lock set to Never.</p>
      </div>}
      <div style={{ height: 28 }} />
    </IosSheet>
    <style>{CSS}</style>
  </IosPage>;
}

/** A tiny picture of each layout. */
function LayoutIcon({ id, on }: { id: KindleLayout; on: boolean }) {
  const c = on ? "var(--a)" : "var(--ter)";
  const box = (x: number, y: number, w: number, h: number, k: number) => <rect key={k} x={x} y={y} width={w} height={h} rx={1.5} fill={c} opacity={k === 0 ? 1 : 0.55} />;
  const shapes = id === "widgets" ? [box(3, 3, 9, 8, 0), box(14, 3, 9, 8, 1), box(3, 13, 20, 7, 2), box(3, 22, 9, 6, 3), box(14, 22, 9, 6, 4)]
    : id === "list" ? [box(3, 3, 20, 6, 0), box(3, 11, 20, 6, 1), box(3, 19, 20, 4, 2), box(3, 25, 20, 3, 3)]
      : id === "split" ? [box(3, 3, 9, 12, 0), box(14, 3, 9, 7, 1), box(3, 17, 9, 11, 2), box(14, 12, 9, 16, 3)]
        : id === "week" ? [box(3, 3, 20, 5, 0), ...[0, 1, 2, 3, 4, 5, 6].map((i) => box(3 + i * 2.9, 10, 2.3, 9, i + 1)), box(3, 21, 20, 7, 9)]
          : id === "photo" ? [box(3, 3, 20, 14, 0), box(3, 19, 9, 9, 1), box(14, 19, 9, 9, 2)]
            : id === "dashboard" ? [0, 1, 2, 3, 4, 5, 6, 7].map((i) => box(i % 2 ? 14 : 3, 3 + Math.floor(i / 2) * 6.4, 9, 5.2, i))
              : [box(3, 3, 20, 5, 0), box(3, 10, 20, 10, 1), box(3, 22, 20, 6, 2)];
  return <svg width={26} height={31} viewBox="0 0 26 31" aria-hidden style={{ display: "block" }}><rect x={0.75} y={0.75} width={24.5} height={29.5} rx={4} fill="none" stroke={c} strokeWidth={1.5} />{shapes}</svg>;
}

const CSS = `
.ios .kd-frame{background:#1c1c1e;border-radius:22px;padding:14px 14px 30px;box-shadow:0 12px 30px rgba(0,0,0,.18)}
.ios.is-night .kd-frame{background:#2c2c2e;box-shadow:none}
.ios .kd-screen{position:relative;overflow:hidden;border-radius:4px;background:#d2d2d2}
.ios .kd-wait{position:absolute;inset:0;display:grid;place-items:center;padding:20px;text-align:center;color:#444;font-size:14px}
.ios .kd-busy{position:absolute;right:8px;top:8px;width:8px;height:8px;border-radius:4px;background:#555;opacity:.6}
.ios .kd-move{width:32px;height:32px;border-radius:16px;display:grid;place-items:center;color:var(--sec);background:transparent}
.ios .kd-move:disabled{opacity:.3}
.ios .kd-move.on{color:var(--ona);background:var(--a)}
.ios .kd-text{width:100%;border:0;background:var(--fill);border-radius:12px;padding:12px;font-size:17px;color:var(--label);resize:none;outline:none}
.ios .kd-label{font-size:13px;color:var(--sec);margin:10px 0 6px;font-weight:600}
.ios .kd-select{background:transparent;border:0;color:var(--a);font-size:17px;text-align:right;max-width:180px}
.ios .kd-foot{font-size:13px;color:var(--sec);padding:8px 20px 0;line-height:1.35}
.ios .kd-layouts{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;padding:0 16px 8px}
.ios .kd-lay{display:flex;flex-direction:column;align-items:center;gap:6px;padding:10px 4px 8px;border-radius:14px;background:var(--card);border:1.5px solid transparent;font-size:12px;color:var(--label)}
.ios .kd-lay b{font-weight:600;line-height:1.15;text-align:center}
.ios .kd-lay[aria-checked="true"]{border-color:var(--a)}
.ios .kd-opts{padding:2px 0 4px;border-top:.5px solid var(--sep);margin-left:16px}
.ios .kd-opts .kd-label{display:block;padding:8px 0 4px;margin:0}
.ios .kd-opts .ios-chips{padding-left:0}
.ios .kd-input{width:100%;border:0;background:var(--fill);border-radius:12px;padding:12px;font-size:17px;color:var(--label);outline:none;margin-bottom:10px}
.ios .kd-field{background:transparent;border:0;color:var(--a);font-size:17px;text-align:right;width:min(210px,52vw);outline:none}
.ios .kd-field.left{text-align:left;color:var(--label);width:120px}
.ios .kd-days{display:flex;gap:6px}
.ios .kd-days button{flex:1;padding:9px 0;border-radius:10px;background:var(--fill);font-size:14px;font-weight:600;color:var(--label)}
.ios .kd-days button[aria-pressed="true"]{background:var(--a);color:var(--ona)}
.ios .kd-step{width:28px;height:28px;border-radius:14px;display:grid;place-items:center;background:var(--a);color:var(--ona);font-weight:700;font-size:14px}
`;
