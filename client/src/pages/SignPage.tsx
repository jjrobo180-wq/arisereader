// Arise Sign: the page a signer opens from their email (arisetodo.com/sign/<link>). No account needed: the private link
// is what identifies them. They agree to sign electronically, fill in their own fields, sign, and can download the
// signed document once everyone has signed. Someone signing in person opens the same page on the sender's device.
import { useEffect, useMemo, useState } from "react";
import { useRoute } from "wouter";
import { CheckCircle2, Download, FileSignature, Loader2, ShieldCheck, XCircle } from "lucide-react";
import { FIELD_BY_TYPE, signDate, type SignField } from "@shared/ariseSign";
import { signerApi, type SignerView } from "@/lib/signApi";
import SignPages from "@/components/sign/SignPages";
import SignatureMaker, { savedSignature } from "@/components/sign/SignatureMaker";
import { allValues, buildSignedPdf, saveFile } from "@/lib/signPdf";

const fileName = (title: string) => `${title.replace(/[^\w\- ]+/g, "").trim() || "Signed document"} (signed).pdf`;
export const blobUrl = async (url: string, headers: Record<string, string> = {}) => { const r = await fetch(url, { headers }); if (!r.ok) throw new Error("A page didn't load."); return URL.createObjectURL(await r.blob()); };

export default function SignPage() {
  const [, params] = useRoute("/sign/:token");
  const link = params?.token || "";
  const api = useMemo(() => signerApi(link), [link]);
  const [env, setEnv] = useState<SignerView | null>(null);
  const [error, setError] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [started, setStarted] = useState(false);
  const [values, setValues] = useState<Record<string, string>>({});
  const [name, setName] = useState("");
  const [making, setMaking] = useState<SignField | null>(null);
  const [busy, setBusy] = useState<"" | "sign" | "decline" | "pdf">("");
  const [problem, setProblem] = useState("");
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState("");

  useEffect(() => {
    let live = true;
    api.get().then(({ envelope }) => {
      if (!live) return;
      setEnv(envelope); setName(envelope.me.name);
      const mine = envelope.recipients.find((r) => r.id === envelope.me.id)?.values ?? {};
      const start: Record<string, string> = { ...mine };
      for (const f of envelope.fields) if (f.recipient === envelope.me.id && f.type === "name" && !start[f.id]) start[f.id] = envelope.me.name;
      setValues(start);
    }).catch((e) => live && setError(e.message));
    return () => { live = false; };
  }, [api]);

  if (error) return <Shell><div className="rounded-2xl bg-white p-8 text-center shadow-sm ring-1 ring-slate-200"><XCircle className="mx-auto text-rose-500" size={36} /><p className="mt-3 font-bold">{error}</p></div></Shell>;
  if (!env) return <Shell><p className="flex items-center justify-center gap-2 py-20 text-sm font-semibold text-slate-500"><Loader2 className="animate-spin" size={16} /> Opening the document…</p></Shell>;

  const me = env.me;
  const mine = env.fields.filter((f) => f.recipient === me.id);
  const shown = { ...(env.ownerValues ?? {}), ...allValues(env.recipients), ...values };
  const people = env.recipients.map((r) => r.id);
  const todo = mine.filter((f) => f.required && !FIELD_BY_TYPE.get(f.type)!.auto && !values[f.id]);
  const preview: Record<string, string> = { ...shown };
  for (const f of mine) { if (f.type === "date") preview[f.id] = signDate(); if (f.type === "email" && me.email) preview[f.id] = me.email; }

  const download = async () => {
    setBusy("pdf"); setProblem("");
    try {
      const people = (env.recipientsFull ?? env.recipients) as any[];
      const sender = Object.keys(env.ownerValues ?? {}).length ? [{ id: "owner", name: `${env.senderName} (sender)`, email: env.senderEmail, role: "signer", status: "signed", signedAt: env.sentAt }] : [];
      const doc = { ...env, recipients: [...sender, ...people] as any, values: { ...(env.ownerValues ?? {}), ...allValues(env.recipients) }, audit: env.audit ?? [] };
      saveFile(await buildSignedPdf(doc, (n) => blobUrl(api.pageUrl(n))), fileName(env.title));
    } catch (e: any) { setProblem(e.message || "The PDF couldn't be made."); }
    setBusy("");
  };

  // Finished, closed, or not their turn.
  if (env.status === "completed" || me.status === "signed" || env.status !== "sent" || me.role === "cc" || !env.yourTurn || me.status === "declined") {
    const done = env.status === "completed";
    return <Shell title={env.title} from={env.senderName}>
      <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200" data-testid="sign-status">
        <div className="flex items-start gap-3">
          {done || me.status === "signed" ? <CheckCircle2 className="shrink-0 text-emerald-600" size={28} /> : <FileSignature className="shrink-0 text-slate-400" size={28} />}
          <div>
            <p className="text-lg font-black">{done ? "Everyone has signed." : me.status === "signed" ? "You've signed. Thank you!" : me.status === "declined" ? "You declined to sign this." : env.status === "voided" ? "The sender voided this document." : env.status === "expired" ? "This signing link has expired." : env.status === "declined" ? "Someone declined, so this document is closed." : me.role === "cc" ? "You'll get a copy when everyone has signed." : "It isn't your turn yet."}</p>
            <p className="mt-1 text-sm text-slate-500">{env.statusLine}{!done && me.status === "signed" ? ". You'll get an email with the signed document when everyone has signed." : ""}</p>
          </div>
        </div>
        {done && <button type="button" onClick={download} disabled={!!busy} className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#4b2a8a] px-5 font-bold text-white disabled:opacity-60" data-testid="sign-download">{busy === "pdf" ? <Loader2 className="animate-spin" size={16} /> : <Download size={16} />} Download the signed PDF</button>}
        {problem && <p className="mt-3 text-sm font-semibold text-rose-600">{problem}</p>}
      </div>
      <div className="mt-6"><SignPages mode="view" pages={env.pages} pageSrc={api.pageUrl} fields={env.fields} people={people} values={shown} /></div>
    </Shell>;
  }

  // Before they start: who sent it, the message, and the agreement to sign electronically.
  if (!started) return <Shell title={env.title} from={env.senderName}>
    <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200" data-testid="sign-consent">
      <p className="text-sm text-slate-500">{env.senderName}{env.senderEmail ? ` (${env.senderEmail})` : ""} sent you this to sign.</p>
      {env.message && <p className="mt-3 whitespace-pre-wrap rounded-xl bg-slate-50 p-3 text-sm">{env.message}</p>}
      <label className="mt-4 block text-sm font-bold">Your full name
        <input value={name} onChange={(e) => setName(e.target.value)} className="mt-1 block min-h-11 w-full rounded-xl border border-slate-300 px-3 text-base font-normal" autoComplete="name" />
      </label>
      <label className="mt-4 flex items-start gap-3 text-sm">
        <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0" data-testid="sign-agree" />
        <span>I agree to use electronic records and signatures for this document, and that my electronic signature is as valid as signing on paper.</span>
      </label>
      <div className="mt-5 flex flex-wrap gap-2">
        <button type="button" disabled={!agreed || !name.trim()} onClick={() => setStarted(true)} className="min-h-11 rounded-xl bg-[#4b2a8a] px-5 font-bold text-white disabled:opacity-50" data-testid="sign-start">Continue</button>
        <button type="button" onClick={() => setDeclining(true)} className="min-h-11 rounded-xl px-4 font-semibold text-slate-600 hover:bg-slate-100">Decline to sign</button>
      </div>
      {env.expiresAt && <p className="mt-4 text-xs text-slate-400">Can be signed until {new Date(env.expiresAt).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}.</p>}
    </div>
    {declining && <Decline reason={reason} setReason={setReason} busy={busy === "decline"} onCancel={() => setDeclining(false)} onDecline={async () => { setBusy("decline"); try { setEnv((await api.decline(reason)).envelope); } catch (e: any) { setProblem(e.message); } setBusy(""); setDeclining(false); }} />}
    {problem && <p className="mt-3 text-sm font-semibold text-rose-600">{problem}</p>}
  </Shell>;

  const fillField = (f: SignField) => {
    if (f.type === "checkbox") return setValues((v) => ({ ...v, [f.id]: v[f.id] ? "" : "x" }));
    if (f.type === "signature" || f.type === "initials") {
      const saved = values[f.id] ? "" : mine.filter((x) => x.type === f.type).map((x) => values[x.id]).find(Boolean) || "";
      if (saved) return setValues((v) => ({ ...v, [f.id]: saved }));
      setMaking(f);
    }
  };
  const next = todo[0];
  const sign = async () => {
    if (todo.length) { setProblem(`Fill in: ${todo.slice(0, 4).map((f) => f.label || FIELD_BY_TYPE.get(f.type)!.label).join(", ")}`); document.querySelector(`[data-testid="sign-pages"]`)?.scrollIntoView({ behavior: "smooth" }); return; }
    setBusy("sign"); setProblem("");
    try {
      const vals: Record<string, string | boolean> = {};
      for (const f of mine) if (values[f.id]) vals[f.id] = f.type === "checkbox" ? true : values[f.id];
      setEnv((await api.sign({ consent: true, name: name.trim(), values: vals })).envelope);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e: any) {
      // The signing may have gone through while the answer got lost (a dropped connection): look before saying it failed.
      const now = await api.get().then((r) => r.envelope).catch(() => null);
      if (now && (now.me.status === "signed" || now.status === "completed")) { setEnv(now); window.scrollTo({ top: 0, behavior: "smooth" }); }
      else setProblem(e.message);
    }
    setBusy("");
  };

  return <Shell title={env.title} from={env.senderName}>
    <div className="sticky top-0 z-20 -mx-4 mb-4 flex flex-wrap items-center gap-2 border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur">
      <p className="min-w-0 flex-1 text-sm font-semibold text-slate-700">{todo.length ? `${todo.length} ${todo.length === 1 ? "place" : "places"} left to fill in. Tap the yellow boxes.` : "All done. Tap Finish to sign."}</p>
      {next && <button type="button" onClick={() => document.querySelector(`[data-field="${next.id}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" })} className="min-h-10 rounded-xl bg-amber-100 px-3 text-sm font-bold text-amber-900">Next</button>}
      <button type="button" onClick={sign} disabled={busy === "sign"} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-[#4b2a8a] px-4 text-sm font-bold text-white disabled:opacity-60" data-testid="sign-finish">{busy === "sign" && <Loader2 className="animate-spin" size={14} />} Finish</button>
    </div>
    {problem && <p className="mb-3 rounded-xl bg-rose-50 p-3 text-sm font-semibold text-rose-700" role="alert">{problem}</p>}
    <SignPages mode="fill" me={me.id} active={next?.id ?? null} pages={env.pages} pageSrc={api.pageUrl} fields={env.fields} people={people} values={preview}
      onField={fillField} onText={(f, v) => setValues((x) => ({ ...x, [f.id]: v }))} />
    <div className="mt-6 flex flex-wrap gap-2">
      <button type="button" onClick={sign} disabled={busy === "sign"} className="min-h-11 rounded-xl bg-[#4b2a8a] px-5 font-bold text-white disabled:opacity-60">Finish and sign</button>
      <button type="button" onClick={() => setDeclining(true)} className="min-h-11 rounded-xl px-4 font-semibold text-slate-600 hover:bg-slate-100">Decline to sign</button>
    </div>
    {making && <SignatureMaker kind={making.type === "initials" ? "initials" : "signature"} name={name}
      onCancel={() => setMaking(null)}
      onDone={(png) => { const kind = making.type; setValues((v) => { const out = { ...v }; for (const f of mine) if (f.type === kind && !out[f.id]) out[f.id] = png; out[making.id] = png; return out; }); setMaking(null); }} />}
    {declining && <Decline reason={reason} setReason={setReason} busy={busy === "decline"} onCancel={() => setDeclining(false)} onDecline={async () => { setBusy("decline"); try { setEnv((await api.decline(reason)).envelope); } catch (e: any) { setProblem(e.message); } setBusy(""); setDeclining(false); }} />}
  </Shell>;
}

function Decline({ reason, setReason, busy, onCancel, onDecline }: { reason: string; setReason: (v: string) => void; busy: boolean; onCancel: () => void; onDecline: () => void }) {
  return <div className="fixed inset-0 kb-sheet z-50 flex items-end justify-center bg-slate-900/40 p-4 sm:items-center" role="dialog" aria-modal="true" aria-label="Decline to sign">
    <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl">
      <p className="text-lg font-black">Decline to sign?</p>
      <p className="mt-1 text-sm text-slate-500">The sender gets an email, and nobody else can sign this document.</p>
      <textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why? (optional)" rows={3} className="mt-3 w-full rounded-xl border border-slate-300 p-3 text-base" />
      <div className="mt-4 flex justify-end gap-2">
        <button type="button" onClick={onCancel} className="min-h-11 rounded-xl px-4 font-semibold text-slate-600 hover:bg-slate-100">Back</button>
        <button type="button" onClick={onDecline} disabled={busy} className="min-h-11 rounded-xl bg-rose-600 px-4 font-bold text-white disabled:opacity-60">Decline</button>
      </div>
    </div>
  </div>;
}

function Shell({ title, from, children }: { title?: string; from?: string; children: React.ReactNode }) {
  return <main className="min-h-screen bg-slate-100 pb-16 text-slate-900" data-testid="sign-page">
    <header className="bg-[#2a1650] px-4 py-3 text-white"><div className="mx-auto flex max-w-4xl items-center gap-2"><FileSignature size={20} /><span className="font-black">Arise Document Sign</span><span className="ml-auto flex items-center gap-1 text-xs text-white/70"><ShieldCheck size={14} /> Private link</span></div></header>
    <div className="mx-auto max-w-4xl px-4 pt-5">
      {title && <div className="mb-4"><h1 className="text-2xl font-black">{title}</h1>{from && <p className="text-sm text-slate-500">From {from}</p>}</div>}
      {children}
    </div>
  </main>;
}
