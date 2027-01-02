// arisetodo.com/tv: sign in Arise Duo on an Apple TV, or Todo Super App on Apple Vision Pro (native/duo-vision), by typing
// the code it shows (server/tvLink.ts).
// Signed out, it sends you to sign in first and back here.
import { useEffect, useState, type FormEvent } from "react";
import { Tv, Check } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { API_BASE } from "@/lib/queryClient";
import { kindlePairFromAddress, tvCodeFromAddress } from "@/lib/tvCode";

/** A Kindle's "Show me" code, scanned from its fridge screen (server/kindleLink.ts): show my day on it now, or just add
 *  me to it so I can tap my face next time. */
function KindleShowMe({ pair }: { pair: string }) {
  const { user, token } = useAuth();
  const [info, setInfo] = useState<{ name: string; added: boolean; minutes: number; owner: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState("");
  const [error, setError] = useState("");
  const call = async (path: string) => {
    const res = await fetch(`${API_BASE}/api/kindle-link/${path}`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ pair }) });
    const body = await res.json().catch(() => null);
    if (!res.ok) throw new Error(body?.message || "That didn't work. Please try again.");
    return body;
  };
  useEffect(() => { if (user && token) call("pair").then(setInfo).catch((e) => setError(e.message)); }, [user?.id, token, pair]);
  const go = async (show: boolean) => {
    setBusy(true); setError("");
    try {
      const b = await call(show ? "show" : "join");
      setDone(show ? `Your day is on ${b.name} now, for ${b.minutes} minutes. Then it goes back to the family screen.` : `You're on ${b.name}. Next time, tap your face on its screen, or scan the code again.`);
    } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };
  return (
    <main className="min-h-screen bg-[#f6f7fc] px-4 py-16 text-slate-900">
      <div className="mx-auto max-w-md rounded-3xl bg-white p-8 shadow-sm ring-1 ring-slate-200">
        <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-900 text-white"><Tv size={28} /></div>
        {!user ? (
          <>
            <h1 className="text-2xl font-bold">Show your day on the Kindle</h1>
            <p className="mt-2 text-slate-600">Sign in first, then you'll come right back here.</p>
            <a className="mt-6 inline-flex rounded-xl bg-slate-900 px-5 py-3 font-semibold text-white" href="#/signin" onClick={() => { try { sessionStorage.setItem("tv_link_code", `k:${pair}`); } catch { /* comes back without it */ } }}>Sign in</a>
          </>
        ) : done ? (
          <div className="flex items-start gap-3 rounded-2xl bg-emerald-50 p-4 text-emerald-900"><Check className="mt-0.5 shrink-0" /><p>{done}</p></div>
        ) : (
          <>
            <h1 className="text-2xl font-bold">{info ? `Show your day on ${info.name}?` : "One moment…"}</h1>
            <p className="mt-2 text-slate-600">{info?.owner ? "This is your Kindle. Showing your day brings back its own screen." : `Your to-dos, calendar and lists show on it for ${info?.minutes ?? 5} minutes, then it goes back to the family screen. Signed in as `}{!info?.owner && <b>{user.displayName || user.username}</b>}</p>
            {error && <p className="mt-3 text-sm text-red-600" role="alert">{error}</p>}
            <button disabled={busy || !info} onClick={() => go(true)} className="mt-6 w-full rounded-xl bg-slate-900 px-5 py-3.5 font-semibold text-white disabled:opacity-40">{busy ? "One moment…" : "Show my day"}</button>
            {info && !info.added && <button disabled={busy} onClick={() => go(false)} className="mt-3 w-full rounded-xl bg-slate-100 px-5 py-3.5 font-semibold text-slate-900 disabled:opacity-40">Just add me to this Kindle</button>}
            <p className="mt-4 text-xs text-slate-500">You can set a PIN, or take yourself off this Kindle, in the Kindle Fridge Screen plugin (Connect).</p>
          </>
        )}
      </div>
    </main>
  );
}

export default function TvLink() {
  const pair = kindlePairFromAddress(window.location);
  if (pair) return <KindleShowMe pair={pair} />;
  return <TvCodeLink />;
}

function TvCodeLink() {
  const { user, token } = useAuth();
  const [code, setCode] = useState(() => tvCodeFromAddress(window.location));
  const [scanned] = useState(() => tvCodeFromAddress(window.location).length === 6);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  const send = async (e: FormEvent) => {
    e.preventDefault();
    setError(""); setBusy(true);
    try {
      const res = await fetch(`${API_BASE}/api/tv-link/approve`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ code }) });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.message || "That didn't work. Please try again.");
      setDone(true);
    } catch (err: any) {
      setError(err?.message || "That didn't work. Please try again.");
    } finally { setBusy(false); }
  };

  return (
    <main className="min-h-screen bg-[#f6f7fc] px-4 py-16 text-slate-900">
      <div className="mx-auto max-w-md rounded-3xl bg-white p-8 shadow-sm ring-1 ring-slate-200">
        <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-900 text-white"><Tv size={28} /></div>
        <h1 className="text-2xl font-bold">Sign in your Apple TV, Vision Pro or Kindle</h1>
        {!user ? (
          <>
            <p className="mt-2 text-slate-600">Sign in here first, then type the code your TV, Vision Pro or Kindle is showing.</p>
            <a className="mt-6 inline-flex rounded-xl bg-slate-900 px-5 py-3 font-semibold text-white" href="#/signin" onClick={() => { try { sessionStorage.setItem("tv_link_code", code); } catch { /* comes back without the code */ } }}>Sign in</a>
          </>
        ) : done ? (
          <div className="mt-4 flex items-start gap-3 rounded-2xl bg-emerald-50 p-4 text-emerald-900">
            <Check className="mt-0.5 shrink-0" />
            <p>Your device is signed in as <b>{user.displayName || user.username}</b>. It will show your day in a moment.</p>
          </div>
        ) : (
          <form onSubmit={send}>
            {scanned && <p className="mt-2 font-semibold text-slate-900">The code is filled in. Tap the button to sign in the device.</p>}
            <p className="mt-2 text-slate-600">Open Todo Super App or Cooked on your Apple TV, Todo Super App on Apple Vision Pro, or arisetodo.com/kindle on a Kindle, and type the code it shows. You're signing it in as <b>{user.displayName || user.username}</b>.</p>
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6))}
              inputMode="text" autoCapitalize="characters" autoComplete="one-time-code" aria-label="Code from your TV or Vision Pro"
              placeholder="K7QX2M"
              className="mt-6 w-full rounded-2xl border border-slate-300 px-4 py-4 text-center font-mono text-3xl tracking-[0.4em] outline-none focus:border-slate-900"
            />
            {error && <p className="mt-3 text-sm text-red-600" role="alert">{error}</p>}
            <button disabled={busy || code.length !== 6} className="mt-5 w-full rounded-xl bg-slate-900 px-5 py-3 font-semibold text-white disabled:opacity-40">
              {busy ? "Signing in…" : "Sign in the device"}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
