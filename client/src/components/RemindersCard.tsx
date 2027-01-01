// Reminders and streaks (server/autoNotify.ts): the automatic notifications Arise sends, like Duolingo's daily
// reminder, a streak about to end, tips for new people and a weekly recap. Each person can turn them off here, in
// every hub's Notifications (Apple asks that a person can always say no). Kept with the account, so on every device.
import { useEffect, useState, type ComponentType, type ReactNode } from "react";
import { useAuth } from "@/context/AuthContext";
import { API_BASE } from "@/lib/queryClient";

type Frame = ComponentType<{ eyebrow?: string; title: string; children: ReactNode }>;

const ABOUT = {
  reminders: { path: "/api/me/reminders", title: "Reminders and streaks", testId: "reminders", words: "A daily reminder when you haven't opened the app, a heads-up before a streak ends, a few tips when you're new, and a weekly recap. Never more than two a day, never at night." },
  // server/emailCampaigns.ts: the same switch as Unsubscribe in those emails.
  emails: { path: "/api/me/emails", title: "News and tips by email", testId: "news-emails", words: "Now and then, what's new and how to get more from the app. Emails about your account, like sign-in codes and receipts, always come." },
} as const;
export default function RemindersCard({ Frame }: { Frame: Frame }) {
  return <><FromArise Frame={Frame} about={ABOUT.reminders} /><FromArise Frame={Frame} about={ABOUT.emails} /></>;
}

function FromArise({ Frame, about }: { Frame: Frame; about: (typeof ABOUT)[keyof typeof ABOUT] }) {
  const { token } = useAuth();
  const [on, setOn] = useState<boolean | null>(null);
  const [err, setErr] = useState("");
  const headers = { ...(token ? { Authorization: `Bearer ${token}` } : {}), "Content-Type": "application/json" };
  useEffect(() => {
    let live = true;
    fetch(`${API_BASE}${about.path}`, { headers }).then((r) => r.json()).then((b) => { if (live) setOn(b?.on !== false); }).catch(() => { if (live) setOn(true); });
    return () => { live = false; };
  }, [token]); // eslint-disable-line react-hooks/exhaustive-deps
  async function change(next: boolean) {
    const was = on;
    setOn(next); setErr("");
    try { const r = await fetch(`${API_BASE}${about.path}`, { method: "PUT", headers, body: JSON.stringify({ on: next }) }); if (!r.ok) throw new Error(); }
    catch { setOn(was); setErr("Couldn't save. Try again in a minute."); }
  }
  return <Frame eyebrow="From Arise" title={about.title}>
    <div className="flex items-start justify-between gap-3" data-testid={`${about.testId}-card`}>
      <p className="text-sm text-slate-600">{about.words}</p>
      <button type="button" role="switch" aria-checked={!!on} aria-label={about.title} disabled={on === null} onClick={() => change(!on)} data-testid={`${about.testId}-toggle`}
        className={`relative h-7 w-12 shrink-0 rounded-full transition disabled:opacity-50 ${on ? "bg-emerald-600" : "bg-slate-300"}`}>
        <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${on ? "left-[22px]" : "left-0.5"}`} />
      </button>
    </div>
    {err && <p className="mt-2 text-sm text-rose-700">{err}</p>}
  </Frame>;
}
