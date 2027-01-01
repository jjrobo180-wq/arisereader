// The admin console's Releases (Dec 22, 2026): see what changed, what the website runs and the To Do app's TestFlight
// builds, and send a build to TestFlight or to App Review with a button, no developer needed (server/releases.ts).
import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, CircleDashed, ExternalLink, Globe, Loader2, PencilLine, RefreshCw, Rocket, Send, Smartphone, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { API_BASE } from "@/lib/queryClient";
import { SITE_PAGES } from "@shared/siteEdits";
import { startFixWords } from "@/components/TextFixes";

type State = "waiting" | "building" | "done" | "failed" | "cancelled";
type Commit = { sha: string; short: string; title: string; author: string; at: string; onWebsite: boolean; inTestflight: boolean };
type Run = { id: number; sha: string; title: string; at: string; url: string; state: State };
type Releases = { ready: boolean; steps?: string[]; website: { commit: string }; commits?: Commit[]; testflight?: Run[]; review?: Run[] };

const when = (iso: string) => { const t = Date.parse(iso); if (!t) return ""; const m = Math.round((Date.now() - t) / 60000); return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric" }); };
const STATE: Record<State, { label: string; cls: string; Icon: typeof CheckCircle2 }> = {
  waiting: { label: "Waiting", cls: "text-slate-500", Icon: CircleDashed },
  building: { label: "Building", cls: "text-sky-600", Icon: Loader2 },
  done: { label: "Done", cls: "text-green-600", Icon: CheckCircle2 },
  failed: { label: "Failed", cls: "text-red-600", Icon: XCircle },
  cancelled: { label: "Replaced by a newer one", cls: "text-slate-500", Icon: CircleDashed },
};

export default function AdminReleases({ token }: { token: string }) {
  const headers = useMemo(() => ({ Authorization: `Bearer ${token}`, "Content-Type": "application/json" }), [token]);
  const [data, setData] = useState<Releases | null>(null);
  const [error, setError] = useState<{ message: string; steps?: string[] } | null>(null);
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState("");
  const [whatsNew, setWhatsNew] = useState("");
  const [confirming, setConfirming] = useState(false);

  const load = async (fresh = false) => {
    try {
      const r = await fetch(`${API_BASE}/api/admin/releases${fresh ? "?fresh=1" : ""}`, { headers, cache: "no-store" });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { setError({ message: d.message || "Releases couldn't be loaded.", steps: d.steps }); return; }
      setData(d); setError(null);
    } catch { setError({ message: "Releases couldn't be loaded. Check your connection." }); }
  };
  useEffect(() => { void load(); const t = setInterval(() => void load(true), 30_000); return () => clearInterval(t); }, [headers]);

  const act = async (path: string, body: object, label: string) => {
    setBusy(label); setNote("");
    try {
      const r = await fetch(`${API_BASE}${path}`, { method: "POST", headers, body: JSON.stringify(body) });
      const d = await r.json().catch(() => ({}));
      setNote(d.message || (r.ok ? "Started." : "That didn't work."));
      if (!r.ok && d.steps) setError({ message: d.message, steps: d.steps });
      setTimeout(() => void load(true), 4000);
    } catch { setNote("That didn't work. Check your connection."); }
    setBusy(""); setConfirming(false);
  };

  const notBuilt = data?.commits?.filter((c) => !c.inTestflight).length ?? 0;
  const notLive = data?.commits?.filter((c) => !c.onWebsite).length ?? 0;
  const latestBuild = data?.testflight?.[0];

  return (
    <div className="space-y-4" data-testid="admin-releases">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-black sm:text-2xl">Releases</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">What changed, what the website runs, and the To Do app's TestFlight builds. Changes go to the website and to TestFlight by themselves; these buttons are for when you want to send one again, or send the app to App Review.</p>
        </div>
        <Button variant="outline" onClick={() => void load(true)}><RefreshCw className="mr-1 h-4 w-4" /> Refresh</Button>
      </div>

      {/* Fix words (components/TextFixes.tsx): starts from here now, with no button floating on every page. */}
      <section className="rounded-2xl border border-card-border bg-card p-4" data-testid="fix-words">
        <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-muted-foreground"><PencilLine className="h-4 w-4" /> Fix words in the app</p>
        <p className="mt-1 text-sm text-muted-foreground">Tap Start, go to any page, tap the words you want to change and type what they should say. It changes for everyone, in every app. Tap Done fixing when you're finished.</p>
        <Button className="mt-3" variant="outline" onClick={startFixWords} data-testid="fix-words-start">Start fixing words</Button>
      </section>

      {/* The website editor (shared/siteEdits.ts): each landing page opens with ?edit, changed on the page itself. */}
      <section className="rounded-2xl border border-card-border bg-card p-4" data-testid="edit-website">
        <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-muted-foreground"><PencilLine className="h-4 w-4" /> Edit your website</p>
        <p className="mt-1 text-sm text-muted-foreground">Open a page to change it right on the page: click words to retype them, change links and pictures, move, hide or add sections, then Save. It's live for everyone at once, with Undo.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {Object.entries(SITE_PAGES).map(([key, p]) => <a key={key} href={`${p.url}?edit`} target="_blank" rel="noreferrer" className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-border px-3 text-sm font-semibold hover:bg-muted">{p.label}<ExternalLink className="h-3.5 w-3.5" /></a>)}
        </div>
      </section>

      {error && (
        <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm" role="alert" data-testid="releases-setup">
          <p className="font-bold">{error.message}</p>
          {error.steps && <ol className="mt-2 list-decimal space-y-1 pl-5 text-muted-foreground">{error.steps.map((s) => <li key={s}>{s}</li>)}</ol>}
        </div>
      )}
      {data && !data.ready && (
        <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm" data-testid="releases-setup">
          <p className="font-bold">One-time setup: the server needs a GitHub token to start builds.</p>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-muted-foreground">{data.steps?.map((s) => <li key={s}>{s}</li>)}</ol>
          <p className="mt-2 text-muted-foreground">Then come back here: the buttons work right away.</p>
        </div>
      )}
      {!data && !error && <div className="flex items-center gap-2 py-10 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading releases…</div>}

      {data?.ready && <>
        <div className="grid gap-3 md:grid-cols-3">
          <section className="rounded-2xl border border-card-border bg-card p-4">
            <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-muted-foreground"><Globe className="h-4 w-4" /> Website</p>
            <p className="mt-2 text-lg font-black">{notLive ? `${notLive} ${notLive === 1 ? "change" : "changes"} on the way` : "Up to date"}</p>
            <p className="mt-1 text-xs text-muted-foreground">Running {data.website.commit.slice(0, 7)}. A change goes live a few minutes after it's saved.</p>
          </section>
          <section className="rounded-2xl border border-card-border bg-card p-4">
            <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-muted-foreground"><Smartphone className="h-4 w-4" /> TestFlight</p>
            <p className="mt-2 text-lg font-black">{latestBuild ? STATE[latestBuild.state].label : "No builds yet"}</p>
            <p className="mt-1 text-xs text-muted-foreground">{notBuilt ? `${notBuilt} ${notBuilt === 1 ? "change isn't" : "changes aren't"} in a finished build yet.` : "Every change is in a finished build."}</p>
            <Button className="mt-3 w-full" disabled={!!busy} onClick={() => void act("/api/admin/releases/testflight", {}, "tf")} data-testid="release-testflight">{busy === "tf" ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Rocket className="mr-1 h-4 w-4" />} Send to TestFlight</Button>
          </section>
          <section className="rounded-2xl border border-card-border bg-card p-4">
            <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-muted-foreground"><Send className="h-4 w-4" /> App Store</p>
            <Textarea aria-label="What's New in This Version" className="mt-2" rows={3} maxLength={4000} placeholder="What's New in This Version (blank: the saved text)" value={whatsNew} onChange={(e) => setWhatsNew(e.target.value)} />
            <div className="mt-2 flex flex-wrap gap-2">
              <Button variant="outline" size="sm" disabled={!!busy} onClick={() => void act("/api/admin/releases/review", { mode: "check" }, "check")}>Check listing</Button>
              {confirming
                ? <><Button size="sm" variant="destructive" disabled={!!busy} onClick={() => void act("/api/admin/releases/review", { mode: "submit", confirm: "submit", whatsNew }, "submit")} data-testid="release-submit-confirm">Yes, send to App Review</Button><Button size="sm" variant="ghost" onClick={() => setConfirming(false)}>Cancel</Button></>
                : <Button size="sm" disabled={!!busy} onClick={() => setConfirming(true)} data-testid="release-submit">Submit for App Review</Button>}
            </div>
            <p className="mt-2 text-xs text-muted-foreground">Sends the newest finished TestFlight build. Apple usually answers within a day or two.</p>
          </section>
        </div>
        {note && <p className="rounded-xl border border-border bg-muted/40 px-3 py-2 text-sm" role="status">{note}</p>}

        <div className="grid gap-4 lg:grid-cols-2">
          <section className="rounded-2xl border border-card-border bg-card">
            <h2 className="border-b border-border px-4 py-3 text-base font-bold">Latest changes</h2>
            <ul className="divide-y divide-border" data-testid="release-commits">
              {(data.commits || []).map((c) => (
                <li key={c.sha} className="px-4 py-2.5 text-sm">
                  <p className="font-semibold [overflow-wrap:anywhere]">{c.title}</p>
                  <p className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-muted-foreground"><span>{when(c.at)}</span><span className={c.onWebsite ? "text-green-600" : ""}>{c.onWebsite ? "On the website" : "Going live"}</span><span className={c.inTestflight ? "text-green-600" : ""}>{c.inTestflight ? "In TestFlight" : "Not in TestFlight yet"}</span></p>
                </li>
              ))}
            </ul>
          </section>
          <section className="space-y-4">
            {([["TestFlight builds", data.testflight], ["App Store checks and submissions", data.review]] as const).map(([title, runs]) => (
              <div key={title} className="rounded-2xl border border-card-border bg-card">
                <h2 className="border-b border-border px-4 py-3 text-base font-bold">{title}</h2>
                {!runs?.length ? <p className="px-4 py-4 text-sm text-muted-foreground">None yet.</p> : (
                  <ul className="divide-y divide-border">
                    {runs.map((r) => { const s = STATE[r.state]; return (
                      <li key={r.id} className="flex items-start gap-3 px-4 py-2.5 text-sm">
                        <s.Icon className={`mt-0.5 h-4 w-4 shrink-0 ${s.cls} ${r.state === "building" ? "animate-spin" : ""}`} aria-hidden />
                        <div className="min-w-0 flex-1"><p className="font-semibold [overflow-wrap:anywhere]">{r.title}</p><p className="text-xs text-muted-foreground"><span className={s.cls}>{s.label}</span> · {when(r.at)}</p></div>
                        {r.url && <a href={r.url} target="_blank" rel="noreferrer" className="shrink-0 rounded-lg p-1.5 text-muted-foreground hover:bg-muted" aria-label="Open the details on GitHub"><ExternalLink className="h-4 w-4" /></a>}
                      </li>
                    ); })}
                  </ul>
                )}
              </div>
            ))}
          </section>
        </div>
      </>}
    </div>
  );
}
