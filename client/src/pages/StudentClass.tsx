// Arise Classroom, the student portal (arisetodo.com/class): sign in with the class code and your own code, then see
// what's due, turn work in (typed, a link or files), read the rubric, see grades and feedback, and talk in
// discussions. No account and no email: the codes are kept on this device so you stay signed in.
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { useRoute } from "wouter";
import { ArrowLeft, Bell, Check, ClipboardList, GraduationCap, Home, Link2, Loader2, LogOut, MessageSquare, Pin, Send, Table2, Upload, X } from "lucide-react";
import { cleanCode, type FileRef, type StudentView } from "@shared/classPortal";
import { agoText, dueText, joinClass, saveKeys, savedKeys, studentApi } from "@/lib/classApi";
import { Comments, FileChip, RichText, RubricTable, StatusPill, initials } from "@/components/classroom/parts";
import { MathText, useKatexCss } from "@/components/OnlineQuizzes";

type A = StudentView["assignments"][number];
type Tab = "home" | "work" | "grades" | "talk";
const CARD = "rounded-[22px] bg-white p-5 ring-1 ring-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,.04),0_12px_32px_-22px_rgba(15,23,42,.25)]";
const PRIMARY = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-slate-950 px-4 text-sm font-semibold text-white disabled:opacity-50";
const SECOND = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-white px-4 text-sm font-semibold text-slate-800 ring-1 ring-slate-200 disabled:opacity-50";

export default function StudentClass() {
  const [, withCode] = useRoute("/class/:code");
  const [keys, setKeys] = useState<string[]>(savedKeys);
  const [active, setActive] = useState<string>(() => savedKeys()[0] || "");
  const [adding, setAdding] = useState(!savedKeys().length);
  const signIn = (key: string) => { const next = [key, ...keys.filter((k) => k !== key)]; setKeys(next); saveKeys(next); setActive(key); setAdding(false); };
  const signOut = (key: string) => { const next = keys.filter((k) => k !== key); setKeys(next); saveKeys(next); setActive(next[0] || ""); if (!next.length) setAdding(true); };

  return <main className="min-h-screen bg-slate-100 pb-16 text-slate-900" data-testid="student-class">
    <header className="bg-slate-950 text-white"><div className="mx-auto flex max-w-5xl items-center gap-2 px-4 py-3"><GraduationCap size={20} /><span className="font-semibold">Arise Classroom</span><span className="flex-1" />
      {keys.length > 0 && !adding && <button type="button" onClick={() => setAdding(true)} className="rounded-lg px-2 py-1 text-sm font-semibold text-white/80 hover:bg-white/10">+ Class</button>}</div></header>
    <div className="mx-auto max-w-5xl px-4 pt-5">
      {adding ? <SignIn prefill={cleanCode(withCode?.code)} onIn={signIn} onCancel={keys.length ? () => setAdding(false) : undefined} />
        : active ? <ClassView key={active} cls={active} others={keys} onSwitch={setActive} onSignOut={() => signOut(active)} /> : null}
    </div>
  </main>;
}

function SignIn({ prefill, onIn, onCancel }: { prefill: string; onIn: (key: string) => void; onCancel?: () => void }) {
  const [code, setCode] = useState(prefill);
  const [mine, setMine] = useState("");
  const [byName, setByName] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [fresh, setFresh] = useState<{ key: string; code: string } | null>(null);
  const go = async () => {
    setBusy(true); setProblem("");
    try {
      const r = await joinClass(byName ? { code, name } : { code, studentCode: mine });
      if (r.newCode) setFresh({ key: r.key, code: r.newCode }); else onIn(r.key);
    } catch (e: any) { setProblem(e.message); }
    setBusy(false);
  };
  if (fresh) return <div className={`${CARD} mx-auto max-w-md text-center`}>
    <p className="text-lg font-semibold">You're in!</p>
    <p className="mt-1 text-sm text-slate-500">This is your own code. Write it down: you need it with the class code to sign in on another device.</p>
    <p className="my-4 font-mono text-4xl font-bold tracking-[0.3em]" data-testid="student-new-code">{fresh.code}</p>
    <button type="button" className={`${PRIMARY} w-full`} onClick={() => onIn(fresh.key)}>I wrote it down</button>
  </div>;
  const field = "mt-1 min-h-12 w-full rounded-xl border border-slate-300 px-3 text-center font-mono text-2xl font-bold uppercase tracking-[0.3em]";
  return <div className={`${CARD} mx-auto max-w-md`}>
    <h1 className="text-2xl font-semibold">Sign in to your class</h1>
    <p className="mt-1 text-sm text-slate-500">Your teacher gives you the class code{byName ? "" : " and your own code"}.</p>
    <label className="mt-4 block text-sm font-semibold">Class code<input value={code} onChange={(e) => setCode(cleanCode(e.target.value))} inputMode="text" autoCapitalize="characters" autoComplete="off" className={field} placeholder="ABC234" data-testid="student-class-code" /></label>
    {byName ? <label className="mt-3 block text-sm font-semibold">Your first and last name<input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" className="mt-1 min-h-12 w-full rounded-xl border border-slate-300 px-3 text-base" /></label>
      : <label className="mt-3 block text-sm font-semibold">Your code<input value={mine} onChange={(e) => setMine(cleanCode(e.target.value))} autoCapitalize="characters" autoComplete="off" className={field} placeholder="XYZ789" data-testid="student-own-code" /></label>}
    {problem && <p className="mt-3 rounded-xl bg-rose-50 p-3 text-sm font-semibold text-rose-700" role="alert">{problem}</p>}
    <button type="button" className={`${PRIMARY} mt-4 w-full`} disabled={busy || code.length !== 6 || (byName ? name.trim().length < 2 : mine.length !== 6)} onClick={go} data-testid="student-sign-in">{busy && <Loader2 size={16} className="animate-spin" />} {byName ? "Join the class" : "Sign in"}</button>
    <button type="button" className="mt-3 w-full text-sm font-semibold text-violet-700" onClick={() => { setByName(!byName); setProblem(""); }}>{byName ? "I have my own code" : "New? My teacher said to join with my name"}</button>
    {onCancel && <button type="button" className="mt-2 w-full text-sm text-slate-500" onClick={onCancel}>Back to my classes</button>}
  </div>;
}

function ClassView({ cls, others, onSwitch, onSignOut }: { cls: string; others: string[]; onSwitch: (k: string) => void; onSignOut: () => void }) {
  const api = useMemo(() => studentApi(cls), [cls]);
  const [v, setV] = useState<StudentView | null>(null);
  const [error, setError] = useState<{ message: string; status?: number } | null>(null);
  const [tab, setTab] = useState<Tab>("home");
  const [openA, setOpenA] = useState<string | null>(null);
  const [openD, setOpenD] = useState<string | null>(null);
  const [toast, setToast] = useState("");
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(""), 3500); return () => clearTimeout(t); }, [toast]);
  const load = useCallback(() => api.me().then((r) => { setV(r.view); setError(null); }).catch((e) => setError({ message: e.message, status: e.status })), [api]);
  useEffect(() => { void load(); const t = setInterval(load, 60_000); return () => clearInterval(t); }, [load]);
  const run = useCallback(async (op: Record<string, unknown>, ok?: string) => { try { const r = await api.op(op); setV(r.view); if (ok) setToast(ok); return true; } catch (e: any) { setToast(e.message); return false; } }, [api]);
  const openFile = useCallback((fid: string) => api.fileBlob(fid), [api]);

  if (error && !v) return <div className={`${CARD} mx-auto max-w-md text-center`}><p className="font-semibold">{error.message}</p>
    <div className="mt-4 flex justify-center gap-2"><button type="button" className={SECOND} onClick={() => void load()}>Try again</button>{error.status === 401 && <button type="button" className={PRIMARY} onClick={onSignOut}>Sign in again</button>}</div></div>;
  if (!v) return <p className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500"><Loader2 size={16} className="animate-spin" /> Opening your class…</p>;

  const a = openA ? v.assignments.find((x) => x.id === openA) : null;
  const d = openD ? v.discussions.find((x) => x.id === openD) : null;
  const todo = v.assignments.filter((x) => x.status === "open" || x.status === "missing");
  return <div>
    {toast && <div className="pointer-events-none fixed inset-x-0 bottom-6 z-[300] flex justify-center px-4" role="status"><p className="max-w-md rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white shadow-lg">{toast}</p></div>}
    <div className="overflow-hidden rounded-[26px] text-white" style={{ background: `linear-gradient(135deg, ${v.course.color}, ${v.course.color}bb)` }}>
      <div className="flex flex-wrap items-start gap-3 p-5">
        <div className="min-w-0 flex-1"><h1 className="truncate text-2xl font-semibold">{v.course.name}</h1><p className="text-sm text-white/80">{[v.course.section, v.course.teacherName].filter(Boolean).join(" · ")}</p></div>
        <div className="text-right"><p className="text-sm font-semibold">{v.me.name}</p>{v.grade.percent !== null && <p className="text-2xl font-bold tabular-nums">{v.grade.percent}% <span className="text-base font-semibold text-white/80">{v.grade.letter}</span></p>}</div>
      </div>
      <nav className="flex gap-1 overflow-x-auto px-3 pb-3" role="tablist">
        {([["home", "Home", Home], ["work", "Assignments", ClipboardList], ["grades", "Grades", Table2], ["talk", "Discussions", MessageSquare]] as const).map(([id, label, Icon]) =>
          <button key={id} type="button" role="tab" aria-selected={tab === id && !a && !d} onClick={() => { setTab(id); setOpenA(null); setOpenD(null); }} className={`inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold ${tab === id && !a && !d ? "bg-white text-slate-950" : "text-white/85 hover:bg-white/15"}`}><Icon size={15} />{label}</button>)}
      </nav>
    </div>
    {others.length > 1 && !a && !d && <div className="mt-3 flex gap-2 overflow-x-auto">{others.map((k) => <button key={k} type="button" onClick={() => onSwitch(k)} className={`shrink-0 rounded-full px-3 py-1.5 font-mono text-xs font-bold ${k === cls ? "bg-slate-900 text-white" : "bg-white ring-1 ring-slate-200"}`}>{k.split(".")[0]}</button>)}</div>}

    <div className="mt-4">
      {a ? <AssignmentPage a={a} run={run} api={api} openFile={openFile} onBack={() => setOpenA(null)} />
        : d ? <ThreadPage v={v} d={d} run={run} onBack={() => setOpenD(null)} />
        : tab === "home" ? <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="space-y-3">
            {v.announcements.length ? v.announcements.map((n) => <article key={n.id} className={CARD}><p className="flex items-center gap-1.5 font-semibold">{n.pinned ? <Pin size={14} className="text-violet-600" /> : <Bell size={14} className="text-violet-600" />}{n.title}</p><p className="text-xs text-slate-400">{agoText(n.at)}</p>{n.body && <RichText text={n.body} className="mt-2 text-sm text-slate-700" />}</article>)
              : <div className={`${CARD} text-sm text-slate-500`}>No announcements yet.</div>}
          </div>
          <aside className={CARD}>
            <p className="font-semibold">To do</p>
            {todo.length ? <ul className="mt-2 space-y-1">{todo.map((x) => <li key={x.id}><button type="button" onClick={() => setOpenA(x.id)} className="w-full rounded-xl px-2 py-2 text-left hover:bg-slate-50"><p className="truncate text-sm font-medium">{x.title}</p><p className={`text-xs ${x.status === "missing" ? "font-semibold text-rose-600" : "text-slate-500"}`}>{x.status === "missing" ? "Missing" : dueText(x.due)}</p></button></li>)}</ul>
              : <p className="mt-1 flex items-center gap-1.5 text-sm text-emerald-700"><Check size={15} /> You're all caught up.</p>}
          </aside>
        </div>
        : tab === "work" ? <div className={`${CARD} p-2`}>
          {v.assignments.length ? <ul className="divide-y divide-slate-100">{v.assignments.map((x) => <li key={x.id}><button type="button" onClick={() => setOpenA(x.id)} className="flex w-full items-center gap-3 rounded-xl p-3 text-left hover:bg-slate-50" data-testid="student-assignment">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-700"><ClipboardList size={18} /></span>
            <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{x.title}</span><span className="block text-xs text-slate-500">{x.due ? `Due ${dueText(x.due)}` : "No due date"} · {x.points} pts</span></span>
            {x.status === "graded" ? <span className="font-bold tabular-nums">{x.submission.score}/{x.points}</span> : <StatusPill status={x.status} />}
          </button></li>)}</ul> : <p className="p-4 text-sm text-slate-500">No assignments yet.</p>}
        </div>
        : tab === "grades" ? <GradesPage v={v} onOpen={setOpenA} />
        : <div className={`${CARD} p-2`}>{v.discussions.length ? <ul className="divide-y divide-slate-100">{[...v.discussions].reverse().map((x) => <li key={x.id}><button type="button" onClick={() => setOpenD(x.id)} className="flex w-full items-center gap-3 rounded-xl p-3 text-left hover:bg-slate-50">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-fuchsia-50 text-fuchsia-700"><MessageSquare size={18} /></span>
            <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{x.title}</span><span className="block text-xs text-slate-500">{x.hidden ? "Post your answer to see the others" : `${x.posts.length} posts`}{x.locked ? " · closed" : ""}</span></span>
          </button></li>)}</ul> : <p className="p-4 text-sm text-slate-500">No discussions yet.</p>}</div>}
    </div>
    <div className="mt-8 flex justify-center"><button type="button" onClick={onSignOut} className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-500"><LogOut size={14} /> Sign out of {v.course.name}</button></div>
  </div>;
}

function AssignmentPage({ a, run, api, openFile, onBack }: { a: A; run: (op: Record<string, unknown>, ok?: string) => Promise<boolean>; api: ReturnType<typeof studentApi>; openFile: (fid: string) => Promise<Blob>; onBack: () => void }) {
  const s = a.submission;
  const editable = !s.submittedAt && s.score === null && !s.excused && !a.kinds.every((k) => k === "paper");
  const [text, setText] = useState(s.text);
  const [link, setLink] = useState(s.link);
  const [files, setFiles] = useState<FileRef[]>(s.files);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  // A draft of the typed answer stays on this device until it's turned in.
  const draftKey = `arise.class.draft.${a.id}`;
  useEffect(() => { if (!editable) return; try { const d = localStorage.getItem(draftKey); if (d && !text) setText(d); } catch { /* none */ } }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!editable) return; try { text ? localStorage.setItem(draftKey, text) : localStorage.removeItem(draftKey); } catch { /* none */ } }, [text, editable, draftKey]);
  const turnIn = async () => { setBusy(true); if (await run({ op: "submit", assignmentId: a.id, text, link, files, comment: note }, "Turned in!")) { setNote(""); try { localStorage.removeItem(draftKey); } catch { /* none */ } } setBusy(false); };
  return <div className="space-y-4">
    <div className="flex items-center gap-2"><button type="button" onClick={onBack} className={`${SECOND} px-3`} aria-label="Back"><ArrowLeft size={16} /></button><h2 className="min-w-0 flex-1 truncate text-xl font-semibold">{a.title}</h2><StatusPill status={a.status} /></div>
    <div className={CARD}>
      <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-slate-600"><span><b className="text-slate-900">{a.due ? dueText(a.due) : "No due date"}</b></span><span><b className="text-slate-900">{a.points}</b> points</span>{!a.allowLate && a.due && <span className="text-amber-700">No late work</span>}</div>
      {a.instructions && <RichText text={a.instructions} className="mt-4 text-[15px] leading-7 text-slate-800" />}
      {a.attachments.length > 0 && <div className="mt-4 flex flex-wrap gap-2">{a.attachments.map((f) => <FileChip key={f.id} file={f} open={openFile} />)}</div>}
    </div>
    {a.rubric && <div className={CARD}><p className="mb-2 font-semibold">Rubric</p><RubricTable rubric={a.rubric} chosen={s.rubric} /></div>}

    {(s.score !== null || s.excused) && !a.quiz && <div className={`${CARD} bg-emerald-50/60`}><p className="text-sm font-semibold text-emerald-800">Your grade</p><p className="mt-1 text-3xl font-bold tabular-nums text-emerald-900">{s.excused ? "Excused" : `${s.score}/${a.points}`}</p></div>}

    {a.quiz ? <QuizPanel a={a} run={run} /> : <div className={CARD}>
      <p className="font-semibold">Your work</p>
      {a.kinds.every((k) => k === "paper") ? <p className="mt-1 text-sm text-slate-500">This one is turned in on paper or in class.</p>
        : editable ? <div className="mt-3 space-y-3">
          {a.kinds.includes("text") && <textarea value={text} onChange={(e) => setText(e.target.value)} rows={8} placeholder="Type your answer here" className="w-full rounded-xl border border-slate-300 p-3 text-base leading-7" data-testid="student-answer" />}
          {a.kinds.includes("link") && <label className="flex items-center gap-2 rounded-xl border border-slate-300 px-3"><Link2 size={16} className="text-slate-400" /><input value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://docs.google.com/…" className="min-h-11 flex-1 bg-transparent text-base outline-none" inputMode="url" /></label>}
          {a.kinds.includes("file") && <div className="flex flex-wrap gap-2">{files.map((f) => <FileChip key={f.id} file={f} open={openFile} onRemove={() => setFiles((x) => x.filter((y) => y.id !== f.id))} />)}
            {files.length < 6 && <label className={`${SECOND} cursor-pointer`}>{uploading ? <Loader2 size={15} className="animate-spin" /> : <Upload size={15} />} Add a file or photo<input type="file" hidden multiple accept="image/*,application/pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,audio/*,video/*" onChange={async (e) => { const list = Array.from(e.target.files || []); e.target.value = ""; setUploading(true); for (const f of list) { try { const r = await api.upload(f); setFiles((x) => [...x, r.file].slice(0, 6)); } catch (err: any) { alert(err.message); } } setUploading(false); }} /></label>}</div>}
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="A note for your teacher (optional)" className="min-h-11 w-full rounded-xl border border-slate-200 px-3 text-sm" />
          <button type="button" className={`${PRIMARY} w-full sm:w-auto`} disabled={busy || uploading || (!text.trim() && !link.trim() && !files.length)} onClick={turnIn} data-testid="student-turn-in">{busy ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />} Turn it in</button>
        </div>
        : <div className="mt-3 space-y-3">
          {s.submittedAt ? <p className="text-sm text-slate-500">Turned in {new Date(s.submittedAt).toLocaleString()}{a.due && s.submittedAt > a.due ? " (late)" : ""}</p> : <p className="text-sm text-slate-500">Nothing turned in.</p>}
          {s.text && <RichText text={s.text} className="rounded-2xl bg-slate-50 p-4 text-[15px] leading-7" />}
          {s.link && <a href={s.link} target="_blank" rel="noreferrer noopener" className="block truncate text-sm font-medium text-violet-700 underline">{s.link}</a>}
          {s.files.length > 0 && <div className="flex flex-wrap gap-2">{s.files.map((f) => <FileChip key={f.id} file={f} open={openFile} />)}</div>}
          {s.submittedAt && s.score === null && !s.excused && <button type="button" className={SECOND} onClick={() => run({ op: "unsubmit", assignmentId: a.id }, "Taken back. Change it and turn it in again.")}>Take it back to change it</button>}
        </div>}
    </div>}
    <CommentBox comments={s.comments} onSend={(body) => run({ op: "comment", assignmentId: a.id, body }, "Sent to your teacher.")} />
  </div>;
}

function CommentBox({ comments, onSend }: { comments: A["submission"]["comments"]; onSend: (body: string) => Promise<boolean> }) {
  const [body, setBody] = useState("");
  return <div className={CARD}><p className="mb-2 font-semibold">Comments</p><Comments comments={comments} />
    <div className="mt-3 flex gap-2"><input value={body} onChange={(e) => setBody(e.target.value)} placeholder="Ask your teacher a question" className="min-h-11 min-w-0 flex-1 rounded-xl border border-slate-300 px-3 text-base" /><button type="button" className={PRIMARY} disabled={!body.trim()} onClick={async () => { if (await onSend(body)) setBody(""); }} aria-label="Send"><Send size={16} /></button></div>
  </div>;
}

function GradesPage({ v, onOpen }: { v: StudentView; onOpen: (id: string) => void }) {
  return <div className="space-y-4">
    <div className={`${CARD} flex flex-wrap items-center gap-6`}>
      <div><p className="text-sm text-slate-500">Your grade</p><p className="text-4xl font-bold tabular-nums">{v.grade.percent === null ? "–" : `${v.grade.percent}%`} <span className="text-2xl text-slate-400">{v.grade.letter}</span></p></div>
      {v.course.weighted && <div className="flex flex-wrap gap-2">{v.groups.map((g) => <span key={g.id} className="rounded-xl bg-slate-50 px-3 py-2 text-sm"><b>{g.name}</b> <span className="text-slate-500">({g.weight}%)</span>: {v.grade.byGroup[g.id] === null || v.grade.byGroup[g.id] === undefined ? "–" : `${v.grade.byGroup[g.id]}%`}</span>)}</div>}
    </div>
    <div className={`${CARD} p-0`}><table className="w-full text-sm"><thead><tr className="border-b border-slate-200 bg-slate-50 text-left"><th className="px-4 py-2">Assignment</th><th className="px-4 py-2">Due</th><th className="px-4 py-2">Status</th><th className="px-4 py-2 text-right">Score</th></tr></thead>
      <tbody>{v.assignments.map((x) => <tr key={x.id} className="border-b border-slate-100"><td className="px-4 py-2"><button type="button" onClick={() => onOpen(x.id)} className="text-left font-medium hover:text-violet-700">{x.title}</button></td><td className="px-4 py-2 text-slate-500">{x.due ? dueText(x.due, false) : "–"}</td><td className="px-4 py-2"><StatusPill status={x.status} /></td>
        <td className="px-4 py-2 text-right font-semibold tabular-nums">{x.status === "graded" ? `${x.submission.score}/${x.points}` : x.status === "excused" ? "EX" : `–/${x.points}`}</td></tr>)}</tbody></table></div>
  </div>;
}

function ThreadPage({ v, d, run, onBack }: { v: StudentView; d: StudentView["discussions"][number]; run: (op: Record<string, unknown>, ok?: string) => Promise<boolean>; onBack: () => void }) {
  const [body, setBody] = useState("");
  const [reply, setReply] = useState<{ parent: string; body: string } | null>(null);
  const top = d.posts.filter((p) => !p.parent);
  const kids = (id: string) => d.posts.filter((p) => p.parent === id);
  const post = (p: StudentView["discussions"][number]["posts"][number], depth: number): ReactNode => <div key={p.id} className={depth ? "ml-5 border-l-2 border-slate-100 pl-4" : ""}>
    <div className="py-3">
      <div className="flex items-center gap-2"><span className={`flex h-8 w-8 items-center justify-center rounded-full text-[11px] font-bold ${p.author === "teacher" ? "bg-violet-600 text-white" : p.author === v.me.id ? "bg-emerald-500 text-white" : "bg-slate-200 text-slate-700"}`}>{initials(p.name)}</span>
        <p className="min-w-0 flex-1 text-sm"><b>{p.author === v.me.id ? "You" : p.name}</b>{p.author === "teacher" && <span className="ml-1.5 rounded bg-violet-100 px-1 text-[10px] font-bold text-violet-700">TEACHER</span>} <span className="text-xs text-slate-400">· {agoText(p.at)}</span></p>
        {!d.locked && !d.hidden && <button type="button" onClick={() => setReply({ parent: p.id, body: "" })} className="text-xs font-semibold text-violet-700">Reply</button>}
        {p.author === v.me.id && !kids(p.id).length && <button type="button" onClick={() => run({ op: "deletePost", discussionId: d.id, postId: p.id })} className="text-slate-300 hover:text-rose-500" aria-label="Take back"><X size={14} /></button>}</div>
      <RichText text={p.body} className="ml-10 mt-1 text-sm text-slate-800" />
      {reply?.parent === p.id && <div className="ml-10 mt-2 flex gap-2"><input value={reply.body} onChange={(e) => setReply({ parent: p.id, body: e.target.value })} placeholder={`Reply to ${p.name}`} className="min-h-10 flex-1 rounded-xl border border-slate-300 px-3 text-sm" autoFocus /><button type="button" className={PRIMARY} disabled={!reply.body.trim()} onClick={async () => { if (await run({ op: "post", discussionId: d.id, body: reply.body, parent: p.id })) setReply(null); }}>Reply</button></div>}
    </div>
    {kids(p.id).map((k) => post(k, depth + 1))}
  </div>;
  return <div className="space-y-4">
    <div className="flex items-center gap-2"><button type="button" onClick={onBack} className={`${SECOND} px-3`} aria-label="Back"><ArrowLeft size={16} /></button><h2 className="min-w-0 flex-1 truncate text-xl font-semibold">{d.title}</h2></div>
    <div className={CARD}>
      {d.prompt && <RichText text={d.prompt} className="rounded-2xl bg-fuchsia-50/60 p-4 text-[15px]" />}
      {d.hidden && <p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">Post your own answer first. Then you'll see what your classmates wrote.</p>}
      <div className="mt-2 divide-y divide-slate-100">{top.map((p) => post(p, 0))}</div>
      {d.locked ? <p className="mt-3 text-sm text-slate-500">This discussion is closed.</p>
        : <div className="mt-3 flex gap-2"><textarea value={body} onChange={(e) => setBody(e.target.value)} rows={3} placeholder="Write your post" className="min-w-0 flex-1 rounded-xl border border-slate-300 p-3 text-base" data-testid="student-post" /><button type="button" className={`${PRIMARY} self-end`} disabled={!body.trim()} onClick={async () => { if (await run({ op: "post", discussionId: d.id, body }, "Posted.")) setBody(""); }}>Post</button></div>}
    </div>
  </div>;
}


/** A quiz inside the class: start it, answer (saved on this device as they go), a clock when it's timed, turn it in and
 *  see the score (and which were right, when the teacher shows that). */
function QuizPanel({ a, run }: { a: A; run: (op: Record<string, unknown>, ok?: string) => Promise<boolean> }) {
  useKatexCss();
  const quiz = a.quiz!;
  const s = a.submission;
  const taking = !!s.quiz?.startedAt && !s.submittedAt;
  const tries = s.quiz?.tries ?? 0;
  const left = quiz.attempts ? quiz.attempts - tries : Infinity;
  const key = `arise.class.quiz.${a.id}.${s.quiz?.startedAt || ""}`;
  const [answers, setAnswers] = useState<Record<string, string>>(() => { try { return JSON.parse(localStorage.getItem(key) || "{}"); } catch { return {}; } });
  const [busy, setBusy] = useState(false);
  const [nowMs, setNowMs] = useState(Date.now());
  const ends = taking && quiz.minutes ? Date.parse(s.quiz!.startedAt) + quiz.minutes * 60_000 : 0;
  useEffect(() => { try { localStorage.setItem(key, JSON.stringify(answers)); } catch { /* kept for this visit */ } }, [answers, key]);
  useEffect(() => { if (!ends) return; const t = setInterval(() => setNowMs(Date.now()), 1000); return () => clearInterval(t); }, [ends]);
  const turnIn = useCallback(async () => {
    setBusy(true);
    if (await run({ op: "submit", assignmentId: a.id, answers }, "Quiz turned in!")) { try { localStorage.removeItem(key); } catch { /* none */ } window.scrollTo({ top: 0, behavior: "smooth" }); }
    setBusy(false);
  }, [a.id, answers, key, run]);
  // Time's up: it's turned in with what they have.
  const remaining = ends ? Math.max(0, ends - nowMs) : 0;
  useEffect(() => { if (ends && remaining === 0 && taking && !busy) void turnIn(); }, [remaining]); // eslint-disable-line react-hooks/exhaustive-deps
  const answered = quiz.questions.filter((q) => (answers[q.id] || "").trim()).length;
  const marks = s.quiz?.marks ?? {};
  const showMarks = quiz.showAnswers === "after" && !!s.submittedAt;

  if (!taking) return <div className={CARD} data-testid="class-quiz">
    <p className="font-semibold">Quiz</p>
    <div className="mt-2 flex flex-wrap gap-2 text-sm">
      <span className="rounded-full bg-slate-100 px-3 py-1">{quiz.questions.length} questions</span>
      <span className="rounded-full bg-slate-100 px-3 py-1">{quiz.minutes ? `${quiz.minutes} minutes` : "No time limit"}</span>
      <span className="rounded-full bg-slate-100 px-3 py-1">{quiz.attempts ? `${quiz.attempts} ${quiz.attempts === 1 ? "try" : "tries"}` : "Unlimited tries"}</span>
    </div>
    {s.submittedAt && <div className="mt-4 rounded-2xl bg-emerald-50 p-4"><p className="text-sm font-semibold text-emerald-800">{s.score === null ? "Turned in. Your teacher is reading your written answers." : "Your score"}</p>{s.score !== null && <p className="text-3xl font-bold tabular-nums text-emerald-900">{s.score}/{a.points}</p>}</div>}
    {showMarks && <ol className="mt-4 space-y-2">{quiz.questions.map((q, i) => { const m = marks[q.id]; return <li key={q.id} className={`rounded-2xl p-3 ring-1 ${m === 1 ? "bg-emerald-50/60 ring-emerald-200" : m === 0 ? "bg-rose-50/60 ring-rose-200" : "bg-slate-50 ring-slate-200"}`}>
      <p className="text-sm font-semibold">{i + 1}. <MathText text={q.prompt} /></p>
      <p className="mt-1 text-sm">You said: <b><MathText text={s.quiz?.answers[q.id] || "(blank)"} /></b> {m === 1 ? <span className="font-semibold text-emerald-700">✓ Right</span> : m === 0 ? <span className="font-semibold text-rose-700">✗</span> : <span className="text-slate-500">(your teacher reads this one)</span>}</p>
      {m === 0 && q.answer && <p className="text-sm text-slate-600">Right answer: <MathText text={q.answer} /></p>}
    </li>; })}</ol>}
    {left > 0 && (!a.due || new Date().toISOString() <= a.due || a.allowLate) ? <button type="button" className={`${PRIMARY} mt-4`} onClick={() => run({ op: "startQuiz", assignmentId: a.id })} data-testid="class-quiz-start">{s.submittedAt ? `Take it again${Number.isFinite(left) ? ` (${left} ${left === 1 ? "try" : "tries"} left)` : ""}` : "Start the quiz"}</button>
      : !s.submittedAt && <p className="mt-3 text-sm text-slate-500">This quiz is closed.</p>}
  </div>;

  return <div className="space-y-3" data-testid="class-quiz">
    <div className="sticky top-0 z-20 -mx-4 flex items-center gap-3 border-b border-slate-200 bg-white/95 px-4 py-2.5 backdrop-blur">
      <p className="min-w-0 flex-1 text-sm font-semibold">{answered} of {quiz.questions.length} answered</p>
      {ends > 0 && <span className={`rounded-full px-3 py-1 font-mono text-sm font-bold tabular-nums ${remaining < 60_000 ? "bg-rose-100 text-rose-700" : "bg-slate-100"}`}>{Math.floor(remaining / 60000)}:{String(Math.floor((remaining % 60000) / 1000)).padStart(2, "0")}</span>}
      <button type="button" className={PRIMARY} disabled={busy} onClick={() => { if (answered < quiz.questions.length && !confirm(`You've answered ${answered} of ${quiz.questions.length}. Turn it in anyway?`)) return; void turnIn(); }} data-testid="class-quiz-turn-in">{busy && <Loader2 size={15} className="animate-spin" />} Turn it in</button>
    </div>
    {quiz.questions.map((q, i) => <div key={q.id} className={CARD}>
      {q.passage && <MathText text={q.passage} className="mb-3 block whitespace-pre-wrap rounded-2xl bg-slate-50 p-4 text-[15px] leading-7" />}
      <p className="text-[16px] font-semibold leading-7"><span className="mr-1 text-slate-400">{i + 1}.</span><MathText text={q.prompt} /></p>
      {q.kind === "choice" && <div className="mt-3 grid gap-2">{(q.choices ?? []).map((ch) => { const on = answers[q.id] === ch; return <button key={ch} type="button" onClick={() => setAnswers((x) => ({ ...x, [q.id]: ch }))} aria-pressed={on} className={`flex min-h-12 items-center gap-3 rounded-2xl px-4 text-left text-[15px] ring-2 ${on ? "bg-violet-50 ring-violet-500" : "bg-white ring-slate-200"}`}><span className={`h-5 w-5 shrink-0 rounded-full border-2 ${on ? "border-violet-600 bg-violet-600" : "border-slate-300"}`} /><MathText text={ch} /></button>; })}</div>}
      {q.kind === "truefalse" && <div className="mt-3 grid grid-cols-2 gap-2">{["True", "False"].map((t) => { const on = answers[q.id] === t; return <button key={t} type="button" onClick={() => setAnswers((x) => ({ ...x, [q.id]: t }))} aria-pressed={on} className={`min-h-12 rounded-2xl text-[15px] font-semibold ring-2 ${on ? "bg-violet-50 ring-violet-500" : "bg-white ring-slate-200"}`}>{t}</button>; })}</div>}
      {q.kind === "number" && <input value={answers[q.id] || ""} onChange={(e) => setAnswers((x) => ({ ...x, [q.id]: e.target.value }))} inputMode="decimal" placeholder="Your answer" className="mt-3 min-h-12 w-full max-w-xs rounded-2xl border border-slate-300 px-4 text-lg" />}
      {q.kind === "short" && <textarea value={answers[q.id] ?? (q.starter ? `${q.starter} ` : "")} onChange={(e) => setAnswers((x) => ({ ...x, [q.id]: e.target.value }))} rows={3} placeholder="Your answer" className="mt-3 w-full rounded-2xl border border-slate-300 p-3 text-base" />}
    </div>)}
    <button type="button" className={`${PRIMARY} w-full`} disabled={busy} onClick={() => { if (answered < quiz.questions.length && !confirm(`You've answered ${answered} of ${quiz.questions.length}. Turn it in anyway?`)) return; void turnIn(); }}>Turn in the quiz</button>
  </div>;
}
