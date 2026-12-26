// The ten quick launch widgets on the app's own Home (the Widgets board, in LifeHub, FamilyHub and WorkHub). They are
// the iPhone Home Screen designs (native/widget-extension/DuoLaunch.swift) made for the app (the owner, Dec 20, 2026: "it
// needs to fit in with the theme and layout, not a carbon copy"): each takes the widget's theme like every other widget
// on the board (its colours, surfaces and typeface, from shared/widgets.ts) and lays itself out for the room it has:
// Wide, Large or Tall, on a phone's two columns or a computer's four. Every button opens the same place the iPhone
// widget's does, through the hub's own ?go= handling (lib/duoFocus.ts widgetGoHash); Arise Intelligence opens with
// lib/duoLinks.ts openAi.
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { widgetGoHash, type WidgetGo } from "@/lib/duoFocus";
import { openAi } from "@/lib/duoLinks";
import { hubOnScreen, useLaunch } from "@/lib/launchBoard";
import type { WidgetTheme } from "@shared/widgets";
import type { LaunchHub } from "@shared/launchWidget";

const P: Record<string, string> = {
  tasks: "M9 11l3 3L22 4M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11", plus: "M12 5v14M5 12h14", mail: "M3 6h18v12H3zM3 7l9 6 9-6",
  chat: "M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.4A8 8 0 1 1 21 12z", cal: "M3 5h18v16H3zM3 10h18M8 3v4M16 3v4", notes: "M6 3h9l5 5v13H6zM14 3v6h6M9 13h7M9 17h5",
  plug: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z", ai: "M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z", home: "M4 11l8-7 8 7v9H4z",
  mic: "M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5 11a7 7 0 0 0 14 0M12 18v3", chev: "M9 5l7 7-7 7", search: "M11 4a7 7 0 1 0 0 14a7 7 0 1 0 0-14zM20 20l-4-4",
  cap: "M2 9l10-5 10 5-10 5zM6 11v5c3 2 9 2 12 0v-5", kanban: "M4 4h4v16H4zM10 4h4v10h-4zM16 4h4v13h-4z", layers: "M12 3l9 5-9 5-9-5zM3 13l9 5 9-5",
  bag: "M5 8h14l-1 12H6zM9 8V6a3 3 0 0 1 6 0v2", user: "M12 4a4 4 0 1 0 0 8a4 4 0 1 0 0-8zM4 21c1-4 4-6 8-6s7 2 8 6",
  sliders: "M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0M16 4v4M10 10v4M18 16v4", check: "M5 12l5 5 9-10",
  sun: "M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8zM12 2v2M12 20v2M4 12H2M22 12h-2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5",
};
function Ic({ n, s = 20, c = "currentColor", w = 2 }: { n: string; s?: number; c?: string; w?: number }) {
  return <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" aria-hidden style={{ flex: "none" }}><path d={P[n]} /></svg>;
}

/** The buttons: the same 17 places as the iPhone widget's (LaunchItem in DuoLaunch.swift). */
export type LaunchButton = "tasks" | "add" | "mail" | "messages" | "calendar" | "notes" | "notetaker" | "classroom" | "boards" | "templates" | "store" | "plugins" | "ai" | "search" | "home" | "you" | "settings";
const WHERE: Record<LaunchButton, { to: string; app?: string } | "ai"> = {
  tasks: { to: "tasks" }, add: { to: "add" }, mail: { to: "pro", app: "mail" }, messages: { to: "teamchat" }, calendar: { to: "calendar" }, notes: { to: "notes" },
  notetaker: { to: "pro", app: "notetaker" }, classroom: { to: "pro", app: "classroom" }, boards: { to: "pro", app: "kanban" }, templates: { to: "templates" },
  store: { to: "market" }, plugins: { to: "store" }, ai: "ai", search: { to: "search" }, home: { to: "home" }, you: { to: "you" }, settings: { to: "settings" },
};
/** Where a button goes, as the hub's own address (#/lifehub?go=…); null for Arise Intelligence, which opens on the spot. */
export function launchHash(hub: LaunchHub, b: LaunchButton, extra: { view?: string; task?: string } = {}): string | null {
  const w = WHERE[b];
  if (w === "ai") return null;
  const go: WidgetGo = { kind: "go", hub, to: w.to as WidgetGo["to"], view: extra.view ?? "", task: extra.task ?? "", ...(w.app ? { app: w.app } : {}) };
  return widgetGoHash(go);
}
function go(hub: LaunchHub, b: LaunchButton, extra?: { view?: string; task?: string }) {
  const hash = launchHash(hub, b, extra);
  if (hash === null) { openAi(); return; }
  window.location.hash = hash;
}

/** The launcher's sixteen, in the prototype's order (button, icon, name). */
const APPS: [LaunchButton, string, string][] = [
  ["tasks", "tasks", "Tasks"], ["mail", "mail", "Mail"], ["messages", "chat", "Messages"], ["calendar", "cal", "Calendar"],
  ["notes", "notes", "Notes"], ["notetaker", "mic", "Notetaker"], ["classroom", "cap", "Classroom"], ["boards", "kanban", "Boards"],
  ["templates", "layers", "Templates"], ["store", "bag", "Store"], ["plugins", "plug", "Plugins"], ["ai", "ai", "AI"],
  ["search", "search", "Search"], ["home", "home", "Home"], ["you", "user", "You"], ["settings", "sliders", "Settings"],
];

// ── The theme's colours ──────────────────────────────────────────────────────

/** Black or white, whichever reads on a colour (for words on the theme's accent). */
export function onColor(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return "#ffffff";
  const n = parseInt(m[1], 16), lin = (v: number) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const L = 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
  return L > 0.45 ? "#111111" : "#ffffff";
}
type Pal = { fg: string; sub: string; acc: string; onAcc: string; soft: string; line: string; bg: string };
const palette = (t: WidgetTheme): Pal => ({
  fg: t.fg, sub: t.sub, acc: t.accent, onAcc: onColor(t.accent), soft: t.soft,
  line: t.border === "transparent" ? t.soft : t.border, bg: t.bg.startsWith("#") ? t.bg : t.dark ? "#111111" : "#ffffff",
});

// ── Pieces ───────────────────────────────────────────────────────────────────

/** Measures itself: every face lays out for the room it really has. */
function useBox() {
  const ref = useRef<HTMLDivElement | null>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => { const r = el.getBoundingClientRect(); const w = Math.round(r.width), h = Math.round(r.height); setBox((b) => (b.w === w && b.h === h ? b : { w, h })); };
    fit();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(fit) : null;
    ro?.observe(el);
    return () => ro?.disconnect();
  }, []);
  return [ref, box] as const;
}
/** The flexible part of a face: whatever room is left, measured, so a list or grid shows only what fits. */
function Fill({ children, style }: { children: (w: number, h: number) => ReactNode; style?: CSSProperties }) {
  const [ref, box] = useBox();
  return <div ref={ref} style={{ flex: 1, minHeight: 0, minWidth: 0, overflow: "hidden", ...style }}>{box.w > 0 && box.h > 0 ? children(box.w, box.h) : null}</div>;
}
const reset: CSSProperties = { all: "unset", boxSizing: "border-box", cursor: "pointer", fontFamily: "inherit" };
function B({ onClick, style, label, children }: { onClick: () => void; style?: CSSProperties; label?: string; children: ReactNode }) {
  return <button type="button" onClick={(e) => { e.stopPropagation(); onClick(); }} aria-label={label} style={{ ...reset, ...style }}>{children}</button>;
}
const one: CSSProperties = { whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", minWidth: 0 };
const plural = (n: number, a: string, b = `${a}s`) => `${n} ${n === 1 ? a : b}`;

type Ctx = ReturnType<typeof useData>;
function useData(hub: LaunchHub) {
  const { data, launch } = useLaunch(hub);
  const now = new Date();
  const board = data.board;
  const todays = (board?.tasks ?? []).filter((t) => t.today);
  const open = todays.filter((t) => !t.done);
  const h = now.getHours();
  return {
    hub, launch, todays, open, events: data.events, next: data.events[0] ?? null,
    left: board ? Math.max(0, board.today - board.todayDone) : 0, todayCount: board?.today ?? 0, todayDone: board?.todayDone ?? 0,
    weekday: now.toLocaleDateString("en-US", { weekday: "long" }), monthDay: now.toLocaleDateString("en-US", { month: "long", day: "numeric" }),
    short: now.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }),
    greeting: h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening",
    hubName: hub === "work" ? "WorkHub" : hub === "family" ? "FamilyHub" : "LifeHub",
    check: (id: string) => (data.check ? data.check(id) : go(hub, "tasks", { task: id })),
    go: (b: LaunchButton, extra?: { view?: string; task?: string }) => go(hub, b, extra),
  };
}
type F = { c: Ctx; p: Pal; w: number; h: number };

function Head({ p, title, right, onRight }: { p: Pal; title: string; right?: string; onRight?: () => void }) {
  return (
    <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8, flex: "none" }}>
      <span style={{ ...one, fontSize: 17, fontWeight: 800, letterSpacing: "-.01em", color: p.fg }}>{title}</span>
      {right && (onRight ? <B onClick={onRight} style={{ ...one, fontSize: 12.5, fontWeight: 700, color: p.acc }}>{right}</B> : <span style={{ ...one, fontSize: 12.5, fontWeight: 600, color: p.sub }}>{right}</span>)}
    </div>
  );
}
/** App icons in as many columns and rows as the room allows. */
function Icons({ c, p, items, w, h }: { c: Ctx; p: Pal; items: [LaunchButton, string, string][]; w: number; h: number }) {
  const cols = Math.max(3, Math.min(8, Math.floor(w / 74)));
  const icon = Math.max(34, Math.min(46, Math.floor(w / cols) - 26));
  const cell = icon + 22, gap = 10;
  const rows = Math.max(0, Math.floor((h + gap) / (cell + gap)));
  const shown = items.slice(0, cols * rows);
  return (
    <div style={{ display: "grid", gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, rowGap: gap, alignContent: "start" }}>
      {shown.map(([id, n, l]) => (
        <B key={id} onClick={() => c.go(id)} label={l} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 5, minWidth: 0 }}>
          <span style={{ width: icon, height: icon, borderRadius: Math.round(icon * 0.3), background: p.soft, color: p.acc, display: "flex", alignItems: "center", justifyContent: "center" }}><Ic n={n} s={Math.round(icon * 0.46)} /></span>
          <span style={{ ...one, maxWidth: "100%", fontSize: 11, fontWeight: 600, color: p.fg }}>{l}</span>
        </B>
      ))}
    </div>
  );
}
function AddBar({ c, p, label = "Add a task…", ai = false }: { c: Ctx; p: Pal; label?: string; ai?: boolean }) {
  return (
    <B onClick={() => c.go(ai ? "ai" : "add")} label={label} style={{ flex: "none", display: "flex", alignItems: "center", gap: 10, height: 42, padding: "0 6px 0 12px", borderRadius: 13, background: p.soft, color: p.sub }}>
      <Ic n={ai ? "ai" : "plus"} s={18} c={p.acc} w={2.4} />
      <span style={{ ...one, flex: 1, fontSize: 14, fontWeight: 500 }}>{label}</span>
      <span style={{ width: 30, height: 30, borderRadius: 9, background: p.acc, color: p.onAcc, display: "flex", alignItems: "center", justifyContent: "center" }}><Ic n="mic" s={16} /></span>
    </B>
  );
}
function TaskRows({ c, p, tasks, h, rowH = 40 }: { c: Ctx; p: Pal; tasks: { id: string; title: string; label: string; done: boolean }[]; h: number; rowH?: number }) {
  const shown = tasks.slice(0, Math.max(0, Math.floor(h / rowH)));
  if (!tasks.length) return <B onClick={() => c.go("add")} style={{ display: "block", padding: "8px 0", fontSize: 13.5, fontWeight: 600, color: p.sub }}>Nothing due today · <span style={{ color: p.acc }}>Add a task</span></B>;
  return (
    <div>
      {shown.map((t) => (
        <div key={t.id} style={{ display: "flex", alignItems: "center", gap: 10, height: rowH, borderBottom: `1px solid ${p.line}` }}>
          {t.done
            ? <span style={{ width: 20, height: 20, flex: "none", borderRadius: "50%", background: p.acc, display: "flex", alignItems: "center", justifyContent: "center" }}><Ic n="check" s={12} c={p.onAcc} w={3} /></span>
            : <B onClick={() => c.check(t.id)} label={`Check off ${t.title}`} style={{ width: 20, height: 20, flex: "none", borderRadius: "50%", border: `2px solid ${p.sub}`, opacity: 0.7 }}><span /></B>}
          <B onClick={() => c.go("tasks", { task: t.id })} style={{ flex: 1, minWidth: 0, display: "flex", alignItems: "baseline", gap: 8 }}>
            <span style={{ ...one, flex: 1, fontSize: 14, fontWeight: 600, color: p.fg, ...(t.done ? { textDecoration: "line-through", opacity: 0.5 } : {}) }}>{t.title}</span>
            <span style={{ ...one, flex: "none", maxWidth: "40%", fontSize: 12, color: p.sub }}>{t.done ? "Done" : t.label}</span>
          </B>
        </div>
      ))}
    </div>
  );
}
function NextLine({ c, p }: { c: Ctx; p: Pal }) {
  return (
    <B onClick={() => c.go("calendar")} style={{ flex: "none", display: "flex", alignItems: "center", gap: 10, height: 38, padding: "0 12px", borderRadius: 12, background: p.soft }}>
      <span style={{ width: 7, height: 7, flex: "none", borderRadius: "50%", background: c.next?.color || p.acc }} />
      <span style={{ ...one, flex: 1, fontSize: 13, fontWeight: 600, color: p.fg }}>{c.next ? `Next: ${c.next.title}, ${c.next.time}` : "Nothing else on today"}</span>
      <span style={{ flex: "none", fontSize: 12, fontWeight: 700, color: p.acc }}>{plural(c.left, "task")}</span>
    </B>
  );
}
function Round({ c, p, id, n, l, strong, labels }: { c: Ctx; p: Pal; id: LaunchButton; n: string; l: string; strong?: boolean; labels: boolean }) {
  return (
    <B onClick={() => c.go(id)} label={l} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4, minWidth: 0 }}>
      <span style={{ width: 44, height: 44, borderRadius: "50%", background: strong ? p.acc : p.soft, color: strong ? p.onAcc : p.acc, display: "flex", alignItems: "center", justifyContent: "center" }}><Ic n={n} s={20} /></span>
      {labels && <span style={{ ...one, fontSize: 11, fontWeight: 600, color: p.fg }}>{l}</span>}
    </B>
  );
}
const col = (gap = 10): CSSProperties => ({ height: "100%", display: "flex", flexDirection: "column", gap, minHeight: 0 });

// ── The ten ──────────────────────────────────────────────────────────────────

function Launcher({ c, p, h }: F) {
  return (
    <div style={col(12)}>
      <Head p={p} title={c.hubName} right={c.short} />
      {h >= 210 && <AddBar c={c} p={p} />}
      <Fill>{(fw, fh) => <Icons c={c} p={p} items={APPS} w={fw} h={fh} />}</Fill>
      {h >= 280 && <NextLine c={c} p={p} />}
    </div>
  );
}

function Today({ c, p, h }: F) {
  const pct = c.todayCount ? Math.round((c.todayDone / c.todayCount) * 100) : 0;
  const sc: [LaunchButton, string, string, boolean][] = [["add", "plus", "Task", true], ["mail", "mail", "Mail", false], ["messages", "chat", "Messages", false], ["ai", "ai", "Ask AI", false]];
  return (
    <div style={col(8)}>
      <Head p={p} title="Today" right={`${c.todayDone} of ${c.todayCount} done`} />
      <div style={{ flex: "none", height: 5, borderRadius: 3, background: p.soft }}><div style={{ width: `${pct}%`, height: 5, borderRadius: 3, background: p.acc }} /></div>
      <Fill>{(_w, fh) => <TaskRows c={c} p={p} tasks={c.todays} h={fh} />}</Fill>
      {h >= 180 && <div style={{ flex: "none", display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))" }}>{sc.map(([id, n, l, s]) => <Round key={id} c={c} p={p} id={id} n={n} l={l} strong={s} labels={h >= 240} />)}</div>}
    </div>
  );
}

function Command({ c, p, h }: F) {
  const cc: [LaunchButton, string, string, string][] = [
    ["mail", "mail", "Mail", c.launch.hasMail ? `${c.launch.mailUnread} new` : "Set up Mail"], ["messages", "chat", "Messages", `${c.launch.chatUnread} unread`],
    ["tasks", "tasks", "Tasks", `${c.left} today`], ["calendar", "cal", "Calendar", c.next ? `Next ${c.next.time}` : "Nothing else today"],
    ["notes", "notes", "Notes", "Quick note"], ["notetaker", "mic", "Notetaker", "Record"], ["classroom", "cap", "Classroom", "Assignments"], ["plugins", "plug", "Plugins", "All apps"],
  ];
  return (
    <div style={col(10)}>
      {h >= 150 && <AddBar c={c} p={p} label="Ask Arise anything" ai />}
      <Fill>{(fw, fh) => {
        const cols = fw >= 620 ? 4 : fw >= 440 ? 3 : 2, gap = 8;
        const rows = Math.max(1, Math.floor((fh + gap) / (50 + gap)));
        const used = Math.min(rows, Math.ceil(cc.length / cols));
        const rowH = Math.max(50, Math.min(76, Math.floor((fh + gap) / used) - gap));
        return (
          <div style={{ display: "grid", gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridAutoRows: rowH, gap }}>
            {cc.slice(0, cols * rows).map(([id, n, l, s]) => (
              <B key={id} onClick={() => c.go(id)} style={{ display: "flex", alignItems: "center", gap: 9, padding: "0 10px", borderRadius: 13, background: p.soft, minWidth: 0 }}>
                <span style={{ color: p.acc, display: "flex" }}><Ic n={n} s={19} /></span>
                <span style={{ minWidth: 0, display: "flex", flexDirection: "column" }}><span style={{ ...one, fontSize: 13.5, fontWeight: 700, color: p.fg }}>{l}</span><span style={{ ...one, fontSize: 11.5, color: p.sub }}>{s}</span></span>
              </B>
            ))}
          </div>
        );
      }}</Fill>
      {h >= 300 && <B onClick={() => c.go("add")} style={{ flex: "none", display: "flex", alignItems: "center", justifyContent: "center", gap: 8, height: 42, borderRadius: 13, background: p.acc, color: p.onAcc, fontSize: 14, fontWeight: 700 }}><Ic n="plus" s={17} w={2.6} />New task</B>}
    </div>
  );
}

function List({ c, p, h }: F) {
  const li: [LaunchButton, string, string, string][] = [
    ["mail", "mail", "Inbox", c.launch.mailUnread ? String(c.launch.mailUnread) : ""], ["tasks", "tasks", "Today's tasks", c.left ? String(c.left) : ""],
    ["messages", "chat", "Messages", c.launch.chatUnread ? String(c.launch.chatUnread) : ""], ["calendar", "cal", "Calendar", c.next?.time ?? ""],
    ["notes", "notes", "Notes", ""], ["notetaker", "mic", "Notetaker", ""], ["classroom", "cap", "Classroom", ""], ["boards", "kanban", "Boards", ""], ["plugins", "plug", "All plugins", ""],
  ];
  const btn = (id: LaunchButton, n: string, l: string, strong: boolean) => (
    <B key={id} onClick={() => c.go(id)} style={{ height: 38, borderRadius: 11, background: strong ? p.acc : p.soft, color: strong ? p.onAcc : p.fg, display: "flex", alignItems: "center", justifyContent: "center", gap: 6, fontSize: 13, fontWeight: 700 }}><Ic n={n} s={16} c={strong ? p.onAcc : p.acc} w={2.4} />{l}</B>
  );
  return (
    <div style={col(8)}>
      <Head p={p} title={c.hubName} right="Search" onRight={() => c.go("search")} />
      <Fill>{(_w, fh) => (
        <div>
          {li.slice(0, Math.max(1, Math.floor(fh / 38))).map(([id, n, l, k]) => (
            <B key={id} onClick={() => c.go(id)} style={{ display: "flex", alignItems: "center", gap: 11, height: 38, width: "100%", borderBottom: `1px solid ${p.line}` }}>
              <span style={{ width: 26, height: 26, flex: "none", borderRadius: 8, background: p.soft, color: p.acc, display: "flex", alignItems: "center", justifyContent: "center" }}><Ic n={n} s={15} /></span>
              <span style={{ ...one, flex: 1, fontSize: 14, fontWeight: 600, color: p.fg }}>{l}</span>
              <span style={{ fontSize: 12.5, fontWeight: 600, color: p.sub }}>{k}</span>
              <span style={{ color: p.sub, display: "flex", opacity: 0.6 }}><Ic n="chev" s={15} /></span>
            </B>
          ))}
        </div>
      )}</Fill>
      {h >= 200 && <div style={{ flex: "none", display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8 }}>{btn("add", "plus", "Task", true)}{btn("ai", "ai", "AI", false)}{btn("notetaker", "mic", "Record", false)}</div>}
    </div>
  );
}

/** Places tiles left to right, top to bottom, each where it first fits whole; a tile with no room is left out. */
export function packTiles(items: { key: string; cs: number; rs: number }[], cols: number, rows: number): Map<string, { col: number; row: number }> {
  const used = Array.from({ length: rows }, () => Array<boolean>(cols).fill(false));
  const out = new Map<string, { col: number; row: number }>();
  for (const it of items) {
    const cs = Math.min(it.cs, cols), rs = Math.min(it.rs, rows);
    let done = false;
    for (let r = 0; r + rs <= rows && !done; r++) for (let c = 0; c + cs <= cols && !done; c++) {
      let free = true;
      for (let y = r; y < r + rs && free; y++) for (let x = c; x < c + cs && free; x++) if (used[y][x]) free = false;
      if (!free) continue;
      for (let y = r; y < r + rs; y++) for (let x = c; x < c + cs; x++) used[y][x] = true;
      out.set(it.key, { col: c + 1, row: r + 1 });
      done = true;
    }
  }
  return out;
}

function Bento({ c, p }: F) {
  return (
    <div style={col(0)}><Fill>{(fw, fh) => {
      const cols = fw >= 460 ? 4 : 3, gap = 8;
      const rows = Math.max(1, Math.min(6, Math.floor((fh + gap) / (72 + gap))));
      const tall = rows >= 2;
      type T = { key: string; id: LaunchButton; cs: number; rs: number; body: ReactNode; style?: CSSProperties; extra?: { view?: string } };
      const small = (id: LaunchButton, n: string, l: string): T => ({ key: id, id, cs: 1, rs: 1, body: <><span style={{ color: p.acc, display: "flex" }}><Ic n={n} s={20} /></span><span style={{ ...one, fontSize: 12, fontWeight: 700 }}>{l}</span></> });
      const tiles: T[] = [
        { key: "tasks", id: "tasks", cs: 2, rs: tall ? 2 : 1, extra: { view: "today" }, style: { background: p.acc, color: p.onAcc, padding: 12, alignItems: "stretch", justifyContent: "space-between" }, body: <>
          <span style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12.5, fontWeight: 700 }}><Ic n="tasks" s={15} />Tasks</span>
          <span style={{ display: "flex", flexDirection: "column" }}><span style={{ fontSize: tall ? 40 : 26, fontWeight: 800, lineHeight: 1 }}>{c.left}</span><span style={{ fontSize: 12, opacity: 0.8 }}>due today</span></span>
        </> },
        small("mail", "mail", c.launch.mailUnread ? `Mail · ${c.launch.mailUnread}` : "Mail"),
        small("messages", "chat", c.launch.chatUnread ? `Chat · ${c.launch.chatUnread}` : "Chat"),
        ...(cols === 4 ? [small("ai", "ai", "AI"), small("add", "plus", "Add")] : []),
        { key: "next", id: "calendar", cs: cols, rs: 1, style: { padding: "0 14px", alignItems: "stretch" }, body: <span style={{ display: "flex", alignItems: "center", gap: 10, width: "100%", minWidth: 0 }}>
          <span style={{ color: p.acc, display: "flex" }}><Ic n="cal" s={20} /></span>
          <span style={{ minWidth: 0, display: "flex", flexDirection: "column" }}><span style={{ ...one, fontSize: 11.5, fontWeight: 600, color: p.sub }}>{c.next ? `Next · ${c.next.time}` : "Today"}</span><span style={{ ...one, fontSize: 14, fontWeight: 700 }}>{c.next?.title ?? "Nothing else on"}</span></span>
        </span> },
        { key: "record", id: "notetaker", cs: 1, rs: rows >= 5 ? 2 : 1, style: { padding: 12, alignItems: "stretch", justifyContent: "space-between" }, body: <><span style={{ color: p.acc, display: "flex" }}><Ic n="mic" s={22} /></span><span style={{ fontSize: 13, fontWeight: 700, lineHeight: 1.2 }}>Record a meeting</span></> },
        small("notes", "notes", "Notes"), small("classroom", "cap", "Classroom"), small("boards", "kanban", "Boards"), small("templates", "layers", "Templates"),
        ...(cols === 3 ? [small("add", "plus", "Add"), small("ai", "ai", "AI")] : []), small("plugins", "plug", "Plugins"),
      ];
      const at = packTiles(tiles, cols, rows);
      return (
        <div style={{ height: fh, display: "grid", gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`, gap }}>
          {tiles.filter((t) => at.has(t.key)).map((t) => {
            const pos = at.get(t.key)!;
            return (
              <B key={t.key} onClick={() => c.go(t.id, t.extra)} style={{ gridColumn: `${pos.col} / span ${Math.min(t.cs, cols)}`, gridRow: `${pos.row} / span ${Math.min(t.rs, rows)}`, borderRadius: 15, background: p.soft, color: p.fg, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 4, minWidth: 0, minHeight: 0, overflow: "hidden", ...t.style }}>{t.body}</B>
            );
          })}
        </div>
      );
    }}</Fill></div>
  );
}

function Agenda({ c, p, h, w }: F) {
  if (w >= 2.4 * h) return (
    <div style={{ height: "100%", display: "flex", gap: 16 }}>
      <div style={{ flex: "1 1 0", minWidth: 0 }}><Agenda c={c} p={p} h={h} w={0} /></div>
      <div style={{ width: 1, background: p.line, flex: "none" }} />
      <Fill style={{ flex: "1 1 0" }}>{(fw, fh) => <Icons c={c} p={p} items={APPS.slice(0, 8)} w={fw} h={fh} />}</Fill>
    </div>
  );
  return (
    <div style={col(10)}>
      <div style={{ flex: "none", display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8 }}>
        <span style={{ ...one, fontSize: 20, fontWeight: 800, color: p.fg, letterSpacing: "-.01em" }}>{c.monthDay}</span>
        <span style={{ fontSize: 11.5, fontWeight: 700, letterSpacing: ".08em", textTransform: "uppercase", color: p.acc }}>{c.weekday}</span>
      </div>
      <Fill>{(_w, fh) => (
        <B onClick={() => c.go("calendar")} style={{ display: "flex", flexDirection: "column", width: "100%" }}>
          {c.events.length ? c.events.slice(0, Math.max(1, Math.floor(fh / 36))).map((e, i) => {
            const [t, ap] = e.time.split(" ");
            return (
              <span key={i} style={{ display: "flex", alignItems: "center", gap: 10, height: 36 }}>
                <span style={{ width: 62, flex: "none", display: "flex", alignItems: "baseline", gap: 2 }}><span style={{ fontSize: 13.5, fontWeight: 700, color: p.fg }}>{t}</span>{ap && <span style={{ fontSize: 9.5, fontWeight: 700, color: p.sub }}>{ap}</span>}</span>
                <span style={{ width: 3, height: 22, flex: "none", borderRadius: 2, background: e.color || p.acc }} />
                <span style={{ ...one, fontSize: 14, fontWeight: 600, color: p.fg }}>{e.title}</span>
              </span>
            );
          }) : <span style={{ padding: "8px 0", fontSize: 14, color: p.sub }}>Nothing else on today</span>}
        </B>
      )}</Fill>
      {h >= 300 && <><div style={{ flex: "none", height: 1, background: p.line }} /><Fill style={{ flex: "none", height: h >= 480 ? 146 : 68 }}>{(fw, fh) => <Icons c={c} p={p} items={APPS.slice(0, 16)} w={fw} h={fh} />}</Fill></>}
      {h >= 380 && <AddBar c={c} p={p} />}
    </div>
  );
}

function Greeting({ c, p, h, w }: F) {
  const stat = (n: number, l: string, b: LaunchButton) => (
    <B onClick={() => c.go(b)} style={{ flex: 1, minWidth: 0, borderRadius: 13, background: p.soft, padding: "8px 12px", color: p.fg }}><span style={{ display: "block", fontSize: 22, fontWeight: 800 }}>{n}</span><span style={{ ...one, display: "block", fontSize: 12, color: p.sub }}>{l}</span></B>
  );
  const dock: [LaunchButton, string, string][] = [["tasks", "tasks", "Tasks"], ["mail", "mail", "Mail"], ["messages", "chat", "Messages"], ["calendar", "cal", "Calendar"], ["add", "plus", "New task"]];
  const hello = (
    <div style={{ flex: "none", minWidth: 0 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6, color: p.acc }}><Ic n="sun" s={16} /><span style={{ ...one, fontSize: 12, fontWeight: 600, color: p.sub }}>{c.weekday}, {c.monthDay}</span></div>
      <div style={{ ...one, fontSize: 22, fontWeight: 800, letterSpacing: "-.01em", color: p.fg }}>{c.greeting}</div>
    </div>
  );
  // Wide and short: the hello, its two counts and (with room) the dock, side by side.
  if (w >= 2.4 * h) return (
    <div style={{ height: "100%", display: "flex", alignItems: "center", gap: 14 }}>
      <div style={{ flex: "1 1 0", minWidth: 0 }}>{hello}</div>
      <div style={{ flex: "1.2 1 0", minWidth: 0, display: "flex", gap: 8 }}>{stat(c.left, "tasks today", "tasks")}{stat(c.launch.mailUnread, "new emails", "mail")}</div>
      {w >= 640 && <div style={{ flex: "none", display: "flex", gap: 8 }}>{dock.slice(0, 3).map(([id, n, l]) => <Round key={id} c={c} p={p} id={id} n={n} l={l} labels={false} />)}</div>}
    </div>
  );
  return (
    <div style={col(10)}>
      <div style={{ flex: "none" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 6, color: p.acc }}><Ic n="sun" s={16} /><span style={{ ...one, fontSize: 12, fontWeight: 600, color: p.sub }}>{c.weekday}, {c.monthDay}</span></div>
        <div style={{ ...one, fontSize: 22, fontWeight: 800, letterSpacing: "-.01em", color: p.fg }}>{c.greeting}</div>
      </div>
      {h >= 140 && <div style={{ flex: "none", display: "flex", gap: 8 }}>{stat(c.left, "tasks today", "tasks")}{stat(c.launch.mailUnread, "new emails", "mail")}</div>}
      {h >= 220 && <Fill>{(_w, fh) => (
        <div>
          <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: ".08em", textTransform: "uppercase", color: p.sub }}>Latest mail</span>
          {c.launch.mail.length ? c.launch.mail.slice(0, Math.max(0, Math.floor((fh - 18) / 46))).map((m, i) => (
            <B key={i} onClick={() => c.go("mail")} style={{ display: "flex", flexDirection: "column", justifyContent: "center", width: "100%", height: 46, borderBottom: `1px solid ${p.line}` }}>
              <span style={{ display: "flex", justifyContent: "space-between", gap: 8 }}><span style={{ ...one, fontSize: 13.5, fontWeight: 700, color: p.fg }}>{m.from}</span><span style={{ flex: "none", fontSize: 11.5, color: p.sub }}>{m.time}</span></span>
              <span style={{ ...one, fontSize: 12.5, color: p.sub }}>{m.subject}</span>
            </B>
          )) : <B onClick={() => c.go("mail")} style={{ display: "block", padding: "8px 0", fontSize: 13.5, color: p.sub }}>{c.launch.hasMail ? "No new mail" : "Set up Arise Email to see your email here"}</B>}
        </div>
      )}</Fill>}
      {h >= 320 && <div style={{ flex: "none", display: "flex", justifyContent: "space-between" }}>{dock.map(([id, n, l]) => <Round key={id} c={c} p={p} id={id} n={n} l={l} strong={id === "add"} labels={false} />)}</div>}
    </div>
  );
}

function Words({ c, p, h }: F) {
  const ty: [LaunchButton, string, string][] = [
    ["tasks", "Tasks", c.left ? String(c.left) : ""], ["mail", "Mail", c.launch.mailUnread ? String(c.launch.mailUnread) : ""], ["messages", "Messages", c.launch.chatUnread ? String(c.launch.chatUnread) : ""],
    ["calendar", "Calendar", c.next ? c.next.time.split(" ")[0] : ""], ["notes", "Notes", ""], ["notetaker", "Notetaker", ""], ["classroom", "Classroom", ""], ["boards", "Boards", ""], ["templates", "Templates", ""], ["plugins", "Plugins", ""],
  ];
  return (
    <div style={col(8)}>
      <span style={{ flex: "none", fontSize: 11, fontWeight: 700, letterSpacing: ".14em", textTransform: "uppercase", color: p.sub }}>{c.hubName} · {c.weekday}</span>
      <Fill>{(fw, fh) => {
        const twoCols = fw >= 440;
        const rowH = Math.max(32, Math.min(44, Math.floor(fh / (twoCols ? 5 : 8))));
        const per = Math.max(1, Math.floor(fh / rowH));
        return (
          <div style={{ display: "grid", gridTemplateColumns: twoCols ? "1fr 1fr" : "1fr", columnGap: 24, gridAutoFlow: "column", gridTemplateRows: `repeat(${per}, ${rowH}px)` }}>
            {ty.slice(0, per * (twoCols ? 2 : 1)).map(([id, l, k]) => (
              <B key={id} onClick={() => c.go(id)} style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8, borderBottom: `1px solid ${p.line}`, paddingTop: 4 }}>
                <span style={{ ...one, fontSize: Math.round(rowH * 0.58), fontWeight: 700, letterSpacing: "-.02em", color: p.fg }}>{l}</span><span style={{ fontSize: 13.5, fontWeight: 600, color: p.sub }}>{k}</span>
              </B>
            ))}
          </div>
        );
      }}</Fill>
      {h >= 260 && <B onClick={() => c.go("add")} style={{ flex: "none", display: "flex", alignItems: "center", justifyContent: "space-between", height: 42, padding: "0 14px", borderRadius: 12, background: p.fg, color: p.bg, fontSize: 14, fontWeight: 700 }}>New task<Ic n="plus" s={18} w={2.4} /></B>}
    </div>
  );
}

function Hubs({ c, p, h }: F) {
  const hubs: [LaunchHub, string][] = [["life", "Life"], ["family", "Family"], ["work", "Work"]];
  const order: [LaunchButton, string, string][] = [...APPS.slice(0, 12), APPS[13], APPS[12], APPS[14], APPS[15]];
  return (
    <div style={col(10)}>
      <div style={{ flex: "none", display: "flex", gap: 3, padding: 3, borderRadius: 12, background: p.soft }}>
        {hubs.map(([hb, l]) => (
          <B key={hb} onClick={() => { if (hb !== c.hub) window.location.hash = `#/${hb}hub`; }} style={{ flex: 1, height: 30, borderRadius: 9, background: hb === c.hub ? p.acc : "transparent", color: hb === c.hub ? p.onAcc : p.fg, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, fontWeight: 700 }}>{l}</B>
        ))}
      </div>
      {h >= 180 && <Head p={p} title={c.hubName} right={`${plural(c.left, "task")} · ${plural(c.launch.mailUnread, "email")}`} />}
      <Fill>{(fw, fh) => <Icons c={c} p={p} items={order} w={fw} h={fh} />}</Fill>
    </div>
  );
}

function Focus({ c, p, h, w }: F) {
  const up = c.open[0];
  const pct = c.todayCount ? Math.round((c.todayDone / c.todayCount) * 100) : 0;
  const ring = (
    <div style={{ width: 54, height: 54, flex: "none", borderRadius: "50%", background: `conic-gradient(${p.acc} 0 ${pct}%, ${p.soft} ${pct}% 100%)`, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ width: 42, height: 42, borderRadius: "50%", background: p.bg, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, fontWeight: 800, color: p.fg }}>{c.todayDone}/{c.todayCount}</div>
    </div>
  );
  const card = up ? (
    <div style={{ flex: "none", borderRadius: 15, background: p.acc, color: p.onAcc, padding: 12, display: "flex", flexDirection: "column", gap: 8, minWidth: 0 }}>
      <span style={{ ...one, fontSize: 11, fontWeight: 700, letterSpacing: ".1em", textTransform: "uppercase", opacity: 0.8 }}>Up next · {up.label}</span>
      <B onClick={() => c.go("tasks", { task: up.id })} style={{ ...one, fontSize: 18, fontWeight: 800, color: p.onAcc }}>{up.title}</B>
      <div style={{ display: "flex", gap: 8 }}>
        <B onClick={() => c.check(up.id)} style={{ flex: 1, height: 34, borderRadius: 10, background: p.onAcc, color: p.acc, display: "flex", alignItems: "center", justifyContent: "center", gap: 6, fontSize: 13.5, fontWeight: 700 }}><Ic n="check" s={16} w={2.6} />Done</B>
        <B onClick={() => c.go("tasks", { task: up.id })} style={{ flex: 1, height: 34, borderRadius: 10, border: `1.5px solid ${p.onAcc}`, color: p.onAcc, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13.5, fontWeight: 700, opacity: 0.9 }}>Later</B>
      </div>
    </div>
  ) : null;
  const top = (
    <div style={{ flex: "none", display: "flex", alignItems: "center", gap: 12 }}>
      {ring}
      <div style={{ minWidth: 0, display: "flex", flexDirection: "column" }}><span style={{ ...one, fontSize: 18, fontWeight: 800, color: p.fg }}>{c.left ? "Keep going" : "All done"}</span><span style={{ ...one, fontSize: 12.5, color: p.sub }}>{c.left ? `${plural(c.left, "task")} left today` : "Nothing left today"}</span></div>
    </div>
  );
  // Wide and short: the progress and the next task side by side.
  if (w >= 2.2 * h) return <div style={{ height: "100%", display: "flex", alignItems: "center", gap: 14 }}>{top}<div style={{ flex: 1, minWidth: 0 }}>{card ?? <AddBar c={c} p={p} />}</div></div>;
  return (
    <div style={col(10)}>
      {top}
      {h >= 220 && card}
      <Fill>{(_w, fh) => <TaskRows c={c} p={p} tasks={h >= 220 ? c.open.slice(1) : c.open} h={fh} />}</Fill>
      {h >= 380 && <AddBar c={c} p={p} />}
    </div>
  );
}

/** The ten, by widget type (shared/widgets.ts). */
const FACES: Record<string, (p: F) => ReactNode> = {
  "launch-grid": Launcher, "launch-today": Today, "launch-command": Command, "launch-lilac": List, "launch-bento": Bento,
  "launch-agenda": Agenda, "launch-greeting": Greeting, "launch-type": Words, "launch-hubs": Hubs, "launch-focus": Focus,
};
export const LAUNCH_TYPES = Object.keys(FACES);
export const isLaunchType = (type: string) => type in FACES;

/** One quick launch widget, in the widget's theme, laid out for the room its place on the board gives it. */
export function LaunchWidget({ type, theme, inert = false }: { type: string; theme: WidgetTheme; inert?: boolean }) {
  const [hub, setHub] = useState<LaunchHub>(hubOnScreen);
  useEffect(() => { const on = () => setHub(hubOnScreen()); window.addEventListener("hashchange", on); return () => window.removeEventListener("hashchange", on); }, []);
  const c = useData(hub);
  const [ref, box] = useBox();
  const Face = FACES[type] ?? Launcher;
  return (
    <div ref={ref} data-launch-widget={type} style={{ height: "100%", width: "100%", minHeight: 0, pointerEvents: inert ? "none" : undefined }}>
      {box.w > 0 && box.h > 0 && <Face c={c} p={palette(theme)} w={box.w} h={box.h} />}
    </div>
  );
}
