// Share a Docs, Sheets, Slides or Designs file (the owner, Dec 13, 2026: "there is no share collab button on arise
// docs"). The Share button sits by the file's name. Its owner shares it with people (email or username, or someone
// they already chat with) or a whole team from Chat, to edit or only view, and can change that or take them off.
// Everyone on it works on the same file: changes show up on the others' screens within seconds (lib/cloudDocs.ts).
// Someone it was shared with sees who can do what, and can leave it. Server: server/userDocs.ts.
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Eye, Loader2, Share2, Users, X } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { READ_ONLY_EVENT, docsApi, isSharedId, type ShareInfo, type ShareLevel } from "@/lib/cloudDocs";
import type { LivePerson } from "@/lib/liveDoc";

const KIND_WORD: Record<string, string> = { doc: "document", sheet: "spreadsheet", slides: "presentation", design: "design" };

export function ShareFileButton({ id, kind, name, access, onShared, onLeft }: {
  id: string; kind: string; name: string; access: "owner" | "view" | "edit";
  /** Turned on once it's shared with anyone, so other people's changes start showing up here. */ onShared?: (on: boolean) => void;
  /** After leaving a file someone shared with me. */ onLeft?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const mine = access === "owner" && !isSharedId(id);
  // View only: a try to change something (lib/cloudDocs.ts refuses it) makes the label say why for a moment.
  const [nudge, setNudge] = useState(false);
  useEffect(() => {
    if (access !== "view") return;
    let t = 0;
    const on = () => { setNudge(true); window.clearTimeout(t); t = window.setTimeout(() => setNudge(false), 2600); };
    window.addEventListener(READ_ONLY_EVENT, on);
    return () => { window.removeEventListener(READ_ONLY_EVENT, on); window.clearTimeout(t); };
  }, [access]);
  return <>
    {access === "view" && <span role="status" className={`inline-flex h-7 shrink-0 items-center gap-1 rounded-full px-2.5 text-[11px] font-bold transition-colors ${nudge ? "bg-amber-500 text-white" : "bg-amber-100 text-amber-800"}`} data-testid="office-view-only"><Eye size={12} /> {nudge ? "View only: you can look, not change" : "View only"}</span>}
    <button type="button" onClick={() => setOpen(true)} aria-label={mine ? `Share ${name}` : "Who this is shared with"} title={mine ? "Share" : "Shared with you"}
      className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-sky-600 px-3 text-[13px] font-bold text-white shadow-sm hover:bg-sky-700" data-testid="office-share">
      {mine ? <Share2 size={14} /> : <Users size={14} />}<span>{mine ? "Share" : "Shared"}</span>
    </button>
    {open && <ShareSheet id={id} kind={kind} name={name} mine={mine} access={access} onClose={() => setOpen(false)} onShared={onShared} onLeft={() => { setOpen(false); onLeft?.(); }} />}
  </>;
}

function ShareSheet({ id, kind, name, mine, access, onClose, onShared, onLeft }: {
  id: string; kind: string; name: string; mine: boolean; access: "owner" | "view" | "edit"; onClose: () => void; onShared?: (on: boolean) => void; onLeft: () => void;
}) {
  const { token } = useAuth();
  const api = useMemo(() => docsApi(token), [token]);
  const [info, setInfo] = useState<ShareInfo | null>(null);
  const [who, setWho] = useState("");
  const [level, setLevel] = useState<ShareLevel>("edit");
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  const word = KIND_WORD[kind] || "file";

  useEffect(() => { if (mine) api.shareInfo(id).then(setInfo, (e) => setMsg(e.message)); }, [api, id, mine]);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [onClose]);
  const run = async (key: string, fn: () => Promise<ShareInfo>, done?: string) => {
    setBusy(key); setMsg("");
    try { const next = await fn(); setInfo(next); onShared?.(!!next.shared); if (done) setMsg(done); }
    catch (e: any) { setMsg(e.message || "That didn't work. Try again."); }
    finally { setBusy(""); }
  };
  const add = () => { const w = who.trim(); if (!w) return; void run("add", () => api.share(id, { who: w, level }), `Shared with ${w}.`).then(() => setWho("")); };
  const onIt = new Set(info?.shared?.people.map((p) => p.id) ?? []);
  const teamsOn = new Set(info?.shared?.teams.map((t) => t.id) ?? []);
  const picks = (info?.people ?? []).filter((p) => !onIt.has(p.id)).slice(0, 12);

  const levelPick = (value: ShareLevel, change: (l: ShareLevel) => void, label: string) =>
    <select value={value} onChange={(e) => change(e.target.value as ShareLevel)} aria-label={label} className="h-9 shrink-0 rounded-lg border border-slate-200 bg-white px-2 text-[13px] font-semibold text-slate-700">
      <option value="edit">Can edit</option><option value="view">Can view</option>
    </select>;

  return createPortal(<div className="fixed inset-0 z-[1100] flex items-end justify-center bg-slate-900/40 p-0 sm:items-center sm:p-4 kb-sheet" onClick={onClose} role="dialog" aria-modal="true" aria-label={`Share ${name}`} data-testid="office-share-sheet">
    <div className="flex max-h-[88dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl bg-white text-slate-900 shadow-2xl sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
      <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-3">
        <Share2 size={18} className="text-sky-600" />
        <h2 className="min-w-0 flex-1 truncate text-[16px] font-bold">{mine ? `Share “${name}”` : `“${name}”`}</h2>
        <button type="button" onClick={onClose} aria-label="Close" className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"><X size={18} /></button>
      </div>
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-4 py-4">
        {!mine ? <div className="space-y-3 text-sm">
          <p>Someone shared this {word} with you. {access === "edit" ? "You can edit it: your changes save for everyone, and theirs show up here." : "You can view it. Ask its owner for edit access to change it."}</p>
          <button type="button" disabled={!!busy} onClick={async () => { if (!window.confirm(`Leave “${name}”? It won't be in your Shared list anymore.`)) return; setBusy("leave"); try { await api.leave(id); onLeft(); } catch (e: any) { setMsg(e.message); setBusy(""); } }}
            className="inline-flex h-10 items-center rounded-lg px-4 text-sm font-bold text-rose-600 ring-1 ring-rose-200 hover:bg-rose-50">{busy === "leave" ? "Leaving…" : "Leave this file"}</button>
        </div> : <>
          <section>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">Add people</h3>
            <form onSubmit={(e) => { e.preventDefault(); add(); }} className="flex gap-2">
              <input value={who} onChange={(e) => setWho(e.target.value)} placeholder="Email or username" aria-label="Email or username" autoCapitalize="none" autoCorrect="off" inputMode="email"
                className="h-10 min-w-0 flex-1 rounded-lg border border-slate-200 px-3 text-[16px] sm:text-sm" />
              {levelPick(level, setLevel, "Access for the new person")}
              <button type="submit" disabled={!who.trim() || !!busy} className="h-10 shrink-0 rounded-lg bg-sky-600 px-4 text-sm font-bold text-white disabled:opacity-50">{busy === "add" ? <Loader2 size={16} className="animate-spin" /> : "Share"}</button>
            </form>
            {picks.length > 0 && <div className="mt-2 flex flex-wrap gap-1.5" data-testid="office-share-picks">
              {picks.map((p) => <button key={p.id} type="button" disabled={!!busy} onClick={() => void run(`p${p.id}`, () => api.share(id, { userId: p.id, level }), `Shared with ${p.name}.`)}
                className="inline-flex h-8 items-center gap-1 rounded-full bg-slate-100 px-3 text-[13px] font-semibold text-slate-700 hover:bg-slate-200">+ {p.name}</button>)}
            </div>}
          </section>

          {(info?.teams.length ?? 0) > 0 && <section>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">Share with a team</h3>
            <ul className="space-y-1.5">{info!.teams.map((t) => <li key={t.id} className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2">
              <Users size={16} className="shrink-0 text-slate-500" />
              <span className="min-w-0 flex-1 truncate text-sm font-semibold">{t.name} <span className="font-normal text-slate-500">· {t.size} {t.size === 1 ? "person" : "people"}</span></span>
              {teamsOn.has(t.id) ? <>
                {levelPick(info!.shared!.teams.find((x) => x.id === t.id)!.level, (l) => void run(`t${t.id}`, () => api.share(id, { teamId: t.id, level: l })), `Access for ${t.name}`)}
                <button type="button" onClick={() => void run(`t${t.id}`, () => api.unshare(id, { teamId: t.id }))} aria-label={`Stop sharing with ${t.name}`} className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200"><X size={16} /></button>
              </> : <button type="button" disabled={!!busy} onClick={() => void run(`t${t.id}`, () => api.share(id, { teamId: t.id, level }), `Shared with ${t.name}.`)} className="h-9 shrink-0 rounded-lg bg-white px-3 text-[13px] font-bold text-sky-700 ring-1 ring-sky-200 hover:bg-sky-50">Share</button>}
            </li>)}</ul>
          </section>}

          <section>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">Who has it</h3>
            {!info ? <p className="text-sm text-slate-500">{msg ? "" : "Loading…"}</p>
              : !info.shared?.people.length ? <p className="text-sm text-slate-500">Only you, for now. People you add can open it from “Shared with me” in {word === "design" ? "Designs" : "their files"}.</p>
              : <ul className="space-y-1.5">{info.shared.people.map((p) => <li key={p.id} className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2">
                  <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-sky-100 text-sm font-bold text-sky-700">{p.name.slice(0, 1).toUpperCase()}</span>
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold">{p.name}</span>
                  {levelPick(p.level, (l) => void run(`p${p.id}`, () => api.share(id, { userId: p.id, level: l })), `Access for ${p.name}`)}
                  <button type="button" onClick={() => void run(`p${p.id}`, () => api.unshare(id, { userId: p.id }))} aria-label={`Stop sharing with ${p.name}`} className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200"><X size={16} /></button>
                </li>)}</ul>}
          </section>
        </>}
        {msg && <p className="rounded-lg bg-slate-100 px-3 py-2 text-sm font-semibold text-slate-700" role="status">{msg}</p>}
      </div>
    </div>
  </div>, document.body);
}

/** Who else is in this file right now (live typing), and whether it's connected. */
export function LiveBadge({ people, status }: { people: LivePerson[]; status: string }) {
  const others = people.filter((p) => !p.you);
  return <span className="inline-flex shrink-0 items-center gap-1" data-testid="docs-live" title={status === "live" ? (others.length ? `Here now: ${others.map((p) => p.name).join(", ")}` : "Live: changes show up for everyone as they're made") : status === "offline" ? "Offline: your changes go out when you're back" : "Connecting…"}>
    <span className={`h-2 w-2 rounded-full ${status === "live" ? "bg-emerald-500" : status === "offline" ? "bg-rose-500" : "animate-pulse bg-amber-400"}`} aria-hidden />
    <span className="flex -space-x-1.5">{others.slice(0, 4).map((p) => <span key={p.clientId} className="inline-flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold text-white ring-2 ring-white" style={{ background: p.color }} aria-label={p.name}>{p.name.slice(0, 1).toUpperCase()}</span>)}</span>
    {others.length > 4 && <span className="text-[11px] font-semibold text-slate-500">+{others.length - 4}</span>}
  </span>;
}

