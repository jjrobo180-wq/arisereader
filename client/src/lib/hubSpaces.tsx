// Your own hubs on this device (shared/hubSpaces.ts, server/hubSpaces.ts): the list, the + screen to make, join,
// rename, recolour and share hubs (and rename and recolour WorkHub, LifeHub and FamilyHub), the "you're in a
// sub-hub" bar, and which hub is open (HubSpaceContext).
import { createContext, useContext, useEffect, useRef, useState, useSyncExternalStore, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { Check, Copy, FlipHorizontal2, Layers, Lock, Plus, Trash2, Users, X } from "lucide-react";
import { API_BASE } from "@/lib/queryClient";
import { useAuth } from "@/context/AuthContext";
import { MIRROR_ROLES, PRIVATE_GROUPS, ROLE_WORDS, canManage, maySetRole, mirrorLine, roleOf, type MirrorRole } from "@shared/hubMirror";
import { BUILT_IN_NAMES, HUB_COLORS, cleanHubLooks, cleanHubSpace, subHubsOf, type BuiltInHub, type HubBase, type HubLooks, type HubSpace } from "@shared/hubSpaces";

/** The custom hub that's open (null in WorkHub, LifeHub and FamilyHub). */
export const HubSpaceContext = createContext<HubSpace | null>(null);
export const useHubSpace = () => useContext(HubSpaceContext);
export const HUBS_OPEN_EVENT = "arise:hubs-open";
export const hubHash = (id: string) => `#/hub/${id}`;

// ─── The list, shared by the switch and the + screen ─────────────────────────
/** How the side menu lists sub-hubs (the owner, Dec 3, 2026): the order they were dragged into and the ones archived. */
export type HubMenuPrefs = { order: string[]; archived: string[] };
const cleanMenu = (raw: any): HubMenuPrefs => ({
  order: Array.isArray(raw?.order) ? raw.order.filter((x: unknown) => typeof x === "string").slice(0, 200) : [],
  archived: Array.isArray(raw?.archived) ? raw.archived.filter((x: unknown) => typeof x === "string").slice(0, 200) : [],
});
type State = { spaces: HubSpace[]; looks: HubLooks; menu: HubMenuPrefs; loaded: boolean };
let state: State = { spaces: [], looks: {}, menu: { order: [], archived: [] }, loaded: false };
const subs = new Set<() => void>();
const set = (next: Partial<State>, uid?: number) => {
  state = { ...state, ...next };
  if (uid) try { localStorage.setItem(`arise-hubspaces:${uid}`, JSON.stringify({ spaces: state.spaces, looks: state.looks, menu: state.menu })); } catch { /* fine */ }
  subs.forEach((f) => f());
};
let loading: Promise<void> | null = null;

async function call<T>(token: string | null, path: string, init: RequestInit = {}): Promise<T> {
  const r = await fetch(`${API_BASE}${path}`, { ...init, headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, cache: "no-store" });
  const body = await r.json().catch(() => null);
  if (!r.ok) throw Object.assign(new Error(body?.message || "That didn't work. Try again."), { code: body?.code });
  return body as T;
}

export function useHubSpaces() {
  const { token, user } = useAuth();
  const uid = user?.id ? Number(user.id) : 0;
  const snap = useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => state, () => state);
  useEffect(() => {
    if (!uid || !token) return;
    if (!state.loaded) try { const kept = JSON.parse(localStorage.getItem(`arise-hubspaces:${uid}`) || "null"); if (kept) set({ spaces: (kept.spaces || []).map(cleanHubSpace).filter(Boolean), menu: cleanMenu(kept.menu), looks: cleanHubLooks(kept.looks) }); } catch { /* fine */ }
    if (!loading) loading = refresh(token, uid).finally(() => { loading = null; });
  }, [uid, token]);
  return { ...snap, api: hubApi(token, uid) };
}
async function refresh(token: string | null, uid: number) {
  try {
    const [list, looks, menu] = await Promise.all([
      call<{ spaces: unknown[] }>(token, "/api/hub-spaces"),
      call<{ data: unknown }>(token, "/api/app-data/hub-looks").catch(() => ({ data: null })),
      call<{ data: unknown }>(token, "/api/app-data/hub-menu").catch(() => ({ data: null })),
    ]);
    set({ spaces: list.spaces.map(cleanHubSpace).filter((s): s is HubSpace => !!s), looks: cleanHubLooks(looks.data), menu: cleanMenu(menu.data), loaded: true }, uid);
  } catch { set({ loaded: true }); }
}
const hubApi = (token: string | null, uid: number) => {
  const upsert = (s: HubSpace) => set({ spaces: [...state.spaces.filter((x) => x.id !== s.id), s] }, uid);
  const one = async (p: Promise<{ space: unknown }>) => { const s = cleanHubSpace((await p).space); if (s) upsert(s); return s!; };
  return {
    refresh: () => refresh(token, uid),
    create: (body: { name: string; color: string; base: HubBase; parent: string | null; workspace: unknown }) => one(call(token, "/api/hub-spaces", { method: "POST", body: JSON.stringify(body) })),
    join: (code: string) => one(call(token, "/api/hub-spaces/join", { method: "POST", body: JSON.stringify({ code }) })),
    get: (id: string) => one(call(token, `/api/hub-spaces/${id}`)),
    edit: (id: string, patch: { name?: string; color?: string }) => one(call(token, `/api/hub-spaces/${id}`, { method: "PATCH", body: JSON.stringify(patch) })),
    newCode: (id: string) => one(call(token, `/api/hub-spaces/${id}/code`, { method: "POST" })),
    /** Mirroring (shared/hubMirror.ts): on or off, who joins as what, what stays private. The owner only. */
    setMirror: (id: string, body: { on: boolean; joinAs?: MirrorRole; hidden?: string[] }) => one(call(token, `/api/hub-spaces/${id}/mirror`, { method: "POST", body: JSON.stringify(body) })),
    /** A person's role in a mirror (the owner, or a manager for editors and viewers). */
    setRole: (id: string, userId: number, role: MirrorRole) => one(call(token, `/api/hub-spaces/${id}/role`, { method: "POST", body: JSON.stringify({ userId, role }) })),
    removeMember: (id: string, userId: number) => one(call(token, `/api/hub-spaces/${id}/remove`, { method: "POST", body: JSON.stringify({ userId }) })),
    leave: async (id: string) => { await call(token, `/api/hub-spaces/${id}/leave`, { method: "POST" }); set({ spaces: state.spaces.filter((s) => s.id !== id) }, uid); },
    remove: async (id: string) => { await call(token, `/api/hub-spaces/${id}`, { method: "DELETE" }); set({ spaces: state.spaces.filter((s) => s.id !== id) }, uid); },
    /** The side menu's sub-hub order and archive (kept on the account, every device). */
    setMenu: async (menu: HubMenuPrefs) => {
      set({ menu: cleanMenu(menu) }, uid);
      await call(token, "/api/app-data/hub-menu", { method: "PUT", body: JSON.stringify({ data: state.menu }) });
    },
    /** WorkHub, LifeHub or FamilyHub with your own name and colour. */
    setLook: async (hub: BuiltInHub, look: { name: string; color: string } | null) => {
      const looks = { ...state.looks }; if (look) looks[hub] = look; else delete looks[hub];
      set({ looks }, uid);
      await call(token, "/api/app-data/hub-looks", { method: "PUT", body: JSON.stringify({ data: looks }) });
    },
  };
};

// ─── The open hub's setup, for a new hub made from it ────────────────────────
type SetupSource = { hub: BuiltInHub | string; base: HubBase; name: string; setup: () => unknown };
let source: SetupSource | null = null;
/** The open hub says what it is and how to copy its setup (call while it's open). */
export function useHubSetupSource(s: SetupSource | null) {
  useEffect(() => { source = s; return () => { if (source === s) source = null; }; });
}

// ─── The + screen ────────────────────────────────────────────────────────────
const BUILT_IN: { hub: BuiltInHub; full: string }[] = [{ hub: "work", full: "WorkHub" }, { hub: "life", full: "LifeHub" }, { hub: "family", full: "FamilyHub" }];
export const builtInName = (looks: HubLooks, hub: BuiltInHub) => looks[hub]?.name || BUILT_IN_NAMES[hub];

function Swatches({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  return <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Color">{HUB_COLORS.map((c) => <button key={c} type="button" role="radio" aria-checked={value === c} aria-label={c} onClick={() => onChange(c)}
    className={`h-6 w-6 rounded-full ring-offset-2 transition ${value === c ? "ring-2 ring-slate-900" : "hover:scale-110"}`} style={{ background: c }} />)}</div>;
}

/** A one-line on/off switch row. */
function SwitchRow({ on, onChange, title, sub, testId }: { on: boolean; onChange: (v: boolean) => void; title: string; sub: string; testId?: string }) {
  return <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} data-testid={testId}
    className="flex w-full items-center gap-3 rounded-xl bg-slate-50 px-3 py-2.5 text-left">
    <span className="min-w-0 flex-1"><span className="block text-sm font-bold text-slate-900">{title}</span><span className="block truncate text-xs text-slate-500">{sub}</span></span>
    <span className={`relative h-6 w-10 shrink-0 rounded-full transition ${on ? "bg-slate-900" : "bg-slate-300"}`}><span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? "left-[18px]" : "left-0.5"}`} /></span>
  </button>;
}

export function HubsSheet({ onClose, say, startInside = false, manage }: { onClose: () => void; say?: (m: string) => void; startInside?: boolean; /** Open on "Your hubs" with this one's Manage open (the menu's ⋯ › Edit or Share). */ manage?: string }) {
  const { spaces, looks, api } = useHubSpaces();
  const { user } = useAuth();
  const uid = Number(user?.id || 0);
  const here = source;
  const [tab, setTab] = useState<"new" | "mine" | "join">(manage ? "mine" : "new");
  const [name, setName] = useState(""); const [color, setColor] = useState<string>(HUB_COLORS[1]);
  const [inside, setInside] = useState(startInside);
  const [base, setBase] = useState<HubBase>(here?.base ?? "work");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(""); const [err, setErr] = useState("");
  const [open, setOpen] = useState<string | null>(manage ?? null);
  const toast = (m: string) => { say?.(m); };
  const run = async (k: string, fn: () => Promise<unknown>) => { setBusy(k); setErr(""); try { await fn(); } catch (e: any) { setErr(e.message); } finally { setBusy(""); } };
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [onClose]);

  const make = () => run("make", async () => {
    // A sub hub starts empty, its own (server/hubSpaces.ts, shared/subHubSetup.ts, Dec 13, 2026). A hub of its own starts
    // with the setup of the open hub when it's the same kind, else a fresh one of its kind.
    const from = !inside && here && here.base === base ? here.setup() : null;
    const s = await api.create({ name: name || "New hub", color, base: inside && here ? here.base : base, parent: inside && here ? here.hub : null, workspace: from ?? null });
    toast(`${s.name} is ready.`);
    onClose();
    window.location.hash = hubHash(s.id);
  });

  // Compact (Dec 2, 2026: "I don't want to have to scroll"): the tabs sit in the header, each choice is one line,
  // and the button stays at the bottom. The name box doesn't open the keyboard by itself.
  return createPortal(<div className="fixed inset-0 kb-sheet z-[660] flex items-end justify-center bg-slate-950/40 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label="Hubs" data-testid="hubs-sheet">
    <button type="button" aria-label="Close" className="absolute inset-0 cursor-default" onClick={onClose} />
    <div className="relative flex max-h-[88dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-white text-slate-900 shadow-2xl sm:rounded-3xl">
      <div className="flex items-center gap-2 px-4 pb-2 pt-3">
        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white"><Layers className="h-4 w-4" /></span>
        <div className="flex min-w-0 flex-1 gap-0.5 rounded-full bg-slate-100 p-0.5" role="tablist">{(["new", "mine", "join"] as const).map((t) => <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => { setTab(t); setErr(""); }}
          className={`flex-1 whitespace-nowrap rounded-full px-2 py-1.5 text-[13px] font-bold transition ${tab === t ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"}`}>{t === "new" ? "New hub" : t === "mine" ? "Your hubs" : "Join"}</button>)}</div>
        <button type="button" onClick={onClose} aria-label="Close" className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100"><X className="h-5 w-5" /></button>
      </div>
      {err && <p className="mx-4 mb-1 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700" role="alert">{err}</p>}
      {tab === "new" && <form className="flex min-h-0 flex-col" onSubmit={(e) => { e.preventDefault(); void make(); }} data-testid="hubs-new">
        <div className="space-y-3 overflow-y-auto px-4 pb-3 pt-1">
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="Hub name (Science Dept, Denver office…)" aria-label="Hub name" className="h-11 w-full rounded-xl border border-slate-200 px-3 text-base outline-none focus:border-slate-400" data-testid="hubs-name" />
          <Swatches value={color} onChange={setColor} />
          {here && <SwitchRow on={inside} onChange={setInside} title={`Sub-hub of ${here.name}`} sub={`A team, department or location inside ${here.name}`} testId="hubs-inside" />}
          {!inside && <div>
            <p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-400">What's it for?</p>
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1" role="radiogroup" aria-label="What's it for?">{(["work", "life"] as const).map((b) => <button key={b} type="button" role="radio" aria-checked={base === b} onClick={() => setBase(b)}
              className={`rounded-[10px] px-2 py-1.5 text-left transition ${base === b ? "bg-white shadow-sm" : ""}`} data-testid={`hubs-base-${b}`}>
              <span className={`block text-[13px] font-bold ${base === b ? "text-slate-900" : "text-slate-500"}`}>{b === "work" ? "Work" : "Personal"}</span>
              <span className="block truncate text-[11px] text-slate-500">{b === "work" ? "Students, lessons, meetings" : "Lists, calendar, home"}</span></button>)}</div>
          </div>}
          <p className="text-xs leading-snug text-slate-500">{inside ? `It starts empty, with just Home and Tasks: add its own plugins from the Plugin Store. Nothing from ${here?.name ?? "this hub"} is copied.` : here && here.base === base ? `It gets the same menu and plugins you have in ${here.name}, with nothing saved in it yet.` : "It starts with the usual menu and plugins, with nothing saved in it yet."} You can invite people to it afterward.</p>
        </div>
        <div className="border-t border-slate-100 px-4 pb-[max(.75rem,env(safe-area-inset-bottom))] pt-3">
          <button type="submit" disabled={!!busy} className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-slate-900 text-sm font-bold text-white disabled:opacity-60" data-testid="hubs-make"><span aria-hidden className="grid h-5 w-5 place-items-center rounded-md text-[10px] font-black text-white ring-1 ring-white/30" style={{ background: color }}>{(name.trim() || "H").slice(0, 1).toUpperCase()}</span>{busy ? "Making it…" : `Make ${name.trim() || "hub"}`}</button>
        </div>
      </form>}
      {tab === "join" && <form className="space-y-3 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-1" onSubmit={(e) => { e.preventDefault();
          void run("join", async () => { const s = await api.join(code); toast(`You joined ${s.name}.`); onClose(); window.location.hash = hubHash(s.id); }); }}>
        <p className="text-sm text-slate-600">Type the 6-letter code from the person who shared the hub.</p>
        <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} maxLength={8} placeholder="ABC123" aria-label="Hub code" className="h-12 w-full rounded-xl border border-slate-200 px-3 text-center font-mono text-xl tracking-[.3em] outline-none focus:border-slate-400" data-testid="hubs-code" />
        <button type="submit" disabled={!!busy || code.replace(/\W/g, "").length !== 6} className="h-11 w-full rounded-xl bg-slate-900 text-sm font-bold text-white disabled:opacity-50">{busy ? "Joining…" : "Join hub"}</button>
      </form>}
      {tab === "mine" && <div className="min-h-0 space-y-2 overflow-y-auto px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-1">
        {BUILT_IN.map(({ hub, full }) => <BuiltInRow key={hub} hub={hub} full={full} look={looks[hub]} onSave={(l) => void run(hub, () => api.setLook(hub, l))} />)}
        {spaces.length > 0 && <p className="pt-2 text-xs font-bold uppercase tracking-wide text-slate-400">Your own hubs</p>}
        {spaces.map((s) => <SpaceRow key={s.id} s={s} all={spaces} looks={looks} me={uid} open={open === s.id} onOpen={() => setOpen(open === s.id ? null : s.id)} api={api} run={run} />)}
      </div>}
    </div>
  </div>, document.body);
}

function BuiltInRow({ hub, full, look, onSave }: { hub: BuiltInHub; full: string; look?: { name: string; color: string }; onSave: (l: { name: string; color: string } | null) => void }) {
  const [edit, setEdit] = useState(false);
  const [name, setName] = useState(look?.name || BUILT_IN_NAMES[hub]); const [color, setColor] = useState(look?.color || "");
  return <div className="rounded-2xl border border-slate-200 p-3">
    <div className="flex items-center gap-2"><span className="h-3 w-3 rounded-full" style={{ background: look?.color || "#0f172a" }} /><b className="flex-1 text-sm">{look?.name || BUILT_IN_NAMES[hub]}</b><span className="text-xs text-slate-400">{full}</span>
      <button type="button" onClick={() => setEdit(!edit)} className="rounded-lg px-2 py-1 text-xs font-bold text-indigo-700 hover:bg-indigo-50">{edit ? "Close" : "Rename or colour"}</button></div>
    {edit && <div className="mt-3 space-y-3"><input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} aria-label={`${full}'s name`} className="h-10 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-slate-400" />
      <Swatches value={color} onChange={setColor} />
      <div className="flex gap-2"><button type="button" onClick={() => { onSave({ name, color }); setEdit(false); }} className="h-9 rounded-xl bg-slate-900 px-4 text-sm font-bold text-white">Save</button>
        {look && <button type="button" onClick={() => { onSave(null); setName(BUILT_IN_NAMES[hub]); setColor(""); setEdit(false); }} className="h-9 rounded-xl px-3 text-sm font-semibold text-slate-600 hover:bg-slate-100">Back to {BUILT_IN_NAMES[hub]}</button>}</div></div>}
  </div>;
}

function SpaceRow({ s, all, looks, me, open, onOpen, api, run }: { s: HubSpace; all: HubSpace[]; looks: HubLooks; me: number; open: boolean; onOpen: () => void; api: ReturnType<typeof hubApi>; run: (k: string, fn: () => Promise<unknown>) => Promise<void> }) {
  const [name, setName] = useState(s.name); const [copied, setCopied] = useState(false);
  const owner = s.ownerId === me;
  const role = roleOf(s, me);
  const manager = !!s.mirror && canManage(role);
  // In a mirror only the owner and managers rename, recolour, invite and remove.
  const canEditLook = !s.mirror || manager;
  const people = s.count ?? s.members.length;
  const parentName = !s.parent ? "" : s.parent === "work" || s.parent === "life" || s.parent === "family" ? builtInName(looks, s.parent) : all.find((p) => p.id === s.parent)?.name || "a hub";
  useEffect(() => { if (open) void api.get(s.id).catch(() => {}); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  return <div className="rounded-2xl border border-slate-200 p-3" data-testid={`hubs-row-${s.id}`}>
    <div className="flex items-center gap-2">
      <span className="h-3 w-3 rounded-full" style={{ background: s.color }} />
      <a href={hubHash(s.id)} className="min-w-0 flex-1 truncate text-sm font-bold hover:underline">{s.name}</a>
      {s.mirror && <MirrorMark className="shrink-0" />}
      <span className="truncate text-xs text-slate-400">{parentName ? `in ${parentName}` : s.base === "work" ? "like WorkHub" : "like LifeHub"}{people > 1 ? ` · ${people} people` : ""}</span>
      <button type="button" onClick={onOpen} className="rounded-lg px-2 py-1 text-xs font-bold text-indigo-700 hover:bg-indigo-50">{open ? "Close" : "Manage"}</button>
    </div>
    {open && <div className="mt-3 space-y-3 text-sm">
      {canEditLook && <><div className="flex gap-2"><input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} aria-label="Hub name" className="h-10 min-w-0 flex-1 rounded-xl border border-slate-200 px-3 outline-none focus:border-slate-400" />
        <button type="button" onClick={() => void run(`n${s.id}`, () => api.edit(s.id, { name }))} className="h-10 rounded-xl bg-slate-900 px-3 font-bold text-white">Rename</button></div>
      <Swatches value={s.color} onChange={(c) => void run(`c${s.id}`, () => api.edit(s.id, { color: c }))} /></>}
      <MirrorSettings s={s} me={me} api={api} run={run} />
      {(owner || manager) && s.code && <div className="rounded-xl bg-indigo-50 p-3"><p className="text-xs font-bold uppercase tracking-wide text-indigo-700">Share it</p>
        <p className="mt-1 text-slate-600">People join with this code: + → Join.</p>
        <div className="mt-2 flex items-center gap-2"><span className="font-mono text-xl font-bold tracking-[.25em] text-indigo-900">{s.code}</span>
          <button type="button" onClick={() => { void navigator.clipboard?.writeText(s.code!).then(() => { setCopied(true); window.setTimeout(() => setCopied(false), 1500); }).catch(() => {}); }} className="inline-flex h-8 items-center gap-1 rounded-lg bg-white px-2 text-xs font-bold text-indigo-700 ring-1 ring-indigo-200">{copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}{copied ? "Copied" : "Copy"}</button>
          <button type="button" onClick={() => void run(`k${s.id}`, () => api.newCode(s.id))} className="h-8 rounded-lg px-2 text-xs font-semibold text-indigo-700 hover:bg-white">New code</button></div></div>}
      <div><p className="mb-1 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-400"><Users className="h-3.5 w-3.5" />People</p>
        <ul className="divide-y divide-slate-100">{s.members.map((m) => {
          const theirs = roleOf(s, m.id);
          const choices = s.mirror ? MIRROR_ROLES.filter((r) => r === theirs || maySetRole(role, theirs, r)) : [];
          const mayRemove = m.id !== me && (owner || (manager && theirs !== "owner" && theirs !== "manager"));
          return <li key={m.id} className="flex items-center gap-2 py-1.5" data-testid={`hubs-person-${m.id}`}><span className="min-w-0 flex-1 truncate">{m.id === me ? "You" : m.name}{m.owner ? " · made it" : ""}</span>
            {s.mirror && theirs && (choices.length > 1 && m.id !== me
              ? <select value={theirs} onChange={(e) => void run(`role${m.id}`, () => api.setRole(s.id, m.id, e.target.value as MirrorRole))} aria-label={`${m.name}'s role`} className="h-8 rounded-lg border border-slate-200 bg-white px-1.5 text-xs font-semibold" data-testid={`hubs-role-${m.id}`}>
                  {choices.map((r) => <option key={r} value={r}>{ROLE_WORDS[r].name}</option>)}</select>
              : <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-600">{ROLE_WORDS[theirs].name}</span>)}
            {mayRemove && <button type="button" onClick={() => void run(`r${m.id}`, () => api.removeMember(s.id, m.id))} className="text-xs font-semibold text-rose-600 hover:underline">Remove</button>}</li>;
        })}</ul>
        {s.count && s.count > s.members.length ? <p className="pt-1 text-xs text-slate-500">{s.count - s.members.length} more {s.count - s.members.length === 1 ? "person" : "people"} in this mirror.</p> : null}</div>
      {owner ? <button type="button" onClick={() => { if (window.confirm(`Delete ${s.name} for everyone in it? Its things are deleted too. This can't be undone.`)) void run(`d${s.id}`, async () => { await api.remove(s.id); if (window.location.hash.startsWith(hubHash(s.id))) window.location.hash = "#/workhub"; }); }} className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-600 hover:underline"><Trash2 className="h-3.5 w-3.5" />Delete hub</button>
        : <button type="button" onClick={() => void run(`l${s.id}`, async () => { await api.leave(s.id); if (window.location.hash.startsWith(hubHash(s.id))) window.location.hash = "#/workhub"; })} className="text-xs font-bold text-rose-600 hover:underline">Leave hub</button>}
    </div>}
  </div>;
}

const builtInHref = (h: BuiltInHub) => (h === "work" ? "#/workhub" : h === "life" ? "#/lifehub" : "#/familyhub");

/** A hub's sub-hubs as underlined tabs (the owner picked this, Dec 2, 2026): "All" (the hub itself), then each sub-hub,
 *  the open one underlined, then + to make another. On a sub-hub's coloured bar they're white. */
function SubHubTabs({ root, rootName, rootHref, openId, night = false }: { root: string; rootName: string; rootHref: string; openId: string; night?: boolean }) {
  const { spaces } = useHubSpaces();
  const kids = subHubsOf(spaces, root);
  const tab = (on: boolean) => `inline-flex h-10 shrink-0 items-center gap-1.5 border-b-[3px] px-0.5 text-[14px] transition ${on ? "font-extrabold" : "border-transparent font-semibold"}`;
  const tabStyle = (on: boolean) => on ? { borderColor: night ? "#c4b5fd" : "#7c3aed", color: night ? "#fff" : "#0f172a" } : { color: night ? "rgba(203,213,225,.75)" : "#64748b" };
  return <nav aria-label={`${rootName}'s sub-hubs`} className="flex min-w-0 items-end gap-5 overflow-x-auto [scrollbar-width:none]" data-testid="sub-hub-tabs">
    <a href={rootHref} aria-current={openId === root ? "page" : undefined} aria-label={`All of ${rootName}`} className={tab(openId === root)} style={tabStyle(openId === root)}>All</a>
    {kids.map((k) => <a key={k.id} href={hubHash(k.id)} aria-current={openId === k.id ? "page" : undefined} className={tab(openId === k.id)} style={tabStyle(openId === k.id)} data-testid={`sub-hub-${k.id}`}>
      <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: k.color }} />{k.name}</a>)}
    <button type="button" onClick={() => window.dispatchEvent(new CustomEvent(HUBS_OPEN_EVENT, { detail: { inside: true } }))} aria-label="New sub-hub" title="New sub-hub" className="ml-auto inline-flex h-10 w-10 lg:ml-0 shrink-0 items-center justify-center rounded-lg transition hover:bg-black/5" style={{ color: night ? "#c4b5fd" : "#6d28d9" }} data-testid="sub-hub-add"><Plus className="h-4 w-4" /></button>
  </nav>;
}

const FULL_NAMES: Record<BuiltInHub, string> = { work: "WorkHub", life: "LifeHub", family: "FamilyHub" };

/**
 * How much of the banner is still on screen under the top bar, as --hub-banner-left (px) on the page (Dec 3, 2026).
 * The hubs' sidebars stick under the top bar and take the rest of the screen less this, so at the top of the page the
 * banner doesn't push the sidebar's end (the Plugin Store) off the bottom, and once it has scrolled away the sidebar
 * fills the screen again.
 */
export function useBannerRoom(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const root = document.documentElement;
    let frame = 0;
    const update = () => { frame = 0; const h = el.offsetHeight; root.style.setProperty("--hub-banner-left", `${Math.max(0, Math.round(h - Math.max(0, window.scrollY)))}px`); };
    const soon = () => { if (!frame) frame = requestAnimationFrame(update); };
    update();
    window.addEventListener("scroll", soon, { passive: true });
    window.addEventListener("resize", soon);
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(soon) : null;
    ro?.observe(el);
    return () => { window.removeEventListener("scroll", soon); window.removeEventListener("resize", soon); ro?.disconnect(); if (frame) cancelAnimationFrame(frame); root.style.removeProperty("--hub-banner-left"); };
  }, [ref]);
}

/** The bar under the top bar in every hub (Dec 3, 2026): "You're in <hub>." (for a sub-hub, which hub it's inside,
 *  with the way back), and the hub's sub-hub tabs when it has any. It takes the top bar's own background class
 *  (`barBg`), so it blends into the bar in day and night and every theme; a hub's colour is only on its icon.
 *  On a computer (lg and up) it's one row (the owner picked prototype 1, Dec 3, 2026): "You're in …", a thin line,
 *  then the sub-hub tabs and their +. Phones keep two rows. */
export function HubBanner({ hub, night = false, barBg, tabsOnly = false }: { hub: BuiltInHub | HubSpace; night?: boolean; barBg: string; /** Only the sub-hub tabs (All, There, +), under the page title in the quiet side-menu layout. */ tabsOnly?: boolean }) {
  const { spaces, looks } = useHubSpaces();
  const ref = useRef<HTMLDivElement>(null);
  useBannerRoom(ref);
  const space = typeof hub === "string" ? null : hub;
  const nameOf = (h: BuiltInHub) => looks[h]?.name || FULL_NAMES[h];
  const name = space ? space.name : nameOf(hub as BuiltInHub);
  const parent = space?.parent ?? null;
  const builtParent = parent === "work" || parent === "life" || parent === "family";
  const parentName = !parent ? "" : builtParent ? nameOf(parent as BuiltInHub) : spaces.find((p) => p.id === parent)?.name || "";
  const parentHref = !parent ? "" : builtParent ? builtInHref(parent as BuiltInHub) : hubHash(parent);
  const root = space ? (parentName ? parent! : space.id) : (hub as BuiltInHub);
  const rootName = space ? (parentName || space.name) : name;
  const rootHref = space ? (parentHref || hubHash(space.id)) : builtInHref(hub as BuiltInHub);
  const tabs = subHubsOf(spaces, root).length > 0;
  const ink = night ? { text: "#cbd5e1", strong: "#ffffff", line: "rgba(255,255,255,.07)", chip: "rgba(255,255,255,.1)" } : { text: "#475569", strong: "#0f172a", line: "rgba(15,23,42,.07)", chip: "rgba(15,23,42,.06)" };
  if (tabsOnly) return tabs ? <div data-testid="hub-banner-tabs"><SubHubTabs root={root} rootName={rootName} rootHref={rootHref} openId={space ? space.id : root} night={night} /></div> : null;
  const shared = space && space.members.length > 1 ? `, shared with ${space.members.length - 1} ${space.members.length === 2 ? "person" : "people"}` : "";
  return <div className={`${barBg} px-4`} style={{ borderTop: `1px solid ${ink.line}`, borderBottom: `1px solid ${ink.line}` }} data-duo-chrome="" data-testid="hub-banner" ref={ref}>
    <div className="lg:flex lg:items-center lg:gap-4" data-testid="hub-banner-row">
    <div className="flex min-h-9 items-center gap-2 py-1.5 text-[13px] font-medium lg:min-w-0 lg:shrink" style={{ color: ink.text }}>
      <Layers className="h-3.5 w-3.5 shrink-0" aria-hidden />
      <span className="min-w-0 truncate">You're in <b style={{ color: ink.strong }}>{name}</b>{parentName ? `, a sub-hub of ${parentName}` : shared}.</span>
      {parentHref && <a href={parentHref} className="ml-auto shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold lg:ml-1" style={{ background: ink.chip, color: ink.strong }}>Back to {parentName}</a>}
    </div>
    {tabs && <span aria-hidden className="hidden h-5 w-px shrink-0 lg:block" style={{ background: night ? "rgba(255,255,255,.16)" : "rgba(15,23,42,.14)" }} />}
    {tabs && <div className="-mt-1 lg:mt-0 lg:min-w-0 lg:flex-1"><SubHubTabs root={root} rootName={rootName} rootHref={rootHref} openId={space ? space.id : root} night={night} /></div>}
    </div>
  </div>;
}

/** The + screen, opened from any hub switch. Only one host listens even when two switches are drawn. */
let hostClaimed = 0;
export function HubsSheetHost({ say }: { say?: (m: string) => void }): ReactNode {
  const [open, setOpen] = useState(false);
  const [inside, setInside] = useState(false);
  const [manage, setManage] = useState<string | undefined>();
  useEffect(() => {
    if (hostClaimed) return;
    const me = ++hostClaimed;
    const o = (e: Event) => { const d = (e as CustomEvent).detail; setInside(!!d?.inside); setManage(typeof d?.manage === "string" ? d.manage : undefined); setOpen(true); };
    window.addEventListener(HUBS_OPEN_EVENT, o);
    return () => { window.removeEventListener(HUBS_OPEN_EVENT, o); if (hostClaimed === me) hostClaimed = 0; };
  }, []);
  return open ? <HubsSheet onClose={() => setOpen(false)} say={say} startInside={inside} manage={manage} /> : null;
}

// ─── Mirrors (shared/hubMirror.ts) ───────────────────────────────────────────
/** The small mark beside a mirrored hub's name in every list. */
export function MirrorMark({ className = "" }: { className?: string }) {
  return <span className={`inline-flex items-center gap-0.5 rounded-full bg-violet-100 px-1.5 py-px text-[10px] font-extrabold uppercase tracking-wide text-violet-700 ${className}`} title="Mirrored: shared live" data-testid="mirror-mark">
    <FlipHorizontal2 className="h-2.5 w-2.5" aria-hidden />Mirror</span>;
}

/** Manage › Mirror: on or off, who joins as what, and what stays private (the owner); everyone else sees what it means. */
function MirrorSettings({ s, me, api, run }: { s: HubSpace; me: number; api: ReturnType<typeof hubApi>; run: (k: string, fn: () => Promise<unknown>) => Promise<void> }) {
  const owner = s.ownerId === me;
  const role = roleOf(s, me);
  if (!owner && !s.mirror) return null;
  const groups = PRIVATE_GROUPS[s.base];
  const hidden = s.mirror?.hidden ?? groups.map((g) => g.id);
  const owner_name = s.members.find((m) => m.owner)?.name || "the owner";
  return <div className="rounded-xl bg-violet-50 p-3" data-testid="hubs-mirror">
    <div className="flex items-start gap-2">
      <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-violet-600 text-white"><FlipHorizontal2 className="h-4 w-4" /></span>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-bold uppercase tracking-wide text-violet-700">Mirror</p>
        <p className="mt-0.5 text-[13px] leading-snug text-slate-700">{s.mirror && role ? mirrorLine(role, owner_name, s.count ?? s.members.length) : "Share this exact hub, live, with your staff or family. You choose who can edit or only view, and private things stay private."}</p>
      </div>
      {owner && <button type="button" role="switch" aria-checked={!!s.mirror} aria-label="Mirror this hub" onClick={() => void run(`m${s.id}`, () => api.setMirror(s.id, { on: !s.mirror }))} data-testid="hubs-mirror-switch"
        className={`relative mt-1 h-6 w-10 shrink-0 rounded-full transition ${s.mirror ? "bg-violet-600" : "bg-slate-300"}`}><span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${s.mirror ? "left-[18px]" : "left-0.5"}`} /></button>}
    </div>
    {s.mirror && owner && <div className="mt-3 space-y-3">
      <label className="flex items-center gap-2 text-[13px] text-slate-700">People who join are
        <select value={s.mirror.joinAs} onChange={(e) => void run(`j${s.id}`, () => api.setMirror(s.id, { on: true, joinAs: e.target.value as MirrorRole }))} className="h-8 rounded-lg border border-violet-200 bg-white px-1.5 text-xs font-semibold" data-testid="hubs-mirror-join-as">
          {MIRROR_ROLES.map((r) => <option key={r} value={r}>{ROLE_WORDS[r].name.toLowerCase()}s</option>)}</select></label>
      <div>
        <p className="mb-1 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-violet-700"><Lock className="h-3 w-3" />Keep private</p>
        <p className="mb-1.5 text-xs text-slate-500">Only you see these. Your passcode, locked notes and apps behind your passcode are always private.</p>
        <div className="grid gap-1">{groups.map((g) => { const on = hidden.includes(g.id); return <label key={g.id} className="flex items-center gap-2 rounded-lg bg-white px-2 py-1.5 text-[13px]">
          <input type="checkbox" checked={on} onChange={() => void run(`h${g.id}`, () => api.setMirror(s.id, { on: true, hidden: on ? hidden.filter((x) => x !== g.id) : [...hidden, g.id] }))} className="h-4 w-4 accent-violet-600" data-testid={`hubs-private-${g.id}`} />{g.label}</label>; })}</div>
      </div>
      <p className="text-[11px] leading-snug text-slate-500">{MIRROR_ROLES.map((r) => `${ROLE_WORDS[r].name}: ${ROLE_WORDS[r].can.toLowerCase()}`).join(" ")}</p>
    </div>}
    {s.mirror && !owner && <p className="mt-2 text-[11px] leading-snug text-slate-500">Changes show up live. Private things in {owner_name}'s hub aren't shared.</p>}
  </div>;
}

/**
 * The pill on a mirrored hub, for the person who made it and everyone looking at it (Dec 13, 2026: "clearly show its
 * mirrored so the person that made it and the person that views it knows it"): "Mirrored · Live" and their role; a tap
 * says what that means, and the owner (or a manager) can open the mirror's settings. While it's open the hub's details
 * are asked for again every 30 seconds, so a new role takes effect without reopening.
 */
export function MirrorPill({ space }: { space: HubSpace }) {
  const { api } = useHubSpaces();
  const { user } = useAuth();
  const me = Number(user?.id || 0);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!space.mirror) return;
    const t = window.setInterval(() => { if (document.visibilityState === "visible") void api.get(space.id).catch(() => {}); }, 30_000);
    return () => window.clearInterval(t);
  }, [space.id, !!space.mirror]); // eslint-disable-line react-hooks/exhaustive-deps
  const role = roleOf(space, me);
  if (!space.mirror || !role) return null;
  const ownerName = space.members.find((m) => m.owner)?.name || "the owner";
  const people = space.count ?? space.members.length;
  return createPortal(<div className="pointer-events-none fixed inset-x-0 z-[58] flex justify-center px-3 bottom-[calc(env(safe-area-inset-bottom,0px)+5.25rem)] lg:bottom-4" data-testid="mirror-pill">
    <div className="pointer-events-auto max-w-sm">
      {open && <div className="mb-2 rounded-2xl bg-white p-3 text-[13px] leading-snug text-slate-700 shadow-xl ring-1 ring-violet-200" role="dialog" aria-label="About this mirror" data-testid="mirror-pill-card">
        <p className="font-bold text-slate-900">{role === "owner" ? "You're mirroring this hub" : `A mirror of ${ownerName}'s hub`}</p>
        <p className="mt-1">{role === "owner" ? mirrorLine(role, ownerName, people) : `You're ${role === "editor" ? "an" : "a"} ${ROLE_WORDS[role].name.toLowerCase()}: ${ROLE_WORDS[role].can.toLowerCase()}`}</p>
        <p className="mt-1 text-xs text-slate-500">{role === "owner" ? "Everything you change shows up for them within seconds. What you keep private never leaves your account." : "Changes show up here within seconds. Private things in it aren't shared with you."}
          {role === "viewer" ? " Anything you change here isn't saved." : ""}</p>
        <div className="mt-2 flex gap-2">
          {canManage(role) && <button type="button" onClick={() => { setOpen(false); window.dispatchEvent(new CustomEvent(HUBS_OPEN_EVENT, { detail: { manage: space.id } })); }} className="h-8 rounded-lg bg-violet-600 px-3 text-xs font-bold text-white">People and privacy</button>}
          <button type="button" onClick={() => setOpen(false)} className="h-8 rounded-lg px-3 text-xs font-semibold text-slate-600 hover:bg-slate-100">Close</button>
        </div>
      </div>}
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="mx-auto flex h-8 items-center gap-1.5 rounded-full bg-violet-600 pl-2 pr-3 text-xs font-bold text-white shadow-lg shadow-violet-900/20" data-testid="mirror-pill-button">
        <FlipHorizontal2 className="h-3.5 w-3.5" aria-hidden />
        <span>Mirrored</span>
        <span className="inline-flex items-center gap-1 text-violet-100"><span aria-hidden className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-300" />Live</span>
        <span className="rounded-full bg-white/20 px-1.5 py-px text-[10px] uppercase tracking-wide">{role === "owner" ? (people > 1 ? `${people - 1} see it` : "Yours") : ROLE_WORDS[role].name}</span>
      </button>
    </div>
  </div>, document.body);
}
