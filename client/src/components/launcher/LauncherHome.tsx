// Launcher on a phone (the owner, Dec 29, 2026, theme 3 of the canvas "Fun super app themes"): Home looks like a phone's
// own Home Screen, so the super app reads as a whole phone of apps. A dark wallpaper, a card with the date, what's next
// and three to-dos, then every plugin as an app icon with its name (and a red count where there's one), a tile for the
// App Library, and the dock below (PhoneTabBar). The same in LifeHub, FamilyHub and WorkHub. Styles: launcher.css.
// data-cg-skip: the contrast guard (lib/contrastGuard.ts) can't see the wallpaper behind the words, which are made for it.
import type { ReactNode } from "react";
import type { PhoneMenuItem } from "@/components/family-hub/PhoneMenu";
import { splitMenuEssentials } from "@shared/menuGroups";
import { launcherColor } from "@shared/launcher";
import "@/launcher.css";

export type LauncherTask = { id: string; title: string; onToggle: () => void };

export default function LauncherHome({ apps, onOpen, onLibrary, next, tasks, left, onTasks, below }: {
  /** The hub's plugins, as its menu lists them (Home and the Plugin Store are left out here). */ apps: PhoneMenuItem[];
  onOpen: (item: PhoneMenuItem) => void; onLibrary: () => void;
  /** What's next on the calendar today ("Dentist at 2:00 PM"), if anything. */ next: string | null;
  /** Up to three to-dos still to do today, and how many are left in all. */ tasks: LauncherTask[]; left: number; onTasks: () => void;
  /** Under the icons (the trial note, the "Add plugins" card). */ below?: ReactNode;
}) {
  const now = new Date();
  const list = apps.filter((a) => a.id !== "home" && a.id !== "app-store" && a.id !== "store");
  const { essentials, rest } = splitMenuEssentials(list, (x) => x.id);
  const shown = [...essentials, ...rest].slice(0, 15);
  return <div className="launch-home" data-testid="launcher-home" data-cg-skip="">
    <div className="launch-wall" aria-hidden><span className="launch-glow launch-glow-a" /><span className="launch-glow launch-glow-b" /></div>
    <div className="launch-scroll">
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
      <div className="launch-grid" data-testid="launcher-apps">
        {shown.map((a, i) => <button key={a.id} type="button" className="launch-app" onClick={() => onOpen(a)} data-testid={`launcher-app-${a.id}`}>
          <span className="launch-icon" style={{ background: a.color || launcherColor(i) }} aria-hidden>{a.icon}{!!a.badge && <span className="launch-badge">{a.badge}</span>}</span>
          <span className="launch-name">{a.label}</span>
        </button>)}
        <button type="button" className="launch-app" onClick={onLibrary} data-testid="launcher-library-tile">
          <span className="launch-icon launch-icon-library" aria-hidden><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="4" y="4" width="6.5" height="6.5" rx="1.6" /><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6" /><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6" /><path d="M16.75 13.5v6.5M13.5 16.75h6.5" /></svg></span>
          <span className="launch-name">All plugins</span>
        </button>
      </div>
      <p className="launch-hint">Your whole life is in here. Tap All plugins for the rest.</p>
      {below && <div className="launch-below">{below}</div>}
    </div>
  </div>;
}
