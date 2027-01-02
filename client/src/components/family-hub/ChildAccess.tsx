// A parent's child's account (the owner, Dec 31, 2026): after adding a child, have them sign in with a link the parent
// can send them; and open the child's account to see how the app works for them, with a short tour, and a way back.
//  - ChildSignInStep: the step after "Create and connect child" (AddChild in Reader.tsx).
//  - ChildAccessPanel: the same, any time, on the child's Progress page.
//  - ParentViewBar and KidTour: shown over the app while a parent is in their child's account (App.tsx).
// The switch itself is switchToChild in context/AuthContext.tsx and POST /api/parent/switch-to-child.
import { useState } from "react";
import { ArrowLeft, BookOpen, Check, Copy, Eye, Gamepad2, Send, Trophy } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { isReaderHost } from "@/lib/hubs";
import { Panel, plain, primary, soft } from "./ui";

/** The sign-in page for a child, with their username filled in (pages/SignIn.tsx reads `u`). */
export const childSignInLink = (username?: string | null) =>
  `https://www.arisereader.com/#/signin?as=student${username ? `&u=${encodeURIComponent(username)}` : ""}`;

/** The note a parent sends their child with the link. */
export const childInvite = (name: string, username?: string | null) =>
  `Hi${/^your child$/i.test(name.trim()) ? "" : ` ${name.split(/\s+/)[0] || name}`}! Your Arise Reader account is ready. Sign in here${username ? ` with the username ${username}` : ""} and the password we set up: ${childSignInLink(username)}`;

const TOUR_KEY = "arise_kid_tour";
const FIRST_RUN = (id: number) => `arise-reader-first-run-v1:${id}`;

/** Only where the kid's app is (Arise Reader, the app or arisereader.com): elsewhere the sign-in link is enough. */
export const canOpenChildAccount = () => isReaderHost();

function useOpenChild() {
  const { switchToChild } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const open = async (studentId: number) => {
    setBusy(true); setError("");
    try {
      // The child's own first-run (the reading-reminder question) is theirs, on their phone: here, the short tour.
      try { localStorage.setItem(FIRST_RUN(studentId), "1"); sessionStorage.setItem(TOUR_KEY, "1"); } catch { /* the tour may not show */ }
      await switchToChild(studentId);
      window.location.hash = "#/library";
    } catch (e) {
      try { sessionStorage.removeItem(TOUR_KEY); } catch { /* fine */ }
      setError(e instanceof Error ? e.message : "Couldn't open your child's account.");
    } finally { setBusy(false); }
  };
  return { open, busy, error };
}

function SendLink({ name, username }: { name: string; username?: string | null }) {
  const [copied, setCopied] = useState(false);
  const text = childInvite(name, username);
  const link = childSignInLink(username);
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); setCopied(true); window.setTimeout(() => setCopied(false), 2000); }
    catch { window.prompt?.("Copy this and send it to your child:", text); }
  };
  const share = async () => {
    try { if (navigator.share) { await navigator.share({ title: "Your Arise Reader account", text }); return; } } catch (e: any) { if (e?.name === "AbortError") return; }
    await copy();
  };
  return <div className="space-y-2">
    <p className="break-all rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-600" data-testid="child-sign-in-link">{link}</p>
    <div className="flex flex-wrap gap-2">
      <button type="button" onClick={() => void share()} className={primary}><Send size={16} /> {/^your child$/i.test(name.trim()) ? "Send the link" : `Send ${name.split(/\s+/)[0]} the link`}</button>
      <button type="button" onClick={() => void copy()} className={plain}>{copied ? <><Check size={16} /> Copied</> : <><Copy size={16} /> Copy</>}</button>
    </div>
  </div>;
}

/** The step after adding a child: have them sign in (with a link to send them), or look at their account first. */
export function ChildSignInStep({ name, username, studentId, onDone }: { name: string; username?: string | null; studentId?: number | null; onDone: () => void }) {
  const { open, busy, error } = useOpenChild();
  // A school account linked with a code comes back without a name: "your child".
  const known = !/^your child$/i.test(name.trim());
  const first = known ? name.split(/\s+/)[0] || name : "your child";
  const First = known ? first : "Your child";
  return <div className="space-y-4" data-testid="child-next-step">
    <div className="rounded-2xl bg-emerald-50 p-4 text-emerald-900">
      <p className="text-sm font-black">{First}'s reader is ready.</p>
      <p className="mt-1 text-sm leading-6">Next, have {first} sign in to their own account on their phone, tablet or computer{username ? <> with the username <b className="font-mono">{username}</b></> : " with their school username"} and the password you chose.</p>
    </div>
    <SendLink name={name} username={username} />
    {studentId && canOpenChildAccount() && <div className="rounded-2xl border border-violet-100 bg-violet-50 p-4">
      <p className="text-sm font-bold text-violet-900">Want to see what {first} sees?</p>
      <p className="mt-1 text-sm leading-6 text-violet-800">Open {known ? `${first}'s` : "their"} account for a quick look around. Tap "Back to my account" when you're done.</p>
      <button type="button" disabled={busy} onClick={() => void open(studentId)} className={soft + " mt-3"} data-testid="open-child-account"><Eye size={16} /> {busy ? "Opening…" : known ? `Look around as ${first}` : "Look around as your child"}</button>
      {error && <p role="alert" className="mt-2 text-sm font-semibold text-rose-700">{error}</p>}
    </div>}
    <button type="button" onClick={onDone} className={plain + " w-full"}>Done</button>
  </div>;
}

/** On a child's Progress page: their sign-in link, and opening their account. */
export function ChildAccessPanel({ child }: { child: { id: number; displayName: string; username?: string | null } }) {
  const { open, busy, error } = useOpenChild();
  const first = child.displayName.split(/\s+/)[0] || child.displayName;
  return <Panel eyebrow="Their account" title={`${first}'s sign-in`} right={<BookOpen size={18} className="text-violet-500" />}>
    <p className="mb-3 text-sm leading-6 text-slate-600">{first} signs in with the username <b className="font-mono">{child.username}</b>. Send them the link to get started.</p>
    <SendLink name={child.displayName} username={child.username} />
    {canOpenChildAccount() && <>
      <button type="button" disabled={busy} onClick={() => void open(child.id)} className={soft + " mt-3 w-full"} data-testid="open-child-account"><Eye size={16} /> {busy ? "Opening…" : `Look around as ${first}`}</button>
      {error && <p role="alert" className="mt-2 text-sm font-semibold text-rose-700">{error}</p>}
    </>}
  </Panel>;
}

/** While a parent is in their child's account: who they're looking as, and the way back. */
export function ParentViewBar() {
  const { user, parentViewing, backToParent } = useAuth();
  if (!parentViewing || user?.role !== "student") return null;
  const first = (user.displayName || "your child").split(/\s+/)[0];
  return <div role="status" data-testid="parent-view-bar"
    className="fixed left-1/2 z-[650] flex max-w-[calc(100vw-16px)] -translate-x-1/2 items-center gap-2 rounded-full bg-[#15131f]/95 py-1.5 pl-4 pr-1.5 text-white shadow-[0_10px_30px_rgba(0,0,0,.35)] ring-1 ring-white/10 backdrop-blur"
    style={{ bottom: "calc(env(safe-area-inset-bottom, 0px) + 12px)" }}>
    <span className="min-w-0 truncate text-[13px] font-bold"><Eye size={14} className="mr-1.5 inline -translate-y-px" />Looking as {first}</span>
    <button type="button" onClick={() => { backToParent(); window.location.hash = "#/reader"; }} className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-full bg-white px-3.5 text-[13px] font-black text-[#15131f]" data-testid="back-to-parent">
      <ArrowLeft size={15} /> Back to my account
    </button>
  </div>;
}

const TOUR = [
  { icon: BookOpen, tint: "#6d3df5", title: "This is {name}'s Library", body: "Books picked for how {name} reads, with 5-minute reads and stories. Tapping one opens it, and it remembers the page." },
  { icon: Trophy, tint: "#e08a1a", title: "Read, then quiz", body: "After a book, {name} takes a short quiz. Passing it earns points, and you see every quiz in My children." },
  { icon: Gamepad2, tint: "#0f766e", title: "Points unlock the fun", body: "Points open up games, Avatar World and the rewards you set. Look around: nothing here changes {name}'s progress unless you read or quiz." },
  { icon: ArrowLeft, tint: "#15131f", title: "Back when you're done", body: "Tap \"Back to my account\" at the bottom of the screen to go back to your parent account." },
];

/** A four-step tour the first time a parent opens their child's account (each time they switch in). */
export function KidTour() {
  const { user, parentViewing } = useAuth();
  const [step, setStep] = useState(0);
  const [open, setOpen] = useState(() => { try { return sessionStorage.getItem(TOUR_KEY) === "1"; } catch { return false; } });
  if (!open || !parentViewing || user?.role !== "student") return null;
  const name = (user.displayName || "your child").split(/\s+/)[0];
  const page = TOUR[step];
  const Icon = page.icon;
  const close = () => { try { sessionStorage.removeItem(TOUR_KEY); } catch { /* fine */ } setOpen(false); };
  const put = (s: string) => s.replace(/\{name\}/g, name);
  return <div className="fixed inset-0 kb-sheet z-[700] flex items-end justify-center bg-black/45 p-4 sm:items-center" role="dialog" aria-modal="true" aria-label="A short tour" data-testid="kid-tour">
    <div className="w-full max-w-sm rounded-[24px] bg-white p-6 text-slate-900 shadow-2xl" style={{ marginBottom: "env(safe-area-inset-bottom, 0px)" }}>
      <span className="grid h-12 w-12 place-items-center rounded-2xl text-white" style={{ background: page.tint }}><Icon size={24} /></span>
      <h2 className="mt-4 text-xl font-black tracking-tight">{put(page.title)}</h2>
      <p className="mt-2 text-[15px] leading-6 text-slate-600">{put(page.body)}</p>
      <div className="mt-5 flex items-center justify-between gap-3">
        <div className="flex gap-1.5" aria-hidden="true">{TOUR.map((_, i) => <span key={i} className="h-2 w-2 rounded-full" style={{ background: i === step ? "#6d3df5" : "#e3dfee" }} />)}</div>
        <div className="flex gap-2">
          {step < TOUR.length - 1 && <button type="button" onClick={close} className={plain}>Skip</button>}
          <button type="button" onClick={() => (step < TOUR.length - 1 ? setStep(step + 1) : close())} className={primary}>{step < TOUR.length - 1 ? "Next" : "Start looking"}</button>
        </div>
      </div>
    </div>
  </div>;
}
