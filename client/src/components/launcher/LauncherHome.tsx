// Launcher on a phone (the owner, Dec 29, 2026, theme 3 of the canvas "Fun super app themes"): Home looks like a phone's
// own Home Screen, so the super app reads as a whole phone of apps. A dark wallpaper, a card with the date, what's next
// and three to-dos, then every plugin as an app icon with its name (and a red count where there's one), a tile for the
// App Library, and the dock below (PhoneTabBar). The same in LifeHub, FamilyHub and WorkHub. Styles: launcher.css.
// data-cg-skip: the contrast guard (lib/contrastGuard.ts) can't see the wallpaper behind the words, which are made for it.
import { useState, type CSSProperties, type ReactNode } from "react";
import type { PhoneMenuItem } from "@/components/family-hub/PhoneMenu";
import { splitMenuEssentials } from "@shared/menuGroups";
import { launcherColor, wallpaperVars } from "@shared/launcher";
import { plainName } from "@shared/plainNames";
import "@/launcher.css";
import { inOrder, useHoldToMove } from "@/lib/holdToMove";
import { RemoveAsk } from "@/components/family-hub/PhoneLookMenu";
import { haptic } from "@/lib/haptics";

export type LauncherTask = { id: string; title: string; onToggle: () => void };

export default function LauncherHome({ apps, onOpen, onLibrary, next, tasks, left, onTasks, below, order, onArrange, wallpaper }: {
  /** The hub's plugins, as its menu lists them (Home and the Plugin Store are left out here). */ apps: PhoneMenuItem[];
  onOpen: (item: PhoneMenuItem) => void; onLibrary: () => void;
  /** What's next on the calendar today ("Dentist at 2:00 PM"), if anything. */ next: string | null;
  /** Up to three to-dos still to do today, and how many are left in all. */ tasks: LauncherTask[]; left: number; onTasks: () => void;
  /** Under the icons (the trial note, the "Add plugins" card). */ below?: ReactNode;
  /** The order the person moved the icons into (the hub's drawerOrder), and saving a new one. */
  order?: readonly string[]; onArrange?: (keys: string[]) => void;
  /** The background picked in the settings sheet (shared/launcher.ts WALLPAPERS). */ wallpaper?: string;
}) {
  const now = new Date();
  const list = apps.filter((a) => a.id !== "home" && a.id !== "app-store" && a.id !== "store").map((a) => ({ ...a, label: plainName(a.label) }));
  // The Plugin Store, big and plain at the top (the owner, Dec 29, 2026: "Plugin store needs to be more obvious", then
  // "Plugin widget store should be at the top").
  const store = apps.find((a) => a.id === "app-store" || a.id === "store");
  const { essentials, rest } = splitMenuEssentials(list, (x) => x.id);
  const base = inOrder([...essentials, ...rest], (a) => a.id, order);
  const hold = useHoldToMove(base.map((a) => a.id), onArrange);
  const byId = new Map(base.map((a) => [a.id, a]));
  const shown = hold.order.map((k) => byId.get(k)).filter((a): a is PhoneMenuItem => !!a);
  // While the plugins jiggle, each one that can go has an x in its corner, like an iPhone; removing asks first.
  const [asking, setAsking] = useState<PhoneMenuItem | null>(null);
  return <div className="launch-home" data-testid="launcher-home" data-cg-skip="" style={wallpaperVars(wallpaper) as CSSProperties}>
    <div className="launch-wall" aria-hidden><span className="launch-glow launch-glow-a" /><span className="launch-glow launch-glow-b" /></div>
    <div className="launch-scroll">
      {store && <button type="button" className="launch-store" onClick={() => onOpen(store)} data-testid="launcher-plugin-store">
        <span className="launch-store-icon" aria-hidden><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 9.5 5.6 4.8A1.2 1.2 0 0 1 6.7 4h10.6a1.2 1.2 0 0 1 1.1.8L20 9.5" /><path d="M4 9.5h16v1a2.7 2.7 0 0 1-5.3 0 2.7 2.7 0 0 1-5.4 0 2.7 2.7 0 0 1-5.3 0z" /><path d="M5.5 12.6V20h13v-7.4" /><path d="M10 20v-4h4v4" /></svg></span>
        <span className="launch-store-text"><b>Plugin Store</b><span>Add new plugins to your hub. All free.</span></span>
        <span className="launch-store-go" aria-hidden><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="m9 6 6 6-6 6" /></svg></span>
      </button>}
      <section className="launch-today" data-testid="home-greeting">
        <button type="button" className="launch-day" onClick={onTasks} aria-label="Open your to-dos">
          <span className="launch-weekday">{now.toLocaleDateString(undefined, { weekday: "long" })}</span>
          <span className="launch-date">{now.getDate()}</span>
          <span className="launch-next">{next ?? "Nothing else on the calendar"}</span>
        </button>
        <div className="launch-todos">
          <span className="launch-todos-head">{left === 0 ? "All done today" : left === 1 ? "1 to-do left" : `${left} to-dos left`}</span>
          {tasks.slice(0, 3).map((t) => <button key={t.id} type="button" className="launch-todo" onClick={t.onToggle} aria-label={`Mark done: ${t.title}`}>
            <span className="launch-box" aria-hidden /><span className="launch-todo-title">{t.title}</span></button>)}
        </div>
      </section>
      {hold.moving && <div className="launch-moving" data-testid="launcher-moving"><span>Drag a plugin to move it.</span><button type="button" onClick={() => hold.setMoving(false)} data-testid="launcher-moving-done">Done</button></div>}
      <div className={`launch-grid${hold.moving ? " launch-grid-moving" : ""}`} data-testid="launcher-apps">
        {shown.map((a, i) => <div key={a.id} className={`launch-cell${hold.moving && hold.dragKey !== a.id ? " arise-wiggle" : ""}${hold.dragKey === a.id ? " launch-app-drag" : ""}`}>
          <button type="button" {...hold.pressProps(a.id)} className="launch-app"
            onClick={() => { if (hold.swallow() || hold.moving) return; onOpen(a); }} data-testid={`launcher-app-${a.id}`}>
            <span className="launch-icon" style={{ background: a.color || launcherColor(i) }} aria-hidden>{a.icon}{!!a.badge && <span className="launch-badge">{a.badge}</span>}</span>
            <span className="launch-name">{a.label}</span>
          </button>
          {hold.moving && a.onRemove && hold.dragKey !== a.id && <button type="button" className="launch-x" aria-label={`Remove ${a.label}`} onClick={() => { haptic("selection"); setAsking(a); }} data-testid={`launcher-remove-${a.id}`}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden><path d="M7 7l10 10M17 7 7 17" /></svg></button>}
        </div>)}
        <button type="button" className="launch-app" onClick={onLibrary} data-testid="launcher-library-tile">
          <span className="launch-icon launch-icon-library" aria-hidden><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="4" y="4" width="6.5" height="6.5" rx="1.6" /><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6" /><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6" /><path d="M16.75 13.5v6.5M13.5 16.75h6.5" /></svg></span>
          <span className="launch-name">All plugins</span>
        </button>
      </div>
      <p className="launch-hint">{hold.moving ? "Tap × to remove a plugin." : onArrange ? "Hold a plugin to move it." : "Your whole life is in here."}</p>
      {below && <div className="launch-below">{below}</div>}
    </div>
    {asking && <RemoveAsk item={asking} dark={typeof document !== "undefined" && document.documentElement.hasAttribute("data-night")} onCancel={() => setAsking(null)} onRemove={() => { const it = asking; setAsking(null); haptic("success"); it.onRemove?.(); }} />}
  </div>;
}
