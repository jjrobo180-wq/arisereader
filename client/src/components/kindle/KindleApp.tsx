// Kindle Fridge Screen (the owner, Jan 1, 2027: "a kindle plugin where users can change the layout of their kindle,
// leave note, etc"), a premium plugin in LifeHub, FamilyHub and WorkHub (#/pro?app=kindle). Layout D, "Focus", from the
// last prototypes: a big live preview of the Kindle on top (the real page the Kindle shows, made by the server from your
// data: /api/kindle/preview), and a sheet with Layout, Notes, Settings and Set up. Saved to the account as the plugin's
// data (shared/kindleSettings.ts), which the Kindle pages at arisetodo.com/kindle read (server/kindle.ts).
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Pin, Trash2 } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useAppData } from "@/lib/cloudDocs";
import { API_BASE } from "@/lib/queryClient";
import { IosButton, IosCard, IosChips, IosGroup, IosHeader, IosHero, IosPage, IosRow, IosSeg, IosSheet, IosSwitch, IosTabs } from "@/components/ios/IosKit";
import { KINDLE_CARDS, KINDLE_LAYOUTS, KINDLE_REFRESH, KINDLE_SIZES, KINDLE_ZONES, WORK_CARDS, addNote, cleanKindle, moveCard, notesFor, type KindleLayout, type KindleSettings, type NoteHub } from "@shared/kindleSettings";

// Connect (components/kindle/KindleConnect.tsx, server/kindleLink.ts): sign-in, people, Announce, Photos, Camera, Home.
const KindleConnect = lazy(() => import("./KindleConnect"));
const ACCENT = { day: "#18181B", night: "#F4F4F5", onNight: "#000000" };
type Tab = "layout" | "notes" | "settings" | "setup" | "connect";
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
      <IosTabs value={tab} onChange={setTab} label="Kindle" tabs={[{ id: "layout", label: "Layout", testId: "kindle-tab-layout" }, { id: "notes", label: `Notes${showing.size ? ` · ${showing.size}` : ""}`, testId: "kindle-tab-notes" }, { id: "settings", label: "Settings", testId: "kindle-tab-settings" }, { id: "connect", label: "Connect", testId: "kindle-tab-connect" }, { id: "setup", label: "Set up", testId: "kindle-tab-setup" }]} />

      {tab === "layout" && <div data-testid="kindle-layout">
        <IosHeader>Layout</IosHeader>
        <IosGroup>{KINDLE_LAYOUTS.map((l) => <IosRow key={l.id} onClick={() => set((s) => ({ ...s, layout: l.id as KindleLayout }))} chev={false} testId={`kindle-layout-${l.id}`}
          lead={<LayoutIcon id={l.id} on={data.layout === l.id} />} title={l.name} sub={l.about} wrap
          end={data.layout === l.id ? <span style={{ color: "var(--a)", fontWeight: 700, fontSize: 17 }} aria-label="Chosen">✓</span> : null} />)}</IosGroup>
        <IosHeader>Boxes on the Kindle</IosHeader>
        <IosGroup>{data.cards.map((c, i) => {
          const name = KINDLE_CARDS.find((x) => x.id === c.id)?.name ?? c.id, allowed = !teacher || WORK_CARDS.includes(c.id);
          return <IosRow key={c.id} title={name} sub={allowed ? undefined : "Not on WorkHub's Kindle"} testId={`kindle-card-${c.id}`}
            end={<span style={{ display: "flex", alignItems: "center", gap: 4 }}>
              <button type="button" className="kd-move" aria-label={`Move ${name} up`} disabled={i === 0} onClick={() => set((s) => moveCard(s, c.id, -1))}><ChevronUp size={18} /></button>
              <button type="button" className="kd-move" aria-label={`Move ${name} down`} disabled={i === data.cards.length - 1} onClick={() => set((s) => moveCard(s, c.id, 1))}><ChevronDown size={18} /></button>
              <IosSwitch on={c.on && allowed} disabled={!allowed} onChange={(v) => set((s) => ({ ...s, cards: s.cards.map((x) => (x.id === c.id ? { ...x, on: v } : x)) }))} label={`Show ${name}`} />
            </span>} />;
        })}</IosGroup>
        <p className="kd-foot">{teacher ? "WorkHub's Kindle shows to-dos and the calendar only, so nothing about a student is on a screen anyone can read." : "Boxes with nothing in them (no dinner planned, no chores) don't show."}</p>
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
          <IosRow title="Quiet clock at night" sub="The fridge screen shows only the time, the date and a pinned note" wrap end={<IosSwitch on={data.night.on} onChange={(v) => set((s) => ({ ...s, night: { ...s.night, on: v } }))} label="Quiet clock at night" testId="kindle-night" />} />
          {data.night.on && <>
            <IosRow title="From" end={<input type="time" className="kd-select" value={data.night.from} onChange={(e) => set((s) => ({ ...s, night: { ...s.night, from: e.target.value } }))} aria-label="From" />} />
            <IosRow title="To" end={<input type="time" className="kd-select" value={data.night.to} onChange={(e) => set((s) => ({ ...s, night: { ...s.night, to: e.target.value } }))} aria-label="To" />} />
          </>}
        </IosGroup>
        <p className="kd-foot">{data.night.on ? `Quiet from ${timeWords(data.night.from)} to ${timeWords(data.night.to)}. ` : ""}A time zone or text size chosen on the Kindle itself wins on that Kindle.</p>
      </div>}

      {tab === "connect" && <Suspense fallback={<p className="kd-foot">Opening…</p>}><KindleConnect teacher={teacher} onChanged={() => setBump((n) => n + 1)} /></Suspense>}

      {tab === "setup" && <div data-testid="kindle-setup">
        <IosHeader>Set up your Kindle</IosHeader>
        <IosGroup>{[
          ["1", "Open the browser", "On the Kindle, tap the three dots, then Web Browser (Experimental browser on older Kindles)."],
          ["2", "Go to arisetodo.com/kindle", "Type it in the address bar once. Bookmark it to come back."],
          ["3", "Sign in with your phone", "Tap Sign in with your phone, then scan the QR code with your phone's camera. Or go to arisetodo.com/tv and type the code, or sign in with your email and password."],
          ["4", "Open the Fridge screen", "Keep the Kindle plugged in. It updates itself, and what you set here shows on it."],
        ].map(([n, t, d]) => <IosRow key={n} wrap lead={<span className="kd-step">{n}</span>} title={t} sub={d} />)}</IosGroup>
        <p className="kd-foot">Any Kindle e-reader with Wi-Fi works, old or new. {teacher ? "WorkHub's Kindle shows your to-dos and calendar only." : "Switch it between LifeHub and FamilyHub on the Kindle, under More."}</p>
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
.ios .kd-step{width:28px;height:28px;border-radius:14px;display:grid;place-items:center;background:var(--a);color:var(--ona);font-weight:700;font-size:14px}
`;
