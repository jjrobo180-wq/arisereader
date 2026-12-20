// The reminders switch inside the Todo Super App iPhone app (lib/nativeReminders.ts), in place of the
// website's Web Push steps (which ask to add the site to the Home Screen and can't work in the app).
import { useEffect, useState } from "react";
import { Bell, BellOff, Check, Loader2, Volume2, VolumeX } from "lucide-react";
import { nativeRemindersAvailable, nativeRemindersOn, nativeSoundOn, nativeSoundFile, REMINDER_SOUNDS, setNativeSoundFile, sendNativeTest, setNativeSound, turnOffNativeReminders, turnOnNativeReminders, type ReminderKind } from "@/lib/nativeReminders";
import { applePushAvailable, applePushProblem, applePushReady, ensureApplePush, sendAppleTest } from "@/lib/applePush";

// "Send a test" goes through the server and Apple when this iPhone is signed up for Apple push, so a
// test that shows up proves the whole path. Otherwise it falls back to one scheduled on the phone and
// says plainly that server notifications aren't connected.
async function sendTest(): Promise<string> {
  let why = "";
  // Not signed up yet in this launch: sign up now and wait for it, instead of giving up at once.
  if (await ensureApplePush()) {
    try {
      if (await sendAppleTest() > 0) return "Apple accepted a test from the server. It should show in a few seconds.";
      why = "Apple didn't accept the server's test.";
    } catch (e: any) { why = String(e?.message || "").replace(/^\d+:\s*/, "").replace(/^\{"message":"(.*)"\}$/, "$1") || "The server's test didn't go through."; }
  } else why = applePushProblem() || "This iPhone couldn't sign up with the server for notifications.";
  await sendNativeTest();
  return `${why} A test from this iPhone will show in a few seconds instead.`;
}

export default function NativeRemindersPanel({ kind, onChange, buttonClass, ghostClass }: { kind: ReminderKind; onChange?: (on: boolean) => void; buttonClass: string; ghostClass: string }) {
  const [on, setOn] = useState(() => nativeRemindersOn(kind));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [sound, setSound] = useState(nativeSoundOn);
  const [file, setFile] = useState(nativeSoundFile);
  const what = kind === "life" ? "a morning summary, heads-ups before tasks and events, bills, water, meals, workouts and more" : "a morning summary and heads-ups before events, meetings and to-dos";
  // Alerts from other people (a nudge, a new to-do, a test) come from the server, so this iPhone has to be
  // signed up there too. Checked whenever reminders are on, and said plainly, with a way to try again.
  const [link, setLink] = useState<"checking" | "ok" | "problem">(() => (applePushReady() ? "ok" : "checking"));
  const connect = async () => {
    setLink("checking");
    const ok = await ensureApplePush().catch(() => false);
    setLink(ok ? "ok" : "problem");
    window.dispatchEvent(new Event("arise:push-linked"));
    return ok;
  };
  useEffect(() => { if (on && applePushAvailable()) void connect(); }, [on]); // eslint-disable-line react-hooks/exhaustive-deps
  const run = async (fn: () => Promise<void>, done: string, next?: boolean) => {
    setBusy(true); setMessage("");
    try { await fn(); if (next !== undefined) { setOn(next); onChange?.(next); } setMessage(done); }
    catch (e: any) { setMessage(e?.message || "That didn't work. Try again."); }
    finally { setBusy(false); }
  };
  const runTest = async () => {
    setBusy(true); setMessage("");
    try { setMessage(await sendTest()); }
    catch (e: any) { setMessage(e?.message || "That didn't work. Try again."); }
    finally { setBusy(false); }
  };
  return <div className="space-y-3 text-sm leading-6 text-slate-600" data-testid={`native-reminders-${kind}`}>
    {!nativeRemindersAvailable() ? <p>Reminders need the newest version of Todo Super App. Update the app, then come back here.</p>
      : on ? <>
        <p className="font-semibold text-emerald-700">Reminders are on for this iPhone.</p>
        <p className="text-xs text-slate-500">One switch for LifeHub and WorkHub. They follow the choices below and update whenever either hub changes.</p>
        {applePushAvailable() && <div className="flex flex-wrap items-center gap-2 text-xs" data-testid="native-push-link" data-state={link}>
          {link === "checking" && <span className="flex items-center gap-1.5 text-slate-500"><Loader2 size={13} className="animate-spin" /> Connecting this iPhone for alerts from other people…</span>}
          {link === "ok" && <span className="flex items-center gap-1.5 font-semibold text-emerald-700"><Check size={13} /> This iPhone also gets alerts from other people.</span>}
          {link === "problem" && <>
            <span className="font-semibold text-rose-600">{applePushProblem() || "This iPhone isn't connected for alerts from other people yet."}</span>
            <button type="button" onClick={() => void connect()} className={ghostClass} data-testid="native-push-retry">Connect this iPhone</button>
          </>}
        </div>}
        {sound && <div role="radiogroup" aria-label="Reminder sound" className="flex flex-wrap gap-2" data-testid="native-reminder-sounds">
          {REMINDER_SOUNDS.map((x) => <button key={x.file} type="button" role="radio" aria-checked={file === x.file} onClick={() => { setNativeSoundFile(x.file); setFile(x.file); setMessage(`Sound: ${x.name}. Tap “Send a test” to hear it.`); }}
            className={`min-h-10 rounded-full border px-3.5 text-sm font-bold ${file === x.file ? "border-violet-500 bg-violet-600 text-white" : "border-slate-200 bg-white text-slate-700"}`}>{x.name}</button>)}
        </div>}
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => void runTest()} disabled={busy} className={ghostClass}>{busy ? <Loader2 size={15} className="animate-spin" /> : <Bell size={15} />} Send a test</button>
          <button type="button" onClick={() => { const next = !sound; setNativeSound(next); setSound(next); setMessage(next ? "Reminders will make a sound." : "Reminders are silent now."); }} disabled={busy} className={ghostClass} aria-pressed={sound} data-testid="native-reminder-sound">{sound ? <VolumeX size={15} /> : <Volume2 size={15} />} {sound ? "Mute sound" : "Turn sound on"}</button>
          <button type="button" onClick={() => void run(() => turnOffNativeReminders(kind), "Reminders are off for this iPhone.", false)} disabled={busy} className={ghostClass}><BellOff size={15} /> Turn off</button>
        </div>
      </> : <>
        <p>Turn reminders on for this iPhone: {what}.</p>
        <button type="button" onClick={() => void run(() => turnOnNativeReminders(kind), "Reminders are on. Tap “Send a test” to see one.", true)} disabled={busy} className={buttonClass}>{busy ? <Loader2 size={16} className="animate-spin" /> : <Bell size={16} />} Turn on reminders</button>
      </>}
    {message && <p role="status" className="rounded-xl bg-slate-50 px-3 py-2 text-slate-700">{message}</p>}
  </div>;
}
