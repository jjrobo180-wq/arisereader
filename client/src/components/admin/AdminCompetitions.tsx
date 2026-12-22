// The admin console's Competitions (Dec 22, 2026): make competitions for every student or picked ones, with an end
// date, a goal for everyone and goals for single students, a banner on students' home page and a leaderboard page of
// their own at /#/competitions/<slug>. The rules are in shared/customCompetitions.ts; the server is
// server/timedCompetition.ts.
import { useEffect, useMemo, useState } from "react";
import { CalendarClock, Check, Copy, ExternalLink, Eye, Loader2, Pencil, Plus, Search, Target, Trash2, Trophy, Users, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { API_BASE } from "@/lib/queryClient";
import { BANNER_EMOJIS, BANNER_THEMES, METRICS, metricInfo, metricText, slugify, type BannerTheme, type CompetitionMetric, type CustomCompetition } from "@shared/customCompetitions";
import { BannerChip, CompetitionBanner, GoalBar } from "@/components/competitions/CompetitionBanner";

type Saved = CustomCompetition & { phase: "soon" | "live" | "over"; startText: string; endText: string };
export type CompetitionStudent = { id: number; displayName: string; username: string; teacherName?: string | null; directoryTeacherName?: string | null };
type BoardEntry = { rank: number; tied: boolean; displayName: string; value?: number; goal?: number; goalReached?: boolean };
type Board = { phase: string; entries: BoardEntry[]; competition: { participants?: number; goalsReached?: number; metric?: CompetitionMetric } };

type Draft = {
  title: string; description: string; prize: string;
  startDate: string; startTime: string; endDate: string; endTime: string;
  metric: CompetitionMetric; who: "all" | "picked"; studentIds: number[];
  goal: string; studentGoals: Record<string, string>;
  theme: BannerTheme; emoji: string; headline: string; showBanner: boolean; published: boolean;
};

const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const inDays = (n: number) => { const d = new Date(Date.now() + n * 86400000); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const blank = (): Draft => ({
  title: "", description: "", prize: "", startDate: today(), startTime: "08:00", endDate: inDays(14), endTime: "17:00",
  metric: "points", who: "all", studentIds: [], goal: "", studentGoals: {}, theme: "gold", emoji: "🏆", headline: "", showBanner: true, published: true,
});
const fromSaved = (c: CustomCompetition): Draft => ({
  title: c.title, description: c.description, prize: c.prize, startDate: c.start.date, startTime: c.start.time, endDate: c.end.date, endTime: c.end.time,
  metric: c.metric, who: c.who, studentIds: c.studentIds, goal: c.goal ? String(c.goal) : "",
  studentGoals: Object.fromEntries(Object.entries(c.studentGoals).map(([k, v]) => [k, String(v)])),
  theme: c.banner.theme, emoji: c.banner.emoji, headline: c.banner.headline, showBanner: c.showBanner, published: c.published,
});
const toBody = (d: Draft) => ({
  title: d.title, description: d.description, prize: d.prize, start: { date: d.startDate, time: d.startTime }, end: { date: d.endDate, time: d.endTime },
  metric: d.metric, who: d.who, studentIds: d.studentIds, goal: Number(d.goal) || 0,
  studentGoals: Object.fromEntries(Object.entries(d.studentGoals).filter(([, v]) => Number(v) > 0).map(([k, v]) => [k, Number(v)])),
  banner: { theme: d.theme, emoji: d.emoji, headline: d.headline }, showBanner: d.showBanner, published: d.published,
});
const pageHref = (slug: string) => `${window.location.origin}${window.location.pathname}#/competitions/${slug}`;
const PHASE: Record<string, { label: string; cls: string }> = {
  soon: { label: "Coming up", cls: "bg-sky-500/15 text-sky-600 dark:text-sky-300" },
  live: { label: "On now", cls: "bg-green-500/15 text-green-700 dark:text-green-300" },
  over: { label: "Ended", cls: "bg-muted text-muted-foreground" },
};

export default function AdminCompetitions({ token, students }: { token: string; students: CompetitionStudent[] }) {
  const headers = useMemo(() => ({ Authorization: `Bearer ${token}`, "Content-Type": "application/json" }), [token]);
  const [list, setList] = useState<Saved[] | null>(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<{ slug: string | null; draft: Draft } | null>(null);
  const [viewing, setViewing] = useState<Saved | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  const load = async () => {
    try {
      const r = await fetch(`${API_BASE}/api/admin/competitions`, { headers, cache: "no-store" });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.message || "Competitions could not be loaded.");
      setList(data.competitions || []); setError("");
    } catch (e: any) { setError(e?.message || "Competitions could not be loaded."); setList((l) => l ?? []); }
  };
  useEffect(() => { void load(); }, [headers]);

  const remove = async (slug: string) => {
    const r = await fetch(`${API_BASE}/api/admin/competitions/${encodeURIComponent(slug)}`, { method: "DELETE", headers });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) { setError(data.message || "The competition could not be deleted."); return; }
    setDeleting(null); void load();
  };
  const copy = async (slug: string) => { try { await navigator.clipboard.writeText(pageHref(slug)); setCopied(slug); setTimeout(() => setCopied(null), 1800); } catch { /* the link is on the page too */ } };
  const names = useMemo(() => new Map(students.map((s) => [s.id, s.displayName || s.username])), [students]);

  return (
    <div className="space-y-4" data-testid="admin-competitions">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-black sm:text-2xl">Competitions</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">Make a competition for every student or just the ones you pick. Each has its own leaderboard page, an end date, goals and a banner on its students' home page. Points, quizzes and books only count between its start and its end.</p>
        </div>
        <Button onClick={() => setEditing({ slug: null, draft: blank() })} data-testid="new-competition"><Plus className="mr-1 h-4 w-4" /> New competition</Button>
      </div>
      {error && <p className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-600 dark:text-red-300" role="alert">{error}</p>}
      {list === null ? (
        <div className="flex items-center gap-2 py-10 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading competitions…</div>
      ) : list.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border px-6 py-12 text-center" data-testid="competitions-empty">
          <Trophy className="mx-auto h-10 w-10 text-amber-500" />
          <p className="mt-3 font-bold">No competitions yet</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">Start one for winter break, a reading month or one class. Students see its banner and their progress right away.</p>
          <Button className="mt-4" onClick={() => setEditing({ slug: null, draft: blank() })}><Plus className="mr-1 h-4 w-4" /> New competition</Button>
        </div>
      ) : (
        <ul className="grid gap-4 xl:grid-cols-2" data-testid="competition-cards">
          {list.map((c) => {
            const phase = PHASE[c.phase];
            return (
              <li key={c.slug} className="overflow-hidden rounded-2xl border border-card-border bg-card shadow-sm" data-testid="competition-card">
                <CompetitionBanner title={c.title} banner={c.banner} className="rounded-none" chip={<>
                  <BannerChip>{c.published ? phase.label : "Draft"}</BannerChip>
                  {!c.showBanner && c.published && <BannerChip>No banner</BannerChip>}
                </>} />
                <div className="space-y-2.5 px-4 py-3.5 text-sm">
                  <p className="flex items-start gap-2"><CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" /><span>{c.startText} → {c.endText}</span></p>
                  <p className="flex items-start gap-2"><Users className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" /><span>{c.who === "all" ? "Every student" : `${c.studentIds.length} picked ${c.studentIds.length === 1 ? "student" : "students"}: ${c.studentIds.slice(0, 4).map((id) => names.get(id) || "a student").join(", ")}${c.studentIds.length > 4 ? "…" : ""}`}</span></p>
                  <p className="flex items-start gap-2"><Target className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" /><span>Counts {metricInfo(c.metric).label.toLowerCase()}{c.goal ? ` · goal ${metricText(c.metric, c.goal)}` : ""}{Object.keys(c.studentGoals).length ? ` · ${Object.keys(c.studentGoals).length} own ${Object.keys(c.studentGoals).length === 1 ? "goal" : "goals"}` : ""}</span></p>
                  {c.prize && <p className="flex items-start gap-2"><Trophy className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" /><span>{c.prize}</span></p>}
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button size="sm" variant="outline" onClick={() => setEditing({ slug: c.slug, draft: fromSaved(c) })} data-testid="edit-competition"><Pencil className="mr-1 h-3.5 w-3.5" /> Edit</Button>
                    <Button size="sm" variant="outline" onClick={() => setViewing(c)} data-testid="view-board"><Eye className="mr-1 h-3.5 w-3.5" /> Leaderboard</Button>
                    {c.published && <Button size="sm" variant="outline" asChild><a href={`#/competitions/${c.slug}`} target="_blank" rel="noreferrer"><ExternalLink className="mr-1 h-3.5 w-3.5" /> Open page</a></Button>}
                    {c.published && <Button size="sm" variant="outline" onClick={() => copy(c.slug)}>{copied === c.slug ? <Check className="mr-1 h-3.5 w-3.5" /> : <Copy className="mr-1 h-3.5 w-3.5" />}{copied === c.slug ? "Copied" : "Copy link"}</Button>}
                    {deleting === c.slug ? (
                      <span className="flex items-center gap-1.5">
                        <Button size="sm" variant="destructive" onClick={() => remove(c.slug)} data-testid="confirm-delete">Delete it</Button>
                        <Button size="sm" variant="ghost" onClick={() => setDeleting(null)}>Keep</Button>
                      </span>
                    ) : <Button size="sm" variant="ghost" className="text-red-600 hover:text-red-700" onClick={() => setDeleting(c.slug)}><Trash2 className="mr-1 h-3.5 w-3.5" /> Delete</Button>}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {editing && <Editor slug={editing.slug} initial={editing.draft} students={students} headers={headers} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); void load(); }} />}
      {viewing && <BoardDialog c={viewing} headers={headers} onClose={() => setViewing(null)} />}
    </div>
  );
}

function Editor({ slug, initial, students, headers, onClose, onSaved }: { slug: string | null; initial: Draft; students: CompetitionStudent[]; headers: Record<string, string>; onClose: () => void; onSaved: () => void }) {
  const [d, setD] = useState<Draft>(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [find, setFind] = useState("");
  const [teacher, setTeacher] = useState("");
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));
  const byId = useMemo(() => new Map(students.map((s) => [s.id, s])), [students]);
  const teachers = useMemo(() => [...new Set(students.map((s) => s.teacherName || s.directoryTeacherName || "").filter(Boolean))].sort(), [students]);
  const shown = useMemo(() => {
    const q = find.trim().toLowerCase();
    return students.filter((s) => (!teacher || (s.teacherName || s.directoryTeacherName) === teacher) && (!q || `${s.displayName} ${s.username}`.toLowerCase().includes(q)))
      .sort((a, b) => (a.displayName || a.username).localeCompare(b.displayName || b.username)).slice(0, 200);
  }, [students, find, teacher]);
  const picked = new Set(d.studentIds);
  const toggle = (id: number) => set("studentIds", picked.has(id) ? d.studentIds.filter((x) => x !== id) : [...d.studentIds, id]);
  const pickAllShown = () => set("studentIds", [...new Set([...d.studentIds, ...shown.map((s) => s.id)])]);
  // Students with their own goal: picked ones, or for "every student", the ones the admin adds here.
  const goalPeople = d.who === "picked" ? d.studentIds : Object.keys(d.studentGoals).map(Number);
  const unit = metricInfo(d.metric).unit[1];
  const link = slug ?? slugify(d.title);

  const save = async () => {
    setSaving(true); setError("");
    try {
      const r = await fetch(`${API_BASE}/api/admin/competitions${slug ? `/${encodeURIComponent(slug)}` : ""}`, { method: slug ? "PUT" : "POST", headers, body: JSON.stringify(toBody(d)) });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.message || "The competition could not be saved.");
      onSaved();
    } catch (e: any) { setError(e?.message || "The competition could not be saved."); }
    finally { setSaving(false); }
  };

  const field = "w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground";
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-h-[92dvh] w-[calc(100vw-1rem)] max-w-3xl overflow-y-auto p-4 sm:p-6" data-testid="competition-editor">
        <DialogHeader><DialogTitle>{slug ? "Edit competition" : "New competition"}</DialogTitle></DialogHeader>
        <div className="space-y-5">
          <CompetitionBanner title={d.title} banner={{ theme: d.theme, emoji: d.emoji, headline: d.headline }} chip={<BannerChip>Preview</BannerChip>} />

          <section className="space-y-3">
            <div><Label htmlFor="cmp-title">Name</Label><Input id="cmp-title" value={d.title} maxLength={80} placeholder="Winter Reading Race" onChange={(e) => set("title", e.target.value)} />
              {link && <p className="mt-1 text-xs text-muted-foreground">Its page: /#/competitions/{link}{slug ? "" : " (set when you save)"}</p>}</div>
            <div><Label htmlFor="cmp-desc">What it's about</Label><Textarea id="cmp-desc" value={d.description} maxLength={400} rows={2} placeholder="Read the most over winter break!" onChange={(e) => set("description", e.target.value)} /></div>
            <div><Label htmlFor="cmp-prize">Prize (optional)</Label><Input id="cmp-prize" value={d.prize} maxLength={120} placeholder="A pizza party for the winner" onChange={(e) => set("prize", e.target.value)} /></div>
          </section>

          <section className="grid gap-3 sm:grid-cols-2">
            <div><Label>Starts</Label><div className="flex gap-2"><input type="date" aria-label="Start date" className={field} value={d.startDate} onChange={(e) => set("startDate", e.target.value)} /><input type="time" aria-label="Start time" className={`${field} max-w-[8.5rem]`} value={d.startTime} onChange={(e) => set("startTime", e.target.value)} /></div></div>
            <div><Label>Ends</Label><div className="flex gap-2"><input type="date" aria-label="End date" className={field} value={d.endDate} onChange={(e) => set("endDate", e.target.value)} /><input type="time" aria-label="End time" className={`${field} max-w-[8.5rem]`} value={d.endTime} onChange={(e) => set("endTime", e.target.value)} /></div></div>
            <p className="text-xs text-muted-foreground sm:col-span-2">Times are school time (Mountain). The leaderboard is final at the end.</p>
          </section>

          <section className="space-y-2">
            <Label>What counts</Label>
            <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="What counts">
              {METRICS.map((m) => (
                <button key={m.id} type="button" role="radio" aria-checked={d.metric === m.id} onClick={() => set("metric", m.id)} className={`rounded-xl border px-3 py-2.5 text-left text-sm ${d.metric === m.id ? "border-primary bg-primary/10" : "border-border hover:bg-muted"}`}>
                  <span className="block font-bold">{m.label}</span><span className="block text-xs text-muted-foreground">{m.note}</span>
                </button>
              ))}
            </div>
          </section>

          <section className="space-y-2">
            <Label>Who's in it</Label>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Who's in it">
              {(["all", "picked"] as const).map((w) => (
                <button key={w} type="button" role="radio" aria-checked={d.who === w} onClick={() => set("who", w)} className={`rounded-xl border px-3 py-2 text-sm font-semibold ${d.who === w ? "border-primary bg-primary/10" : "border-border hover:bg-muted"}`}>{w === "all" ? "Every student" : "Students I pick"}</button>
              ))}
            </div>
            {d.who === "picked" && (
              <div className="space-y-2 rounded-xl border border-border p-3" data-testid="student-picker">
                <div className="flex flex-wrap gap-2">
                  <div className="relative min-w-[12rem] flex-1"><Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" /><Input aria-label="Find students" className="pl-8" placeholder="Find a student" value={find} onChange={(e) => setFind(e.target.value)} /></div>
                  {teachers.length > 0 && <select aria-label="Teacher" className={`${field} w-auto`} value={teacher} onChange={(e) => setTeacher(e.target.value)}><option value="">Every class</option>{teachers.map((t) => <option key={t} value={t}>{t}</option>)}</select>}
                  <Button type="button" size="sm" variant="outline" onClick={pickAllShown} disabled={!shown.length}>Pick all {shown.length}</Button>
                  {d.studentIds.length > 0 && <Button type="button" size="sm" variant="ghost" onClick={() => set("studentIds", [])}>Clear</Button>}
                </div>
                <p className="text-xs font-semibold text-muted-foreground">{d.studentIds.length} picked</p>
                <ul className="max-h-56 overflow-y-auto rounded-lg border border-border">
                  {shown.length === 0 && <li className="px-3 py-4 text-center text-sm text-muted-foreground">No students match.</li>}
                  {shown.map((s) => (
                    <li key={s.id}><label className="flex cursor-pointer items-center gap-2.5 px-3 py-2 text-sm hover:bg-muted">
                      <input type="checkbox" checked={picked.has(s.id)} onChange={() => toggle(s.id)} className="h-4 w-4" />
                      <span className="min-w-0 flex-1 truncate font-medium">{s.displayName || s.username}</span>
                      <span className="truncate text-xs text-muted-foreground">{s.teacherName || s.directoryTeacherName || ""}</span>
                    </label></li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          <section className="space-y-2">
            <Label htmlFor="cmp-goal">Goal for everyone (optional)</Label>
            <div className="flex items-center gap-2"><Input id="cmp-goal" type="number" min={0} step="1" inputMode="numeric" className="max-w-[9rem]" value={d.goal} placeholder="None" onChange={(e) => set("goal", e.target.value)} /><span className="text-sm text-muted-foreground">{unit}</span></div>
            <div className="space-y-2 rounded-xl border border-border p-3">
              <p className="text-sm font-semibold">Goals for single students</p>
              <p className="text-xs text-muted-foreground">A student's own goal takes the place of everyone's. Leave it empty to use everyone's.</p>
              {d.who === "all" && <StudentAdder students={students} exclude={new Set(goalPeople)} onAdd={(id) => setD((x) => ({ ...x, studentGoals: { ...x.studentGoals, [String(id)]: x.goal || "" } }))} />}
              {goalPeople.length === 0 ? <p className="text-xs text-muted-foreground">{d.who === "picked" ? "Pick students above first." : "No one has their own goal."}</p> : (
                <ul className="max-h-56 space-y-1.5 overflow-y-auto" data-testid="student-goals">
                  {goalPeople.map((id) => {
                    const s = byId.get(id);
                    return (
                      <li key={id} className="flex items-center gap-2 text-sm">
                        <span className="min-w-0 flex-1 truncate">{s ? s.displayName || s.username : "A student"}</span>
                        <Input aria-label={`Goal for ${s?.displayName || "student"}`} type="number" min={0} inputMode="numeric" className="h-8 max-w-[7rem]" value={d.studentGoals[String(id)] ?? ""} placeholder={d.goal || "None"} onChange={(e) => setD((x) => ({ ...x, studentGoals: { ...x.studentGoals, [String(id)]: e.target.value } }))} />
                        {d.who === "all" && <button type="button" aria-label="Remove their goal" className="rounded p-1 text-muted-foreground hover:bg-muted" onClick={() => setD((x) => { const g = { ...x.studentGoals }; delete g[String(id)]; return { ...x, studentGoals: g }; })}><X className="h-4 w-4" /></button>}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </section>

          <section className="space-y-2">
            <Label>Banner</Label>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Banner colour">
              {(Object.keys(BANNER_THEMES) as BannerTheme[]).map((t) => (
                <button key={t} type="button" role="radio" aria-checked={d.theme === t} aria-label={BANNER_THEMES[t].label} onClick={() => set("theme", t)} className={`h-9 w-14 rounded-lg ring-offset-2 ring-offset-background ${d.theme === t ? "ring-2 ring-primary" : ""}`} style={{ background: `linear-gradient(135deg, ${BANNER_THEMES[t].from}, ${BANNER_THEMES[t].to})` }} />
              ))}
            </div>
            <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Banner emoji">
              {BANNER_EMOJIS.map((e) => <button key={e} type="button" role="radio" aria-checked={d.emoji === e} onClick={() => set("emoji", e)} className={`grid h-9 w-9 place-items-center rounded-lg text-xl ${d.emoji === e ? "bg-primary/15 ring-2 ring-primary" : "hover:bg-muted"}`}>{e}</button>)}
            </div>
            <Input aria-label="Banner headline" value={d.headline} maxLength={100} placeholder="Headline, like: Read 5 books by January 18!" onChange={(e) => set("headline", e.target.value)} />
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4" checked={d.showBanner} onChange={(e) => set("showBanner", e.target.checked)} /> Show the banner on its students' home page (until 3 days after it ends)</label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4" checked={!d.published} onChange={(e) => set("published", !e.target.checked)} /> Keep it as a draft (only you can see it)</label>
          </section>

          {error && <p className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-600 dark:text-red-300" role="alert">{error}</p>}
          <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
            <Button variant="ghost" onClick={onClose}>Cancel</Button>
            <Button onClick={save} disabled={saving} data-testid="save-competition">{saving ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Check className="mr-1 h-4 w-4" />}{slug ? "Save changes" : d.published ? "Start competition" : "Save draft"}</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function StudentAdder({ students, exclude, onAdd }: { students: CompetitionStudent[]; exclude: Set<number>; onAdd: (id: number) => void }) {
  const [q, setQ] = useState("");
  const hits = q.trim() ? students.filter((s) => !exclude.has(s.id) && `${s.displayName} ${s.username}`.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 6) : [];
  return (
    <div className="relative">
      <Input aria-label="Add a student's goal" placeholder="Add a student's own goal: type a name" value={q} onChange={(e) => setQ(e.target.value)} />
      {hits.length > 0 && (
        <ul className="absolute z-10 mt-1 w-full overflow-hidden rounded-lg border border-border bg-popover shadow-lg">
          {hits.map((s) => <li key={s.id}><button type="button" className="w-full px-3 py-2 text-left text-sm hover:bg-muted" onClick={() => { onAdd(s.id); setQ(""); }}>{s.displayName || s.username} <span className="text-xs text-muted-foreground">{s.teacherName || ""}</span></button></li>)}
        </ul>
      )}
    </div>
  );
}

function BoardDialog({ c, headers, onClose }: { c: Saved; headers: Record<string, string>; onClose: () => void }) {
  const [board, setBoard] = useState<Board | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    fetch(`${API_BASE}/api/admin/competitions/${encodeURIComponent(c.slug)}/board`, { headers, cache: "no-store" })
      .then(async (r) => { const data = await r.json().catch(() => ({})); if (!r.ok) throw new Error(data.message || "The leaderboard could not be loaded."); setBoard(data); })
      .catch((e) => setError(e?.message || "The leaderboard could not be loaded."));
  }, [c.slug]);
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-h-[92dvh] w-[calc(100vw-1rem)] max-w-2xl overflow-y-auto p-4 sm:p-6" data-testid="board-dialog">
        <DialogHeader><DialogTitle>{c.title}: leaderboard</DialogTitle></DialogHeader>
        {error ? <p className="text-sm text-red-600" role="alert">{error}</p> : !board ? <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</div> : (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">{PHASE[board.phase]?.label}{c.goal || Object.keys(c.studentGoals).length ? ` · ${board.competition.goalsReached ?? 0} reached their goal` : ""}{!c.published ? " · Draft: students can't see it yet" : ""}</p>
            {board.entries.length === 0 ? <p className="py-6 text-center text-sm text-muted-foreground">{board.phase === "soon" ? "It hasn't started yet." : "No one has scored yet."}</p> : (
              <ol className="divide-y divide-border rounded-xl border border-border">
                {board.entries.map((e, i) => (
                  <li key={i} className="flex items-center gap-3 px-3 py-2 text-sm">
                    <span className="w-8 text-right font-bold tabular-nums text-muted-foreground">{e.tied ? "=" : ""}{e.rank}</span>
                    <div className="min-w-0 flex-1">
                      <div className="flex min-w-0 items-center gap-2"><p className="min-w-0 truncate font-semibold">{e.displayName}</p>{e.goalReached && <span className="shrink-0 rounded-full bg-green-500/15 px-2 py-0.5 text-[11px] font-bold text-green-700 dark:text-green-300">Goal reached</span>}</div>
                      {!!e.goal && <div className="mt-1 max-w-xs"><GoalBar value={e.value ?? 0} goal={e.goal} /></div>}
                    </div>
                    <span className="whitespace-nowrap font-bold tabular-nums">{metricText(c.metric, e.value ?? 0)}{e.goal ? <span className="font-normal text-muted-foreground"> / {e.goal}</span> : null}</span>
                  </li>
                ))}
              </ol>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
