// The ten full-screen quick launch widgets on the app's own Home (the Widgets board; the owner, Dec 20, 2026: "make the
// new widgets available for a widget option on the app"). They are the iPhone Home Screen designs
// (native/widget-extension/DuoLaunch.swift, the owner's prototypes) drawn the same way: each is laid out at the
// prototype's 364 × 590 and scaled to fit its place. Every button opens the same place the iPhone widget's does, through
// the hub's own ?go= handling (lib/duoFocus.ts widgetGoHash), and Arise Intelligence opens with lib/duoLinks.ts openAi.
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { widgetGoHash, type WidgetGo } from "@/lib/duoFocus";
import { openAi } from "@/lib/duoLinks";
import { hubOnScreen, useLaunch } from "@/lib/launchBoard";
import type { LaunchHub } from "@shared/launchWidget";

export const LAUNCH_W = 364, LAUNCH_H = 590;
const INK = "#16141F", SUB = "#6B6780", LINE = "#EEEDF2", VIOLET = "#6D5DF6";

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
function Ic({ n, s = 22, c = "currentColor", w = 2 }: { n: string; s?: number; c?: string; w?: number }) {
  return <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={P[n]} /></svg>;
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

/** The launcher's sixteen, in the prototype's order (name, icon, colour). */
const APPS: [LaunchButton, string, string, string][] = [
  ["tasks", "tasks", "Tasks", "#6D5DF6"], ["mail", "mail", "Mail", "#2563EB"], ["messages", "chat", "Messages", "#0EA5E9"], ["calendar", "cal", "Calendar", "#E5484D"],
  ["notes", "notes", "Notes", "#D97706"], ["notetaker", "mic", "Notetaker", "#0F766E"], ["classroom", "cap", "Classroom", "#4F46E5"], ["boards", "kanban", "Boards", "#DB2777"],
  ["templates", "layers", "Templates", "#7C3AED"], ["store", "bag", "Store", "#EA580C"], ["plugins", "plug", "Plugins", "#475569"], ["ai", "ai", "AI", "#8B5CF6"],
  ["search", "search", "Search", "#334155"], ["home", "home", "Home", "#0F7A55"], ["you", "user", "You", "#1F2937"], ["settings", "sliders", "Settings", "#64748B"],
];

const btn: CSSProperties = { all: "unset", boxSizing: "border-box", cursor: "pointer" };
function B({ onClick, style, label, children }: { onClick: () => void; style?: CSSProperties; label?: string; children: ReactNode }) {
  return <button type="button" onClick={(e) => { e.stopPropagation(); onClick(); }} aria-label={label} style={{ ...btn, ...style }}>{children}</button>;
}

type Ctx = ReturnType<typeof useData>;
function useData(hub: LaunchHub) {
  const { data, launch } = useLaunch(hub);
  const now = new Date();
  const board = data.board;
  const todays = (board?.tasks ?? []).filter((t) => t.today);
  const open = todays.filter((t) => !t.done);
  const left = board ? Math.max(0, board.today - board.todayDone) : 0;
  const events = data.events;
  const next = events[0] ?? null;
  const weekday = now.toLocaleDateString("en-US", { weekday: "long" });
  const monthDay = now.toLocaleDateString("en-US", { month: "long", day: "numeric" });
  const short = now.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  const h = now.getHours();
  const greeting = h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
  return {
    hub, board, launch, todays, open, left, events, next, weekday, monthDay, short, greeting,
    todayCount: board?.today ?? 0, todayDone: board?.todayDone ?? 0,
    check: (id: string) => (data.check ? data.check(id) : go(hub, "tasks", { task: id })),
    go: (b: LaunchButton, extra?: { view?: string; task?: string }) => go(hub, b, extra),
  };
}

function Tile({ c, b, sz = 54, r = 15, txt = "#2A2838" }: { c: Ctx; b: [LaunchButton, string, string, string]; sz?: number; r?: number; txt?: string }) {
  const [id, icon, label, color] = b;
  return (
    <B onClick={() => c.go(id)} label={label} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6, minWidth: 0 }}>
      <span style={{ width: sz, height: sz, borderRadius: r, background: color, color: "#FFFFFF", display: "flex", alignItems: "center", justifyContent: "center" }}><Ic n={icon} s={Math.round(sz * 0.46)} /></span>
      <span style={{ fontSize: 11.5, fontWeight: 600, color: txt, whiteSpace: "nowrap" }}>{label}</span>
    </B>
  );
}
function Grid({ c, items, gap = 16, sz }: { c: Ctx; items: typeof APPS; gap?: number; sz?: number }) {
  return <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", rowGap: gap }}>{items.map((b) => <Tile key={b[0]} c={c} b={b} sz={sz} />)}</div>;
}
function AddBar({ c, bg = "#F3F2F8", fg = SUB, acc = VIOLET, label = "Add a task…", icon = "plus", ai = false }: { c: Ctx; bg?: string; fg?: string; acc?: string; label?: string; icon?: string; ai?: boolean }) {
  return (
    <B onClick={() => (ai ? c.go("ai") : c.go("add"))} label={label} style={{ display: "flex", alignItems: "center", gap: 10, height: 50, padding: "0 8px 0 14px", borderRadius: 15, background: bg, color: fg }}>
      <Ic n={icon} s={20} c={acc} w={2.4} />
      <span style={{ flex: 1, fontSize: 15, fontWeight: 500 }}>{label}</span>
      <span style={{ width: 36, height: 36, borderRadius: 11, background: acc, color: "#FFFFFF", display: "flex", alignItems: "center", justifyContent: "center" }}><Ic n="mic" s={18} /></span>
    </B>
  );
}
function TaskRow({ c, t }: { c: Ctx; t: { id: string; title: string; label: string; done: boolean } }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "9px 0", borderBottom: `1px solid ${LINE}` }}>
      {t.done
        ? <span style={{ width: 22, height: 22, flex: "none", borderRadius: "50%", background: VIOLET, display: "flex", alignItems: "center", justifyContent: "center" }}><Ic n="check" s={14} c="#FFFFFF" w={3} /></span>
        : <B onClick={() => c.check(t.id)} label={`Check off ${t.title}`} style={{ width: 22, height: 22, flex: "none", borderRadius: "50%", border: "2px solid #C9C6D6" }}><span /></B>}
      <B onClick={() => c.go("tasks", { task: t.id })} style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
        <span style={{ fontSize: 15, fontWeight: 600, color: INK, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", ...(t.done ? { textDecoration: "line-through", opacity: 0.55 } : {}) }}>{t.title}</span>
        <span style={{ fontSize: 12, color: SUB }}>{t.done ? "Done" : t.label}</span>
      </B>
    </div>
  );
}
function Empty({ c, text = "Nothing due today" }: { c: Ctx; text?: string }) {
  return <B onClick={() => c.go("add")} style={{ padding: "14px 0", fontSize: 14, fontWeight: 600, color: SUB }}>{text} · <span style={{ color: VIOLET }}>Add a task</span></B>;
}
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// ── The ten designs ──────────────────────────────────────────────────────────

function Grid1({ c }: { c: Ctx }) {
  return (
    <div style={{ height: "100%", boxSizing: "border-box", background: "#FFFFFF", padding: "20px 16px", display: "flex", flexDirection: "column", gap: 18 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}><span style={{ fontSize: 20, fontWeight: 800, letterSpacing: "-.02em", color: INK }}>Arise</span><span style={{ fontSize: 12.5, fontWeight: 600, color: SUB }}>{c.short}</span></div>
      <AddBar c={c} />
      <Grid c={c} items={APPS} gap={18} />
      <B onClick={() => c.go("calendar")} style={{ marginTop: "auto", display: "flex", alignItems: "center", gap: 10, padding: "12px 14px", borderRadius: 15, background: "#F7F6FA" }}>
        <span style={{ width: 8, height: 8, borderRadius: "50%", background: "#E5484D" }} />
        <span style={{ flex: 1, fontSize: 13.5, fontWeight: 600, color: "#2A2838", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{c.next ? `Next: ${c.next.title}, ${c.next.time}` : "Nothing else on today"}</span>
        <span style={{ fontSize: 12.5, fontWeight: 600, color: VIOLET }}>{plural(c.left, "task")}</span>
      </B>
    </div>
  );
}

function Today2({ c }: { c: Ctx }) {
  const sc: [LaunchButton, string, string, string, string][] = [["add", "plus", "Task", VIOLET, "#FFFFFF"], ["mail", "mail", "Mail", "#EEF3FF", "#2563EB"], ["messages", "chat", "Messages", "#E9F7FE", "#0284C7"], ["ai", "ai", "Ask AI", "#F3EEFF", "#7C3AED"]];
  const pct = c.todayCount ? Math.round((c.todayDone / c.todayCount) * 100) : 0;
  return (
    <div style={{ height: "100%", boxSizing: "border-box", background: "#FFFFFF", padding: "20px 18px 18px", display: "flex", flexDirection: "column" }}>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between" }}><span style={{ fontSize: 26, fontWeight: 800, color: INK, letterSpacing: "-.02em" }}>Today</span><span style={{ fontSize: 13, fontWeight: 600, color: VIOLET }}>{c.todayDone} of {c.todayCount} done</span></div>
      <div style={{ margin: "8px 0 0", height: 6, borderRadius: 3, background: LINE }}><div style={{ width: `${pct}%`, height: 6, borderRadius: 3, background: VIOLET }} /></div>
      <div style={{ marginTop: 8, flex: 1, minHeight: 0, overflow: "hidden" }}>{c.todays.length ? c.todays.slice(0, 6).map((t) => <TaskRow key={t.id} c={c} t={t} />) : <Empty c={c} />}</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))" }}>
        {sc.map(([id, n, l, bg, fg]) => <B key={id} onClick={() => c.go(id)} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}><span style={{ width: 58, height: 58, borderRadius: "50%", background: bg, color: fg, display: "flex", alignItems: "center", justifyContent: "center" }}><Ic n={n} s={24} /></span><span style={{ fontSize: 12, fontWeight: 600, color: "#2A2838" }}>{l}</span></B>)}
      </div>
    </div>
  );
}

function Command3({ c }: { c: Ctx }) {
  const cc: [LaunchButton, string, string, string, string][] = [
    ["mail", "mail", "Mail", c.launch.hasMail ? `${c.launch.mailUnread} new` : "Set up Mail", "#60A5FA"], ["messages", "chat", "Messages", `${c.launch.chatUnread} unread`, "#38BDF8"],
    ["tasks", "tasks", "Tasks", `${c.left} today`, "#A78BFA"], ["calendar", "cal", "Calendar", c.next ? `Next ${c.next.time}` : "Nothing else today", "#F87171"],
    ["notes", "notes", "Notes", "Quick note", "#FBBF24"], ["notetaker", "mic", "Notetaker", "Record", "#2DD4BF"],
    ["classroom", "cap", "Classroom", "Assignments", "#818CF8"], ["plugins", "plug", "Plugins", "All apps", "#94A3B8"],
  ];
  return (
    <div style={{ height: "100%", boxSizing: "border-box", background: "#16151B", padding: 16, display: "flex", flexDirection: "column", gap: 10 }}>
      <AddBar c={c} bg="#24232B" fg="#C9C6D6" label="Ask Arise anything" icon="ai" ai />
      <div style={{ flex: 1, minHeight: 0, display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gridTemplateRows: "repeat(4, minmax(0, 1fr))", gap: 8 }}>
        {cc.map(([id, n, l, s, col]) => (
          <B key={id} onClick={() => c.go(id)} style={{ display: "flex", alignItems: "center", gap: 10, padding: "0 10px", borderRadius: 15, background: "#24232B", minWidth: 0 }}>
            <span style={{ width: 38, height: 38, flex: "none", borderRadius: 11, background: "#2F2E38", color: col, display: "flex", alignItems: "center", justifyContent: "center" }}><Ic n={n} s={20} /></span>
            <span style={{ minWidth: 0, display: "flex", flexDirection: "column" }}><span style={{ fontSize: 14, fontWeight: 700, color: "#F4F3F7" }}>{l}</span><span style={{ fontSize: 11.5, color: "#A9A6B5", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{s}</span></span>
          </B>
        ))}
      </div>
      <B onClick={() => c.go("add")} style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, height: 48, borderRadius: 15, background: "#FFFFFF", color: "#16151B", fontSize: 15, fontWeight: 700 }}><Ic n="plus" s={18} c="#16151B" w={2.6} />New task</B>
    </div>
  );
}

function Lilac4({ c }: { c: Ctx }) {
  const li: [LaunchButton, string, string, string, string][] = [
    ["mail", "mail", "Inbox", c.launch.mailUnread ? String(c.launch.mailUnread) : "", "#2563EB"], ["tasks", "tasks", "Today's tasks", c.left ? String(c.left) : "", VIOLET],
    ["messages", "chat", "Messages", c.launch.chatUnread ? String(c.launch.chatUnread) : "", "#0284C7"], ["calendar", "cal", "Calendar", c.next?.time ?? "", "#E5484D"],
    ["notes", "notes", "Notes", "", "#B45309"], ["notetaker", "mic", "Notetaker", "", "#0F766E"], ["classroom", "cap", "Classroom", "", "#4F46E5"],
    ["boards", "kanban", "Boards", "", "#DB2777"], ["plugins", "plug", "All plugins", "", "#475569"],
  ];
  const b3 = (id: LaunchButton, n: string, l: string, bg: string, fg: string, icc: string) => (
    <B key={id} onClick={() => c.go(id)} style={{ height: 46, borderRadius: 13, background: bg, color: fg, display: "flex", alignItems: "center", justifyContent: "center", gap: 6, fontSize: 13.5, fontWeight: 700 }}><Ic n={n} s={17} c={icc} w={2.4} />{l}</B>
  );
  return (
    <div style={{ height: "100%", boxSizing: "border-box", background: "#EFEBFF", padding: 14, display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "2px 4px" }}><span style={{ fontSize: 18, fontWeight: 800, color: "#2B2160" }}>Arise</span><B onClick={() => c.go("search")} style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 13, fontWeight: 700, color: "#5B4BE0" }}><Ic n="search" s={15} c="#5B4BE0" w={2.4} />Search</B></div>
      <div style={{ flex: 1, minHeight: 0, borderRadius: 16, background: "#FFFFFF", overflow: "hidden" }}>
        {li.map(([id, n, l, k, col]) => (
          <B key={id} onClick={() => c.go(id)} style={{ display: "flex", alignItems: "center", gap: 12, height: 45, width: "100%", padding: "0 12px", borderBottom: "1px solid #F0EEF7" }}>
            <span style={{ width: 30, height: 30, flex: "none", borderRadius: 9, background: col, color: "#FFFFFF", display: "flex", alignItems: "center", justifyContent: "center" }}><Ic n={n} s={17} /></span>
            <span style={{ flex: 1, fontSize: 15, fontWeight: 600, color: INK }}>{l}</span><span style={{ fontSize: 13, fontWeight: 600, color: SUB }}>{k}</span><span style={{ color: "#A9A5BA", display: "flex" }}><Ic n="chev" s={16} /></span>
          </B>
        ))}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8 }}>{b3("add", "plus", "Task", "#5B4BE0", "#FFFFFF", "#FFFFFF")}{b3("ai", "ai", "AI", "#FFFFFF", "#2B2160", "#7C3AED")}{b3("notetaker", "mic", "Record", "#FFFFFF", "#2B2160", "#0F766E")}</div>
    </div>
  );
}

function Bento5({ c }: { c: Ctx }) {
  const sm = (id: LaunchButton, n: string, l: string, col: string, bg = "#FFFFFF", fg = INK) => (
    <B key={`${id}-${l}`} onClick={() => c.go(id)} style={{ borderRadius: 18, background: bg, color: col, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 4 }}><Ic n={n} s={22} /><span style={{ fontSize: 12, fontWeight: 700, color: fg }}>{l}</span></B>
  );
  return (
    <div style={{ height: "100%", boxSizing: "border-box", background: "#F2F2F5", padding: 12, display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gridTemplateRows: "repeat(6, minmax(0, 1fr))", gap: 8 }}>
      <B onClick={() => c.go("tasks", { view: "today" })} style={{ gridColumn: "1 / 3", gridRow: "1 / 3", borderRadius: 18, background: VIOLET, color: "#FFFFFF", padding: 14, display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
        <span style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, fontWeight: 700 }}><Ic n="tasks" s={17} />Tasks</span>
        <span style={{ display: "flex", flexDirection: "column" }}><span style={{ fontSize: 46, fontWeight: 800, lineHeight: 1 }}>{c.left}</span><span style={{ fontSize: 13, color: "#E4E0FF" }}>due today</span></span>
      </B>
      {sm("mail", "mail", c.launch.mailUnread ? `Mail · ${c.launch.mailUnread}` : "Mail", "#2563EB")}{sm("messages", "chat", c.launch.chatUnread ? `Chat · ${c.launch.chatUnread}` : "Chat", "#0284C7")}
      <B onClick={() => c.go("calendar")} style={{ gridColumn: "1 / 4", borderRadius: 18, background: "#FFFFFF", padding: "0 14px", display: "flex", alignItems: "center", gap: 12 }}>
        <span style={{ width: 42, height: 42, flex: "none", borderRadius: 12, background: "#FDECEC", color: "#E5484D", display: "flex", alignItems: "center", justifyContent: "center" }}><Ic n="cal" s={21} /></span>
        <span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}><span style={{ fontSize: 12, fontWeight: 600, color: SUB }}>{c.next ? `Next · ${c.next.time}` : "Today"}</span><span style={{ fontSize: 15, fontWeight: 700, color: INK, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{c.next?.title ?? "Nothing else on"}</span></span>
      </B>
      <B onClick={() => c.go("notetaker")} style={{ gridColumn: "1 / 2", gridRow: "4 / 6", borderRadius: 18, background: "#0F766E", color: "#FFFFFF", padding: 14, display: "flex", flexDirection: "column", justifyContent: "space-between" }}><Ic n="mic" s={24} /><span style={{ fontSize: 14, fontWeight: 700, lineHeight: 1.2 }}>Record a meeting</span></B>
      {sm("notes", "notes", "Notes", "#D97706")}{sm("classroom", "cap", "Classroom", "#4F46E5")}{sm("boards", "kanban", "Boards", "#DB2777")}{sm("templates", "layers", "Templates", "#7C3AED")}
      {sm("add", "plus", "Add", "#FFFFFF", INK, "#FFFFFF")}{sm("ai", "ai", "AI", "#7C3AED")}{sm("plugins", "plug", "Plugins", "#475569")}
    </div>
  );
}

function Agenda6({ c }: { c: Ctx }) {
  return (
    <div style={{ height: "100%", boxSizing: "border-box", background: "#FFFFFF", padding: "18px 16px", display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ display: "flex", flexDirection: "column" }}><span style={{ fontSize: 12.5, fontWeight: 700, letterSpacing: ".08em", textTransform: "uppercase", color: "#E5484D" }}>{c.weekday}</span><span style={{ fontSize: 30, fontWeight: 800, color: INK, letterSpacing: "-.02em", lineHeight: 1.1 }}>{c.monthDay}</span></div>
      <B onClick={() => c.go("calendar")} style={{ flex: 1, minHeight: 0, overflow: "hidden", borderRadius: 16, background: "#F7F6FA", padding: "6px 14px", display: "flex", flexDirection: "column" }}>
        {c.events.length ? c.events.slice(0, 5).map((e, i) => {
          const [t, ampm] = e.time.split(" ");
          return (
            <span key={i} style={{ display: "flex", alignItems: "center", gap: 12, padding: "8px 0", flex: 1, maxHeight: 58 }}>
              <span style={{ width: 64, display: "flex", alignItems: "baseline", gap: 2 }}><span style={{ fontSize: 14, fontWeight: 700, color: INK }}>{t}</span>{ampm && <span style={{ fontSize: 9.5, fontWeight: 700, color: SUB }}>{ampm}</span>}</span>
              <span style={{ width: 4, height: 30, borderRadius: 2, background: e.color }} />
              <span style={{ fontSize: 15, fontWeight: 600, color: "#2A2838", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{e.title}</span>
            </span>
          );
        }) : <span style={{ padding: "10px 0", fontSize: 15, fontWeight: 500, color: SUB }}>Nothing else on today</span>}
      </B>
      <div style={{ height: 1, background: LINE }} />
      <Grid c={c} items={APPS.slice(0, 8)} gap={16} sz={52} />
      <AddBar c={c} />
    </div>
  );
}

function Greeting7({ c }: { c: Ctx }) {
  const dock: [LaunchButton, string, string][] = [["tasks", "tasks", "Tasks"], ["mail", "mail", "Mail"], ["messages", "chat", "Messages"], ["calendar", "cal", "Calendar"], ["add", "plus", "New task"]];
  const stat = (n: number, l: string, b: LaunchButton) => (
    <B onClick={() => c.go(b)} style={{ flex: 1, borderRadius: 16, background: "rgba(255,255,255,.12)", padding: 12, color: "#FFFFFF" }}><span style={{ display: "block", fontSize: 28, fontWeight: 800 }}>{n}</span><span style={{ fontSize: 12.5, color: "#DCE3FF" }}>{l}</span></B>
  );
  return (
    <div style={{ height: "100%", boxSizing: "border-box", background: "#1E3A8A", padding: "22px 18px 18px", display: "flex", flexDirection: "column", gap: 16, color: "#FFFFFF" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, color: "#FDE68A" }}><Ic n="sun" s={22} /><span style={{ fontSize: 13, fontWeight: 600, color: "#DCE3FF" }}>{c.weekday}, {c.monthDay}</span></div>
      <span style={{ fontSize: 30, fontWeight: 800, lineHeight: 1.1, letterSpacing: "-.02em" }}>{c.greeting}</span>
      <div style={{ display: "flex", gap: 10 }}>{stat(c.left, "tasks today", "tasks")}{stat(c.launch.mailUnread, "new emails", "mail")}</div>
      <div style={{ flex: 1, minHeight: 0, overflow: "hidden" }}>
        <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: ".08em", textTransform: "uppercase", color: "#C8D3FF" }}>Latest mail</span>
        {c.launch.mail.length ? c.launch.mail.slice(0, 4).map((m, i) => (
          <B key={i} onClick={() => c.go("mail")} style={{ display: "flex", flexDirection: "column", gap: 1, width: "100%", padding: "9px 0", borderBottom: "1px solid rgba(255,255,255,.12)" }}>
            <span style={{ display: "flex", justifyContent: "space-between", gap: 8 }}><span style={{ fontSize: 14, fontWeight: 700, color: "#FFFFFF", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{m.from}</span><span style={{ fontSize: 12, color: "#C8D3FF", flex: "none" }}>{m.time}</span></span>
            <span style={{ fontSize: 13, color: "#DCE3FF", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{m.subject}</span>
          </B>
        )) : <B onClick={() => c.go("mail")} style={{ display: "block", padding: "12px 0", fontSize: 14, color: "#DCE3FF" }}>{c.launch.hasMail ? "No new mail" : "Set up Arise Mail to see your email here"}</B>}
      </div>
      <div style={{ display: "flex", justifyContent: "space-between" }}>{dock.map(([id, n, l]) => <B key={id} onClick={() => c.go(id)} label={l} style={{ width: 54, height: 54, borderRadius: 16, background: "rgba(255,255,255,.16)", color: "#FFFFFF", display: "flex", alignItems: "center", justifyContent: "center" }}><Ic n={n} s={24} /></B>)}</div>
    </div>
  );
}

function Type8({ c }: { c: Ctx }) {
  const ty: [LaunchButton, string, string][] = [
    ["tasks", "Tasks", c.left ? String(c.left) : ""], ["mail", "Mail", c.launch.mailUnread ? String(c.launch.mailUnread) : ""], ["messages", "Messages", c.launch.chatUnread ? String(c.launch.chatUnread) : ""],
    ["calendar", "Calendar", c.next ? c.next.time.split(" ")[0] : ""], ["notes", "Notes", ""], ["notetaker", "Notetaker", ""], ["classroom", "Classroom", ""], ["boards", "Boards", ""], ["templates", "Templates", ""], ["plugins", "Plugins", ""],
  ];
  return (
    <div style={{ height: "100%", boxSizing: "border-box", background: "#FAF9F6", padding: "20px 20px 18px", display: "flex", flexDirection: "column", gap: 12 }}>
      <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: ".14em", textTransform: "uppercase", color: "#6B6760" }}>Arise · {c.weekday}</span>
      <div style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column" }}>
        {ty.map(([id, l, k]) => <B key={id} onClick={() => c.go(id)} style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", padding: "6px 0", borderBottom: "1px solid #E7E5E0" }}><span style={{ fontSize: 26, fontWeight: 700, letterSpacing: "-.02em", color: "#141413" }}>{l}</span><span style={{ fontSize: 15, fontWeight: 600, color: "#6B6760" }}>{k}</span></B>)}
      </div>
      <B onClick={() => c.go("add")} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", height: 50, padding: "0 16px", borderRadius: 14, background: "#141413", color: "#FAF9F6", fontSize: 15, fontWeight: 700 }}>New task<Ic n="plus" s={20} c="#FAF9F6" w={2.4} /></B>
    </div>
  );
}

function Hubs9({ c }: { c: Ctx }) {
  const hubs: [LaunchHub, string, string, string][] = [["life", "Life", "L", "#0F7A55"], ["family", "Family", "F", "#DB2777"], ["work", "Work", "W", "#2563EB"]];
  const name = c.hub === "work" ? "WorkHub" : c.hub === "family" ? "FamilyHub" : "LifeHub";
  const order = [...APPS.slice(0, 12), APPS[13], APPS[12], APPS[14], APPS[15]];
  return (
    <div style={{ height: "100%", boxSizing: "border-box", background: "#F4F3F8", padding: 14, display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ display: "flex", gap: 4, padding: 4, borderRadius: 15, background: "#E6E4EE" }}>
        {hubs.map(([h, l, x, d]) => (
          <B key={h} onClick={() => { if (h !== c.hub) window.location.hash = `#/${h}hub`; }} style={{ flex: 1, height: 38, borderRadius: 12, background: h === c.hub ? "#FFFFFF" : "transparent", color: h === c.hub ? INK : "#4B4763", display: "flex", alignItems: "center", justifyContent: "center", gap: 6, fontSize: 13.5, fontWeight: 700 }}>
            <span style={{ width: 18, height: 18, borderRadius: 5, background: d, color: "#FFFFFF", fontSize: 10, display: "flex", alignItems: "center", justifyContent: "center" }}>{x}</span>{l}
          </B>
        ))}
      </div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 4px" }}><span style={{ fontSize: 20, fontWeight: 800, color: INK }}>{name}</span><span style={{ fontSize: 12.5, fontWeight: 600, color: SUB }}>{plural(c.left, "task")} · {plural(c.launch.mailUnread, "email")}</span></div>
      <div style={{ flex: 1, minHeight: 0, borderRadius: 18, background: "#FFFFFF", padding: "16px 8px", display: "flex", flexDirection: "column", justifyContent: "center" }}><Grid c={c} items={order} gap={14} sz={50} /></div>
    </div>
  );
}

function Focus10({ c }: { c: Ctx }) {
  const up = c.open[0];
  const pct = c.todayCount ? Math.round((c.todayDone / c.todayCount) * 100) : 0;
  return (
    <div style={{ height: "100%", boxSizing: "border-box", background: "#FFFFFF", padding: "18px 16px", display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
        <div style={{ width: 76, height: 76, flex: "none", borderRadius: "50%", background: `conic-gradient(${VIOLET} 0 ${pct}%, #ECEAF6 ${pct}% 100%)`, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <div style={{ width: 60, height: 60, borderRadius: "50%", background: "#FFFFFF", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}><span style={{ fontSize: 18, fontWeight: 800, color: INK, lineHeight: 1 }}>{c.todayDone}/{c.todayCount}</span><span style={{ fontSize: 10, color: SUB }}>done</span></div>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}><span style={{ fontSize: 22, fontWeight: 800, color: INK, letterSpacing: "-.02em" }}>{c.left ? "Keep going" : "All done"}</span><span style={{ fontSize: 13, color: SUB }}>{c.left ? `${plural(c.left, "task")} left today` : "Nothing left today"}</span></div>
      </div>
      {up ? (
        <div style={{ borderRadius: 20, background: VIOLET, color: "#FFFFFF", padding: 18, display: "flex", flexDirection: "column", gap: 12 }}>
          <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: ".1em", textTransform: "uppercase", color: "#DDD8FF" }}>Up next · {up.label}</span>
          <B onClick={() => c.go("tasks", { task: up.id })} style={{ fontSize: 24, fontWeight: 800, lineHeight: 1.15, color: "#FFFFFF" }}>{up.title}</B>
          <div style={{ display: "flex", gap: 8 }}>
            <B onClick={() => c.check(up.id)} style={{ flex: 1, height: 44, borderRadius: 12, background: "#FFFFFF", color: "#4B3CD6", display: "flex", alignItems: "center", justifyContent: "center", gap: 6, fontSize: 14.5, fontWeight: 700 }}><Ic n="check" s={18} c="#4B3CD6" w={2.6} />Done</B>
            <B onClick={() => c.go("tasks", { task: up.id })} style={{ flex: 1, height: 44, borderRadius: 12, background: "rgba(255,255,255,.18)", color: "#FFFFFF", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14.5, fontWeight: 700 }}>Later</B>
          </div>
        </div>
      ) : <Empty c={c} />}
      <div style={{ flex: 1, minHeight: 0, overflow: "hidden", display: "flex", flexDirection: "column" }}>{c.open.slice(1, 4).map((t) => <TaskRow key={t.id} c={c} t={t} />)}</div>
      <Grid c={c} items={APPS.slice(0, 4)} gap={0} sz={50} />
      <AddBar c={c} />
    </div>
  );
}

/** The ten, by widget type (shared/widgets.ts). */
export const LAUNCH_FACES: Record<string, (p: { c: Ctx }) => ReactNode> = {
  "launch-grid": Grid1, "launch-today": Today2, "launch-command": Command3, "launch-lilac": Lilac4, "launch-bento": Bento5,
  "launch-agenda": Agenda6, "launch-greeting": Greeting7, "launch-type": Type8, "launch-hubs": Hubs9, "launch-focus": Focus10,
};
export const isLaunchType = (type: string) => type in LAUNCH_FACES;

/** One launch widget, laid out at 364 × 590 and scaled to fill the space it's given (kept in proportion, centred). */
export function LaunchWidget({ type, inert = false }: { type: string; inert?: boolean }) {
  const [hub, setHub] = useState<LaunchHub>(hubOnScreen);
  useEffect(() => { const on = () => setHub(hubOnScreen()); window.addEventListener("hashchange", on); return () => window.removeEventListener("hashchange", on); }, []);
  const c = useData(hub);
  const box = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(0);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const fit = () => { const r = el.getBoundingClientRect(); if (r.width && r.height) setScale(Math.min(r.width / LAUNCH_W, r.height / LAUNCH_H)); };
    fit();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(fit) : null;
    ro?.observe(el);
    return () => ro?.disconnect();
  }, []);
  const Face = LAUNCH_FACES[type] ?? Grid1;
  return (
    <div ref={box} data-launch-widget={type} style={{ display: "flex", width: "100%", height: "100%", alignItems: "center", justifyContent: "center", pointerEvents: inert ? "none" : undefined }}>
      <div style={{ width: LAUNCH_W * scale, height: LAUNCH_H * scale, flex: "none", visibility: scale ? "visible" : "hidden" }}>
        <div style={{ width: LAUNCH_W, height: LAUNCH_H, transform: `scale(${scale})`, transformOrigin: "0 0", borderRadius: 26, overflow: "hidden", fontFamily: "Inter, system-ui, -apple-system, sans-serif", boxShadow: "0 10px 30px rgba(15,23,42,.14)" }}>
          <Face c={c} />
        </div>
      </div>
    </div>
  );
}
