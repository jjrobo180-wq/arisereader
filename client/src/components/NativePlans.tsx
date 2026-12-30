// The plan pages (Pricing, Billing) inside the Todo Super App iPhone app: plans and add-ons aren't sold
// in the app (App Review Guideline 3.1.1), so this says what's on the account and nothing more. The Arise Reader
// app gets its own page: Reader is free for students and parents.
import { ALL_ACCESS } from "@shared/allAccess";
import { PARENT_MAX_CHILDREN } from "@shared/readerFree";
import { ArrowLeft, CheckCircle2 } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { NATIVE_NO_PURCHASE, isReaderApp } from "@/lib/nativeApp";

const Yes = ({ children }: { children: React.ReactNode }) => <li className="flex gap-2"><CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />{children}</li>;

/** The Arise Reader app's own plan page (the owner, Dec 29, 2026: "this is arise reader but it's telling me about
 *  arise todo"): Reader is free for students and parents, with nothing to pay and nothing to buy. */
function ReaderPlans() {
  const { user } = useAuth();
  const home = !user ? "#/signin" : user.role === "student" ? "#/library" : "#/reader";
  return <main className="min-h-[100dvh] bg-[#f6f7fb] px-4 pb-[max(2rem,env(safe-area-inset-bottom))] pt-[max(1.25rem,var(--sat,env(safe-area-inset-top)))]" data-testid="native-plans-reader">
    <div className="mx-auto max-w-md">
      <a href={home} className="inline-flex min-h-11 items-center gap-2 rounded-xl px-2 text-sm font-semibold text-slate-700 hover:bg-white"><ArrowLeft className="h-4 w-4" />Back</a>
      <section className="mt-3 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
        <h1 className="text-xl font-bold text-slate-950">Arise Reader is free</h1>
        <p className="mt-2 text-[15px] leading-6 text-slate-600">Free for every student and parent. No plan, no card and nothing to pay, ever.</p>
        <ul className="mt-4 space-y-2 text-[15px] text-slate-800">
          <Yes>Every book, story and quiz</Yes>
          <Yes>Points, badges, streaks and rewards</Yes>
          <Yes>Games, avatar worlds and Study Squad</Yes>
          <Yes>Eye gaze mode and read-aloud</Yes>
          <Yes>A parent account that follows up to {PARENT_MAX_CHILDREN} children</Yes>
        </ul>
        <p className="mt-4 text-[13px] leading-5 text-slate-500">Teachers: your school sets up teacher accounts and classes.</p>
      </section>
    </div>
  </main>;
}

export default function NativePlans() {
  if (isReaderApp()) return <ReaderPlans />;
  return <TodoPlans />;
}

function TodoPlans() {
  const { user } = useAuth();
  const home = user?.role === "teacher" || user?.isAdmin ? "#/workhub" : "#/lifehub";
  return <main className="min-h-[100dvh] bg-[#f6f7fb] px-4 pb-[max(2rem,env(safe-area-inset-bottom))] pt-[max(1.25rem,var(--sat,env(safe-area-inset-top)))]" data-testid="native-plans">
    <div className="mx-auto max-w-md">
      <a href={user ? home : "#/signin"} className="inline-flex min-h-11 items-center gap-2 rounded-xl px-2 text-sm font-semibold text-slate-700 hover:bg-white"><ArrowLeft className="h-4 w-4" />Back</a>
      <section className="mt-3 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
        <h1 className="text-xl font-bold text-slate-950">Your plan</h1>
        <p className="mt-2 text-[15px] leading-6 text-slate-600">{NATIVE_NO_PURCHASE}</p>
        <ul className="mt-4 space-y-2 text-[15px] text-slate-800">
          <li className="flex gap-2"><CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />Arise WorkHub and LifeHub are free.</li>
          <li className="flex gap-2"><CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />Calendar, tasks, notes and the built-in sections are always free.</li>
          <li className="flex gap-2"><CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />{ALL_ACCESS.freeAiTries} free tries of the AI, like a calorie count from a photo of your meal.</li>
        </ul>
      </section>
    </div>
  </main>;
}
