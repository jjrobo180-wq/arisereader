// Todo Super App's first two screens in the iPhone app (prototype 2, approved by the owner Dec 24, 2026): Welcome,
// then Create your account with Sign in with Apple, email, or Sign In. The sign-in logic stays in NativeSignIn.tsx.
import { useEffect, useRef, type ReactNode } from "react";
import { APPLE_LOGO_PATH } from "@/lib/appleSignIn";
import { LEGAL } from "@/lib/nativeApp";
import { BACKDROP_REFRESH, resendBackdrop } from "@/lib/nativeBackdrop";
import { PLUGIN_COUNT_LABEL } from "@shared/pluginCount";
import { tapFeel } from "@/lib/haptics";
import { IOS, IOS_CSS, IosButton, IosTitle, Spinner } from "@/components/setup/ios";
import { MOTION, font } from "@/pages/NativeSignIn";

/** Todo Super App's Welcome and Create your account (prototype 2): white, Apple-style, every tap felt. */
export default function TodoStart({ screen, dir, apple, busy, error, onContinue, onApple, onEmail, onSignIn }: {
  screen: "welcome" | "account"; dir: "fwd" | "back"; apple: boolean; busy: "" | "apple" | "form"; error: string;
  onContinue: () => void; onApple: () => void; onEmail: () => void; onSignIn: () => void;
}) {
  const top = screen === "account" ? "#f5f3ff" : "#ffffff";
  // The strip behind the clock is painted by the app, not the page: it must be the hero's lilac on Create your account
  // and white on Welcome (the owner, Dec 24, 2026: "at the very top the color is off from the rest"). Other parts of
  // the app repaint it when asked (BACKDROP_REFRESH), so this page sends its colour again a moment later and whenever
  // the strip is repainted, and only asks the rest of the app to repaint once it's gone.
  const topRef = useRef(top); topRef.current = top;
  useEffect(() => {
    const was = document.documentElement.style.background; document.documentElement.style.background = "#ffffff";
    document.body.style.backgroundColor = "#ffffff";
    const again = () => window.setTimeout(() => { resendBackdrop(topRef.current); }, 60);
    window.addEventListener(BACKDROP_REFRESH, again);
    document.addEventListener("visibilitychange", again);
    return () => {
      window.removeEventListener(BACKDROP_REFRESH, again); document.removeEventListener("visibilitychange", again);
      document.documentElement.style.background = was; window.dispatchEvent(new Event(BACKDROP_REFRESH));
    };
  }, []);
  useEffect(() => {
    resendBackdrop(top);
    const timers = [80, 400, 1200].map((ms) => window.setTimeout(() => resendBackdrop(topRef.current), ms));
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [top]);
  const first = useRef(true);
  const sliding = !first.current;
  useEffect(() => { first.current = false; }, []);
  const row = (path: ReactNode, title: string, text: string) => <div className="flex items-start gap-[18px]">
    <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke={IOS.accent} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="mt-0.5 shrink-0">{path}</svg>
    <div><p className="m-0 text-[16px] font-semibold leading-[1.3]">{title}</p><p className="mt-0.5 text-[15px] leading-[1.35]" style={{ color: IOS.soft }}>{text}</p></div>
  </div>;
  // z-[45]: above the strip Todo Super App lays behind the clock on plain pages (todo-app.css body::after, z-index 39),
  // which covered the top of these screens in a different colour (the owner, Dec 24, 2026: "you literally didn't fix
  // the color difference"). These screens draw under the clock themselves.
  return <main onClickCapture={(e) => tapFeel(e.target)} className="fixed inset-0 z-[45] overflow-hidden bg-white text-black [color-scheme:light]" style={{ ...font, WebkitFontSmoothing: "antialiased" }} data-testid="native-signin" data-screen={screen}>
    <style>{MOTION + IOS_CSS}</style>
    <div key={screen} className={`mx-auto flex h-full w-full max-w-[430px] flex-col pb-[max(20px,env(safe-area-inset-bottom,0px))] ${sliding ? `nsi-${dir}` : ""}`}>
      {screen === "welcome" ? <>
        <div className="duo-scroll min-h-0 flex-1 overflow-y-auto pt-[var(--sat,env(safe-area-inset-top,0px))]">
          <div className="flex flex-col items-center px-10 pt-[clamp(8px,2.8dvh,24px)] text-center">
            <img className="ios-in h-[clamp(64px,10.9dvh,92px)] w-[clamp(64px,10.9dvh,92px)] rounded-[22%]" src={IOS.icon} alt="Todo Super App icon" width={92} height={92} style={{ boxShadow: "0 1px 1px rgba(0,0,0,.06), 0 8px 24px rgba(109,61,245,.22)" }} />
            <h1 className="ios-in m-0 mt-[clamp(12px,2.8dvh,24px)] text-[clamp(28px,4dvh,34px)] font-bold leading-[1.18] tracking-[-.015em]" style={{ animationDelay: ".06s" }}>Welcome to<br />Todo Super App</h1>
          </div>
          <div className="ios-in flex flex-col gap-[clamp(12px,2.6dvh,22px)] pb-4 pl-10 pr-11 pt-[clamp(16px,4.3dvh,36px)]" style={{ animationDelay: ".14s" }}>
            {row(<><rect x="3.5" y="3.5" width="17" height="17" rx="4.5" /><path d="M8 12.2l2.7 2.7L16.2 9.3" /></>, "Plan your day", "Tasks, calendar and reminders, all in one place.")}
            {row(<><circle cx="9" cy="8.5" r="3.2" /><path d="M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5" /><circle cx="16.8" cy="9.5" r="2.5" /><path d="M15.6 14.3c2.4-.3 4.4 1.2 4.9 4.2" /></>, "Share with your family", "Lists, chores and plans everyone can see.")}
            {row(<><path d="M12 3.5l1.9 5.1 5.1 1.9-5.1 1.9-1.9 5.1-1.9-5.1-5.1-1.9 5.1-1.9z" /><path d="M18.5 15.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z" /></>, "Ask Ari", "Say what you need. Ari plans it, reminds you and answers, even with no internet with Arise Offline AI.")}
            {row(<><rect x="3.5" y="3.5" width="7" height="7" rx="2" /><rect x="13.5" y="3.5" width="7" height="7" rx="2" /><rect x="3.5" y="13.5" width="7" height="7" rx="2" /><path d="M17 14v6M14 17h6" /></>, "Add only what you need", `Over ${PLUGIN_COUNT_LABEL.replace(/\+$/, "")} plugins, from budgets to workouts.`)}
          </div>
        </div>
        <div className="ios-in flex shrink-0 flex-col items-center px-6" style={{ animationDelay: ".22s" }}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={IOS.accent} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3l7 3v5.5c0 4.4-3 7.9-7 9.5-4-1.6-7-5.1-7-9.5V6z" /><path d="M9 12l2 2 4-4" /></svg>
          <p className="mt-2 max-w-[300px] text-center text-[12px] leading-[1.4]" style={{ color: IOS.soft }}>Learn how Todo Super App uses and protects your information.<br />
            <a href={LEGAL.privacy} target="_blank" rel="noreferrer" style={{ color: IOS.accent }} data-testid="native-privacy">See how your data is managed…</a></p>
          <IosButton onClick={onContinue} className="mt-[clamp(12px,2.4dvh,20px)]" testId="native-continue">Continue</IosButton>
        </div>
      </> : <>
        <div className="relative h-[clamp(300px,52dvh,438px)] shrink-0 overflow-hidden bg-[#f5f3ff]" aria-hidden="true">
          <img src="/setup2/life-chores.webp" alt="" className="absolute left-[-30px] top-[27%] w-[190px] max-w-none" style={{ transform: "rotate(-9deg)" }} />
          <img src="/setup2/life-office-doc.webp" alt="" className="absolute right-[-30px] top-[27%] w-[190px] max-w-none" style={{ transform: "rotate(9deg)" }} />
          <img src="/setup2/life-fit-food.webp" alt="" className="ios-rise absolute left-1/2 top-[13%] w-[226px] max-w-none -translate-x-1/2" />
          <div className="absolute inset-x-0 bottom-0 h-[120px]" style={{ background: "linear-gradient(to bottom, rgba(255,255,255,0), #ffffff 85%)" }} />
        </div>
        <div className="px-8 pt-1"><IosTitle title="Create your account" sub="Your hubs stay in sync on iPhone, iPad, Mac and the web." /></div>
        <div className="flex-1" />
        <div className="flex shrink-0 flex-col gap-3 px-6">
          {/* Apple's own button: black, the Apple logo, "Sign in with Apple" (Apple's Human Interface Guidelines). */}
          {apple && <button type="button" onClick={onApple} disabled={!!busy} data-haptic="medium" data-testid="native-apple"
            className="ios-press flex h-[50px] w-full items-center justify-center gap-1.5 rounded-[14px] bg-black text-[17px] font-semibold tracking-[-.01em] text-white disabled:opacity-60">
            {busy === "apple" ? <Spinner /> : <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d={APPLE_LOGO_PATH} /></svg>}Sign in with Apple
          </button>}
          <IosButton onClick={onEmail} kind={apple ? "gray" : "accent"} testId="native-email">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="3" /><path d="M4 7l8 6 8-6" /></svg>Continue with Email
          </IosButton>
          {error && <p key={error} role="alert" className="nsi-shake text-center text-[14px] text-[#d0263e]">{error}</p>}
          <p className="mt-2.5 text-center text-[15px]" style={{ color: IOS.soft }}>Already have an account? <button type="button" onClick={onSignIn} data-haptic="light" className="font-semibold" style={{ color: IOS.accent }} data-testid="native-signin-link">Sign In</button></p>
        </div>
      </>}
    </div>
  </main>;
}
