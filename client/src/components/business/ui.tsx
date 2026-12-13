// The Arise Business Hub's building blocks (Dec 12, 2026): grouped lists like iPhone Settings, sheets that rise from the
// bottom on a phone and sit in the middle on a computer, avatars, role badges and the hub's toast. One context carries
// the open workspace and the call that changes it, so every screen updates from the server's answer.
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronRight, Loader2, X } from "lucide-react";
import { BIZ_ACCENT, BIZ_COLORS, type BizMe, type BizWorkspaceView } from "@shared/business/types";
import { ROLE_LABEL, type BizRole } from "@shared/business/roles";
import type { BizApi } from "@/lib/business";
import { haptic } from "@/lib/haptics";
import { lockPageScroll } from "@/lib/scrollLock";

export const FONT = "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Inter', system-ui, sans-serif";
export type BizTab = "home" | "chat" | "projects" | "docs" | "inbox" | "people" | "teams" | "settings";

export type BizCtx = {
  ws: BizWorkspaceView; me: BizMe | null; api: BizApi; userId: number; busy: boolean;
  /** Runs a change; the workspace on screen becomes the server's answer. Returns the answer, or undefined on an error
   *  (which is shown). `done` is said in the toast. */
  run: <T>(fn: () => Promise<T>, done?: string) => Promise<T | undefined>;
  toast: (text: string, bad?: boolean) => void;
  go: (tab: BizTab) => void;
  /** Switches to another of my workspaces. */ openWorkspace: (id: string) => void;
  /** Opens a page or doc from anywhere (the inbox, search, activity): Docs opens it. */ openItem: (oid: string) => void;
  /** The item waiting to be opened by Docs, and clearing it once it's open. */ pendingOpen: string | null; clearPending: () => void;
  /** Unread lines in my inbox, for the tab's badge. */ unread: number; setUnread: (n: number) => void;
};
export const BizContext = createContext<BizCtx | null>(null);
export function useBiz(): BizCtx { const c = useContext(BizContext); if (!c) throw new Error("outside the Business Hub"); return c; }

/** A person's colour: the same every time for the same person. */
export const personColor = (id: number) => BIZ_COLORS[Math.abs(id * 7919) % BIZ_COLORS.length];
export const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((w) => w[0] || "").join("").toUpperCase() || "?";

export function Avatar({ id, name, size = 36 }: { id: number; name: string; size?: number }) {
  return <span aria-hidden className="grid shrink-0 place-items-center rounded-full font-bold text-white" style={{ width: size, height: size, background: personColor(id), fontSize: Math.round(size * 0.38) }}>{initials(name)}</span>;
}

export function WorkspaceMark({ name, color, size = 36 }: { name: string; color: string; size?: number }) {
  return <span aria-hidden className="grid shrink-0 place-items-center font-extrabold text-white" style={{ width: size, height: size, borderRadius: Math.round(size * 0.28), background: color || BIZ_ACCENT, fontSize: Math.round(size * 0.44) }}>{(name.trim()[0] || "B").toUpperCase()}</span>;
}

const ROLE_TONE: Record<BizRole, string> = { owner: "bg-[#111827] text-white", admin: "bg-[#2f5bea] text-white", manager: "bg-[#e0e8ff] text-[#1e3a8a]", member: "bg-[#eef0f5] text-[#4b5267]", guest: "bg-[#fff1e0] text-[#9a4b00]" };
export function RoleBadge({ role }: { role: BizRole }) {
  return <span className={`inline-flex h-[22px] shrink-0 items-center rounded-full px-2 text-[11.5px] font-bold ${ROLE_TONE[role]}`}>{ROLE_LABEL[role]}</span>;
}

/** A grouped list: a heading, white rows separated by hairlines, a footnote. */
export function Group({ title, note, children, action }: { title?: string; note?: ReactNode; children: ReactNode; action?: ReactNode }) {
  return <section className="mt-6 first:mt-0">
    {(title || action) && <div className="mb-1.5 flex items-end justify-between gap-2 px-4"><h2 className="text-[12.5px] font-semibold uppercase tracking-[.04em] text-[#7a8094]">{title}</h2>{action}</div>}
    <div className="divide-y divide-black/[.06] overflow-hidden rounded-[14px] bg-white ring-1 ring-black/[.04]">{children}</div>
    {note && <p className="mt-1.5 px-4 text-[12.5px] leading-snug text-[#7a8094]">{note}</p>}
  </section>;
}

/** One row of a group. With `onClick` it's a button with an arrow. */
export function Row({ icon, title, detail, right, onClick, danger, testId, arrow = true }: {
  icon?: ReactNode; title: ReactNode; detail?: ReactNode; right?: ReactNode; onClick?: () => void; danger?: boolean; testId?: string; arrow?: boolean;
}) {
  const inner = <>
    {icon}
    <span className="min-w-0 flex-1 text-left">
      <span className={`block truncate text-[16px] leading-tight ${danger ? "text-[#d92d3a]" : "text-[#0f1222]"}`}>{title}</span>
      {detail && <span className="mt-0.5 block truncate text-[13px] leading-snug text-[#7a8094]">{detail}</span>}
    </span>
    {right}
    {onClick && arrow && <ChevronRight className="h-[18px] w-[18px] shrink-0 text-[#c1c5d1]" />}
  </>;
  const cls = "flex min-h-[52px] w-full items-center gap-3 px-4 py-2";
  return onClick
    ? <button type="button" onClick={onClick} data-haptic="light" className={`${cls} transition active:bg-black/[.04]`} data-testid={testId}>{inner}</button>
    : <div className={cls} data-testid={testId}>{inner}</div>;
}

export function Btn({ children, onClick, kind = "primary", busy, disabled, type = "button", testId, className = "" }: {
  children: ReactNode; onClick?: () => void; kind?: "primary" | "plain" | "danger" | "quiet"; busy?: boolean; disabled?: boolean; type?: "button" | "submit"; testId?: string; className?: string;
}) {
  const look = kind === "primary" ? "bg-[#2f5bea] text-white shadow-[0_8px_20px_-12px_rgba(47,91,234,.9)]"
    : kind === "danger" ? "bg-[#fdecee] text-[#c81e2c]" : kind === "quiet" ? "bg-transparent text-[#2f5bea]" : "bg-white text-[#0f1222] ring-1 ring-black/[.08]";
  return <button type={type} onClick={onClick} disabled={busy || disabled} data-haptic={kind === "danger" ? "warning" : "medium"} data-testid={testId}
    className={`inline-flex h-12 items-center justify-center gap-2 rounded-[13px] px-5 text-[16px] font-semibold transition active:scale-[.985] disabled:opacity-45 ${look} ${className}`}>
    {busy && <Loader2 className="h-[18px] w-[18px] animate-spin" />}{children}
  </button>;
}

export function TextField({ label, value, onChange, placeholder, type = "text", autoFocus, testId, maxLength = 80, autoComplete = "off" }: {
  label: string; value: string; onChange: (v: string) => void; placeholder?: string; type?: string; autoFocus?: boolean; testId?: string; maxLength?: number; autoComplete?: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  return <label className="flex min-h-[52px] items-center gap-3 px-4" onClick={() => ref.current?.focus()}>
    <span className="w-[5.5rem] shrink-0 text-[16px] text-[#0f1222]">{label}</span>
    {/* 17px: iPhone doesn't zoom the page when the field is tapped. */}
    <input ref={ref} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} type={type} autoFocus={autoFocus} maxLength={maxLength} autoComplete={autoComplete} data-testid={testId}
      {...(type === "email" ? { autoCapitalize: "none", autoCorrect: "off", spellCheck: false } : {})}
      className="h-[52px] min-w-0 flex-1 bg-transparent text-[17px] text-[#0f1222] outline-none placeholder:text-[#b4b8c5]" />
  </label>;
}

/** Pick one: a list with a check on the chosen row. */
export function Choice<T extends string>({ value, options, onPick, disabled }: { value: T; options: { id: T; label: string; detail?: string }[]; onPick: (id: T) => void; disabled?: boolean }) {
  return <div role="radiogroup" className="divide-y divide-black/[.06]">{options.map((o) => <button key={o.id} type="button" role="radio" aria-checked={value === o.id} disabled={disabled} onClick={() => { if (value !== o.id) { haptic("selection"); onPick(o.id); } }}
    className="flex min-h-[52px] w-full items-center gap-3 px-4 py-2 text-left transition active:bg-black/[.04] disabled:opacity-50">
    <span className="min-w-0 flex-1"><span className="block text-[16px] text-[#0f1222]">{o.label}</span>{o.detail && <span className="mt-0.5 block text-[13px] leading-snug text-[#7a8094]">{o.detail}</span>}</span>
    {value === o.id && <Check className="h-5 w-5 shrink-0 text-[#2f5bea]" strokeWidth={2.6} />}
  </button>)}</div>;
}

/** An on/off switch like iPhone's. */
export function Toggle({ on, onChange, disabled, label }: { on: boolean; onChange: (on: boolean) => void; disabled?: boolean; label: string }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => { haptic("selection"); onChange(!on); }}
    className={`relative h-[31px] w-[51px] shrink-0 rounded-full transition-colors disabled:opacity-40 ${on ? "bg-[#34c759]" : "bg-[#e3e4ea]"}`}>
    <span className={`absolute top-[2px] h-[27px] w-[27px] rounded-full bg-white shadow-[0_2px_6px_rgba(0,0,0,.18)] transition-transform ${on ? "translate-x-[22px]" : "translate-x-[2px]"}`} />
  </button>;
}

/** A sheet: rises from the bottom on a phone, a dialog in the middle on a computer. Escape or the backdrop closes it. */
export function Sheet({ title, onClose, children, footer, testId }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; testId?: string }) {
  useEffect(() => lockPageScroll({ fixed: true }), []);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [onClose]);
  return createPortal(<div className="fixed inset-0 z-[9500] flex items-end justify-center md:items-center kb-sheet" style={{ fontFamily: FONT }} role="dialog" aria-modal="true" aria-label={title} data-testid={testId}>
    <button type="button" aria-label="Close" tabIndex={-1} onClick={onClose} className="biz-fade absolute inset-0 cursor-default bg-[#0b0f1f]/35" />
    <div className="biz-rise relative flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-[22px] bg-[#f4f5f9] pb-[env(safe-area-inset-bottom)] text-[#0f1222] md:rounded-[22px] md:pb-0">
      <div className="mx-auto mt-2 h-[5px] w-9 shrink-0 rounded-full bg-black/15 md:hidden" aria-hidden />
      <div className="flex h-12 shrink-0 items-center justify-between gap-2 px-4">
        <h2 className="min-w-0 truncate text-[17px] font-semibold">{title}</h2>
        <button type="button" onClick={onClose} data-haptic="light" aria-label="Close" className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-black/[.06] text-[#4b5267]"><X className="h-4 w-4" strokeWidth={2.6} /></button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4">{children}</div>
      {footer && <div className="shrink-0 border-t border-black/[.06] bg-[#f4f5f9] px-4 pb-3 pt-3">{footer}</div>}
    </div>
  </div>, document.body);
}

/** The hub's motion: sheets rise, pages fade up, nothing for people who ask for less motion. */
export const BIZ_MOTION = `
@media (prefers-reduced-motion: no-preference) {
  .biz-rise { animation: bizRise .34s cubic-bezier(.2,.85,.25,1) both; }
  .biz-fade { animation: bizFade .25s ease both; }
  .biz-page { animation: bizPage .38s cubic-bezier(.2,.85,.25,1) both; }
  .biz-toast { animation: bizToast .3s cubic-bezier(.2,.85,.25,1) both; }
}
@keyframes bizRise { from { transform: translateY(40px); opacity: 0; } to { transform: none; opacity: 1; } }
@keyframes bizFade { from { opacity: 0; } to { opacity: 1; } }
@keyframes bizPage { from { transform: translateY(12px); opacity: 0; } to { transform: none; opacity: 1; } }
@keyframes bizToast { from { transform: translate(-50%, 16px); opacity: 0; } to { transform: translate(-50%, 0); opacity: 1; } }
`;

/** The toast at the bottom: what just happened, or what went wrong. */
export function useToast() {
  const [msg, setMsg] = useState<{ text: string; bad: boolean; key: number } | null>(null);
  useEffect(() => { if (!msg) return; const t = window.setTimeout(() => setMsg(null), msg.bad ? 4200 : 2400); return () => window.clearTimeout(t); }, [msg]);
  const show = (text: string, bad = false) => setMsg({ text, bad, key: Date.now() });
  const node = msg ? <div key={msg.key} role={msg.bad ? "alert" : "status"} className={`biz-toast fixed bottom-[calc(96px+env(safe-area-inset-bottom))] left-1/2 z-[9700] max-w-[min(92vw,26rem)] -translate-x-1/2 rounded-[14px] px-4 py-3 text-center text-[14.5px] font-semibold shadow-[0_14px_34px_-14px_rgba(15,18,34,.5)] md:bottom-8 ${msg.bad ? "bg-[#c81e2c] text-white" : "bg-[#0f1222] text-white"}`} data-testid="biz-toast">{msg.text}</div> : null;
  return { show, node };
}

/** Copies text, or opens the phone's share sheet when there is one. */
export async function shareOrCopy(text: string, title: string): Promise<"shared" | "copied" | "failed"> {
  try { if (navigator.share && /iPhone|iPad|Android/i.test(navigator.userAgent)) { await navigator.share({ title, text: title, url: text }); return "shared"; } } catch (e: any) { if (e?.name === "AbortError") return "failed"; }
  try { await navigator.clipboard.writeText(text); return "copied"; } catch { return "failed"; }
}
