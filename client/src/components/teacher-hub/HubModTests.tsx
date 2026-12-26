// Arise WorkHub: IEP → Modified tests. Every upcoming test in the classes the teacher pushes in to (marked in Minutes
// on a class's page), each with the class and its students, the original test and the class teacher's documents, and
// what's made from it with AI: a modified copy (scaffolded, simpler wording, fewer choices…), a study guide and practice.
// Each opens in the worksheet studio to check, change and print with its answer key. Rules: shared/modTests.ts.
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, CalendarDays, Check, ChevronRight, FileCheck2, FileText, Link2, Loader2, Paperclip, Plus, Printer, Sparkles, Trash2, Upload, Users, X } from "lucide-react";
import {
  DEFAULT_STYLES, FILE_ROLES, MOD_KINDS, MOD_LIMITS, MOD_STYLES, accommodationsFor, classFields, cleanModTests, daysUntil, isOriginal, madeName, newModTest, readiness, sortTests, testsBytes,
  type ModClass, type ModFile, type ModKind, type ModMade, type ModStyle, type ModTest,
} from "@shared/modTests";
import { cleanDriveFiles, driveBytesUsed } from "@shared/driveApp";
import { cleanWorksheet, type GenWorksheet } from "@shared/lessonPlanner";
import type { Workspace } from "@shared/teacherHub";
import { API_BASE } from "@/lib/queryClient";
import { pdfsForAi } from "@/lib/pdfPages";
import { printHtml, worksheetHtml } from "@/lib/lessonExport";
import { MakeQuizButton } from "@/components/OnlineQuizzes";
import { useClassGroups } from "./HubClassMinutes";
import { WorksheetStudio } from "./HubWorksheet";
import { askLessonAi } from "./HubLessonParts";

type Setter = React.Dispatch<React.SetStateAction<Workspace>>;
/** Opens IEP → Modified tests (from Minutes), at one test when an id is given. */
export const OPEN_MOD_TESTS = "arise:open-mod-tests";
export const openModTests = (testId?: string) => window.dispatchEvent(new CustomEvent(OPEN_MOD_TESTS, { detail: { testId: testId ?? null } }));

const longDay = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });
const shortDay = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
const whenWords = (d: string, today: string) => { const n = daysUntil(d, today); return n === 0 ? "Today" : n === 1 ? "Tomorrow" : n < 0 ? `${-n} days ago` : n < 7 ? `In ${n} days` : `In ${Math.round(n / 7)} week${Math.round(n / 7) === 1 ? "" : "s"}`; };
const field = "min-h-11 w-full rounded-2xl border border-slate-200 bg-white px-3.5 text-[15px] text-slate-950 outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100";
const label = "mb-1 block text-xs font-bold uppercase tracking-wider text-slate-500";
const card = "rounded-3xl border border-slate-200 bg-white p-4 shadow-sm";
const chip = (on: boolean) => `inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3.5 text-sm font-semibold transition ${on ? "border-indigo-600 bg-indigo-600 text-white" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"}`;
const btn = "inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl px-4 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-50";
/** "Block 2 · Ms. Lee": the class, and its teacher when the class's name doesn't already say it. */
const classLine = (t: Pick<ModTest, "classTitle" | "teacher">) => [t.classTitle, t.teacher && !t.classTitle.toLowerCase().includes(t.teacher.toLowerCase()) ? t.teacher : ""].filter(Boolean).join(" · ") || "No class";
const IS_PHOTO = /\.(png|jpe?g|webp|heic)$/i;

/** A file as the AI reads it: a photo shrunk to a picture, anything else as its bytes. */
async function blobToBase64(b: Blob): Promise<string> {
  return await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).replace(/^data:[^,]*,/, "")); r.onerror = () => no(new Error("read failed")); r.readAsDataURL(b); });
}
async function shrinkPhoto(b: Blob): Promise<string> {
  const url = URL.createObjectURL(b);
  try {
    const img: HTMLImageElement = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error("bad image")); i.src = url; });
    const k = Math.min(1, 1800 / Math.max(img.width, img.height));
    const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.85);
  } finally { URL.revokeObjectURL(url); }
}
/** Files picked this visit, kept in memory so the AI doesn't download them again. */
const picked = new Map<string, Blob>();

export function ModTestsPage({ workspace, setWorkspace, makeId, today, token, studentName = "", openId = null, onOpened }: {
  workspace: Workspace; setWorkspace: Setter; makeId: () => string; today: string; token: string | null;
  /** The student picked at the top of the IEP page: only their tests. */ studentName?: string;
  /** A test to open (from Minutes). */ openId?: string | null; onOpened?: () => void;
}) {
  const all = useMemo(() => cleanModTests((workspace as any).modTests), [(workspace as any).modTests]);
  const tests = studentName ? all.filter((t) => t.students.includes(studentName)) : all;
  const { upcoming, past } = sortTests(tests, today);
  const [open, setOpen] = useState<string | null>(openId);
  const [adding, setAdding] = useState(false);
  const [showPast, setShowPast] = useState(false);
  useEffect(() => { if (openId) { setOpen(openId); onOpened?.(); } }, [openId]); // eslint-disable-line react-hooks/exhaustive-deps
  const groups = useClassGroups(workspace, today);
  const save = (t: ModTest) => setWorkspace((w) => {
    const list = cleanModTests((w as any).modTests);
    const next = list.some((x) => x.id === t.id) ? list.map((x) => (x.id === t.id ? { ...t, updatedAt: new Date().toISOString() } : x)) : [t, ...list];
    return { ...w, modTests: next } as Workspace;
  });
  const remove = (t: ModTest) => {
    setWorkspace((w) => ({ ...w, modTests: cleanModTests((w as any).modTests).filter((x) => x.id !== t.id) } as Workspace));
    for (const f of t.files) if (f.path && token) void fetch(`${API_BASE}/api/lifehub/drive/delete`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ path: f.path }) }).catch(() => {});
    setOpen(null);
  };
  const current = open ? all.find((t) => t.id === open) : null;
  if (current) return <TestDetail key={current.id} test={current} workspace={workspace} save={save} remove={remove} onBack={() => setOpen(null)} today={today} token={token} makeId={makeId} groups={groups} othersBytes={testsBytes(all.filter((x) => x.id !== current.id))} />;

  return (
    <div className="space-y-4" data-testid="modtests">
      <section className="rounded-[1.75rem] bg-gradient-to-br from-slate-950 via-indigo-950 to-indigo-800 p-5 text-white">
        <p className="text-[11px] font-bold uppercase tracking-[.18em] text-white/55">Modified tests</p>
        <h3 className="mt-1 text-2xl font-extrabold tracking-tight">{upcoming.length ? `${upcoming.length} ${upcoming.length === 1 ? "test" : "tests"} coming up` : "No tests coming up"}</h3>
        <p className="mt-1 max-w-xl text-sm text-white/75">Mark a test from a class in Minutes, or add one here. Add the original test and the teacher's documents, then make modified copies, study guides and practice to print.</p>
        <button type="button" onClick={() => setAdding(true)} className={`${btn} mt-4 bg-white text-slate-950 hover:bg-white/90`} data-testid="modtest-add"><Plus className="h-4 w-4" /> Add a test</button>
      </section>
      {adding && <AddTest groups={groups} today={today} onCancel={() => setAdding(false)} onSave={(t) => { save(t); setAdding(false); setOpen(t.id); }} makeId={makeId} />}

      {!upcoming.length && !adding ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white px-5 py-10 text-center">
          <FileCheck2 className="mx-auto h-8 w-8 text-slate-400" aria-hidden />
          <p className="mt-2 text-base font-bold text-slate-900">Nothing to modify yet</p>
          <p className="mx-auto mt-1 max-w-sm text-sm text-slate-600">In Minutes, open a class and tap “Mark a test”. It shows up here with the class's students.</p>
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2" data-testid="modtest-list">{upcoming.map((t) => <li key={t.id}><TestCard t={t} today={today} onOpen={() => setOpen(t.id)} /></li>)}</ul>
      )}

      {past.length > 0 && (
        <section>
          <button type="button" onClick={() => setShowPast(!showPast)} className="flex min-h-11 items-center gap-2 px-1 text-sm font-bold text-slate-600" aria-expanded={showPast} data-testid="modtest-past-toggle">
            <ChevronRight className={`h-4 w-4 transition ${showPast ? "rotate-90" : ""}`} /> Past tests ({past.length})
          </button>
          {showPast && <ul className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">{past.map((t) => <li key={t.id}><TestCard t={t} today={today} onOpen={() => setOpen(t.id)} /></li>)}</ul>}
        </section>
      )}
    </div>
  );
}

function TestCard({ t, today, onOpen }: { t: ModTest; today: string; onOpen: () => void }) {
  const r = readiness(t), n = daysUntil(t.date, today);
  return (
    <button type="button" onClick={onOpen} className="group flex w-full items-start gap-3 rounded-3xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md" data-testid="modtest-card">
      <span className={`flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-2xl ${n <= 2 && !t.given ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-800"}`} aria-hidden>
        <span className="text-[10px] font-bold uppercase">{new Date(`${t.date}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", timeZone: "UTC" })}</span>
        <span className="text-xl font-extrabold leading-none">{Number(t.date.slice(8))}</span>
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[16px] font-extrabold text-slate-950">{t.title}</span>
        <span className="block truncate text-sm text-slate-600">{classLine(t)}</span>
        <span className="mt-2 flex flex-wrap items-center gap-1.5 text-xs font-semibold">
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-700">{whenWords(t.date, today)}</span>
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-slate-700"><Users className="h-3 w-3" />{t.students.length}</span>
          <span className={`rounded-full px-2 py-0.5 ${r.ready ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-900"}`}>{r.word}</span>
        </span>
      </span>
      <ChevronRight className="mt-1 h-5 w-5 shrink-0 text-slate-300 group-hover:text-slate-500" aria-hidden />
    </button>
  );
}

type Group = ReturnType<typeof useClassGroups>[number];
const groupName = (g: Group) => [g.title, g.label].filter(Boolean).join(" · ");
const rosterOf = (g: Group | undefined) => [...new Set((g?.students ?? []).map((s) => s.student))];

/** A new test: which class, what it's called, the day. */
export function AddTest({ groups, today, onSave, onCancel, makeId, fixedKey, startDate }: {
  groups: Group[]; today: string; onSave: (t: ModTest) => void; onCancel: () => void; makeId: () => string;
  /** From a class's page in Minutes: that class, no picking. */ fixedKey?: string; startDate?: string;
}) {
  // One class or more: when two classes take the same test, it's marked once for both (Dec 1, 2026).
  const [keys, setKeys] = useState<string[]>(() => { const k = fixedKey ?? groups[0]?.key ?? ""; return k ? [k] : []; });
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(startDate && startDate >= today ? startDate : today);
  const picks = keys.map((k) => groups.find((x) => x.key === k)).filter(Boolean) as Group[];
  const g = picks[0];
  const roster = [...new Set(picks.flatMap((x) => rosterOf(x)))];
  const ok = !!title.trim() && /^\d{4}-\d{2}-\d{2}$/.test(date);
  const make = () => newModTest({ id: makeId(), classKey: g?.key ?? "", classTitle: g ? groupName(g) : "", classes: picks.map((x) => ({ key: x.key, title: groupName(x), ...(x.teacher ? { teacher: x.teacher } : {}) })), date, title, subject: g?.students[0]?.subject ?? "", teacher: g?.teacher ?? "", students: roster, now: new Date().toISOString() });
  return (
    <form className="rounded-3xl border border-indigo-200 bg-indigo-50/60 p-4" onSubmit={(e) => { e.preventDefault(); if (ok) onSave(make()); }} data-testid="modtest-new">
      <div className="flex items-center gap-2"><CalendarDays className="h-5 w-5 text-indigo-700" aria-hidden /><h4 className="flex-1 text-base font-extrabold text-slate-950">Mark a test</h4>
        <button type="button" onClick={onCancel} aria-label="Cancel" className="grid h-9 w-9 place-items-center rounded-full text-slate-500 hover:bg-white"><X className="h-4 w-4" /></button></div>
      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <label><span className={label}>Test</span><input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={MOD_LIMITS.title} placeholder="Unit 4 Test" className={field} autoFocus data-testid="modtest-new-title" /></label>
        <label><span className={label}>Day</span><input type="date" value={date} min={today} onChange={(e) => setDate(e.target.value)} className={field} data-testid="modtest-new-date" /></label>
        <div className="sm:col-span-2"><span className={label}>{fixedKey ? "Classes (add another that takes the same test)" : "Classes (pick every class taking this test)"}</span>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Classes" data-testid="modtest-new-class">
            {!groups.length && <p className="text-sm text-slate-500">No classes in Minutes yet.</p>}
            {groups.map((x) => { const on = keys.includes(x.key); return <button key={x.key} type="button" aria-pressed={on} onClick={() => setKeys(on ? keys.filter((k) => k !== x.key) : [...keys, x.key])} className={chip(on)} data-testid="modtest-new-class-pick">{on && <Check className="h-4 w-4" />}{groupName(x)} <span className={on ? "text-white/70" : "text-slate-400"}>{x.students.length}</span></button>; })}
          </div></div>
      </div>
      {roster.length > 0 && <p className="mt-2 text-sm text-slate-600">{roster.length} {roster.length === 1 ? "student" : "students"}: {roster.join(", ")}</p>}
      <button type="submit" disabled={!ok} className={`${btn} mt-3 bg-slate-950 text-white`} data-testid="modtest-new-save"><Check className="h-4 w-4" /> Save the test</button>
    </form>
  );
}

function TestDetail({ test, workspace, save, remove, onBack, today, token, makeId, groups, othersBytes }: {
  test: ModTest; workspace: Workspace; save: (t: ModTest) => void; remove: (t: ModTest) => void; onBack: () => void; today: string; token: string | null; makeId: () => string; groups: Group[];
  /** How much the other tests take, saved: all of them together stay under MOD_LIMITS.bytes. */ othersBytes: number;
}) {
  const [t, setT] = useState(test);
  useEffect(() => { const h = setTimeout(() => { if (t !== test) save(t); }, 350); return () => clearTimeout(h); }, [t]); // eslint-disable-line react-hooks/exhaustive-deps
  const edit = (c: Partial<ModTest>) => setT((x) => ({ ...x, ...c }));
  const g = groups.find((x) => x.key === t.classKey);
  const myGroups = t.classes.map((c) => groups.find((x) => x.key === c.key)).filter(Boolean) as Group[];
  const roster = [...new Set([...myGroups.flatMap((x) => rosterOf(x)), ...t.students])];
  const setClasses = (classes: ModClass[], addStudents: string[] = []) => edit({ ...classFields(classes), students: [...new Set([...t.students, ...addStudents])] });
  const [addingClass, setAddingClass] = useState("");
  const accommodations = accommodationsFor(workspace.students, t.students);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [said, setSaid] = useState("");
  useEffect(() => { if (!said) return; const h = setTimeout(() => setSaid(""), 5000); return () => clearTimeout(h); }, [said]);
  const [kind, setKind] = useState<ModKind>("test");
  const [styles, setStyles] = useState<ModStyle[]>(DEFAULT_STYLES);
  const [viewing, setViewing] = useState<ModMade | null>(null);
  const [linkFor, setLinkFor] = useState<ModFile["role"] | null>(null);
  const [link, setLink] = useState("");
  const [pasting, setPasting] = useState(!!test.text);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const drive = useMemo(() => cleanDriveFiles((workspace as any).drive), [(workspace as any).drive]);
  const originals = t.files.filter((f) => f.role === "original"), docs = t.files.filter((f) => f.role === "doc");
  const practices = t.files.filter((f) => f.role === "practice"), guides = t.files.filter((f) => f.role === "guide");
  // The original test, practice test or study guide: any of them is enough to start from.
  const hasOriginal = t.files.some(isOriginal) || !!t.text.trim();
  const auth = token ? { Authorization: `Bearer ${token}` } : {};

  async function upload(role: ModFile["role"], list: FileList | null) {
    const files = Array.from(list || []);
    if (!files.length) return;
    if (t.files.length + files.length > MOD_LIMITS.files) { setError(`Up to ${MOD_LIMITS.files} files for a test.`); return; }
    setError("");
    let used = driveBytesUsed(drive);
    const added: ModFile[] = [];
    for (const file of files) {
      setBusy(`Uploading ${file.name}…`);
      try {
        const res = await fetch(`${API_BASE}/api/lifehub/drive/upload`, { method: "POST", headers: { "Content-Type": file.type || "application/octet-stream", "x-drive-used-bytes": String(used), "x-drive-name": encodeURIComponent(file.name), ...auth }, body: file });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.message || "That file could not be uploaded.");
        used += Number(data.size) || 0;
        const f: ModFile = { id: makeId(), role, name: file.name, path: data.path, size: data.size, contentType: data.contentType || file.type, addedAt: new Date().toISOString() };
        picked.set(f.id, file);
        added.push(f);
      } catch (e: any) { setError(`${file.name}: ${e.message}`); }
    }
    setBusy("");
    if (added.length) { edit({ files: [...t.files, ...added] }); setSaid(added.length === 1 ? `${added[0].name} added.` : `${added.length} files added.`); }
  }
  async function openFile(f: ModFile) {
    if (f.url) { window.open(f.url, "_blank", "noopener"); return; }
    const w = window.open("", "_blank");
    try {
      const res = await fetch(`${API_BASE}/api/lifehub/drive/url`, { method: "POST", headers: { "Content-Type": "application/json", ...auth }, body: JSON.stringify({ path: f.path }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.url) throw new Error(data.message || "That file could not be opened.");
      if (w) w.location.href = data.url; else window.location.href = data.url;
    } catch (e: any) { w?.close(); setError(e.message); }
  }
  function removeFile(f: ModFile) {
    edit({ files: t.files.filter((x) => x.id !== f.id) });
    picked.delete(f.id);
    if (f.path && token) void fetch(`${API_BASE}/api/lifehub/drive/delete`, { method: "POST", headers: { "Content-Type": "application/json", ...auth }, body: JSON.stringify({ path: f.path }) }).catch(() => {});
  }
  /** A kept file's bytes: from this visit, or downloaded from Drive. */
  async function bytesOf(f: ModFile): Promise<Blob> {
    const mem = picked.get(f.id);
    if (mem) return mem;
    const res = await fetch(`${API_BASE}/api/lifehub/drive/url`, { method: "POST", headers: { "Content-Type": "application/json", ...auth }, body: JSON.stringify({ path: f.path }) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.url) throw new Error(`${f.name} couldn't be opened.`);
    const got = await fetch(data.url);
    if (!got.ok) throw new Error(`${f.name} couldn't be downloaded.`);
    const b = await got.blob();
    picked.set(f.id, b);
    return b;
  }
  /** The files as the AI takes them: photos as pictures, others (PDF, Word…) as files; scanned PDFs become pictures. */
  async function forAi(list: ModFile[], room: number) {
    const files: { name: string; data: string }[] = [], images: string[] = [], links: string[] = [], skipped: string[] = [];
    for (const f of list) {
      if (f.url) { links.push(f.url); continue; }
      const b = await bytesOf(f);
      if (IS_PHOTO.test(f.name) || (f.contentType || b.type).startsWith("image/")) { if (images.length < room) images.push(await shrinkPhoto(b)); else skipped.push(f.name); }
      else files.push({ name: f.name, data: await blobToBase64(b) });
    }
    const ready = await pdfsForAi(files, Math.max(0, room - images.length)).catch(() => ({ files, images: [] as string[] }));
    return { files: ready.files, images: [...images, ...ready.images].slice(0, room), links, skipped };
  }

  async function make() {
    if (!hasOriginal && !t.notes.trim()) { setError("Add the original test first (upload it, paste it or link it), or write what's on it."); return; }
    if (t.made.length >= MOD_LIMITS.made) { setError(`Up to ${MOD_LIMITS.made} for one test. Delete one you don't need first.`); return; }
    setError("");
    const what = MOD_KINDS.find((k) => k.id === kind)!.label.toLowerCase();
    try {
      setBusy("Reading the test…");
      const orig = await forAi(originals.filter((f) => !f.url).concat(originals.filter((f) => f.url)), 6);
      const prac = await forAi(practices.filter((f) => !f.url), 3);
      const guide = await forAi(guides.filter((f) => !f.url), 3);
      const doc = await forAi(docs.filter((f) => !f.url), 3);
      setBusy(`Writing the ${what}… this takes about a minute.`);
      const data = await askLessonAi(token, {
        mode: "modtest", makeKind: kind, styles: kind === "test" ? styles : styles.filter((s) => s !== "fewerQuestions" && s !== "fewerChoices"),
        topic: t.title, subject: t.subject, notes: t.notes, count: 12, accommodations,
        exampleText: t.text, links: [...orig.links, ...[...practices, ...guides, ...docs].filter((f) => f.url).map((f) => f.url!)].slice(0, 3).join(" "), files: orig.files, images: orig.images, docFiles: doc.files, docImages: doc.images.slice(0, 3),
        practiceFiles: prac.files, practiceImages: prac.images.slice(0, 3), guideFiles: guide.files, guideImages: guide.images.slice(0, 3),
      });
      const got = cleanWorksheet(data?.worksheet);
      if (!got || !got.sections.some((x) => x.items.length)) throw new Error("The AI's answer couldn't be read. Try again.");
      const ws: GenWorksheet = { ...got, ...(styles.includes("largePrint") ? { large: true } : {}), ...(styles.includes("steps") ? { steps: true } : {}), ...(t.subject ? { subject: t.subject } : {}), ...(kind !== "test" ? { score: false } : {}) };
      if (kind === "test" && !ws.title) ws.title = t.title;
      const m: ModMade = { id: makeId(), kind, styles: kind === "test" ? styles : styles.filter((s) => s !== "fewerQuestions" && s !== "fewerChoices"), worksheet: ws, createdAt: new Date().toISOString() };
      const next = { ...t, made: [m, ...t.made] };
      if (othersBytes + testsBytes([next]) > MOD_LIMITS.bytes) throw new Error("Your saved tests are full. Delete copies you no longer need (past tests keep theirs), then try again.");
      setT(next); save(next);
      setViewing(m);
      const left = [...orig.skipped, ...prac.skipped, ...guide.skipped, ...doc.skipped];
      setSaid(`Your ${what} is ready. Check it, change anything, then print.${left.length ? ` (Read the first photos only; left out: ${left.join(", ")}.)` : ""}`);
    } catch (e: any) { setError(e.message || "That didn't work. Try again."); } finally { setBusy(""); }
  }
  // A study guide or practice has no score line (shared/worksheetQuality.ts cleans the rest as it prints).
  const printMade = (m: ModMade, answers: boolean) => { if (!printHtml(worksheetHtml(m.kind === "test" ? m.worksheet : { ...m.worksheet, score: false }, { answers, className: t.classTitle }))) setError("Allow pop-ups for this site to print."); };

  const fileRow = (f: ModFile) => (
    <li key={f.id} className="flex items-center gap-2 rounded-2xl bg-slate-50 px-3 py-2">
      {f.url ? <Link2 className="h-4 w-4 shrink-0 text-slate-500" /> : <FileText className="h-4 w-4 shrink-0 text-slate-500" />}
      <button type="button" onClick={() => void openFile(f)} className="min-w-0 flex-1 truncate text-left text-sm font-semibold text-slate-900 hover:underline">{f.name}</button>
      <button type="button" onClick={() => removeFile(f)} aria-label={`Remove ${f.name}`} className="grid h-9 w-9 place-items-center rounded-xl text-slate-400 hover:bg-white hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
    </li>
  );
  const fileTools = (role: ModFile["role"]) => (
    <div className="flex flex-wrap gap-2">
      <label className={`${btn} cursor-pointer bg-slate-950 text-white`} data-testid={`modtest-upload-${role}`}><Upload className="h-4 w-4" /> Upload<input type="file" multiple hidden accept=".pdf,.doc,.docx,.txt,.rtf,.odt,image/*" onChange={(e) => { void upload(role, e.target.files); e.target.value = ""; }} /></label>
      <button type="button" onClick={() => { setLinkFor(linkFor === role ? null : role); setLink(""); }} className={`${btn} bg-white text-slate-800 ring-1 ring-slate-200 hover:bg-slate-50`}><Link2 className="h-4 w-4" /> Link</button>
      {role === "original" && <button type="button" onClick={() => setPasting(!pasting)} className={`${btn} bg-white text-slate-800 ring-1 ring-slate-200 hover:bg-slate-50`} data-testid="modtest-paste-toggle"><FileText className="h-4 w-4" /> Paste it</button>}
      {linkFor === role && <form className="flex w-full gap-2" onSubmit={(e) => { e.preventDefault(); const u = link.trim(); if (!/^https?:\/\//i.test(u)) { setError("A link starts with https://"); return; } edit({ files: [...t.files, { id: makeId(), role, name: u.replace(/^https?:\/\/(www\.)?/, "").slice(0, 60), url: u, addedAt: new Date().toISOString() }] }); setLinkFor(null); }}>
        <input value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://docs.google.com/… (set to anyone with the link can view)" className={field} autoFocus inputMode="url" />
        <button type="submit" className={`${btn} shrink-0 bg-slate-950 text-white`}>Add</button>
      </form>}
    </div>
  );

  return (
    <div className="space-y-4" data-testid="modtest-detail">
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => { if (t !== test) save(t); onBack(); }} className="inline-flex min-h-11 items-center gap-1 rounded-full bg-slate-100 pl-2 pr-3.5 text-sm font-bold text-slate-800 hover:bg-slate-200" data-testid="modtest-back"><ArrowLeft className="h-4 w-4" /> All tests</button>
        <span className="ml-auto text-xs text-slate-500">Saves as you go</span>
      </div>

      {/* The test */}
      <section className="rounded-[1.75rem] bg-gradient-to-br from-slate-950 via-indigo-950 to-indigo-800 p-5 text-white">
        <p className="text-[11px] font-bold uppercase tracking-[.18em] text-white/60">{whenWords(t.date, today)} · {longDay(t.date)}</p>
        <input value={t.title} onChange={(e) => edit({ title: e.target.value })} maxLength={MOD_LIMITS.title} aria-label="Test name" className="mt-1 w-full bg-transparent text-[26px] font-extrabold leading-tight tracking-tight text-white outline-none placeholder:text-white/40" placeholder="Unit 4 Test" data-testid="modtest-title" />
        <p className="text-sm text-white/75">{classLine(t)}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <input type="date" value={t.date} onChange={(e) => e.target.value && edit({ date: e.target.value })} aria-label="Test day" className="min-h-10 rounded-xl bg-white/10 px-3 text-sm font-semibold text-white outline-none ring-1 ring-white/20 [color-scheme:dark]" data-testid="modtest-date" />
          <input value={t.subject} onChange={(e) => edit({ subject: e.target.value })} placeholder="Subject" aria-label="Subject" className="min-h-10 w-36 rounded-xl bg-white/10 px-3 text-sm text-white outline-none ring-1 ring-white/20 placeholder:text-white/50" />
          <input value={t.teacher} onChange={(e) => edit({ teacher: e.target.value })} placeholder="Class teacher" aria-label="Class teacher" className="min-h-10 w-40 rounded-xl bg-white/10 px-3 text-sm text-white outline-none ring-1 ring-white/20 placeholder:text-white/50" />
          <button type="button" onClick={() => edit({ given: !t.given })} aria-pressed={!!t.given} className={`inline-flex min-h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-bold ${t.given ? "bg-emerald-400 text-emerald-950" : "bg-white/10 text-white ring-1 ring-white/20"}`} data-testid="modtest-given">{t.given ? <><Check className="h-4 w-4" /> Given</> : "Mark as given"}</button>
        </div>
      </section>

      {busy && <div className="sticky top-2 z-20 flex items-center gap-2 rounded-2xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-lg" role="status"><Loader2 className="h-4 w-4 animate-spin" />{busy}</div>}
      {error && <div className="flex items-start gap-2 rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-900 ring-1 ring-rose-200" role="alert"><span className="flex-1">{error}</span><button type="button" onClick={() => setError("")} aria-label="Dismiss" className="text-rose-700"><X className="h-4 w-4" /></button></div>}
      {said && <div className="rounded-2xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-900 ring-1 ring-emerald-200" role="status">{said}</div>}

      {/* Ready to print */}
      {t.made.length > 0 && (
        <section className={card} data-testid="modtest-made">
          <h4 className="flex items-center gap-2 text-base font-extrabold text-slate-950"><Printer className="h-5 w-5 text-indigo-700" aria-hidden /> Ready to print</h4>
          <ul className="mt-3 space-y-2">{t.made.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center gap-2 rounded-2xl bg-indigo-50/60 p-3 ring-1 ring-indigo-100" data-testid="modtest-made-item">
              <span className="min-w-0 basis-full sm:basis-0 sm:flex-1"><span className="block text-sm font-bold text-slate-950 sm:truncate">{madeName(t, m)}</span><span className="block truncate text-xs text-slate-500">{m.worksheet.title} · {m.worksheet.sections.reduce((n, s) => n + s.items.length, 0)} questions · made {shortDay(m.createdAt.slice(0, 10) || today)}</span></span>
              <button type="button" onClick={() => setViewing(m)} className={`${btn} min-h-10 bg-white px-3 text-indigo-800 ring-1 ring-indigo-200 hover:bg-indigo-50`} data-testid="modtest-made-open">View & edit</button>
              <button type="button" onClick={() => printMade(m, false)} className={`${btn} min-h-10 bg-slate-950 px-3 text-white`} data-testid="modtest-made-print"><Printer className="h-4 w-4" /> Print</button>
              <button type="button" onClick={() => printMade(m, true)} className={`${btn} min-h-10 bg-white px-3 text-slate-800 ring-1 ring-slate-200 hover:bg-slate-50`}>Answer key</button>
              <MakeQuizButton token={token} worksheet={m.worksheet} />
              <button type="button" onClick={() => edit({ made: t.made.filter((x) => x.id !== m.id) })} aria-label="Delete this copy" className="grid h-10 w-10 place-items-center rounded-xl text-slate-400 hover:bg-white hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
            </li>))}</ul>
        </section>
      )}

      {/* Students */}
      <section className={card} data-testid="modtest-students">
        <h4 className="flex items-center gap-2 text-base font-extrabold text-slate-950"><Users className="h-5 w-5 text-indigo-700" aria-hidden /> Who gets a modified copy <span className="font-semibold text-slate-400">{t.students.length}</span></h4>
        <div className="mt-2 flex flex-wrap items-center gap-2" data-testid="modtest-classes">
          {t.classes.map((c) => <span key={`${c.key}|${c.title}`} className="inline-flex min-h-9 items-center gap-1 rounded-full bg-indigo-50 pl-3 pr-1 text-sm font-semibold text-indigo-900 ring-1 ring-indigo-200">{c.title || "Class"}
            {t.classes.length > 1 && <button type="button" onClick={() => setClasses(t.classes.filter((x) => x !== c))} aria-label={`Take ${c.title} off this test`} className="grid h-7 w-7 place-items-center rounded-full text-indigo-700 hover:bg-white"><X className="h-3.5 w-3.5" /></button>}</span>)}
          {groups.some((x) => !t.classes.some((c) => c.key === x.key)) && <select value={addingClass} onChange={(e) => { const x = groups.find((gg) => gg.key === e.target.value); if (x) setClasses([...t.classes, { key: x.key, title: groupName(x), ...(x.teacher ? { teacher: x.teacher } : {}) }], rosterOf(x)); setAddingClass(""); }} aria-label="Add another class" className="min-h-9 rounded-full border border-dashed border-slate-300 bg-white px-3 text-sm font-semibold text-slate-700" data-testid="modtest-add-class">
            <option value="">+ Add another class</option>
            {groups.filter((x) => !t.classes.some((c) => c.key === x.key)).map((x) => <option key={x.key} value={x.key}>{groupName(x)} ({x.students.length})</option>)}
          </select>}
        </div>
        <p className="mt-2 text-sm text-slate-600">{myGroups.length ? `From ${myGroups.map(groupName).join(" and ")} in Minutes. ` : ""}Tap to add or take out.</p>
        <div className="mt-3 flex flex-wrap gap-2">{roster.map((n) => { const on = t.students.includes(n); return <button key={n} type="button" aria-pressed={on} onClick={() => edit({ students: on ? t.students.filter((x) => x !== n) : [...t.students, n] })} className={chip(on)}>{on && <Check className="h-4 w-4" />}{n}</button>; })}
          {!roster.length && <p className="text-sm text-slate-500">No students in this class in Minutes.</p>}</div>
        {accommodations.length > 0 && <details className="mt-3 rounded-2xl bg-slate-50 p-3 text-sm text-slate-700"><summary className="cursor-pointer font-semibold">Their accommodations ({accommodations.length}), used when the AI makes copies</summary><ul className="mt-2 list-disc space-y-0.5 pl-5">{accommodations.map((a) => <li key={a}>{a}</li>)}</ul></details>}
      </section>

      {/* The originals: the test, the practice test or the study guide (any of them to start from), then other documents */}
      <section className={card} data-testid="modtest-original">
        <h4 className="flex items-center gap-2 text-base font-extrabold text-slate-950"><FileText className="h-5 w-5 text-indigo-700" aria-hidden /> The originals {hasOriginal && <Check className="h-4 w-4 text-emerald-600" aria-label="Added" />}</h4>
        <p className="mt-0.5 text-sm text-slate-600">Add what the class got: the test, a practice test or the study guide. Any one is enough to start; more makes the copies match better. PDF, Word, photos of the pages or a Google Doc link.</p>
        <div className="mt-3 divide-y divide-slate-100">
          {FILE_ROLES.filter((r) => r.id !== "doc").map((r) => { const list = t.files.filter((f) => f.role === r.id); return <div key={r.id} className="py-3 first:pt-0" data-testid={`modtest-role-${r.id}`}>
            <div className="mb-2 flex flex-wrap items-baseline gap-x-2"><span className="text-sm font-extrabold text-slate-900">{r.label}</span><span className="text-xs text-slate-500">{r.blurb}</span>{list.length > 0 && <Check className="h-4 w-4 text-emerald-600" aria-label="Added" />}</div>
            {list.length > 0 && <ul className="mb-2 space-y-1.5">{list.map(fileRow)}</ul>}
            {fileTools(r.id)}
            {r.id === "original" && pasting && <textarea value={t.text} onChange={(e) => edit({ text: e.target.value })} maxLength={MOD_LIMITS.text} rows={6} placeholder="Paste the test's questions here" className="mt-3 w-full rounded-2xl border border-slate-200 bg-white px-3.5 py-3 text-sm leading-6 outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100" data-testid="modtest-text" />}
          </div>; })}
        </div>
      </section>

      {/* The teacher's other documents */}
      <section className={card} data-testid="modtest-docs">
        <h4 className="flex items-center gap-2 text-base font-extrabold text-slate-950"><Paperclip className="h-5 w-5 text-indigo-700" aria-hidden /> Other documents</h4>
        <p className="mt-0.5 mb-3 text-sm text-slate-600">The class teacher's notes, slides or answer key, so the copies match what was taught.</p>
        {docs.length > 0 && <ul className="mb-3 space-y-1.5">{docs.map(fileRow)}</ul>}
        {fileTools("doc")}
      </section>

      {/* Make with AI */}
      <section className="rounded-3xl border border-indigo-200 bg-gradient-to-b from-indigo-50 to-white p-4" data-testid="modtest-make">
        <h4 className="flex items-center gap-2 text-base font-extrabold text-slate-950"><Sparkles className="h-5 w-5 text-indigo-700" aria-hidden /> Make with AI</h4>
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3" role="radiogroup" aria-label="What to make">
          {MOD_KINDS.map((k) => <button key={k.id} type="button" role="radio" aria-checked={kind === k.id} onClick={() => setKind(k.id)} className={`rounded-2xl border p-3 text-left transition ${kind === k.id ? "border-indigo-600 bg-white ring-2 ring-indigo-200" : "border-slate-200 bg-white hover:bg-slate-50"}`} data-testid={`modtest-kind-${k.id}`}>
            <span className="flex items-center justify-between text-sm font-extrabold text-slate-950">{k.label}{kind === k.id && <Check className="h-4 w-4 text-indigo-600" />}</span>
            <span className="mt-0.5 block text-xs leading-snug text-slate-600">{k.blurb}</span></button>)}
        </div>
        <p className={`${label} mt-4`}>Modifications</p>
        <div className="flex flex-wrap gap-2">{MOD_STYLES.filter((s) => kind === "test" || (s.id !== "fewerQuestions" && s.id !== "fewerChoices")).map((s) => { const on = styles.includes(s.id); return <button key={s.id} type="button" aria-pressed={on} title={s.blurb} onClick={() => setStyles(on ? styles.filter((x) => x !== s.id) : [...styles, s.id])} className={chip(on)} data-testid={`modtest-style-${s.id}`}>{on && <Check className="h-4 w-4" />}{s.label}</button>; })}</div>
        <label className="mt-4 block"><span className={label}>Anything the AI should know (optional)</span>
          <textarea value={t.notes} onChange={(e) => edit({ notes: e.target.value })} maxLength={MOD_LIMITS.notes} rows={2} placeholder="e.g. Skip the bonus question. Keep the reading passage the same." className="w-full rounded-2xl border border-slate-200 bg-white px-3.5 py-3 text-sm leading-6 outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100" data-testid="modtest-notes" /></label>
        <button type="button" onClick={() => void make()} disabled={!!busy || (!hasOriginal && !t.notes.trim())} className={`${btn} mt-3 w-full bg-indigo-600 text-white hover:bg-indigo-700 sm:w-auto`} data-testid="modtest-make-go">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}Make the {MOD_KINDS.find((k) => k.id === kind)!.label.toLowerCase()}
        </button>
        {!hasOriginal && <p className="mt-2 text-sm text-slate-600">Add the original test, practice test or study guide above first.</p>}
        <p className="mt-2 text-xs text-slate-500">Students' names are never sent to the AI. Check every copy before it goes to students.</p>
      </section>

      <div className="pt-2">
        {confirmDelete ? <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-red-50 p-3 text-sm text-red-900"><span className="flex-1">Delete this test, its files and its copies?</span>
          <button type="button" onClick={() => remove(t)} className={`${btn} min-h-10 bg-red-600 px-3 text-white`} data-testid="modtest-delete-yes">Delete</button>
          <button type="button" onClick={() => setConfirmDelete(false)} className={`${btn} min-h-10 px-3 text-red-900`}>Keep</button></div>
          : <button type="button" onClick={() => setConfirmDelete(true)} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl px-2 text-sm font-semibold text-slate-500 hover:text-red-700" data-testid="modtest-delete"><Trash2 className="h-4 w-4" /> Delete this test</button>}
      </div>

      {viewing && <WorksheetStudio ws={viewing.worksheet} className={t.classTitle} onClose={() => setViewing(null)}
        onChange={(ws) => { const next = { ...t, made: t.made.map((m) => (m.id === viewing.id ? { ...m, worksheet: ws } : m)) }; setT(next); save(next); setViewing({ ...viewing, worksheet: ws }); }} />}
    </div>
  );
}
