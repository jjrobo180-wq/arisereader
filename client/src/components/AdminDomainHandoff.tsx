import { useEffect, useRef, useState } from "react";
import { ArrowRight, BookOpen, Check, LoaderCircle, ShieldCheck } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { adminHandoffCode } from "@/lib/adminHandoffCode";
import { API_BASE } from "@/lib/queryClient";
import { TODO_APP, hubPathFor, isHubAccount, pendingHubTab } from "@/lib/hubs";
import { HANDOFF_STAGES, HUB_NAMES, READER_HANDOFF_KEY, handoffHub, handoffSteps, readHandoffHub, type HandoffHub } from "@shared/readerHandoff";

/** Signing in on arisereader.com → the hub on arisetodo.com: one short loading screen across both sites
 *  (shared/readerHandoff.ts). The bar picks up on arisetodo.com where it left off on arisereader.com. */
function HubLoader({ hub, stage, done, error, manualUrl, manualText }: {
  hub: HandoffHub;
  stage: keyof typeof HANDOFF_STAGES;
  /** The work on this side is finished: the bar runs to the end of this side's share. */
  done: boolean;
  error: string;
  manualUrl: string;
  manualText: string;
}) {
  const { from, to, step } = HANDOFF_STAGES[stage];
  const [width, setWidth] = useState<number>(from);
  // Eases most of the way while waiting, and the rest once this side's work is done.
  useEffect(() => { const t = window.setTimeout(() => setWidth(done ? to : from + (to - from) * 0.7), 30); return () => window.clearTimeout(t); }, [done, from, to]);
  const steps = handoffSteps(hub);
  const active = done && stage === "todo" ? steps.length - 1 : step;
  const name = HUB_NAMES[hub];
  return <main className="flex min-h-[100dvh] items-center justify-center bg-[radial-gradient(circle_at_50%_0%,#ecebff_0%,#f7f8ff_45%,#ffffff_100%)] p-5 text-slate-900" data-testid="hub-loader" data-stage={stage}>
    <style>{`@keyframes arise-loader-in{from{opacity:0;transform:translateY(8px) scale(.98)}to{opacity:1;transform:none}}@keyframes arise-loader-sheen{0%{transform:translateX(-100%)}100%{transform:translateX(250%)}}@media (prefers-reduced-motion:reduce){[data-testid=hub-loader] *{animation:none!important;transition:none!important}}`}</style>
    <section className="w-full max-w-[400px] rounded-[28px] border border-[#e6e5f7] bg-white/95 p-7 shadow-[0_24px_80px_#35337c1a] backdrop-blur" style={{ animation: stage === "reader" ? "arise-loader-in .35s ease-out both" : undefined }} role="status" aria-live="polite">
      <div className="flex items-center gap-3">
        <span className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#6e5ae0] to-[#4f46e5] text-white shadow-[0_8px_24px_#5b53df40]">
          {error ? <ShieldCheck size={24} /> : <BookOpen size={23} />}
        </span>
        <div className="min-w-0">
          <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#6e5ae0]">Arise · Todo Super App</p>
          <h1 className="text-xl font-black tracking-tight" data-testid="hub-loader-title">{error ? `Couldn't open your ${name}` : `Loading your ${name}`}</h1>
        </div>
      </div>
      {error ? <>
        <p className="mt-4 text-sm leading-6 text-slate-600">{error}</p>
        <a href={manualUrl} className="mt-5 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#5d53dc] px-5 py-3 text-sm font-extrabold text-white hover:bg-[#4940c9]">
          {manualText} <ArrowRight size={18} />
        </a>
      </> : <>
        <p className="mt-4 text-sm leading-6 text-slate-600">Arise Reader is coming with you. It opens right in your {name}, and it's in your menu from now on.</p>
        <div className="relative mt-5 h-2 overflow-hidden rounded-full bg-[#eeedfb]" aria-hidden="true">
          <div className="relative h-full overflow-hidden rounded-full bg-gradient-to-r from-[#7c6cf0] to-[#4f46e5] transition-[width] ease-out" style={{ width: `${width}%`, transitionDuration: done ? "280ms" : "1100ms" }} data-testid="hub-loader-bar">
            <span className="absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/50 to-transparent" style={{ animation: "arise-loader-sheen 1.1s ease-in-out infinite" }} />
          </div>
        </div>
        <ol className="mt-5 space-y-2.5">
          {steps.map((label, i) => {
            const state = i < active || (done && i === active && stage === "todo") ? "done" : i === active ? "now" : "next";
            return <li key={label} className="flex items-center gap-3 text-sm" data-step={state}>
              <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${state === "done" ? "bg-emerald-500 text-white" : state === "now" ? "bg-[#eceaff] text-[#5b53df]" : "border border-slate-200 text-slate-300"}`}>
                {state === "done" ? <Check size={14} strokeWidth={3} /> : state === "now" ? <LoaderCircle size={14} className="animate-spin" /> : <span className="h-1.5 w-1.5 rounded-full bg-current" />}
              </span>
              <span className={state === "next" ? "font-semibold text-slate-400" : "font-bold text-slate-800"}>{label}</span>
            </li>;
          })}
        </ol>
      </>}
      <p className="mt-6 flex items-center justify-center gap-1.5 border-t border-slate-100 pt-4 text-[11px] font-semibold text-slate-400">
        <ShieldCheck size={13} /> Secure sign-in · Your work is saved
      </p>
    </section>
  </main>;
}

/** Waits at least `ms` from `since`, so the screen is seen rather than flashed. */
const atLeast = (since: number, ms: number) => new Promise<void>((r) => window.setTimeout(r, Math.max(0, ms - (Date.now() - since))));

/** A teacher, parent, LifeHub account or administrator signed in on Arise Reader: carry the
 *  sign-in over to arisetodo.com with a one-use code and open their hub there, Arise Reader added. */
export function ReaderToHubHandoff() {
  const { user, token } = useAuth();
  const started = useRef(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const hub = handoffHub(user);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (!token || !isHubAccount(user)) {
      setError("Please sign in on arisetodo.com to open your hub.");
      return;
    }
    let active = true;
    const since = Date.now();
    (async () => {
      try {
        const response = await fetch(`${API_BASE}/api/auth/admin-handoff/start`, {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        });
        const data = await response.json().catch(() => null);
        if (!response.ok || !/^[a-f0-9]{64}$/.test(String(data?.code || ""))) {
          throw new Error(data?.message || "We couldn't carry your sign-in over automatically.");
        }
        const tab = pendingHubTab();
        const tabPart = /^[a-z0-9-]{1,24}$/.test(tab) ? `&tab=${tab}` : "";
        // The code lasts a minute (server/adminHandoff.ts): the short wait is well inside it.
        await atLeast(since, HANDOFF_STAGES.reader.minMs);
        if (!active) return;
        setDone(true);
        await atLeast(Date.now(), 250);
        if (active) window.location.replace(`${TODO_APP}#/admin-handoff?code=${data.code}&to=${hub}${tabPart}`);
      } catch (err) {
        if (active) setError((err instanceof Error && err.message) || "Couldn't open your hub automatically.");
      }
    })();
    return () => { active = false; };
  }, [token, user?.id, user?.isAdmin, user?.role]); // eslint-disable-line react-hooks/exhaustive-deps

  return <HubLoader hub={hub} stage="reader" done={done} error={error} manualUrl={`${TODO_APP}#/signin`} manualText="Sign in on arisetodo.com" />;
}

/** Kept for older imports: the administrator's version is now the same handoff. */
export const ReaderAdminToTodoRedirect = ReaderToHubHandoff;

/** One redemption per code, shared: if the screen is mounted again while it's signing in, the second one waits for
 *  the same sign-in instead of finding the code gone ("missing or expired"). */
let redeeming: { code: string; signedIn: ReturnType<ReturnType<typeof useAuth>["completeAdminHandoff"]> } | null = null;

/** Redeem the short-lived one-use code on the To-Do domain itself, then open the right hub with Arise Reader in it. */
export function TodoAdminHandoff() {
  const { completeAdminHandoff } = useAuth();
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [hub, setHub] = useState<HandoffHub>(() => adminHandoffCode(window.location.hash)?.to ?? readHandoffHub(window.location.hash) ?? "life");

  useEffect(() => {
    // From the address, or as the app started (lib/adminHandoffCode.ts): the address may have moved on by now.
    const found = adminHandoffCode(window.location.hash);
    // Remove the one-use code from the browser's visible URL immediately,
    // without disrupting the current React route until redemption completes.
    window.history.replaceState(null, "", window.location.pathname + "#/admin-handoff");
    if (!found) {
      setError("This sign-in link is missing or expired. Please sign in again.");
      return;
    }
    const { code, tab } = found;
    let active = true;
    const since = Date.now();
    if (redeeming?.code !== code) redeeming = { code, signedIn: completeAdminHandoff(code) };
    redeeming.signedIn
      .then(async (signedIn) => {
        if (!active) return;
        const to = hubPathFor(signedIn);
        const landing = handoffHub(signedIn);
        setHub(landing);
        try {
          if (tab) sessionStorage.setItem(to === "/workhub" ? "workhub_tab" : "lifehub_tab", tab);
          else if (signedIn.role === "teacher") sessionStorage.setItem("workhub_tab", "overview");
          else if (signedIn.role === "parent") sessionStorage.setItem("lifehub_tab", "home");
          // The hub adds the Arise Reader plugin as it opens (lib/readerAutoAdd.ts).
          sessionStorage.setItem(READER_HANDOFF_KEY, landing);
          localStorage.setItem("arise-hub-rail", "open");
          localStorage.setItem("arise-life-rail", "open");
        } catch { /* the hub opens on its usual first tab */ }
        await atLeast(since, HANDOFF_STAGES.todo.minMs);
        if (!active) return;
        setDone(true);
        await atLeast(Date.now(), 300);
        if (active) window.location.replace(`/app#${to}`);
      })
      .catch(err => {
        if (active) setError((err instanceof Error && err.message) || "Please sign in again.");
      });
    return () => { active = false; };
  }, [completeAdminHandoff]);

  return <HubLoader hub={hub} stage="todo" done={done} error={error} manualUrl="/app#/signin" manualText="Go to sign in" />;
}
