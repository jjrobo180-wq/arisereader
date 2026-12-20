// The ⋯ menu in LifeHub and WorkHub (October 2026): one place for notifications and every setting, the
// same items in the same order in both hubs, in groups so it's easy to find things. The tab bar's You
// sheet (PhoneTabBar) shows the same items.
import { useEffect, useRef, type ReactNode } from "react";
import { Bell, BellRing, HeartPulse, HelpCircle, Link2, Lock, LogOut, Maximize2, MessageSquareWarning, Plug, Moon, Settings2, ShieldCheck, ShoppingBag, Smartphone, Sparkles, Sun, Workflow } from "lucide-react";
import { aiOffNow } from "@/lib/aiOff";
import { setFocusMode } from "@/lib/focusMode";
import { isNativeApp } from "@/lib/nativeApp";

export type MoreItem = { id: string; label: string; detail?: string; icon: ReactNode; onClick: () => void; danger?: boolean };
export type MoreGroup = { title: string; items: MoreItem[] };

/** Opens the first-run walkthrough again (components/AppWalkthrough.tsx). */
export const WALKTHROUGH_EVENT = "arise:walkthrough";
/** Opens Automations (components/AutomationsHost.tsx, in every hub). */
export const OPEN_AUTOMATIONS_EVENT = "arise:automations-open";
/** Asks to switch the AI off or on (AutomationsHost does it, with the account's sign-in). */
export const TOGGLE_AI_EVENT = "arise:ai-toggle";
/** Opens Feedback & issues (components/FeedbackHost.tsx, in every hub). */
export const OPEN_FEEDBACK_EVENT = "arise:feedback-open";
/** Opens the iPhone setup (notifications, iPhone Calendar, Apple Reminders) on its own, from the ⋯ menu. */
export const IPHONE_SETUP_EVENT = "arise:iphone-setup";

/** The groups both hubs show, given what each item does in that hub. */
export function hubMoreGroups(o: {
  openNotifications: () => void; notificationSettings: () => void; customize: () => void; night: boolean; toggleNight: () => void;
  lock: () => void; gallery: () => void; privacy: () => void; signOut: () => void; extra?: MoreItem[];
  /** The Plugin Store's Connections tab: Google, calendars, email, Apple (Dec 2, 2026). */ connections?: () => void;
  /** WorkHub's Google and Apple Reminders boxes, kept here rather than under Tasks or on Home (Dec 5, 2026). */ googleApple?: () => void;
}): MoreGroup[] {
  return [
    { title: "Notifications", items: [
      { id: "notification-settings", label: "Notification settings", detail: "Reminders on this phone and in the app", icon: <BellRing />, onClick: o.notificationSettings },
      // In the iPhone app: the first-run setup again, for anything skipped then.
      ...(isNativeApp() ? [{ id: "iphone-setup", label: "iPhone connections", detail: "Apple Health, Notifications, Calendar, Reminders", icon: <Smartphone />, onClick: () => window.dispatchEvent(new Event(IPHONE_SETUP_EVENT)) },
        { id: "apple-health", label: "Apple Health", detail: "What Todo Super App reads from and saves to Health", icon: <HeartPulse />, onClick: () => window.dispatchEvent(new Event(IPHONE_SETUP_EVENT)) }] : []),
    ] },
    { title: "Settings", items: [
      { id: "fullscreen", label: "Full screen", detail: "Just the plugin, no menus", icon: <Maximize2 />, onClick: () => setFocusMode(true) },
      { id: "customize", label: "Customize", detail: "Menu, Home, theme and split screen", icon: <Settings2 />, onClick: o.customize },
      // Automations and the AI switch (the owner, Dec 11, 2026): rules that run themselves, without AI, and AI off for
      // anyone who'd rather not use it. Every hub, and the phone's You sheet, since they all use these groups.
      { id: "automations", label: "Automations", detail: "When something happens, do something. No AI.", icon: <Workflow />, onClick: () => window.dispatchEvent(new Event(OPEN_AUTOMATIONS_EVENT)) },
      { id: "ai-switch", label: aiOffNow() ? "Turn the AI on" : "Turn the AI off", detail: aiOffNow() ? "The AI is off: nothing is sent to it" : "Hide Arise Intelligence and every AI feature", icon: <Sparkles />, onClick: () => window.dispatchEvent(new Event(TOGGLE_AI_EVENT)) },
      // Arise Link (Dec 2, 2026, lib/ariseLink.tsx): keep Notes, Journal, plugins and Templates the same in your hubs.
      { id: "arise-link", label: "Arise Link", detail: "Keep notes and plugins the same in your hubs", icon: <Link2 />, onClick: () => window.dispatchEvent(new Event("arise:link-open")) },
      { id: "night", label: o.night ? "Day mode" : "Night mode", icon: o.night ? <Sun /> : <Moon />, onClick: o.toggleNight },
      { id: "lock", label: "Passcode & locks", icon: <Lock />, onClick: o.lock },
      // The Plugin Store isn't in this menu: it has its own button at the top of the page (PluginStoreButton, the owner, Dec 8, 2026).
      ...(o.connections ? [{ id: "connections", label: "Connections", detail: "Google, calendars, email, iPhone", icon: <Plug />, onClick: o.connections }] : []),
      ...(o.googleApple ? [{ id: "google-apple", label: "Google & Apple Reminders", detail: "Classroom, Docs, Calendar and Reminders", icon: <Plug />, onClick: o.googleApple }] : []),
      ...(o.extra ?? []),
    ] },
    { title: "Help & account", items: [
      { id: "walkthrough", label: "How to use Todo Super App", detail: "The quick tour again", icon: <HelpCircle />, onClick: () => window.dispatchEvent(new Event(WALKTHROUGH_EVENT)) },
      { id: "feedback", label: "Feedback & issues", detail: "Report a problem or send an idea", icon: <MessageSquareWarning />, onClick: () => window.dispatchEvent(new Event(OPEN_FEEDBACK_EVENT)) },
      { id: "privacy", label: "Account & privacy", detail: "Your account, data and deleting it", icon: <ShieldCheck />, onClick: o.privacy },
      { id: "signout", label: "Sign out", icon: <LogOut />, danger: true, onClick: o.signOut },
    ] },
  ];
}

/** Opens the hub's notification list (the bell in the header). */
/** The Plugin Store on its own at the top of every hub, next to the ⋯ menu, so it's easy to spot (the owner, Dec 8, 2026).
 *  `quiet`: the plain top row of the quiet looks; otherwise the hub's header bar. */
export function PluginStoreButton({ onClick, quiet, testId, className = "" }: { onClick: () => void; quiet?: boolean; testId: string; className?: string }) {
  return <button type="button" onClick={onClick} data-testid={testId} aria-label="Plugin Store" title="Add plugins and Premium plugins"
    className={`hub-store-btn ${quiet ? "hub-store-quiet h-9 rounded-md px-3 text-[13px]" : "h-11 rounded-xl px-4 text-sm"} inline-flex shrink-0 items-center gap-1.5 bg-[#6e5ae0] font-semibold text-white shadow-[0_6px_16px_#6e5ae033] transition hover:bg-[#5d49d4] ${className}`}>
    <ShoppingBag size={quiet ? 15 : 16} aria-hidden />Plugin Store
  </button>;
}

export const openNotificationBell = () => { document.querySelector<HTMLElement>('[data-testid="notification-bell"]')?.click(); };

export function HubMoreMenu({ groups, status, open, setOpen, testId, buttonClass, panelClass = "" }: {
  groups: MoreGroup[]; status?: ReactNode; open: boolean; setOpen: (v: boolean) => void; testId: string; buttonClass: string; panelClass?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [open, setOpen]);
  return <div className="relative" ref={box}>
    <button type="button" onClick={() => setOpen(!open)} aria-label="More" aria-haspopup="menu" aria-expanded={open} className={buttonClass} data-testid={testId}>
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden><circle cx="5" cy="12" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="19" cy="12" r="2" /></svg>
    </button>
    {open && <>
      <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} aria-hidden />
      <div role="menu" data-testid={`${testId}-menu`} className={`absolute right-0 top-[calc(100%+0.5rem)] z-50 max-h-[min(78dvh,640px)] w-72 overflow-y-auto overscroll-contain rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl ${panelClass}`}>
        {status && <div className="px-3 pb-1 pt-2 text-xs font-medium text-slate-500">{status}</div>}
        {groups.map((g, gi) => <div key={g.title} className={gi ? "mt-1 border-t border-slate-100 pt-1" : ""}>
          <p className="px-3 pb-0.5 pt-2 text-[11px] font-bold uppercase tracking-wide text-slate-400">{g.title}</p>
          {g.items.map((it) => <button key={it.id} type="button" role="menuitem" onClick={() => { setOpen(false); it.onClick(); }} data-testid={`${testId}-${it.id}`}
            className={`flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-1.5 text-left text-sm font-medium hover:bg-slate-50 ${it.danger ? "text-rose-600" : "text-slate-700"}`}>
            <span className={`shrink-0 [&_svg]:h-[17px] [&_svg]:w-[17px] ${it.danger ? "text-rose-500" : "text-slate-500"}`}>{it.icon}</span>
            <span className="min-w-0"><span className="block truncate">{it.label}</span>{it.detail && <span className="block truncate text-xs font-normal text-slate-500">{it.detail}</span>}</span>
          </button>)}
        </div>)}
      </div>
    </>}
  </div>;
}
