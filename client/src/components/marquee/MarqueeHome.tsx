// Marquee's Home (the owner, Dec 29, 2026: "add this as a theme looking exactly like what the prototype is"; canvas
// the poster theme canvas, screen 1). A hub pill with search and the bell, the date and a big poster hello, a green
// banner with what's left today and the next three to-dos to tick off inside it, and every plugin as a deep color tile
// with its icon in a small square, its name in poster type and a short line (canvas "Marquee, perfected", design 1).
// The same in LifeHub, FamilyHub and WorkHub, on a phone and a computer; night is black, day is paper white
// (marquee.css). Worked out in shared/marquee.ts.
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent, type ReactNode } from "react";
import { arrangeHome, dropIntoFolder, moveHomeTile, renameFolder, takeOutOfFolder, FOLDER_KEY, type HomeGrid, type HomeSpot } from "@shared/homeGrid";
import { haptic } from "@/lib/haptics";
import type { PhoneMenuItem } from "@/components/family-hub/PhoneMenu";
import type { HubSwitchCurrent } from "@/components/HubSwitch";
import { SpotHubPill } from "@/components/spotlight/SpotlightHome";
import { splitMenuEssentials } from "@shared/menuGroups";
import { plainName } from "@shared/plainNames";
import { marqueeHello, marqueeTileFor, marqueeTileLine, marqueeWhen, type marqueeToday } from "@shared/marquee";
import "@/marquee.css";

export default function MarqueeHome({ hubLabel, current, name, bell, onSearch, today, todayIso, onToggle, onTasks, apps, onOpen, below, grid, onGrid }: {
  hubLabel: string; current: HubSwitchCurrent;
  /** The person's first name for the hello, if there is one. */ name: string;
  bell?: () => ReactNode; onSearch: () => void;
  /** shared/marquee.ts marqueeToday, for today. */ today: ReturnType<typeof marqueeToday>; todayIso: string;
  onToggle: (id: string) => void; onTasks: () => void;
  /** The hub's plugins, as its menu lists them. */ apps: PhoneMenuItem[]; onOpen: (item: PhoneMenuItem) => void;
  /** Under the tiles (the "Add plugins" card, the trial note), drawn when Home is. */ below?: () => ReactNode;
  /** The tiles arranged by hand, with folders (shared/homeGrid.ts), and where to save a new arrangement. */
  grid?: HomeGrid | null; onGrid?: (g: HomeGrid) => void;
}) {
  const now = new Date();
  const list = apps.filter((a) => a.id !== "home" && a.id !== "app-store" && a.id !== "store").map((a) => ({ ...a, label: plainName(a.label) }));
  const store = apps.find((a) => a.id === "app-store" || a.id === "store");
  const { essentials, rest } = splitMenuEssentials(list, (x) => x.id);
  const natural = [...essentials, ...rest];
  const byId = new Map(natural.map((a) => [a.id, a]));
  // Arranged by hand once they've moved anything; until then, the hub's own order.
  const spots: HomeSpot[] = grid ? arrangeHome(natural.map((a) => a.id), grid) : natural.map((a) => ({ kind: "app", id: a.id }));
  const edit = useHomeEdit(spots, (id) => byId.get(id)?.label ?? "", onGrid);
  const pct = today.total ? Math.round((today.done / today.total) * 100) : 0;
  return <div className="mq-home" data-testid="marquee-home" data-cg-skip="">
    <div className="mq-top">
      <SpotHubPill label={hubLabel} current={current} />
      <div className="mq-top-btns">
        <button type="button" className="mq-round" aria-label="Search" onClick={onSearch} data-testid="marquee-search">
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
        </button>
        {bell && <span className="mq-round mq-bell">{bell()}</span>}
      </div>
    </div>
    <p className="mq-date">{now.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}</p>
    <h1 className="mq-type mq-hello" data-testid="home-greeting">{marqueeHello(now.getHours())}{name ? `, ${name}` : ""}</h1>

    {/* Today and Up next together in the green banner (the owner, Dec 31, 2026, canvas "Marquee, perfected": "I like
        number one but I want the up next to be shown in the green box like number 2"). The top opens Tasks; each row
        checks its to-do off. */}
    <section className="mq-banner" aria-label="Today" data-testid="marquee-banner">
      <button type="button" className="mq-banner-top" onClick={onTasks} aria-label={`${today.banner} today. Open Tasks`}>
        <span className="mq-banner-words"><span className="mq-type mq-banner-big">{today.left.length ? `${today.banner} today` : today.banner}</span>
          <span className="mq-banner-line">{today.line}</span></span>
        <span className="mq-banner-mark" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M4 12.5l5 5L20 6.5" /></svg></span>
      </button>
      <span className="mq-bar" aria-hidden="true"><span style={{ width: `${pct}%` }} /></span>
      <div className="mq-next" data-testid="marquee-next">
        {today.left.length ? today.left.slice(0, 3).map((t) => { const when = marqueeWhen(t, todayIso);
          return <button key={t.id} type="button" className="mq-next-row" onClick={() => onToggle(t.id)} aria-label={`Mark done: ${t.title}`}>
            <span className="mq-check" aria-hidden="true" />
            <span className="mq-row-text"><span className="mq-row-title">{t.title}</span><span className={`mq-row-when${when === "Overdue" ? " mq-late" : ""}`}>{when === "Overdue" ? "Overdue" : when}</span></span>
          </button>; })
          : <p className="mq-next-empty">Nothing left for today. Wide open.</p>}
        <button type="button" className="mq-next-all" onClick={onTasks}>{today.left.length > 3 ? `All to-dos · ${today.left.length - 3} more` : "All to-dos"}<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M9 6l6 6-6 6" /></svg></button>
      </div>
    </section>

    <div className="mq-head"><h2 className="mq-type">Your hub</h2>
      <span className="mq-head-btns">
        {onGrid && <button type="button" className={`mq-pill${edit.on ? " mq-pill-on" : ""}`} onClick={() => edit.setOn(!edit.on)} data-testid="marquee-edit">{edit.on ? "Done" : "Edit"}</button>}
        {store && !edit.on && <button type="button" className="mq-pill mq-pill-on" onClick={() => onOpen(store)} data-testid="marquee-store">Plugin Store</button>}
      </span></div>
    {edit.on && <p className="mq-edit-hint" data-testid="marquee-edit-hint">Drag to move. Drop one on another to make a folder. Tap the minus to remove.</p>}
    <div className={`mq-tiles${edit.on ? " mq-jiggle" : ""}`} data-testid="marquee-tiles" ref={edit.box}>
      {spots.map((sp, k) => {
        if (sp.kind === "folder") {
          const items = sp.folder.items.map((id) => byId.get(id)).filter((x): x is PhoneMenuItem => !!x);
          const key = FOLDER_KEY + sp.folder.id, badge = items.reduce((t, x) => t + (x.badge || 0), 0);
          return <button key={key} type="button" className={`mq-tile mq-folder${edit.drag?.key === key ? " mq-lifted" : ""}${edit.over?.key === key ? ` mq-over-${edit.over.how}` : ""}`} data-key={key} style={{ animationDelay: `${(k % 4) * -0.07}s` }}
            onPointerDown={(e) => edit.down(e, key)} onClick={() => edit.tap(() => edit.openFolder(sp.folder.id), true)} data-testid={`marquee-folder-${sp.folder.id}`}>
            <span className="mq-folder-grid" aria-hidden="true">{items.slice(0, 4).map((x) => <span key={x.id} style={{ background: marqueeTileFor(x.id).bg }}>{x.icon}</span>)}</span>
            {badge > 0 && <span className="mq-tile-badge">{badge}</span>}
            <span className="mq-tile-words"><span className="mq-type mq-tile-name">{sp.folder.name}</span><span className="mq-tile-line">{items.length} plugins</span></span>
          </button>;
        }
        const a = byId.get(sp.id)!; const c = marqueeTileFor(a.id); const line = marqueeTileLine(a, today.left.length);
        return <button key={a.id} type="button" className={`mq-tile${edit.drag?.key === a.id ? " mq-lifted" : ""}${edit.over?.key === a.id ? ` mq-over-${edit.over.how}` : ""}`} data-key={a.id} style={{ background: c.bg, "--mq-tile-ink": c.ink, animationDelay: `${(k % 4) * -0.07}s` } as CSSProperties}
          onPointerDown={(e) => edit.down(e, a.id)} onClick={() => edit.tap(() => onOpen(a))} data-testid={`marquee-tile-${a.id}`}>
          <span className="mq-tile-icon" aria-hidden="true">{a.icon}</span>
          {!!a.badge && !edit.on && <span className="mq-tile-badge">{a.badge}</span>}
          {edit.on && a.onRemove && <span role="button" tabIndex={0} aria-label={`Remove ${a.label}`} className="mq-minus" onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); edit.setAsk(a); }} data-testid={`marquee-remove-${a.id}`}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h12" stroke="currentColor" strokeWidth="3" strokeLinecap="round" /></svg></span>}
          <span className="mq-tile-words"><span className="mq-type mq-tile-name">{a.label}</span>{line && <span className="mq-tile-line">{line}</span>}</span>
        </button>; })}
    </div>
    {edit.ghost && <div className="mq-ghost" style={{ left: edit.ghost.x, top: edit.ghost.y, width: edit.ghost.w, height: edit.ghost.h }} aria-hidden="true" />}
    {edit.folderOpen && (() => { const f = spots.find((x): x is Extract<HomeSpot, { kind: "folder" }> => x.kind === "folder" && x.folder.id === edit.folderOpen); if (!f) return null;
      const items = f.folder.items.map((id) => byId.get(id)).filter((x): x is PhoneMenuItem => !!x);
      return <div className="mq-folder-open" role="dialog" aria-label={f.folder.name} onClick={() => edit.openFolder(null)} data-testid="marquee-folder-open">
        <div className="mq-folder-card" onClick={(e) => e.stopPropagation()}>
          {edit.on ? <input className="mq-type mq-folder-name" defaultValue={f.folder.name} aria-label="Folder name" onBlur={(e) => onGrid?.(renameFolder(spots, f.folder.id, e.target.value))} data-testid="marquee-folder-name" />
            : <h3 className="mq-type mq-folder-name">{f.folder.name}</h3>}
          <div className="mq-folder-apps">{items.map((x) => <div key={x.id} className="mq-folder-app">
            <button type="button" onClick={() => { edit.openFolder(null); onOpen(x); }} style={{ background: marqueeTileFor(x.id).bg }} aria-label={x.label}>{x.icon}</button>
            <span>{x.label}</span>
            {edit.on && <button type="button" className="mq-folder-out" onClick={() => onGrid?.(takeOutOfFolder(spots, x.id))} data-testid={`marquee-out-${x.id}`}>Move out</button>}
          </div>)}</div>
          <button type="button" className="mq-pill" onClick={() => edit.setOn(!edit.on)}>{edit.on ? "Done" : "Edit folder"}</button>
        </div>
      </div>; })()}
    {edit.ask && <div className="mq-folder-open" role="alertdialog" aria-label={`Remove ${edit.ask.label}?`} onClick={() => edit.setAsk(null)}>
      <div className="mq-folder-card mq-ask" onClick={(e) => e.stopPropagation()}>
        <h3>Remove “{edit.ask.label}”?</h3>
        <p>{edit.ask.removeNote || "It comes off your hub. Everything saved in it stays, and you can add it back from the Plugin Store."}</p>
        <button type="button" className="mq-ask-red" onClick={() => { const it = edit.ask!; edit.setAsk(null); haptic("success"); it.onRemove?.(); }} data-testid="marquee-remove-yes">Remove Plugin</button>
        <button type="button" className="mq-ask-cancel" onClick={() => edit.setAsk(null)}>Cancel</button>
      </div>
    </div>}
    {below && <div className="mq-below">{below()}</div>}
  </div>;
}

/** Hold a tile to start arranging (or tap Edit): tiles jiggle, drag one to move it, drop it on the middle of another
 *  to make a folder (or add to one), and the minus removes a plugin. Like an iPhone's Home Screen. */
function useHomeEdit(spots: HomeSpot[], nameOf: (id: string) => string, onGrid?: (g: HomeGrid) => void) {
  const [on, setOnRaw] = useState(false);
  const [ask, setAsk] = useState<PhoneMenuItem | null>(null);
  const [folderOpen, setFolderOpen] = useState<string | null>(null);
  const [drag, setDrag] = useState<{ key: string } | null>(null);
  const [over, setOver] = useState<{ key: string; how: "before" | "after" | "into" } | null>(null);
  const [ghost, setGhost] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const press = useRef<{ key: string; x: number; y: number; t: number; dx: number; dy: number; moved: boolean; timer: number; id: number } | null>(null);
  const suppress = useRef(false);
  const setOn = (v: boolean) => { setOnRaw(v); if (v) haptic("medium"); };
  useEffect(() => () => { if (press.current) window.clearTimeout(press.current.timer); }, []);
  const targetAt = (x: number, y: number, self: string) => {
    const el = document.elementFromPoint(x, y)?.closest("[data-key]") as HTMLElement | null;
    const key = el?.dataset.key;
    if (!el || !key || key === self || !box.current?.contains(el)) return null;
    const r = el.getBoundingClientRect(), fx = (x - r.left) / r.width, fy = (y - r.top) / r.height;
    const middle = fx > 0.25 && fx < 0.75 && fy > 0.2 && fy < 0.8;
    // A folder can't go into anything; a plugin can go into a plugin or a folder.
    const how: "before" | "after" | "into" = middle && !self.startsWith(FOLDER_KEY) ? "into" : fx < 0.5 ? "before" : "after";
    return { key, how };
  };
  const move = (e: PointerEvent) => {
    const p = press.current; if (!p || e.pointerId !== p.id) return;
    const dist = Math.hypot(e.clientX - p.x, e.clientY - p.y);
    if (!drag && !p.moved) {
      if (dist > 8 && !onRef.current) { window.clearTimeout(p.timer); press.current = null; cleanup(); return; } // a scroll, not a hold
      if (dist > 8 && onRef.current) { p.moved = true; setDrag({ key: p.key }); }
    }
    if (p.moved) {
      e.preventDefault();
      const el = box.current?.querySelector(`[data-key="${CSS.escape(p.key)}"]`) as HTMLElement | null;
      const r = el?.getBoundingClientRect();
      if (r) setGhost({ x: e.clientX - p.dx, y: e.clientY - p.dy, w: r.width, h: r.height });
      setOver(targetAt(e.clientX, e.clientY, p.key));
    }
  };
  const up = (e: PointerEvent) => {
    const p = press.current; if (!p || e.pointerId !== p.id) return;
    window.clearTimeout(p.timer);
    if (p.moved && onGrid) {
      suppress.current = true;
      const t = targetAt(e.clientX, e.clientY, p.key);
      if (t) {
        if (t.how === "into") onGrid(dropIntoFolder(spots, p.key, t.key, nameOf, () => Math.random().toString(36).slice(2, 9)));
        else { const i = spots.findIndex((s) => (s.kind === "app" ? s.id : FOLDER_KEY + s.folder.id) === t.key); const next = t.how === "before" ? t.key : spots[i + 1] ? (spots[i + 1].kind === "app" ? (spots[i + 1] as any).id : FOLDER_KEY + (spots[i + 1] as any).folder.id) : null; onGrid(moveHomeTile(spots, p.key, next === p.key ? null : next)); }
        haptic("light");
      }
    }
    press.current = null; cleanup();
  };
  const onRef = useRef(on); onRef.current = on;
  const cleanup = () => { setDrag(null); setOver(null); setGhost(null); window.removeEventListener("pointermove", move as any); window.removeEventListener("pointerup", up as any); window.removeEventListener("pointercancel", up as any); };
  const down = (e: RPointerEvent<HTMLElement>, key: string) => {
    if (!onGrid || e.button > 0) return;
    const r = e.currentTarget.getBoundingClientRect();
    const p = { key, x: e.clientX, y: e.clientY, t: Date.now(), dx: e.clientX - r.left, dy: e.clientY - r.top, moved: false, id: e.pointerId, timer: 0 };
    // Holding half a second starts arranging, like an iPhone.
    p.timer = window.setTimeout(() => { if (press.current === p && !p.moved) { suppress.current = true; if (!onRef.current) setOn(true); p.moved = true; setDrag({ key }); } }, 500);
    press.current = p;
    window.addEventListener("pointermove", move as any, { passive: false });
    window.addEventListener("pointerup", up as any);
    window.addEventListener("pointercancel", up as any);
  };
  /** A tap opens the tile, unless it ended a hold or a drag. While arranging, tapping a plugin does nothing. */
  const tap = (open: () => void, always = false) => { if (suppress.current) { suppress.current = false; return; } if (always || !onRef.current) open(); };
  const openFolder = (id: string | null) => setFolderOpen(id);
  return { on, setOn, ask, setAsk, folderOpen, openFolder, drag, over, ghost, box, down, tap };
}
