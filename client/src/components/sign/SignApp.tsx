// Arise Sign (Dec 3, 2026): the sender's side, a premium plugin in LifeHub, FamilyHub and WorkHub (#/pro?app=sign).
// Folders (to sign, waiting, completed, drafts, templates, closed), a new document (a PDF or photos of a form), who
// signs and in what order, fields placed on the pages ("Find the signature lines" does it for you), the message,
// reminders and expiry, then send. Each sent document can be tracked, reminded, voided, signed in person, copied,
// saved as a template, and downloaded signed with its certificate.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Bell, Check, Clock3, Copy, Download, FilePlus2, FileSignature, FileText, Inbox, Loader2, Mail, PenLine, Plus, Search, Send, Share, Trash2, Users, Wand2, X, XCircle } from "lucide-react";
import { IosAvatar, IosCard, IosCircle, IosFloat, IosGroup, IosHeader, IosNav, IosPage, IosPill, IosRow, IosSeg } from "@/components/ios/IosKit";
import { useAuth } from "@/context/AuthContext";
import { type AuditEvent, FIELD_BY_TYPE, OWNER, SIGN_ROLES, folderOf, signDate, readyToSend, signId, statusLine, suggestFields, type FieldType, type SignField, type SignFolder, type SignRecipient } from "@shared/ariseSign";
import { dataUrlBlob, signApi, type InboxItem, type OwnerEnvelope } from "@/lib/signApi";
import { pdfPagePictures, pdfWords } from "@/lib/pdfPages";
import { allValues, buildSignedPdf, saveFile } from "@/lib/signPdf";
import SignPages, { FieldPalette, colorFor } from "./SignPages";
import SignatureMaker from "./SignatureMaker";
import { SignFocus } from "./SignFocus";

const PURPLE = "#4b2a8a";
const SIGN_ACCENT = { day: "#4338CA", night: "#7D7AFF" };
const BTN = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold disabled:opacity-50";
const PRIMARY = `${BTN} bg-[#4b2a8a] text-white hover:bg-[#3b2070]`;
const SECOND = `${BTN} bg-white text-slate-800 ring-1 ring-slate-200 hover:bg-slate-50`;
const INPUT = "min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-base";
const FOLDERS: { id: SignFolder; label: string }[] = [
  { id: "action", label: "To sign" }, { id: "waiting", label: "Waiting" }, { id: "completed", label: "Completed" },
  { id: "drafts", label: "Drafts" }, { id: "templates", label: "Templates" }, { id: "closed", label: "Closed" },
];
const when = (iso?: string) => (iso ? new Date(iso).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "");
const tokenOf = (url: string) => url.split("/sign/")[1] || "";
const fileName = (title: string) => `${title.replace(/[^\w\- ]+/g, "").trim() || "Signed document"} (signed).pdf`;

/** The page pictures of one of my envelopes as blob URLs (they need my sign-in, so <img> can't fetch them itself). */
function usePages(api: ReturnType<typeof signApi>, env: OwnerEnvelope | null) {
  const [urls, setUrls] = useState<string[]>([]);
  const key = env ? `${env.id}:${env.pages.length}` : "";
  useEffect(() => {
    if (!env) return;
    let live = true; const made: string[] = [];
    Promise.all(env.pages.map((_, n) => api.pageBlob(env.id, n).then((b) => { const u = URL.createObjectURL(b); made.push(u); return u; }).catch(() => "")))
      .then((list) => { if (live) setUrls(list); });
    return () => { live = false; made.forEach((u) => URL.revokeObjectURL(u)); };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return urls;
}

/** Pictures of the pages, made in the browser: a PDF's pages, or photos turned into JPEG pages. */
async function photosToPages(files: File[]) {
  const out: { jpeg: string; w: number; h: number }[] = [];
  for (const f of files.slice(0, 40)) {
    const url = URL.createObjectURL(f);
    try {
      const img = await new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = url; });
      const scale = Math.min(1, 1400 / img.naturalWidth);
      const c = document.createElement("canvas"); c.width = Math.round(img.naturalWidth * scale); c.height = Math.round(img.naturalHeight * scale);
      const ctx = c.getContext("2d")!; ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(img, 0, 0, c.width, c.height);
      out.push({ jpeg: c.toDataURL("image/jpeg", 0.85), w: c.width, h: c.height });
    } finally { URL.revokeObjectURL(url); }
  }
  return out;
}

export default function SignApp() {
  const { token, user } = useAuth();
  const api = useMemo(() => signApi(token), [token]);
  const [list, setList] = useState<OwnerEnvelope[] | null>(null);
  const [inbox, setInbox] = useState<InboxItem[]>([]);
  const [me, setMe] = useState<{ name: string; email: string } | null>(null);
  const [error, setError] = useState("");
  const [folder, setFolder] = useState<SignFolder>("waiting");
  const [open, setOpen] = useState<string | null>(null);
  const [toast, setToast] = useState("");
  const [query, setQuery] = useState("");
  const [uploading, setUploading] = useState("");
  const words = useRef(new Map<string, Awaited<ReturnType<typeof pdfWords>>>());
  const fileRef = useRef<HTMLInputElement>(null);
  const selfRef = useRef(false);

  const load = useCallback(async () => {
    try { const r = await api.list(); setList(r.envelopes); setInbox(r.inbox); setMe(r.me); setError(""); }
    catch (e: any) { setError(e.message); }
  }, [api]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(""), 4000); return () => clearTimeout(t); }, [toast]);
  // First visit: the folder with something in it.
  const picked = useRef(false);
  useEffect(() => {
    if (!list || picked.current) return; picked.current = true;
    if (inbox.some((i) => i.yourTurn)) setFolder("action");
    else if (!list.some((e) => folderOf(e) === "waiting")) setFolder(list.some((e) => e.status === "draft") ? "drafts" : list.length ? "completed" : "waiting");
  }, [list, inbox]);

  const replace = (e: OwnerEnvelope) => setList((l) => (l ? (l.some((x) => x.id === e.id) ? l.map((x) => (x.id === e.id ? e : x)) : [e, ...l]) : [e]));

  /** A new draft from a PDF or photos: the pages go up as pictures, a PDF's original too (its fingerprint). */
  const start = async (files: File[], self: boolean) => {
    if (!files.length) return;
    const pdf = files.find((f) => f.type === "application/pdf" || /\.pdf$/i.test(f.name));
    setUploading("Reading the pages…");
    try {
      const pages = pdf ? await pdfPagePictures(pdf, 40, 1400) : await photosToPages(files.filter((f) => f.type.startsWith("image/")));
      if (!pages.length) throw new Error("That file has no pages Arise Document Sign can read. Try a PDF or photos.");
      const title = (pdf?.name || files[0].name).replace(/\.[a-z0-9]+$/i, "").replace(/[_-]+/g, " ").trim() || "Document";
      const { envelope } = await api.create({ title, docName: pdf?.name || `${title}.pdf`, docType: pdf ? "pdf" : "images", pages: pages.map((p) => ({ w: p.w, h: p.h })) });
      if (pdf) { setUploading("Uploading the document…"); await api.uploadDoc(envelope.id, pdf); void pdfWords(pdf).then((w) => words.current.set(envelope.id, w)).catch(() => {}); }
      for (let n = 0; n < pages.length; n++) { setUploading(`Uploading page ${n + 1} of ${pages.length}…`); await api.uploadPage(envelope.id, n, dataUrlBlob(pages[n].jpeg)); }
      let env = (await api.get(envelope.id)).envelope;
      // Signing it myself: I'm the one signer, in person, on this device.
      if (self) env = (await api.save(env.id, { recipients: [{ id: signId(), name: me?.name || user?.displayName || "Me", email: me?.email || "", role: "inperson", order: 1, status: "waiting" }] })).envelope;
      replace(env); setOpen(env.id);
    } catch (e: any) { setToast(e.message || "That didn't upload. Try again."); }
    setUploading("");
  };

  const current = list?.find((e) => e.id === open) || null;
  if (current) {
    const back = () => { setOpen(null); void load(); };
    return <div className="text-slate-900" data-testid="sign-app">
      {toast && <Toast text={toast} />}
      <input ref={fileRef} type="file" accept="application/pdf,.pdf,image/*" multiple hidden onChange={(e) => { const files = Array.from(e.target.files || []); e.target.value = ""; setOpen(null); void start(files, selfRef.current); }} />
      {uploading && <p className="mb-3 flex items-center gap-2 rounded-xl bg-violet-50 p-3 text-sm font-semibold text-violet-900"><Loader2 className="animate-spin" size={16} />{uploading}</p>}
      {current.status === "draft" || current.status === "template"
        ? <Editor key={current.id} api={api} env={current} words={words.current} onSaved={replace} onBack={back} say={setToast}
          onSent={(e) => { replace(e); setToast(e.recipients.some((r) => r.role !== "inperson" && r.role !== "cc") ? "Sent. Everyone who signs gets an email with their own link." : "Ready to sign."); }}
          onUse={async () => { try { const { envelope } = await api.copy(current.id, "draft"); replace(envelope); setOpen(envelope.id); } catch (e: any) { setToast(e.message); } }}
          onDelete={async () => { try { await api.remove(current.id); setList((l) => l?.filter((x) => x.id !== current.id) ?? null); setOpen(null); setToast("Deleted."); } catch (e: any) { setToast(e.message); } }} />
        : <Detail key={current.id} api={api} env={current} onChange={replace} onBack={back} say={setToast} onNew={() => { selfRef.current = false; fileRef.current?.click(); }}
          onCopy={async (as) => { try { const { envelope } = await api.copy(current.id, as); replace(envelope); setOpen(envelope.id); setToast(as === "template" ? "Saved as a template." : "A new draft, with the same document, people and fields."); } catch (e: any) { setToast(e.message); } }}
          onDelete={async () => { try { await api.remove(current.id); setList((l) => l?.filter((x) => x.id !== current.id) ?? null); setOpen(null); setToast("Deleted."); } catch (e: any) { setToast(e.message); } }} />}
    </div>;
  }

  const counts = Object.fromEntries(FOLDERS.map((f) => [f.id, f.id === "action" ? inbox.filter((i) => i.yourTurn).length : (list ?? []).filter((e) => folderOf(e) === f.id).length])) as Record<SignFolder, number>;
  const q = query.trim().toLowerCase();
  const shown = (list ?? []).filter((e) => folderOf(e) === folder && (!q || e.title.toLowerCase().includes(q) || e.recipients.some((r) => `${r.name} ${r.email}`.toLowerCase().includes(q))));
  const inboxShown = inbox.filter((i) => (folder === "action" ? i.yourTurn : false) && (!q || i.title.toLowerCase().includes(q) || i.sender.toLowerCase().includes(q)));

  return <div className="text-slate-900" data-testid="sign-app">
    {toast && <Toast text={toast} />}
    <div className="flex flex-wrap items-center gap-3">
      {/* The name and line keep their width; on a phone the two buttons go under them, side by side (Dec 5, 2026: the
          words were squeezed into a column one word wide). */}
      <div className="min-w-[12rem] flex-1"><h2 className="text-[30px] font-bold leading-tight tracking-tight">Document Sign</h2><p className="text-sm text-slate-500">Send documents to be signed, and sign anything.</p></div>
      <div className="flex w-full gap-2 sm:w-auto" data-testid="sign-actions">
        <button type="button" className={`${SECOND} flex-1 sm:flex-none`} onClick={() => { selfRef.current = true; fileRef.current?.click(); }} data-testid="sign-self"><PenLine size={16} /> Sign it myself</button>
        <button type="button" className={`${PRIMARY} flex-1 sm:flex-none`} onClick={() => { selfRef.current = false; fileRef.current?.click(); }} data-testid="sign-new"><FilePlus2 size={16} /> New document</button>
      </div>
      <input ref={fileRef} type="file" accept="application/pdf,.pdf,image/*" multiple hidden data-testid="sign-file"
        onChange={(e) => { const files = Array.from(e.target.files || []); e.target.value = ""; void start(files, selfRef.current); }} />
    </div>
    {uploading && <p className="mt-4 flex items-center gap-2 rounded-xl bg-violet-50 p-3 text-sm font-semibold text-violet-900"><Loader2 className="animate-spin" size={16} />{uploading}</p>}

    {/* The owner's picks for Document Sign, "2 · Focus" and "5 · Timeline" (Dec 31, 2026). */}
    <div className="mt-5"><SignFocus inbox={inbox} list={list ?? []} onOpen={(i) => { window.location.hash = `#/sign/${tokenOf(i.url)}`; }} onNew={() => { selfRef.current = false; fileRef.current?.click(); }} /></div>

    <div className="mt-5 flex gap-1.5 overflow-x-auto pb-1" role="tablist" aria-label="Folders">
      {FOLDERS.map((f) => <button key={f.id} type="button" role="tab" aria-selected={folder === f.id} onClick={() => setFolder(f.id)} data-testid={`sign-folder-${f.id}`}
        className={`inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold ${folder === f.id ? "bg-slate-900 text-white" : "bg-white text-slate-700 ring-1 ring-slate-200"}`}>
        {f.label}{counts[f.id] > 0 && <span className={`rounded-full px-1.5 text-xs ${folder === f.id ? "bg-white/20" : f.id === "action" ? "bg-amber-400 text-amber-950" : "bg-slate-100"}`}>{counts[f.id]}</span>}
      </button>)}
    </div>
    <label className="relative mt-3 block"><Search className="pointer-events-none absolute left-3 top-3.5 text-slate-400" size={16} /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by name or person" className={`${INPUT} pl-9`} /></label>

    {error && !list ? <div className="mt-6 rounded-2xl bg-white p-6 text-center ring-1 ring-slate-200"><p className="text-sm">{error}</p><button type="button" className={`${SECOND} mt-3`} onClick={() => void load()}>Try again</button></div>
      : !list ? <p className="flex items-center justify-center gap-2 py-12 text-sm font-semibold text-slate-500"><Loader2 className="animate-spin" size={16} /> Loading…</p>
      : <div className="mt-4 space-y-2">
        {folder === "action" && inboxShown.map((i) => <a key={i.id} href={`#/sign/${tokenOf(i.url)}`} className="flex items-center gap-3 rounded-2xl bg-white p-4 ring-1 ring-amber-200 hover:ring-amber-400" data-testid="sign-inbox-item">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800"><Inbox size={18} /></span>
          <span className="min-w-0 flex-1"><span className="block truncate font-bold">{i.title}</span><span className="block truncate text-sm text-slate-500">From {i.sender} · {when(i.at)}</span></span>
          <span className="shrink-0 rounded-lg bg-amber-400 px-3 py-1.5 text-sm font-bold text-amber-950">Sign</span>
        </a>)}
        {shown.map((e) => <button key={e.id} type="button" onClick={() => setOpen(e.id)} className="flex w-full items-center gap-3 rounded-2xl bg-white p-4 text-left ring-1 ring-slate-200 hover:ring-slate-300" data-testid="sign-envelope">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-800"><FileSignature size={18} /></span>
          <span className="min-w-0 flex-1"><span className="block truncate font-bold">{e.title}</span><span className="block truncate text-sm text-slate-500">{statusLine(e)}{e.recipients.length ? ` · ${e.recipients.map((r) => r.name).join(", ")}` : ""}</span></span>
          <span className="shrink-0 text-xs text-slate-400">{when(e.completedAt || e.sentAt || e.updatedAt)}</span>
        </button>)}
        {!shown.length && !(folder === "action" && inboxShown.length) && <Empty folder={folder} onNew={() => { selfRef.current = false; fileRef.current?.click(); }} />}
      </div>}
  </div>;
}

function Empty({ folder, onNew }: { folder: SignFolder; onNew: () => void }) {
  const text: Record<SignFolder, string> = {
    action: "Nothing for you to sign right now. Documents sent to your email show up here.",
    waiting: "Nothing out for signing. Start with a PDF or photos of a form.",
    completed: "Documents everyone has signed show up here.",
    drafts: "Documents you haven't sent yet show up here.",
    templates: "Save a document as a template to send the same form again with one tap.",
    closed: "Voided, declined and expired documents show up here.",
  };
  return <div className="rounded-2xl border-2 border-dashed border-slate-200 p-8 text-center">
    <p className="text-sm text-slate-500">{text[folder]}</p>
    {(folder === "waiting" || folder === "drafts") && <button type="button" className={`${PRIMARY} mt-4`} onClick={onNew}><FilePlus2 size={16} /> New document</button>}
  </div>;
}

function Toast({ text }: { text: string }) {
  return <div className="pointer-events-none fixed inset-x-0 bottom-6 z-[300] flex justify-center px-4" role="status" aria-live="polite"><p className="max-w-md rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white shadow-lg">{text}</p></div>;
}

// ─── A draft or template: people, fields, message, send ───

type Step = "people" | "fields" | "send";
function Editor({ api, env, words, onSaved, onBack, onSent, onUse, onDelete, say }: {
  api: ReturnType<typeof signApi>; env: OwnerEnvelope; words: Map<string, Awaited<ReturnType<typeof pdfWords>>>;
  onSaved: (e: OwnerEnvelope) => void; onBack: () => void; onSent: (e: OwnerEnvelope) => void; onUse: () => void; onDelete: () => void; say: (t: string) => void;
}) {
  const template = env.status === "template";
  const [title, setTitle] = useState(env.title);
  const [message, setMessage] = useState(env.message);
  const [people, setPeople] = useState<SignRecipient[]>(env.recipients.length ? env.recipients : [{ id: signId(), name: "", email: "", role: "signer", order: 1, status: "waiting" }]);
  const [fields, setFields] = useState<SignField[]>(env.fields);
  // What I fill in myself before it goes out (Dec 3, 2026): my signature, the date, names… on fields marked "Me".
  const [mine, setMine] = useState<Record<string, string>>(env.ownerValues ?? {});
  const [signing, setSigning] = useState<SignField | null>(null);
  const [sequential, setSequential] = useState(env.sequential);
  const [reminderDays, setReminderDays] = useState(env.reminderDays);
  const [expireDays, setExpireDays] = useState(env.expireDays);
  const [step, setStep] = useState<Step>(env.recipients.length && env.fields.length ? "send" : env.recipients.length ? "fields" : "people");
  const [who, setWho] = useState<string>(env.recipients.find((r) => r.role !== "cc")?.id || OWNER);
  const [kind, setKind] = useState<FieldType>("signature");
  const [pickedField, setPickedField] = useState<string | null>(null);
  const [busy, setBusy] = useState("");
  const pageUrls = usePages(api, env);
  const signers = people.filter((r) => r.role !== "cc" && (r.name.trim() || r.email.trim()));
  const ids = [OWNER, ...people.map((r) => r.id)];
  useEffect(() => { if (who !== OWNER && !signers.some((s) => s.id === who)) setWho(signers[0]?.id || OWNER); }, [signers.map((s) => s.id).join()]); // eslint-disable-line react-hooks/exhaustive-deps
  const meName = env.senderName || "Me";
  /** Fills in one of my own fields; a new one gets the obvious thing (today's date, my name, my email). */
  const fillMine = (f: SignField, v: string) => setMine((m) => ({ ...m, [f.id]: v }));
  const autoMine = (f: SignField) => (f.type === "date" ? signDate() : f.type === "name" ? env.senderName : f.type === "email" ? env.senderEmail : "");

  const body = () => ({ title, message, recipients: people.filter((r) => r.name.trim() || r.email.trim()), fields, sequential, reminderDays, expireDays, ownerValues: mine });
  const save = async (quiet = false) => {
    try { const { envelope } = await api.save(env.id, body()); onSaved(envelope); setFields(envelope.fields); if (!quiet) say("Saved."); return envelope; }
    catch (e: any) { say(e.message); return null; }
  };
  // Saved as they go, a moment after each change.
  const first = useRef(true);
  useEffect(() => { if (first.current) { first.current = false; return; } const t = setTimeout(() => void save(true), 1200); return () => clearTimeout(t); }, [title, message, people, fields, sequential, reminderDays, expireDays, mine]); // eslint-disable-line react-hooks/exhaustive-deps

  const problems = readyToSend({ title, recipients: people.filter((r) => r.name.trim() || r.email.trim()), fields, pages: env.pages, ownerValues: mine });
  const send = async () => {
    setBusy("send");
    const saved = await save(true);
    if (saved) {
      try {
        const { envelope } = await api.send(env.id);
        onSent(envelope);
        // Someone signing in person signs now, on this device.
        const here = envelope.recipients.find((r) => r.role === "inperson" && envelope.links[r.id]);
        if (here && !envelope.recipients.some((r) => r.role === "signer")) window.location.hash = `/sign/${tokenOf(envelope.links[here.id])}`;
      } catch (e: any) { say(e.message); }
    }
    setBusy("");
  };
  const findLines = async () => {
    if (!who) return say("Add who signs first.");
    setBusy("find");
    try {
      let w = words.get(env.id);
      if (!w && env.docType === "pdf") {
        w = await pdfWords(await api.docBlob(env.id)); words.set(env.id, w);
      }
      const found = suggestFields(w ?? [], who).filter((f) => !fields.some((x) => x.page === f.page && Math.abs(x.x - f.x) < 0.03 && Math.abs(x.y - f.y) < 0.02));
      if (!found.length) say(env.docType === "images" ? "Photos don't have readable lines. Tap the page to place fields." : "No signature lines found. Tap the page to place fields.");
      else { setFields((fs) => [...fs, ...found.map((f) => ({ ...f, id: signId() }))]); say(`Added ${found.length} ${found.length === 1 ? "field" : "fields"}. Check them, then move any that are off.`); }
    } catch { say("That didn't work. Tap the page to place fields."); }
    setBusy("");
  };
  const picked = fields.find((f) => f.id === pickedField) || null;

  return <div>
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" onClick={async () => { await save(true); onBack(); }} className={`${SECOND} px-3`} aria-label="Back to documents"><ArrowLeft size={16} /></button>
      <input value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Document name" className="min-h-11 min-w-0 flex-1 rounded-xl border border-transparent bg-transparent px-2 text-xl font-black hover:border-slate-200 focus:border-slate-300 focus:bg-white" />
      {template && <button type="button" className={PRIMARY} onClick={onUse} data-testid="sign-use-template"><Plus size={16} /> Use this template</button>}
      <button type="button" className={`${SECOND} px-3 text-rose-600`} onClick={() => { if (confirmDelete()) onDelete(); }} aria-label="Delete"><Trash2 size={16} /></button>
    </div>
    {template && <p className="mt-2 rounded-xl bg-violet-50 p-3 text-sm text-violet-900">A template: set up the roles (like "Parent" and "Teacher") and their fields once. "Use this template" makes a new copy to fill in the people and send.</p>}

    <ol className="mt-4 grid grid-cols-3 gap-1.5" aria-label="Steps">
      {([["people", "1. Who signs"], ["fields", "2. Fields"], ["send", template ? "3. Message" : "3. Send"]] as [Step, string][]).map(([id, label]) =>
        <li key={id}><button type="button" onClick={() => setStep(id)} aria-current={step === id ? "step" : undefined} className={`min-h-11 w-full rounded-xl text-sm font-bold ${step === id ? "bg-slate-900 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200"}`} data-testid={`sign-step-${id}`}>{label}</button></li>)}
    </ol>

    {step === "people" && <section className="mt-4 space-y-3">
      {people.map((r, i) => <div key={r.id} className="rounded-2xl bg-white p-4 ring-1 ring-slate-200" style={{ borderLeft: `5px solid ${colorFor(ids, r.id)}` }} data-testid="sign-person">
        <div className="grid gap-2 sm:grid-cols-[1fr_1fr]">
          <input value={r.name} onChange={(e) => setPeople((p) => p.map((x) => (x.id === r.id ? { ...x, name: e.target.value } : x)))} placeholder={template ? "Role, like Parent" : "Name"} aria-label="Name" className={INPUT} />
          {!template && r.role !== "inperson" && <input value={r.email} type="email" inputMode="email" onChange={(e) => setPeople((p) => p.map((x) => (x.id === r.id ? { ...x, email: e.target.value } : x)))} placeholder="Email" aria-label="Email" className={INPUT} />}
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {SIGN_ROLES.map((role) => <button key={role.id} type="button" title={role.blurb} onClick={() => setPeople((p) => p.map((x) => (x.id === r.id ? { ...x, role: role.id } : x)))}
            className={`min-h-9 rounded-full px-3 text-sm font-semibold ${r.role === role.id ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-700"}`}>{role.label}</button>)}
          {sequential && r.role !== "cc" && <label className="ml-auto flex items-center gap-1 text-sm text-slate-600">Order
            <select value={r.order} onChange={(e) => setPeople((p) => p.map((x) => (x.id === r.id ? { ...x, order: Number(e.target.value) } : x)))} className="min-h-9 rounded-lg border border-slate-300 px-2">
              {people.map((_, n) => <option key={n} value={n + 1}>{n + 1}</option>)}
            </select></label>}
          {people.length > 1 && <button type="button" onClick={() => { setPeople((p) => p.filter((x) => x.id !== r.id)); setFields((fs) => fs.filter((f) => f.recipient !== r.id)); }} className="ml-auto inline-flex min-h-9 items-center rounded-full px-2 text-slate-400 hover:text-rose-600" aria-label={`Remove ${r.name || `person ${i + 1}`}`}><X size={16} /></button>}
        </div>
      </div>)}
      <button type="button" className={SECOND} onClick={() => setPeople((p) => [...p, { id: signId(), name: "", email: "", role: "signer", order: p.length + 1, status: "waiting" }])} data-testid="sign-add-person"><Users size={16} /> Add someone</button>
      <label className="flex items-start gap-3 rounded-2xl bg-white p-4 text-sm ring-1 ring-slate-200">
        <input type="checkbox" checked={sequential} onChange={(e) => setSequential(e.target.checked)} className="mt-0.5 h-5 w-5" />
        <span><b>Sign in order.</b> Each person gets their email after the one before them signs.</span>
      </label>
      <div className="flex justify-end"><button type="button" className={PRIMARY} disabled={!signers.length} onClick={() => setStep("fields")}>Next: place the fields</button></div>
    </section>}

    {step === "fields" && <section className="mt-4">
      <div className="sticky top-0 z-20 -mx-1 space-y-2 rounded-2xl bg-slate-50/95 p-2 backdrop-blur">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-sm font-bold text-slate-600">For</span>
          <button type="button" onClick={() => setWho(OWNER)} aria-pressed={who === OWNER} data-testid="sign-for-me" title="Fields you fill in yourself now, before sending"
            className={`min-h-9 rounded-full px-3 text-sm font-bold ring-2 ${who === OWNER ? "text-white" : "bg-white"}`}
            style={{ ...(who === OWNER ? { background: colorFor(ids, OWNER) } : { color: colorFor(ids, OWNER) }), ["--tw-ring-color" as any]: colorFor(ids, OWNER) }}>Me (fill in now)</button>
          {signers.map((r) => <button key={r.id} type="button" onClick={() => setWho(r.id)} aria-pressed={who === r.id} className={`min-h-9 rounded-full px-3 text-sm font-bold ring-2 ${who === r.id ? "text-white" : "bg-white"}`}
            style={{ ...(who === r.id ? { background: colorFor(ids, r.id) } : { color: colorFor(ids, r.id) }), ["--tw-ring-color" as any]: colorFor(ids, r.id) }}>{r.name || r.email || "Someone"}</button>)}
        </div>
        <FieldPalette value={kind} onChange={setKind} extra={<button type="button" onClick={findLines} disabled={busy === "find"} className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-violet-100 px-3 text-sm font-bold text-violet-900" data-testid="sign-find-lines">{busy === "find" ? <Loader2 className="animate-spin" size={14} /> : <Wand2 size={14} />} Find the signature lines</button>} />
        <p className="text-xs text-slate-500">Tap the page to put a {FIELD_BY_TYPE.get(kind)!.label.toLowerCase()} box there. Drag a box to move it, drag its corner dot to stretch it, tap it for more.{who === OWNER ? " Boxes for Me you fill in yourself, right here." : ""}</p>
        {picked && <div className="flex flex-wrap items-center gap-2 rounded-xl bg-white p-2 ring-1 ring-slate-200" data-testid="sign-field-tools">
          <span className="text-sm font-bold">{FIELD_BY_TYPE.get(picked.type)!.label}</span>
          <select value={picked.recipient} onChange={(e) => setFields((fs) => fs.map((f) => (f.id === picked.id ? { ...f, recipient: e.target.value } : f)))} className="min-h-9 rounded-lg border border-slate-300 px-2 text-sm" aria-label="Who fills it in">
            <option value={OWNER}>Me (fill in now)</option>
            {signers.map((r) => <option key={r.id} value={r.id}>{r.name || r.email}</option>)}
          </select>
          {picked.recipient === OWNER && <MineInput f={picked} value={mine[picked.id] || ""} onChange={(v) => fillMine(picked, v)} onSign={() => setSigning(picked)} />}
          {picked.type === "text" && <input value={picked.label || ""} onChange={(e) => setFields((fs) => fs.map((f) => (f.id === picked.id ? { ...f, label: e.target.value } : f)))} placeholder="Label, like Student name" className="min-h-9 rounded-lg border border-slate-300 px-2 text-sm" />}
          <label className="flex items-center gap-1 text-sm"><input type="checkbox" checked={picked.required} onChange={(e) => setFields((fs) => fs.map((f) => (f.id === picked.id ? { ...f, required: e.target.checked } : f)))} /> Required</label>
          <span className="flex items-center gap-1 text-sm">Size
            <button type="button" className="h-8 w-8 rounded-lg bg-slate-100 font-bold" onClick={() => setFields((fs) => fs.map((f) => (f.id === picked.id ? { ...f, w: Math.max(0.03, f.w * 0.85), h: Math.max(0.015, f.h * 0.85) } : f)))} aria-label="Smaller">−</button>
            <button type="button" className="h-8 w-8 rounded-lg bg-slate-100 font-bold" onClick={() => setFields((fs) => fs.map((f) => (f.id === picked.id ? { ...f, w: Math.min(1 - f.x, f.w * 1.15), h: Math.min(0.3, f.h * 1.15) } : f)))} aria-label="Bigger">+</button></span>
          <button type="button" onClick={() => { setFields((fs) => fs.filter((f) => f.id !== picked.id)); setPickedField(null); }} className="ml-auto inline-flex min-h-9 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-rose-600 hover:bg-rose-50"><Trash2 size={14} /> Remove</button>
        </div>}
      </div>
      <div className="mt-3">
        {pageUrls.length ? <SignPages mode="place" pages={env.pages} pageSrc={(n) => pageUrls[n]} fields={fields} people={ids} values={mine} picked={pickedField} onPick={(id) => {
            setPickedField(id);
            // Tapping one of my empty signature boxes signs it; a date, name or email of mine fills itself in.
            const f = fields.find((x) => x.id === id);
            if (f?.recipient === OWNER && !mine[f.id]) { if (f.type === "signature" || f.type === "initials") setSigning(f); else if (autoMine(f)) fillMine(f, autoMine(f)); }
          }}
          onAdd={(page, x, y) => {
            if (!who) return say("Add who signs first.");
            if (pickedField) return setPickedField(null);
            const s = FIELD_BY_TYPE.get(kind)!;
            const f: SignField = { id: signId(), recipient: who, type: kind, page, x: Math.min(1 - s.w, Math.max(0, x - s.w / 2)), y: Math.min(1 - s.h, Math.max(0, y - s.h / 2)), w: s.w, h: s.h, required: kind !== "checkbox" };
            setFields((fs) => [...fs, f]);
            // Mine: filled in as it's placed (the date, my name, my email; a signature box asks me to sign).
            if (who === OWNER) { setPickedField(f.id); if (kind === "signature" || kind === "initials") setSigning(f); else if (autoMine(f)) fillMine(f, autoMine(f)); else if (kind === "checkbox") fillMine(f, "x"); }
          }}
          onMove={(id, x, y) => setFields((fs) => fs.map((f) => (f.id === id ? { ...f, x, y } : f)))}
          onResize={(id, w, h) => setFields((fs) => fs.map((f) => (f.id === id ? { ...f, w, h } : f)))} />
          : <p className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500"><Loader2 className="animate-spin" size={16} /> Loading the pages…</p>}
      </div>
      <div className="mt-4 flex justify-end"><button type="button" className={PRIMARY} onClick={() => setStep("send")}>Next: {template ? "message" : "review and send"}</button></div>
      {signing && <SignatureMaker kind={signing.type === "initials" ? "initials" : "signature"} name={meName} onCancel={() => setSigning(null)}
        onDone={(png) => { const f = signing; setMine((m) => { const out = { ...m, [f.id]: png }; for (const x of fields) if (x.recipient === OWNER && x.type === f.type && !out[x.id]) out[x.id] = png; return out; }); setSigning(null); }} />}
    </section>}

    {step === "send" && <section className="mt-4 space-y-3">
      <label className="block rounded-2xl bg-white p-4 ring-1 ring-slate-200"><span className="text-sm font-bold">Message in the email</span>
        <textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={4} placeholder="Please review and sign. Thank you!" className="mt-2 w-full rounded-xl border border-slate-300 p-3 text-base" /></label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block rounded-2xl bg-white p-4 ring-1 ring-slate-200"><span className="text-sm font-bold">Remind people who haven't signed</span>
          <select value={reminderDays} onChange={(e) => setReminderDays(Number(e.target.value))} className={`${INPUT} mt-2`}>
            <option value={0}>Never</option><option value={1}>Every day</option><option value={2}>Every 2 days</option><option value={3}>Every 3 days</option><option value={7}>Every week</option>
          </select></label>
        <label className="block rounded-2xl bg-white p-4 ring-1 ring-slate-200"><span className="text-sm font-bold">Can be signed for</span>
          <select value={expireDays} onChange={(e) => setExpireDays(Number(e.target.value))} className={`${INPUT} mt-2`}>
            {[7, 14, 30, 60, 90, 120].map((d) => <option key={d} value={d}>{d} days</option>)}
          </select></label>
      </div>
      {!template && <div className="rounded-2xl bg-white p-4 ring-1 ring-slate-200">
        {fields.some((f) => f.recipient === OWNER) && <p className="mb-2 text-sm"><span className="mr-2 inline-block h-2.5 w-2.5 rounded-full" style={{ background: colorFor(ids, OWNER) }} /><b>You</b> <span className="text-slate-500">filled in {fields.filter((f) => f.recipient === OWNER && mine[f.id]).length} of {fields.filter((f) => f.recipient === OWNER).length} of your fields</span></p>}
        <p className="text-sm font-bold">Going to</p>
        <ul className="mt-2 space-y-1 text-sm">{people.filter((r) => r.name.trim() || r.email.trim()).map((r) => <li key={r.id} className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: colorFor(ids, r.id) }} />
          <b>{r.name || r.email}</b><span className="text-slate-500">{r.role === "inperson" ? "signs in person, here" : r.role === "cc" ? `gets a copy${r.email ? ` (${r.email})` : ""}` : r.email}{sequential && r.role !== "cc" ? ` · #${r.order}` : ""} · {fields.filter((f) => f.recipient === r.id).length} fields</span></li>)}</ul>
        {problems.length > 0 && <ul className="mt-3 space-y-1 rounded-xl bg-amber-50 p-3 text-sm text-amber-900" data-testid="sign-problems">{problems.map((p) => <li key={p}>{p}</li>)}</ul>}
      </div>}
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className={SECOND} onClick={() => void save()}>Save</button>
        {template ? <button type="button" className={PRIMARY} onClick={onUse}><Plus size={16} /> Use this template</button>
          : <button type="button" className={PRIMARY} disabled={!!problems.length || busy === "send"} onClick={send} data-testid="sign-send">{busy === "send" ? <Loader2 className="animate-spin" size={16} /> : <Mail size={16} />} {people.some((r) => r.role === "signer") ? "Send" : "Start signing"}</button>}
      </div>
    </section>}
  </div>;
}

const confirmDelete = () => { try { return window.confirm("Delete this document? This can't be undone."); } catch { return true; } };

// ─── A sent document: where it stands ───

function Detail({ api, env, onChange, onBack, onCopy, onDelete, say, onNew }: {
  api: ReturnType<typeof signApi>; env: OwnerEnvelope; onChange: (e: OwnerEnvelope) => void; onBack: () => void;
  onCopy: (as: "draft" | "template") => void; onDelete: () => void; say: (t: string) => void; onNew?: () => void;
}) {
  const [busy, setBusy] = useState("");
  const [voiding, setVoiding] = useState(false);
  const [reason, setReason] = useState("");
  const [tab, setTab] = useState<"people" | "doc" | "history">("history");
  const pageUrls = usePages(api, env);
  const ids = env.recipients.map((r) => r.id);
  const values = { ...(env.ownerValues ?? {}), ...allValues(env.recipients) };
  const turn = env.status === "sent" ? env.recipients.filter((r) => r.role !== "cc" && r.status !== "signed") : [];
  // Refresh while it's out, so signing shows up.
  useEffect(() => {
    if (env.status !== "sent") return;
    const t = setInterval(() => { void api.get(env.id).then(({ envelope }) => onChange(envelope)).catch(() => {}); }, 20_000);
    return () => clearInterval(t);
  }, [env.id, env.status]); // eslint-disable-line react-hooks/exhaustive-deps

  const download = async () => {
    setBusy("pdf");
    try { saveFile(await buildSignedPdf({ ...env, values, recipients: withSender(env) }, (n) => pageUrls[n] || api.pageBlob(env.id, n).then((b) => URL.createObjectURL(b))), fileName(env.title)); }
    catch (e: any) { say(e.message || "The PDF couldn't be made."); }
    setBusy("");
  };
  const copyLink = async (url: string) => { try { await navigator.clipboard.writeText(url); say("Link copied. It's private to that person."); } catch { say(url); } };

  // Layout E (the owner's pick, Dec 31, 2026): the document's full record. Who it's waiting on at the top, then
  // Activity (sent, emailed, viewed, signed, reminded, with times), Signers and Details.
  const [menu, setMenu] = useState(false);
  const waitingOn = turn.filter((r) => r.role !== "cc");
  const tone = env.status === "completed" ? "var(--green)" : env.status === "sent" ? "var(--orange)" : env.status === "declined" || env.status === "voided" || env.status === "expired" ? "var(--red)" : "var(--sec)";
  const headline = env.status === "sent" && waitingOn.length ? `Waiting on ${waitingOn.map((r) => r.name.split(" ")[0]).join(", ")}` : statusLine(env);
  const actions: [string, () => void, boolean?][] = [
    ...(env.status === "completed" ? [["Signed PDF", () => void download()] as [string, () => void]] : []),
    ...(env.status === "sent" ? [["Remind everyone", async () => { setBusy("remind"); try { const r = await api.remind(env.id); onChange(r.envelope); say(r.reminded ? `Reminder sent to ${r.reminded} ${r.reminded === 1 ? "person" : "people"}.` : "Nobody to email a reminder to."); } catch (e: any) { say(e.message); } setBusy(""); }] as [string, () => void], ["Void", () => setVoiding(true), true] as [string, () => void, boolean]] : []),
    ["Send again", () => onCopy("draft")], ["Save as template", () => onCopy("template")],
    ...(env.status !== "sent" ? [["Delete", () => { if (confirmDelete()) onDelete(); }, true] as [string, () => void, boolean]] : []),
  ];
  const look = (w: AuditEvent["what"]): [typeof Bell, string] => w === "signed" || w === "completed" ? [Check, "#34C759"] : w === "viewed" || w === "consented" ? [FileText, "#0A84FF"] : w === "sent" || w === "emailed" ? [Send, "var(--a)"] : w === "reminded" ? [Bell, "#8E8E93"] : w === "declined" || w === "voided" || w === "expired" ? [XCircle, "#FF3B30"] : [PenLine, "#8E8E93"];
  const WHAT: Record<AuditEvent["what"], string> = { created: "made the document", sent: "sent it", emailed: "was emailed", viewed: "viewed it", consented: "agreed to sign electronically", signed: "signed", declined: "declined", reminded: "was reminded", voided: "voided it", expired: "it expired", completed: "Everyone signed", corrected: "corrected it" };
  const line = (a: AuditEvent) => a.what === "completed" ? "Everyone signed" : a.what === "expired" ? "It expired" : a.what === "reminded" ? `Reminder sent to ${a.who}` : a.what === "emailed" ? `Emailed ${a.who}` : `${a.who === env.senderName ? "You" : a.who} ${WHAT[a.what]}`;
  const stamp = (iso?: string) => iso ? new Date(iso).toLocaleString(undefined, { weekday: new Date(iso).toDateString() === new Date().toDateString() ? undefined : "short", hour: "numeric", minute: "2-digit", ...(Date.now() - Date.parse(iso) > 6 * 864e5 ? { month: "short", day: "numeric" } : {}) }).replace(/^(\d)/, "Today $1") : "";

  return <IosPage accent={SIGN_ACCENT} testId="sign-detail">
    <IosNav back left="Back" onLeft={onBack} title="Arise Document Sign" right={<div style={{ position: "relative" }}>
      <IosCircle label="Share and more" onClick={() => setMenu((m) => !m)} testId="sign-detail-more"><Share size={18} /></IosCircle>
      {menu && <div role="menu" className="sign-menu">{actions.map(([l, fn, red]) => <button key={l} type="button" role="menuitem" onClick={() => { setMenu(false); fn(); }} style={{ color: red ? "var(--red)" : undefined }} data-testid={l === "Signed PDF" ? "sign-download" : undefined}>{l}</button>)}</div>}
    </div>} />
    <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "8px 16px 14px" }}>
      <span style={{ width: 48, height: 56, borderRadius: 8, background: "var(--card)", display: "grid", placeItems: "center", flex: "none" }}><FileSignature size={24} color="var(--sec)" /></span>
      <div style={{ minWidth: 0, flex: 1 }}>
        <h2 style={{ fontSize: 22, fontWeight: 700, lineHeight: 1.15 }}>{env.title}</h2>
        <div style={{ fontSize: 15, fontWeight: 600, color: tone }} data-testid="sign-detail-status">{headline}</div>
      </div>
    </div>
    <div style={{ padding: "0 16px" }}><IosSeg value={tab} onChange={setTab} label="Document record" options={[["history", "Activity"], ["people", "Signers"], ["doc", "Details"]]} /></div>

    {tab === "history" && <div className="ios-stack" style={{ paddingTop: 12 }}><IosCard testId="sign-history">
      {env.status === "sent" && waitingOn.map((r) => <div key={`w${r.id}`} className="sign-tl"><span className="sign-tl-dot" style={{ background: "var(--fill)", color: "var(--sec)" }}><Clock3 size={15} /></span>
        <div style={{ flex: 1, minWidth: 0 }}><div style={{ fontSize: 17, color: "var(--sec)" }}>Waiting on {r.name}</div><div style={{ fontSize: 13, color: "var(--sec)" }}>{r.status === "viewed" ? `Opened ${stamp(r.viewedAt)}` : r.status === "sent" ? `Emailed ${stamp(r.sentAt)}` : "Their turn comes after the others"}</div></div></div>)}
      {[...env.audit].reverse().map((a, i) => { const [I, c] = look(a.what);
        return <div key={i} className="sign-tl" data-testid="sign-history-row"><span className="sign-tl-dot" style={{ background: c }}><I size={15} color="#fff" /></span>
          <div style={{ flex: 1, minWidth: 0 }}><div style={{ fontSize: 17 }}>{line(a)}</div><div style={{ fontSize: 13, color: "var(--sec)" }}>{stamp(a.at)}{a.detail ? ` · ${a.detail}` : ""}{a.ip ? ` · ${a.ip}` : ""}</div></div></div>; })}
    </IosCard>
      {env.docHash && <p style={{ fontSize: 12, color: "var(--sec)", wordBreak: "break-all", padding: "8px 4px 0" }}>SHA-256 of the original: {env.docHash}</p>}
    </div>}

    {tab === "people" && <><IosHeader>{env.sequential ? "Signers, in order" : "Signers"}</IosHeader><IosGroup>
      {env.recipients.map((r) => {
        const link = env.links[r.id];
        const canSignHere = env.status === "sent" && r.role !== "cc" && r.status !== "signed" && turn.some((x) => x.id === r.id);
        return <div key={r.id} data-testid="sign-detail-person">
          <IosRow height={64} lead={<IosAvatar name={r.name} color={colorFor(ids, r.id)} />} title={`${r.name}${env.sequential && r.role !== "cc" ? ` · ${r.order}` : ""}`}
            sub={`${r.email ? `${r.email} · ` : ""}${r.role === "cc" ? "Gets a copy" : r.status === "signed" ? `Signed ${stamp(r.signedAt)}` : r.status === "declined" ? `Declined${r.declineReason ? `: ${r.declineReason}` : ""}` : r.status === "viewed" ? `Opened ${stamp(r.viewedAt)}` : r.status === "sent" ? (r.role === "inperson" ? "Ready to sign here" : `Emailed ${stamp(r.sentAt)}`) : "Waiting their turn"}`}
            end={r.status === "signed" ? <Check size={18} color="var(--green)" /> : undefined} />
          {link && env.status === "sent" && r.status !== "signed" && <div style={{ display: "flex", gap: 8, flexWrap: "wrap", padding: "0 16px 12px 68px" }}>
            {canSignHere && <a href={`#/sign/${tokenOf(link)}`} className="ios-pill is-fill" style={{ display: "inline-flex", alignItems: "center", gap: 5 }}><PenLine size={14} />{r.role === "inperson" ? "Sign in person now" : "Sign here with them"}</a>}
            {r.role !== "inperson" && <IosPill onClick={() => void copyLink(link)}>Copy their link</IosPill>}
            {r.role !== "inperson" && canSignHere && <IosPill onClick={async () => { try { const x = await api.remind(env.id, r.id); onChange(x.envelope); say(x.reminded ? `Reminder sent to ${r.name}.` : "No email to send to."); } catch (e: any) { say(e.message); } }}>Remind</IosPill>}
          </div>}
        </div>;
      })}
    </IosGroup></>}

    {tab === "doc" && <>
      <IosHeader>Details</IosHeader>
      <IosGroup>
        <IosRow title="Sent by" end={env.senderName} />
        {env.sentAt && <IosRow title="Sent" end={stamp(env.sentAt)} />}
        {env.completedAt && <IosRow title="Completed" end={stamp(env.completedAt)} />}
        <IosRow title="Pages" end={String(env.pages.length)} />
        <IosRow title="Signing order" end={env.sequential ? "One after another" : "Anyone first"} />
        {env.expiresAt && <IosRow title="Expires" end={new Date(env.expiresAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })} />}
      </IosGroup>
      <div style={{ padding: "16px 16px 0" }}>{pageUrls.length ? <SignPages mode="view" pages={env.pages} pageSrc={(n) => pageUrls[n]} fields={env.fields} people={ids} values={values} /> : <p style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, padding: "48px 0", fontSize: 15, color: "var(--sec)" }}><Loader2 className="animate-spin" size={16} /> Loading the pages…</p>}</div>
    </>}
    {onNew && <IosFloat onClick={onNew} testId="sign-detail-new"><Plus size={18} />New Document</IosFloat>}
    <style>{`.ios .sign-tl{display:flex;gap:12px;padding:8px 0;position:relative}.ios .sign-tl+.sign-tl::before{content:"";position:absolute;left:13px;top:-10px;height:18px;width:2px;background:var(--sep)}.ios .sign-tl-dot{width:28px;height:28px;border-radius:50%;display:grid;place-items:center;flex:none;margin-top:1px}.ios .sign-menu{position:absolute;right:0;top:40px;z-index:5;width:220px;background:var(--card);border-radius:14px;box-shadow:0 10px 30px rgba(0,0,0,.22);overflow:hidden}.ios .sign-menu button{display:block;width:100%;text-align:left;padding:12px 16px;font-size:17px;color:var(--label)}.ios .sign-menu button+button{border-top:.5px solid var(--sep)}`}</style>

    {voiding && <div className="fixed inset-0 kb-sheet z-50 flex items-end justify-center bg-slate-900/40 p-4 sm:items-center" role="dialog" aria-modal="true" aria-label="Void">
      <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl">
        <p className="text-lg font-black">Void this document?</p>
        <p className="mt-1 text-sm text-slate-500">Nobody can sign it after this. Everyone who hasn't signed gets an email saying so.</p>
        <textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why? (optional, goes in the email)" rows={3} className="mt-3 w-full rounded-xl border border-slate-300 p-3 text-base" />
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" className={SECOND} onClick={() => setVoiding(false)}>Back</button>
          <button type="button" className={`${BTN} bg-rose-600 text-white`} disabled={busy === "void"} onClick={async () => { setBusy("void"); try { onChange((await api.void(env.id, reason)).envelope); say("Voided."); } catch (e: any) { say(e.message); } setBusy(""); setVoiding(false); }}>Void it</button>
        </div>
      </div>
    </div>}
  </IosPage>;
}

/** What I fill in myself, in the field's tools: a signature button, a tick, or the words (a date picker for a date). */
function MineInput({ f, value, onChange, onSign }: { f: SignField; value: string; onChange: (v: string) => void; onSign: () => void }) {
  if (f.type === "signature" || f.type === "initials") return <button type="button" onClick={onSign} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-violet-100 px-3 text-sm font-bold text-violet-900" data-testid="sign-mine-sign"><PenLine size={14} /> {value ? "Sign again" : f.type === "initials" ? "Add my initials" : "Sign"}</button>;
  if (f.type === "checkbox") return <label className="flex items-center gap-1 text-sm font-semibold"><input type="checkbox" checked={!!value} onChange={(e) => onChange(e.target.checked ? "x" : "")} /> Ticked</label>;
  if (f.type === "date") {
    // A date picker, written the way the document shows it ("Dec 3, 2026"); typing works too.
    const asIso = (() => { const d = new Date(value); return value && !isNaN(d.getTime()) ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}` : ""; })();
    return <input type="date" value={asIso} onChange={(e) => onChange(e.target.value ? signDate(new Date(`${e.target.value}T12:00:00`)) : "")} aria-label="Date" className="min-h-9 rounded-lg border border-slate-300 px-2 text-sm" data-testid="sign-mine-date" />;
  }
  return <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={`Your ${(f.label || FIELD_BY_TYPE.get(f.type)!.label).toLowerCase()}`} aria-label="Fill in" className="min-h-9 min-w-40 flex-1 rounded-lg border border-slate-300 px-2 text-sm" data-testid="sign-mine-text" />;
}

/** The sender as a signer, for the certificate, when they filled in fields of their own. */
function withSender(env: OwnerEnvelope) {
  if (!Object.keys(env.ownerValues ?? {}).length) return env.recipients;
  return [{ id: OWNER, name: `${env.senderName} (sender)`, email: env.senderEmail, role: "signer" as const, order: 0, status: "signed" as const, signedAt: env.sentAt }, ...env.recipients];
}
