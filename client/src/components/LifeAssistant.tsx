// Arise Intelligence: the LifeHub assistant that knows the person and changes their things (shared/lifeAssistant.ts).
// The ✦ button opens a full-screen chat. Each message goes with a short picture of the person (only the areas
// they share, in Settings here); the changes the AI makes show under its reply, each with Undo.
import { useEffect, useMemo, useRef, useState, type ClipboardEvent, type FormEvent } from "react";
import { ArrowLeft, Bell, Bookmark, Brain, Check, ChevronRight, Copy, Flag, FileText, Globe, History, Loader2, Mic, Paperclip, Pencil, Plus, RotateCcw, Send, Settings2, Smartphone, Sparkles, Square, Trash2, Undo2, Volume2, X } from "lucide-react";
import { API_BASE } from "@/lib/queryClient";
import { useNight } from "@/lib/useNight";
import { aiAllowed, askAiConsent } from "@/lib/aiConsent";
import { isNativeApp } from "@/lib/nativeApp";
import { useFitData } from "@/pages/fit/fitStore";
import { smartPlanForAi } from "@/pages/fit/smartPlan";
import { takeAiLink, type AiAsk } from "@/lib/duoLinks";
import { listen, speak, stopSpeaking, voiceSupport, type Listening } from "@/lib/voice";
import { askForCheckins, checkinsAvailable, installCheckinTaps, scheduleCheckins } from "@/lib/aiCheckins";
import { downloadComputerAi, localAiStatus, localAsk, localWhy, type LocalStatus } from "@/lib/localAi";
import { premiumAppsOn, runAiAppAct } from "@/lib/aiAppActions";
import { docsApi } from "@/lib/cloudDocs";
import { fileContent, fileLabel, findFile } from "@shared/officeActions";
import { AREAS, LOCAL_SYSTEM, agreedAppAction, applyAll, saidYes, findPlugin, claimsWithoutDoing, emptyAssistant, isAppAction, localAnswerOk, localPrompt, onlyAsked, picture, quickCommand, readAnswer, refText, shares, wantsLocal, wantsUndo, type Action, type AppAction, type AppInfo, type AcctData, type AssistantPrefs, type ATask, type AList, type Done, type World } from "@shared/lifeAssistant";
import type { Family } from "@shared/familyHub";
import { factCards, type FactCard, type Ref } from "@shared/lifeAssistant";

type Change = { label: string; done: Done; undone?: boolean; /** Nothing to undo (an app was opened). */ fixed?: boolean };
type Turn = { role: "user" | "assistant"; content: string; changes?: Change[]; searched?: string; /** Answered by the device itself. */ onPhone?: false | "iphone" | "computer";
  /** Files sent with this message (names, and a small picture for photos). */ files?: { name: string; thumb?: string }[]; /** Saved to Notes. */ saved?: boolean;
  /** The things this answer is about (refs, "money:2026-12", "food:today"), what each ref pointed to, and the picture's
   *  line for refs only the picture knows: the fact cards under the answer are built from these and the data as it is
   *  now, so a card changes the moment the thing does. */ show?: string[]; cardRefs?: Record<string, Ref>; cardLines?: Record<string, string>;
  /** What the AI was given for this answer (for "That's wrong"), and whether it was reported. Kept on this screen only. */ pic?: string; reported?: boolean };
/** A file attached to the next message: a photo (made a JPEG), a PDF, or a document (sent as it is). */
type Att = { name: string; type: string; data: string; thumb?: string };
/** A saved conversation (kept on this device). */
type Chat = { id: string; title: string; at: string; turns: { role: "user" | "assistant"; content: string; files?: { name: string }[] }[] };
/** Opens Arise Intelligence from anywhere (the menu bar button, the iPhone widget): window.dispatchEvent(new CustomEvent(OPEN_AI, { detail: { text } })). */
export const OPEN_AI = "arise-ai-open";
const MAX_FILE = 15 * 1024 * 1024;
/** A photo or screenshot as a JPEG at most 1600 px on a side (small to send, sharp enough to read). */
async function photoData(file: File): Promise<{ data: string; thumb: string }> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; });
    const draw = (max: number, q: number) => { const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight)); const c = document.createElement("canvas"); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k); c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height); return c.toDataURL("image/jpeg", q); };
    return { data: draw(1600, 0.85), thumb: draw(160, 0.7) };
  } finally { URL.revokeObjectURL(url); }
}
const fileData = (file: File) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => no(r.error); r.readAsDataURL(file); });
/** Light formatting for answers: **bold**, and "- " or "1. " lines as lists. */
function Rich({ text }: { text: string }) {
  const bold = (line: string) => line.split(/(\*\*[^*]+\*\*)/g).map((part, i) => (/^\*\*[^*]+\*\*$/.test(part) ? <b key={i}>{part.slice(2, -2)}</b> : <span key={i}>{part}</span>));
  return <>{text.split("\n").map((line, i) => {
    const li = /^\s*(?:[-*•]|\d+[.)])\s+(.*)$/.exec(line);
    if (li) return <div key={i} className="flex gap-1.5 pl-1"><span aria-hidden>•</span><span>{bold(li[1])}</span></div>;
    const h = /^#{1,4}\s+(.*)$/.exec(line);
    if (h) return <div key={i} className="mt-1 font-bold">{bold(h[1])}</div>;
    return line.trim() ? <div key={i}>{bold(line)}</div> : <div key={i} className="h-2" />;
  })}</>;
}
type Workspace = { tasks: ATask[]; lists: AList[]; family: Family };
/** The app around the chat: what's in the menu and the gallery, and how to change them. */
export type AssistantApp = {
  info: AppInfo;
  /** Adds or removes a Plugin Store plugin; says what happened, or why it couldn't (ok false). */
  setPlugin: (id: string, on: boolean) => { ok: boolean; label: string };
  setTheme: (id: string) => void;
  setNight: (on: boolean) => void;
  /** Automatic: light or dark follows the phone or computer. */
  setNightAuto?: () => void;
  open: (id: string) => boolean;
};

const KEY = "arise-ai-chat";
const WORK_STARTERS = ["What's on my plate today?", "What meetings do I have this week?", "Remind me to email the team Friday at 9", "Which emails need a reply?", "Switch to night mode"];
const STARTERS = [
  "What's on my plate today?",
  "I had 2 eggs and toast for breakfast",
  "How many calories do I have left?",
  "How much money do I have left for fun?",
  "Remind me to call mom Friday at 5pm",
  "Which plugins would help me most?",
  "Switch to night mode",
];
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const uid = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

/** What another hub adds (WorkHub): its own picture, and its own data changes ("work.meetings"). */
export type AssistantExtra = {
  picture: (prefs: AssistantPrefs) => { text: string; more: Record<string, string>; refs: Record<string, Ref> };
  apply: (a: Action, refs: Record<string, Ref>, prefs: AssistantPrefs) => { label: string; undo: () => void } | null;
};

export function LifeAssistant({ token, accent, lift = false, raiseRem = 0, name, data, setData, app, hub = "life", extra, syncNow }: {
  /** Saves what's waiting and takes other devices' changes, so every answer is from the account as it is this second. */
  syncNow?: () => Promise<unknown>;
  token: string | null; accent: string; lift?: boolean; raiseRem?: number; name: string;
  data: Workspace; setData: (fn: (d: any) => any) => void; app?: AssistantApp;
  /** life: LifeHub. family: a FamilyHub shared with the family (what it remembers is shared too). work: WorkHub. */
  hub?: "life" | "family" | "work"; extra?: AssistantExtra;
}) {
  const [open, setOpen] = useState(false);
  // On the iPhone, "Send what you type to AI?" comes first, on its own, before the chat opens (App Review 5.1.2(i)).
  // The chat opens only after Allow: no keyboard coming up under the question, no "Thinking…" waiting on it, and it's
  // never asked twice in a row. "Not now" leaves the chat closed; the next tap asks again.
  const gate = async (): Promise<boolean> => !isNativeApp() || aiAllowed() || await askAiConsent();
  const [settings, setSettings] = useState(false);
  // Saved chats, kept on this device: the newest is picked up again if it's from the last 6 hours.
  const CHATS = `${KEY}s-${hub}`;
  const [chats, setChats] = useState<Chat[]>(() => { try { const c = JSON.parse(localStorage.getItem(CHATS) || "[]"); return Array.isArray(c) ? c : []; } catch { return []; } });
  const [chatId, setChatId] = useState<string>(() => { const c = chats[0]; return c && Date.now() - Date.parse(c.at) < 6 * 3600_000 ? c.id : uid(); });
  const [turns, setTurns] = useState<Turn[]>(() => (chats.find((c) => c.id === chatId)?.turns ?? []).map((t) => ({ role: t.role, content: t.content, files: t.files })));
  const [showChats, setShowChats] = useState(false);
  const [files, setFiles] = useState<Att[]>([]);
  const [editing, setEditing] = useState<number | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const abort = useRef<AbortController | null>(null);
  /** The files sent with the latest message (kept in memory only), so Try again and Edit send them again. */
  const lastSent = useRef<{ at: number; files: Att[] } | null>(null);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const list = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const fit = useFitData(hub === "work" ? null : token);
  const prefs: AssistantPrefs = data.family.assistant ?? emptyAssistant();
  const lastFile = useRef<{ id: string; kind: string; name: string } | null>(null);
  const latest = useRef({ data, fit: fit.data, prefs, app });
  const acctCache = useRef<{ at: number; data: AcctData | null } | null>(null);
  latest.current = { data, fit: fit.data, prefs, app };

  // The chat is saved as it goes (what was said and the files' names; photos and changes aren't kept).
  useEffect(() => {
    if (!turns.length) return;
    setChats((all) => {
      const title = (turns.find((t) => t.role === "user")?.content || "Chat").replace(/\s+/g, " ").slice(0, 60);
      const me: Chat = { id: chatId, title, at: new Date().toISOString(), turns: turns.slice(-60).map((t) => ({ role: t.role, content: t.content.slice(0, 8000), ...(t.files?.length ? { files: t.files.map((f) => ({ name: f.name })) } : {}) })) };
      const next = [me, ...all.filter((c) => c.id !== chatId)].slice(0, 50);
      try { localStorage.setItem(CHATS, JSON.stringify(next)); } catch { /* full: kept for now */ }
      return next;
    });
  }, [turns, chatId]); // eslint-disable-line react-hooks/exhaustive-deps
  const newChat = () => { abort.current?.abort(); setChatId(uid()); setTurns([]); setFiles([]); setError(""); setShowChats(false); setEditing(null); };
  const openChat = (c: Chat) => { abort.current?.abort(); setChatId(c.id); setTurns(c.turns.map((t) => ({ role: t.role, content: t.content, files: t.files }))); setShowChats(false); setError(""); setEditing(null); };
  const deleteChat = (id: string) => setChats((all) => { const next = all.filter((c) => c.id !== id); try { localStorage.setItem(CHATS, JSON.stringify(next)); } catch { /* */ } if (id === chatId) { setTurns([]); setChatId(uid()); } return next; });
  // Opened from elsewhere: the menu bar's Arise Intelligence button, the iPhone widget (?ai=1), a "Ask Arise Intelligence about this".
  useEffect(() => {
    const show = (d: Partial<AiAsk> | null | undefined) => { void gate().then((ok) => { if (ok) showNow(d); }); };
    const showNow = (d: Partial<AiAsk> | null | undefined) => {
      setOpen(true); setSettings(false); setShowChats(false);
      // Siri: "ask Arise Intelligence …" sends it now (and reads the answer aloud); talk mode starts listening.
      if (d?.send && d.text?.trim()) { window.setTimeout(() => void sendRef.current(d.text!, { voice: !!d.voice }), 250); return; }
      if (d?.talk) { window.setTimeout(() => talkRef.current.start(), 300); return; }
      // A check-in notification: Arise Intelligence asks its question first, and they answer.
      if (d?.opener) { setTurns((t) => (t.at(-1)?.content === d.opener ? t : [...t, { role: "assistant", content: d.opener! }])); window.setTimeout(() => box.current?.focus(), 250); return; }
      if (typeof d?.text === "string" && d.text.trim()) setDraft(d.text);
      // On a phone the keyboard comes up only when they tap the box (popping it up on open made the chat jump, Dec 5, 2026).
      const phone = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
      window.setTimeout(() => { if (d?.attach) picker.current?.click(); else if (!phone || d?.text?.trim()) box.current?.focus(); }, 200);
    };
    const go = (e: Event) => { const d = (e as CustomEvent).detail; if (d?.fromLink) takeAiLink(); show(d); };
    window.addEventListener(OPEN_AI, go);
    // A widget tap that came in before Arise Intelligence was on screen.
    const waiting = takeAiLink(); if (waiting) show(waiting);
    try { const q = new URLSearchParams(location.search); if (q.get("ai") === "1" || /[#&?]ai=1\b/.test(location.hash)) { void gate().then((ok) => { if (!ok) return; setOpen(true); if (q.get("new") === "1") newChat(); }); } } catch { /* no address */ }
    return () => window.removeEventListener(OPEN_AI, go);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  /** Adds picked, pasted or dropped files: photos become JPEGs, the rest are sent as they are (15 MB each, 6 at most). */
  const addFiles = async (list: FileList | File[]) => {
    const picked = Array.from(list).slice(0, 6 - files.length);
    const out: Att[] = [];
    for (const f of picked) {
      if (f.size > MAX_FILE) { setError(`${f.name} is too big (15 MB at most).`); continue; }
      try {
        if (f.type.startsWith("image/")) { const p = await photoData(f); out.push({ name: f.name || "photo.jpg", type: "image/jpeg", data: p.data, thumb: p.thumb }); }
        else out.push({ name: f.name, type: f.type || "application/octet-stream", data: await fileData(f) });
      } catch { setError(`Couldn't read ${f.name}.`); }
    }
    if (out.length) setFiles((x) => [...x, ...out].slice(0, 6));
  };
  useEffect(() => { list.current?.scrollTo({ top: list.current.scrollHeight, behavior: "smooth" }); }, [turns, busy, open]);
  // Live while it's open: the hub's data is pulled fresh every 30 seconds and whenever the app comes back to the front
  // (changes from another device, a check-off on the Tasks screen…). The cards under answers are drawn from it, and
  // the next message's picture is built from it, so nothing in the chat is ever older than that.
  const syncRef = useRef(syncNow);
  syncRef.current = syncNow;
  const canSync = !!syncNow;
  useEffect(() => {
    if (!open || !canSync) return;
    const pull = () => { if (document.visibilityState === "visible") void syncRef.current?.().catch(() => {}); };
    const t = window.setInterval(pull, 30_000);
    window.addEventListener("focus", pull);
    document.addEventListener("visibilitychange", pull);
    return () => { window.clearInterval(t); window.removeEventListener("focus", pull); document.removeEventListener("visibilitychange", pull); };
  }, [open, canSync]);
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { if (settings) setSettings(false); else setOpen(false); } };
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [open, settings]);

  /** Puts a changed world back into the app: to-dos and the family in LifeHub, the diary in Health & Fitness. */
  const commit = (before: World, after: World, nextPrefs: AssistantPrefs) => {
    if (after.tasks !== before.tasks || after.family !== before.family || nextPrefs !== latest.current.prefs) {
      setData((p: any) => ({ ...p, tasks: after.tasks, family: { ...after.family, assistant: nextPrefs } }));
    }
    if (after.fit && after.fit !== before.fit) { const nf = after.fit; fit.update(() => nf); }
  };
  // WorkHub: no personal fitness data in the picture.
  const worldNow = (): World => ({ tasks: latest.current.data.tasks, lists: latest.current.data.lists, family: latest.current.data.family, fit: hub === "work" ? null : latest.current.fit, fitToday: hub === "work" || !latest.current.fit ? null : smartPlanForAi(latest.current.fit) });

  /** Sends a message. `base` is the chat before it (for an edited or re-asked message); while an answer is coming,
   * sending again stops it and sends the new message now. */
  async function send(text: string, opts: { base?: Turn[]; files?: Att[]; voice?: boolean } = {}) {
    const sent = opts.files ?? files;
    const content = text.trim() || (sent.length ? (sent.every((f) => f.type.startsWith("image/")) ? "What's in this?" : "Read this and tell me what matters.") : "");
    if (!content) return;
    if (busy) abort.current?.abort();
    const ctl = new AbortController(); abort.current = ctl;
    const base = opts.base ?? turns;
    if (sent.length) lastSent.current = { at: base.length, files: sent };
    const next: Turn[] = [...base, { role: "user", content, ...(sent.length ? { files: sent.map((f) => ({ name: f.name, thumb: f.thumb })) } : {}) }];
    // Said out loud (talk mode, Siri): the answer is read aloud too.
    speakAt.current = opts.voice || talking.current ? next.length : null;
    stopSpeaking();
    setTurns(next); setDraft(""); setFiles([]); setEditing(null); setError(""); setBusy(true);
    const now = new Date();
    const appNow = latest.current.app;
    const hasLink = /https?:\/\/\S+/i.test(content);
    // "Undo that" / "I didn't ask you to do that": the last changes are taken back right away.
    if (!sent.length && wantsUndo(content)) {
      let ti = -1;
      for (let k = base.length - 1; k >= 0 && ti < 0; k--) if (base[k].role === "assistant" && base[k].changes?.some((c) => !c.undone && !c.fixed)) ti = k;
      if (ti >= 0) {
        let w = worldNow(), p = latest.current.prefs;
        const before = w, labels: string[] = [];
        const list = base[ti].changes!;
        for (let j = list.length - 1; j >= 0; j--) { const c = list[j]; if (c.undone || c.fixed) continue; const r = c.done.undo(w, p); w = r.world; p = r.prefs; labels.unshift(c.label); }
        commit(before, w, p);
        const undoneTurns = next.map((t, k) => (k !== ti ? t : { ...t, changes: t.changes!.map((c) => (c.fixed ? c : { ...c, undone: true })) }));
        setTurns([...undoneTurns, { role: "assistant", content: `Sorry about that. I undid ${labels.length === 1 ? "it" : "all of it"}:\n${labels.map((l) => `- ${l}`).join("\n")}\n\nI'll only change things when you ask.` }]);
        setBusy(false);
        return;
      }
    }
    // Instant: night/day mode, a theme, opening an app, adding a plugin by name. No AI, no wait.
    const quick = !sent.length && appNow && shares(latest.current.prefs, "app") ? quickCommand(content, appNow.info) : null;
    if (quick) {
      const changes = quick.map((a) => appChange(a)).filter((c): c is Change => !!c);
      if (changes.length) {
        setTurns((t) => [...t, { role: "assistant", content: "", changes }]);
        if (quick.some((a) => a.type === "open_app")) window.setTimeout(() => setOpen(false), 700);
        setBusy(false);
        return;
      }
    }
    // Up to the second: the account as it is right now (changes from another device included), then a moment for
    // the hub to hand the new data back to this screen (latest.current), before anything is read.
    if (syncNow) { await syncNow().catch(() => {}); await new Promise((done) => setTimeout(done, 40)); }
    // Accountability lives on the server (shared with the people they invited): fetched only when the question is
    // about it, or kept from the last 2 minutes, so other messages don't wait on it.
    let acct: AcctData | null = acctCache.current && Date.now() - acctCache.current.at < 120_000 ? acctCache.current.data : null;
    if (token && !acct && hub !== "work" && /\b(accountab|wife|husband|partner|buddy|spouse|check-?in|did (she|he|they)|my (son|daughter|kid|family))/i.test(content)) {
      try {
        const r = await fetch(`${API_BASE}/api/accountability?tz=${encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone)}`, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(4000) });
        if (r.ok) { const b = await r.json(); if (Array.isArray(b?.spaces) && b.spaces.length) acct = { me: b.me, tasks: b.tasks || [], checkins: b.checkins || [], spaces: b.spaces }; acctCache.current = { at: Date.now(), data: acct }; }
      } catch { /* not reachable: answered without it */ }
    }
    const pic = picture({ ...worldNow(), acct }, { name, now, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone }, latest.current.prefs, appNow && shares(latest.current.prefs, "app") ? appNow.info : undefined);
    // Where they are: plugins it adds or opens go to this hub, and it never offers another one.
    pic.text = `They're in ${hub === "work" ? "WorkHub" : hub === "family" ? "FamilyHub" : "LifeHub"} right now: anything you add or open goes here.\n${pic.text}`;
    if (extra) { const x = extra.picture(latest.current.prefs); pic.text = `${pic.text}\n\n${x.text}`.slice(0, 30000); Object.assign(pic.more, x.more); Object.assign(pic.refs, x.refs); }
    try {
      // The cloud AI is asked right away. For a quick question about their own things (never a change), the iPhone's
      // own model is asked at the same time, and its answer is used if it's ready first and good: the fastest
      // good answer wins, so nobody waits on the slower one.
      let onPhone: false | "iphone" | "computer" = false;
      const cloudCtl = new AbortController();
      ctl.signal.addEventListener("abort", () => cloudCtl.abort());
      const cloud = (async () => {
        const res = await fetch(`${API_BASE}/api/assistant`, {
          method: "POST",
          headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
          body: JSON.stringify({ hub, today: today(), tz: Intl.DateTimeFormat().resolvedOptions().timeZone, place: latest.current.data.family.weather?.place || "", about: pic.text, more: pic.more,
            // Premium plugins they've added (Potty Training…), even ones with nothing saved yet, so the AI can act in them.
            apps: premiumAppsOn(appNow?.info, hub),
            // Each answer carries what it changed (and what they undid), so the AI knows what's already done.
            messages: next.slice(-20).map((t) => ({ role: t.role, content: [t.content || (t.changes?.length ? "Done." : ""),
              t.files?.length && t !== next[next.length - 1] ? `[Attached earlier: ${t.files.map((f) => f.name).join(", ")}]` : "",
              t.changes?.length ? `[Changes made: ${t.changes.map((c) => `${c.label}${c.undone ? " (they undid this)" : ""}`).join("; ")}]` : ""].filter(Boolean).join("\n") })),
            ...(sent.length ? { files: sent.map((f) => ({ name: f.name, type: f.type, data: f.data })) } : {}) }),
          signal: cloudCtl.signal,
        });
        const b = await res.json().catch(() => null);
        if (!res.ok) throw new Error(b?.message || (res.status === 413 ? "Those files are too big to send together. Try fewer." : "Ari couldn't answer right now."));
        return b;
      })();
      const phone = (async () => {
        if (sent.length || hasLink || latest.current.prefs.local === false || !wantsLocal(content)) return null;
        const here = await localAiStatus();
        if (!here?.available) return null;
        const raw = await localAsk(LOCAL_SYSTEM, localPrompt(pic.text, next.slice(-4).map((t) => ({ role: t.role, content: t.content }))), 300, 6000);
        const a = raw ? readAnswer(raw) : null;
        return a && localAnswerOk(a, content, base.filter((t) => t.role === "assistant").slice(-4).map((t) => t.content)) ? { body: { reply: a.reply, actions: [] }, where: here.where ?? "iphone" } : null;
      })().catch(() => null);
      cloud.catch(() => null); // handled below
      let body: any = null;
      const first = await Promise.race([cloud.then((b) => ({ from: "cloud" as const, b }), (e) => ({ from: "cloud" as const, e })), phone.then((p) => ({ from: "phone" as const, p }))]);
      if (first.from === "phone" && first.p) { body = first.p.body; onPhone = first.p.where as "iphone" | "computer"; cloudCtl.abort(); }
      else body = await cloud;
      if (ctl.signal.aborted) return;
      let actions: Action[] = Array.isArray(body?.actions) ? body.actions : [];
      // Only what their message asked for: every change is checked against what they said (shared/lifeAssistant.ts
      // onlyAsked). A to-do is only checked off or changed when they name it, a new one only when they ask for one.
      const lastReply = [...base].reverse().find((t) => t.role === "assistant")?.content ?? "";
      const checked = onlyAsked(actions, content, (ref) => refText(pic, ref), lastReply);
      actions = checked.keep;
      // "Yes" to its own offer to add, open or switch to something, and no change came: the change it offered.
      const agreed = agreedAppAction(content, lastReply, latest.current.app?.info, actions);
      if (agreed) actions = [...actions, agreed];
      const held = checked.skipped.length > 0;
      let changes: Change[] = [];
      const failed: string[] = [];
      if (actions.length) {
        const before = worldNow();
        const r = applyAll(actions, before, latest.current.prefs, pic.refs, new Date(), uid);
        if (r.done.length) { commit(before, r.world, r.prefs); changes = r.done.map((d) => ({ label: d.label, done: d })); }
        // Another hub's own data (WorkHub's meetings, lessons…).
        if (extra) for (const a of actions) {
          if (!("key" in a && String((a as any).key).startsWith("work.")) && !("ref" in a && pic.refs[(a as any).ref]?.key?.startsWith("work."))) continue;
          const d = extra.apply(a, pic.refs, latest.current.prefs);
          if (d) changes.push({ label: d.label, done: { label: d.label, world: worldNow(), prefs: latest.current.prefs, undo: (w, p) => { d.undo(); return { world: w, prefs: p }; } } });
        }
        // Changes to the app itself: plugins, theme, day or night, opening an app.
        let opened = false;
        for (const a of actions.filter(isAppAction)) { const c = appChange(a); if (c) { changes.push(c); if (a.type === "open_app") opened = true; } }
        if (opened) window.setTimeout(() => setOpen(false), 900);
        // Premium plugins' own data (Potty Training's log and reminder, any pro-… app): saved like the app saves it.
        for (const a of actions) {
          if (a.type !== "app") continue;
          const r = await runAiAppAct(token, a);
          if (r.ok) { const u = r.undo; changes.push({ label: r.label, done: { label: r.label, world: worldNow(), prefs: latest.current.prefs, undo: (w, p) => { void u(); return { world: w, prefs: p }; } } }); }
          else failed.push(r.why);
        }
        // A new Doc, Sheet or Slides file, saved the way the Office apps' "New" button saves one (in Docs/Sheets/Slides).
        for (const a of actions) {
          if (a.type !== "make_file") continue;
          try {
            const d = await docsApi(token).create(a.kind, a.name, fileContent(a), "ai");
            lastFile.current = { id: d.id, kind: d.kind, name: d.name };
            const label = fileLabel(a);
            changes.push({ label, done: { label, world: worldNow(), prefs: latest.current.prefs, undo: (w, p) => { void docsApi(token).trash(d.id).catch(() => {}); return { world: w, prefs: p }; } } });
          } catch (e: any) { failed.push(`${a.name} couldn't be made (${e?.message || "try again"}).`); }
        }
      }
      // Opening one of their files (Nov 30, 2026: "Opening the Missing Assignments Tracker for you now" opened
      // nothing): found by name among their Docs, Sheets and Slides, or the one just made, then opened in its app.
      // Also when the reply says it's opening a file but sent no open_file.
      // "Where is it?" / "where is the worksheet" / "open it" (Nov 30, 2026: answered "I didn't change anything"):
      // opens the file they mean, or the newest one the AI made.
      const asksForFile = /\b(where|open|show me|pull up|find|take me)\b/i.test(content) && /\b(it|that|sheet|worksheet|tracker|spreadsheet|doc|document|slides|deck|file|list)\b/i.test(content) && !/\b(make|create|build|write|draft|new)\b/i.test(content);
      const wantsOpen = actions.find((a): a is Extract<typeof a, { type: "open_file" }> => a.type === "open_file")
        ?? (asksForFile ? { type: "open_file" as const, name: [...content.matchAll(/["“]([^"”]{2,80})["”]/g)][0]?.[1] || "" } : undefined)
        ?? (/\b(open(ing)?|pulling up|here'?s)\b/i.test(String(body?.reply || "")) && /\b(sheet|worksheet|tracker|spreadsheet|doc|document|slides|deck|file)\b/i.test(String(body?.reply || "")) && (saidYes(content) || /\b(open|show|where)\b/i.test(content))
          ? { type: "open_file" as const, name: [...String(body?.reply || "").matchAll(/["“]([^"”]{2,80})["”]/g)][0]?.[1] || /\bopen(?:ing)?\s+(?:up\s+)?(?:the|your)\s+(.{3,80}?)(?:\s+(?:worksheet|sheet|spreadsheet|doc|document|file|deck))?(?:\s+for you|\s+now|[.!?]|$)/i.exec(String(body?.reply || ""))?.[1] || lastFile.current?.name || "" } : undefined);
      if (wantsOpen) {
        const r = await openFile(wantsOpen.name, wantsOpen.kind);
        if (r) changes.push({ label: r, fixed: true, done: { label: "", world: worldNow(), prefs: latest.current.prefs, undo: (w, p) => ({ world: w, prefs: p }) } });
        else failed.push(wantsOpen.name ? `There's no file called "${wantsOpen.name}" in your Docs, Sheets or Slides yet. Say "make it as a sheet" and I'll make it.` : `I haven't made any files for you yet. Every file I make is in the AI Files plugin (and in Docs, Sheets or Slides).`);
      }
      // No internal ids ("(food1)", "[t3]") in what they read.
      let reply = String(body?.reply || (changes.length ? "Done." : "")).replace(/\s*[[(](?:[a-z]{1,5}|\$)\d{1,4}[\])]/g, "");
      // A yes it carried out here: what was done, never the server's "I can't do that" from before.
      if (agreed && changes.length && (/can'?t do that|couldn'?t do that|nothing changed/i.test(reply) || claimsWithoutDoing(reply, []))) reply = `Done: ${changes.map((c) => c.label).join("; ")}.`;
      if (held && !changes.length && claimsWithoutDoing(reply, [])) reply = "I didn't change anything, since your message didn't ask me to. Tell me what you'd like me to do and I'll do it.";
      else if (held && claimsWithoutDoing(reply, [])) reply = `Done: ${changes.map((c) => c.label).join("; ")}.`;
      // Something it tried in an app didn't work: never "Got it, I started the timer" when nothing started.
      if (failed.length) reply = changes.length ? `${changes.map((c) => c.label).join("; ")}. But I couldn't do the rest: ${failed.join(" ")}` : `I couldn't do that: ${failed.join(" ")}`;
      else if (!changes.length && claimsWithoutDoing(reply, [])) reply = "I couldn't do that from here, so nothing changed. Tell me exactly what to do (for example \"start the potty timer\") and I'll try again.";
      const show: string[] = Array.isArray(body?.show) ? body.show.filter((x: unknown) => typeof x === "string").slice(0, 8) : [];
      const cardRefs: Record<string, Ref> = {}, cardLines: Record<string, string> = {};
      for (const k of show) { if (pic.refs[k]) cardRefs[k] = pic.refs[k]; const line = refText(pic, k); if (line) cardLines[k] = line; }
      setTurns((t) => [...t, { role: "assistant", content: reply, changes, searched: body?.searched || undefined, onPhone, show, cardRefs, cardLines, pic: pic.text }]);
    } catch (e: any) {
      if (ctl.signal.aborted) return;
      setError(e?.message || "Ari couldn't answer right now.");
    } finally { if (abort.current === ctl) { setBusy(false); abort.current = null; } }
  }
  /** Stops the answer that's coming. */
  const stop = () => { abort.current?.abort(); abort.current = null; setBusy(false); };
  // ---- Check-ins: a few friendly notifications a day, worked out from their real day (iPhone app) ----
  useEffect(() => { installCheckinTaps(); }, []);
  useEffect(() => { if (open && prefs.checkins !== false) void askForCheckins(); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!checkinsAvailable()) return;
    const t = window.setTimeout(() => {
      const d = latest.current.data, p = latest.current.prefs, day = today();
      const open = (d.tasks || []).filter((x: any) => !x.done && !x.archived && x.due);
      void scheduleCheckins({ name, today: open.filter((x: any) => x.due === day).map((x: any) => x.title), overdue: open.filter((x: any) => x.due < day).map((x: any) => x.title),
        memory: p.memory, days: p.days ?? [] }, p.checkins !== false);
    }, 4000);
    return () => window.clearTimeout(t);
  }, [data, prefs.checkins]); // eslint-disable-line react-hooks/exhaustive-deps
  // ---- Talk mode: it listens, sends what you said after a pause, reads the answer aloud and listens again ----
  const sendRef = useRef(send); sendRef.current = send;
  const speakAt = useRef<number | null>(null);
  const talking = useRef(false);
  const ear = useRef<Listening | null>(null);
  const [talk, setTalk] = useState<"" | "listening" | "thinking" | "speaking">("");
  const canTalk = useMemo(() => voiceSupport() !== "", []);
  const listenOnce = async () => {
    if (!talking.current) return;
    setTalk("listening");
    let said = false;
    const got = await listen(
      (text, final) => { setDraft(text); if (final && talking.current && !said && text.trim()) { said = true; setTalk("thinking"); void sendRef.current(text, { voice: true }); } },
      (why) => {
        ear.current = null;
        if (why === "denied") { endTalk(); setError("Turn on the microphone and speech recognition for Arise To Do in Settings to talk to Ari."); return; }
        // Nothing heard: talk mode ends (tap the mic to start again).
        if (talking.current && !said) { setDraft(""); endTalk(); }
      },
    );
    if (!got) { if (talking.current) { endTalk(); setError("Talking isn't available here. You can type instead."); } return; }
    ear.current = got;
  };
  const endTalk = () => { talking.current = false; setTalk(""); ear.current?.cancel(); ear.current = null; stopSpeaking(); };
  const startTalk = () => { if (talking.current) { endTalk(); return; } stopSpeaking(); talking.current = true; setError(""); void listenOnce(); };
  const talkRef = useRef({ start: startTalk }); talkRef.current = { start: () => { if (!talking.current) startTalk(); } };
  // When the answer it should say arrives: read it aloud, then (in talk mode) listen again.
  useEffect(() => {
    const at = speakAt.current;
    if (at === null || turns.length !== at + 1 || turns[at]?.role !== "assistant") return;
    speakAt.current = null;
    const t = turns[at];
    const words = t.content || (t.changes || []).filter((c) => !c.undone).map((c) => c.label).join(". ");
    if (talking.current) setTalk("speaking");
    void speak(words).then(() => { if (talking.current) void listenOnce(); else setTalk(""); });
  }, [turns]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!open) endTalk(); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (error && talking.current) endTalk(); }, [error]); // eslint-disable-line react-hooks/exhaustive-deps
  /** Asks again: the answer at `i` is thrown away and the message before it is sent again. */
  const regenerate = (i: number) => { const u = turns[i - 1]; if (u?.role !== "user") return; void send(u.content, { base: turns.slice(0, i - 1), files: lastSent.current?.at === i - 1 ? lastSent.current.files : [] }); };
  /** Sends an edited message: everything after it is replaced by the new answer. */
  const resend = (i: number, text: string) => { if (!text.trim()) return; void send(text, { base: turns.slice(0, i), files: lastSent.current?.at === i ? lastSent.current.files : [] }); };
  const [copied, setCopied] = useState<number | null>(null);
  /** "That's wrong": the question, the answer, its cards and what the AI was given, saved for the team to fix. */
  const report = async (i: number) => {
    const t = turns[i]; if (!t?.content || t.reported) return;
    setTurns((all) => all.map((x, j) => (j === i ? { ...x, reported: true } : x)));
    const q = turns[i - 1]?.role === "user" ? turns[i - 1].content : "";
    try {
      await fetch(`${API_BASE}/api/assistant/report`, { method: "POST", headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ hub, question: q, answer: t.content, show: t.show ?? [], cards: cardsOf(t), picture: t.pic ?? "" }) });
    } catch { /* offline: still marked, nothing else to do */ }
  };
  /** A turn's fact cards, from their data as it is right now. */
  const cardsOf = (t: Turn): FactCard[] => (t.show?.length ? factCards(t.show, t.cardRefs ?? {}, worldNow(), today(), (k) => t.cardLines?.[k] ?? "") : []);
  const openCard = (c: FactCard) => { const ap = latest.current.app; if (!ap) return; for (const id of c.open) if (ap.open(id)) { setOpen(false); return; } };
  const copy = async (i: number) => { try { await navigator.clipboard.writeText(turns[i].content); setCopied(i); window.setTimeout(() => setCopied(null), 1500); } catch { /* not allowed */ } };
  /** Keeps an answer in Notes (Undo with the change card). */
  const saveNote = (i: number) => {
    const t = turns[i]; if (!t?.content || t.saved) return;
    const q = turns[i - 1]?.role === "user" ? turns[i - 1].content : "";
    const before = worldNow();
    const r = applyAll([{ type: "add_note", title: (q || t.content).replace(/\s+/g, " ").slice(0, 60), body: t.content }], before, latest.current.prefs, {}, new Date(), uid);
    if (!r.done.length) { setError("Couldn't save it to Notes."); return; }
    commit(before, r.world, r.prefs);
    setTurns((all) => all.map((x, j) => (j !== i ? x : { ...x, saved: true, changes: [...(x.changes || []), ...r.done.map((d) => ({ label: "Saved to Notes", done: d }))] })));
  };
  const [editText, setEditText] = useState("");
  /** One change to the app, with its Undo. */
  const appChange = (a: AppAction): Change | null => {
    const ap = latest.current.app;
    if (!ap || !shares(latest.current.prefs, "app")) return null;
    const keep = (label: string, undo: () => void): Change => ({ label, done: { label, world: worldNow(), prefs: latest.current.prefs, undo: (w, p) => { undo(); return { world: w, prefs: p }; } } });
    if (a.type === "add_plugin" || a.type === "remove_plugin") {
      // By its id, the same plugin in this hub, or its name (the AI sometimes says "Meditations" or the other hub's id).
      const p = findPlugin(ap.info.gallery, a.id);
      if (!p) return { label: `I couldn't find "${a.id}" in the Plugin Store, so nothing was added. Open Plugins to pick it.`, fixed: true, done: { label: "", world: worldNow(), prefs: latest.current.prefs, undo: (w, pr) => ({ world: w, prefs: pr }) } };
      const on = a.type === "add_plugin";
      const said = ap.setPlugin(p.id, on);
      if (!said.ok) return { label: said.label, fixed: true, done: { label: "", world: worldNow(), prefs: latest.current.prefs, undo: (w, pr) => ({ world: w, prefs: pr }) } };
      return keep(said.label, () => { latest.current.app?.setPlugin(p.id, !on); });
    }
    if (a.type === "set_theme") {
      const t = ap.info.themes.find((x) => x.id === a.id); if (!t) return null;
      const was = ap.info.theme; ap.setTheme(t.id);
      return keep(`Theme changed to ${t.name}`, () => latest.current.app?.setTheme(was));
    }
    if (a.type === "set_night") {
      const was = ap.info.night, wasAuto = !!ap.info.nightAuto;
      const back = () => { const app = latest.current.app; if (!app) return; if (wasAuto) app.setNightAuto?.(); else app.setNight(was); };
      if (a.auto) { if (!ap.setNightAuto) return null; ap.setNightAuto(); return keep("Automatic: light or dark follows your device", back); }
      ap.setNight(a.on);
      return keep(a.on ? "Night mode on" : "Day mode on", back);
    }
    if (a.type === "open_app") {
      const hit = findPlugin(ap.info.apps.map((x) => ({ ...x, name: x.label })), a.id);
      const it = hit ? ap.info.apps.find((x) => x.id === hit.id) : undefined;
      if (!it || !ap.open(it.id)) return { label: `I couldn't open "${a.id}": it isn't in your menu. Add it from Plugins first.`, fixed: true, done: { label: "", world: worldNow(), prefs: latest.current.prefs, undo: (w, p) => ({ world: w, prefs: p }) } };
      return { label: `Opened ${it.label}`, fixed: true, done: { label: "", world: worldNow(), prefs: latest.current.prefs, undo: (w, p) => ({ world: w, prefs: p }) } };
    }
    return null;
  };
  /** Opens a Doc, Sheet or Slides file by name: the Office page opens with that file (OfficeApp reads it on opening). */
  async function openFile(name: string, kind?: "doc" | "sheet" | "slides"): Promise<string | null> {
    let hit: { id: string; kind: string; name: string } | null = null;
    try { const want = name || lastFile.current?.name || ""; if (want) hit = findFile(await docsApi(token).list(), want, kind); } catch { /* offline: the one just made */ }
    if (!hit && lastFile.current && (!name || findFile([{ ...lastFile.current, updatedAt: "" }], name))) hit = lastFile.current;
    // No name and nothing made in this chat: the newest file the AI made (it's in AI Files).
    if (!hit && !name) { try { hit = (await docsApi(token).list()).filter((d) => !d.trashedAt && d.kind !== "design").sort((a, b) => Number(!!b.ai) - Number(!!a.ai) || b.createdAt.localeCompare(a.createdAt))[0] ?? null; } catch { /* offline */ } }
    if (!hit || !["doc", "sheet", "slides"].includes(hit.kind)) return null;
    try { sessionStorage.setItem(`arise-office-open:${hit.kind}`, hit.id); } catch { /* opens on its list */ }
    window.dispatchEvent(new CustomEvent("arise-office-open", { detail: { kind: hit.kind, id: hit.id } }));
    window.setTimeout(() => { window.location.hash = `#/office?kind=${hit!.kind}`; setOpen(false); }, 600);
    return `Opened ${hit.name}`;
  }
  const undo = (ti: number, ci: number) => {
    const c = turns[ti]?.changes?.[ci];
    if (!c || c.undone) return;
    const before = worldNow();
    const r = c.done.undo(before, latest.current.prefs);
    commit(before, r.world, r.prefs);
    setTurns((all) => all.map((t, i) => (i !== ti ? t : { ...t, changes: t.changes!.map((x, j) => (j === ci ? { ...x, undone: true } : x)) })));
  };
  const submit = (e: FormEvent) => { e.preventDefault(); void send(draft); };
  const onPaste = (e: ClipboardEvent) => { const f = Array.from(e.clipboardData?.files || []); if (f.length) { e.preventDefault(); void addFiles(f); } };
  const setPrefs = (fn: (p: AssistantPrefs) => AssistantPrefs) => setData((p: any) => ({ ...p, family: { ...p.family, assistant: fn(p.family.assistant ?? emptyAssistant()) } }));
  const first = (name || "").split(" ")[0];
  const [phoneAi, setPhoneAi] = useState<LocalStatus>({ available: false, reason: "none" });
  const [dl, setDl] = useState("");
  // Night mode (Day, Night or Automatic) reaches the chat too (Nov 30, 2026: the app went dark, the chat stayed white).
  const night = useNight(hub === "work" ? "work" : "life");
  useEffect(() => { if (open) void localAiStatus().then(setPhoneAi); }, [open, settings]);
  const sharedCount = useMemo(() => AREAS.filter((a) => shares(prefs, a.id)).length, [prefs]);

  return <>
    {!open && <button type="button" onClick={() => void gate().then((ok) => { if (ok) setOpen(true); })} aria-label="Open Arise Intelligence" data-testid="hub-chat-open" data-duo-chrome=""
      className={`fixed right-4 z-40 h-14 w-14 items-center justify-center rounded-full text-white shadow-xl transition active:scale-90 max-sm:hidden sm:inline-flex ${accent}`} style={{ bottom: `calc(max(1.25rem, env(safe-area-inset-bottom)) + ${(lift ? 4.25 : 0) + raiseRem}rem)` }}>
      <Sparkles className="h-6 w-6" />
    </button>}
    {/* Always solid: some looks make white panels see-through, and the to-dos behind showed through the chat. In night
        mode it's a dark island (index.css), light otherwise, whatever the theme. */}
    {open && <div {...(night ? { "data-dark-island": "" } : { "data-light-island": "" })} data-chat-night={night ? "1" : "0"} className="fixed inset-0 kb-sheet ari-sheet-backdrop z-[650] flex items-end justify-end bg-slate-950/20 sm:bg-transparent sm:p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) setOpen(false); }}>
      <section role="dialog" aria-modal="true" aria-label="Arise Intelligence" data-testid="hub-chat"
        className="ari-sheet flex h-[100dvh] w-full flex-col overflow-hidden bg-white shadow-2xl sm:h-[min(720px,90vh)] sm:w-[440px] sm:rounded-3xl sm:border sm:border-slate-200">
        <header className="flex items-center gap-2 border-b border-slate-100 px-3 pb-3 pt-[max(0.75rem,var(--sat,env(safe-area-inset-top,0px)))]">
          {settings
            ? <button type="button" onClick={() => setSettings(false)} aria-label="Back to the chat" className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100"><ArrowLeft className="h-5 w-5" /></button>
            : <span className={`ml-1 inline-flex h-9 w-9 items-center justify-center rounded-xl text-white ${accent}`}><Sparkles className="h-5 w-5" /></span>}
          <div className="min-w-0 flex-1"><p className="text-sm font-bold text-slate-900">{settings ? "What Ari knows" : "Ari"}</p><p className="truncate text-xs text-slate-500">{settings ? "Choose what Ari can see and change" : "Arise Intelligence · knows your day, can update your app"}</p></div>
          {!settings && <button type="button" onClick={() => setShowChats((v) => !v)} aria-label="Saved chats" aria-pressed={showChats} data-testid="ai-chats" className={`inline-flex h-10 w-10 items-center justify-center rounded-xl hover:bg-slate-100 ${showChats ? "bg-slate-100 text-slate-900" : "text-slate-500"}`}><History className="h-5 w-5" /></button>}
          {!settings && turns.length > 0 && <button type="button" onClick={newChat} aria-label="New chat" data-testid="ai-new-chat" className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"><Plus className="h-5 w-5" /></button>}
          {!settings && <button type="button" onClick={() => setSettings(true)} aria-label="What Ari knows" className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"><Settings2 className="h-5 w-5" /></button>}
          <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"><X className="h-5 w-5" /></button>
        </header>

        {settings ? <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-4">
          <p className="text-sm text-slate-600">Ari sees a short summary of what's on, each time you send a message, so it can answer about your day and make changes for you. Nothing is kept by the AI. Turn off anything you'd rather keep out.</p>
          {hub === "family" && <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">This FamilyHub is shared: what Ari remembers here, everyone in it can see. Keep personal things in LifeHub.</p>}
          <ul className="mt-3 divide-y divide-slate-100 rounded-2xl border border-slate-200">{AREAS.filter((a) => (hub === "work" ? ["tasks", "students", "app"].includes(a.id) : a.id !== "students")).map((a) => {
            const on = shares(prefs, a.id);
            return <li key={a.id}><label className="flex min-h-14 cursor-pointer items-center gap-3 px-3.5 py-2">
              <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-slate-900">{a.label}</span><span className="block text-xs text-slate-500">{a.about}</span></span>
              <input type="checkbox" checked={on} onChange={() => setPrefs((p) => ({ ...p, share: { ...p.share, [a.id]: !on } }))} className="h-5 w-5 accent-violet-600" />
            </label></li>;
          })}</ul>
          <p className="mt-2 text-xs text-slate-500">It never sees apps you've locked with your passcode.</p>
          {phoneAi.reason !== "none" && <label className="mt-4 flex min-h-14 cursor-pointer items-center gap-3 rounded-2xl border border-slate-200 px-3.5 py-2">
            <Smartphone className="h-5 w-5 shrink-0 text-slate-500" />
            <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-slate-900">Answer on this {phoneAi.where === "computer" ? "computer" : "iPhone"} when it can</span>
              <span className="block text-xs text-slate-500">{phoneAi.available ? `Quick things (to-dos, food, calendar) are answered by ${phoneAi.where === "computer" ? "Chrome's" : "Apple's"} built-in AI, right on this ${phoneAi.where === "computer" ? "computer" : "iPhone"}: private, free and works offline. Bigger questions use the cloud AI.` : localWhy(phoneAi)}</span>
              {phoneAi.reason === "downloadable" && <button type="button" disabled={!!dl} onClick={(e) => { e.preventDefault(); setDl("0%"); void downloadComputerAi((p) => setDl(`${p}%`)).then((ok) => { setDl(ok ? "" : "Couldn't download it."); void localAiStatus().then(setPhoneAi); }); }} className="mt-1.5 min-h-9 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white disabled:opacity-60">{dl ? `Downloading ${dl}` : "Download it"}</button>}</span>
            <input type="checkbox" checked={prefs.local !== false} disabled={!phoneAi.available} onChange={() => setPrefs((p) => ({ ...p, local: p.local === false }))} className="h-5 w-5 accent-violet-600" />
          </label>}
          {checkinsAvailable() && <label className="mt-4 flex min-h-14 cursor-pointer items-center gap-3 rounded-2xl border border-slate-200 px-3.5 py-2">
            <Bell className="h-5 w-5 shrink-0 text-slate-500" />
            <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-slate-900">Check-ins</span>
              <span className="block text-xs text-slate-500">A few friendly notifications a day (morning, midday, evening): how your day's going, what's left, and how things you mentioned turned out.</span></span>
            <input type="checkbox" checked={prefs.checkins !== false} onChange={() => { const on = prefs.checkins === false; setPrefs((p) => ({ ...p, checkins: on })); if (on) void askForCheckins(true); }} className="h-5 w-5 accent-violet-600" data-testid="ai-checkins" />
          </label>}
          <h3 className="mt-6 flex items-center gap-2 text-sm font-bold text-slate-900"><Brain className="h-4 w-4" /> What it remembers</h3>
          <p className="mt-1 text-xs text-slate-500">Tell it things like “I'm vegetarian” or “My son Leo is 7” and it remembers. Tap × to forget one.</p>
          {prefs.memory.length ? <ul className="mt-2 space-y-1.5">{prefs.memory.map((m) => <li key={m.id} className="flex items-start gap-2 rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-800">
            <span className="flex-1">{m.text}</span>
            <button type="button" onClick={() => setPrefs((p) => ({ ...p, memory: p.memory.filter((x) => x.id !== m.id) }))} aria-label={`Forget: ${m.text}`} className="-mr-1 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-200"><X className="h-4 w-4" /></button>
          </li>)}</ul> : <p className="mt-2 rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-500">Nothing yet.</p>}
          {prefs.memory.length > 0 && <button type="button" onClick={() => setPrefs((p) => ({ ...p, memory: [] }))} className="mt-2 min-h-10 rounded-xl px-2 text-sm font-semibold text-rose-600 hover:bg-rose-50">Forget everything</button>}
          <p className="mt-6 text-xs leading-5 text-slate-500">Answers come from our AI providers and can be wrong; check what matters. Food numbers are estimates. For health, money or legal decisions, ask a professional.</p>
        </div> : showChats ? <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-4" data-testid="ai-chat-list">
          <button type="button" onClick={newChat} className={`mb-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl text-sm font-bold text-white ${accent}`}><Plus className="h-4 w-4" /> New chat</button>
          {chats.length ? <ul className="space-y-1.5">{chats.map((c) => <li key={c.id} className={`flex items-center gap-1 rounded-2xl border ${c.id === chatId ? "border-slate-400 bg-slate-50" : "border-slate-200"}`}>
            <button type="button" onClick={() => openChat(c)} className="min-h-12 min-w-0 flex-1 px-3 py-2 text-left">
              <span className="block truncate text-sm font-semibold text-slate-900">{c.title}</span>
              <span className="block text-xs text-slate-500">{new Date(c.at).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })} · {c.turns.length} messages</span>
            </button>
            <button type="button" onClick={() => deleteChat(c.id)} aria-label={`Delete chat: ${c.title}`} className="mr-1 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-400 hover:bg-rose-50 hover:text-rose-600"><Trash2 className="h-4 w-4" /></button>
          </li>)}</ul> : <p className="rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-500">No saved chats yet. Chats are kept on this device.</p>}
          {chats.length > 0 && <p className="mt-3 text-xs text-slate-500">Chats are kept on this device only (the newest 50).</p>}
        </div> : <>
          <div ref={list} className="flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-4">
            {!turns.length && <div>
              <p className="text-lg font-bold text-slate-900">Hi{first ? ` ${first}` : ""}, I'm Ari 👋</p>
              <p className="mb-3 mt-1 text-sm text-slate-600">Your assistant in Arise Intelligence. I know your whole app: to-dos, calendar, food, workouts, sleep, money and every plugin{sharedCount < AREAS.length ? " you share with me" : ""}. I can change anything, add plugins and switch your theme. Send me photos, screenshots, PDFs, documents or links too.</p>
              <div className="grid grid-cols-1 gap-2">{(hub === "work" ? WORK_STARTERS : STARTERS).map((s) => <button key={s} type="button" onClick={() => void send(s)} className="min-h-11 rounded-2xl border border-slate-200 bg-white px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50">{s}</button>)}</div>
            </div>}
            {turns.map((t, i) => t.role === "user"
              ? <div key={i} className="group flex flex-col items-end gap-1">
                  {t.files?.length ? <div className="flex max-w-[85%] flex-wrap justify-end gap-1.5">{t.files.map((f, k) => f.thumb
                    ? <img key={k} src={f.thumb} alt={f.name} className="h-20 w-20 rounded-xl object-cover" />
                    : <span key={k} className="inline-flex max-w-[12rem] items-center gap-1 rounded-xl bg-slate-100 px-2.5 py-1.5 text-xs text-slate-700"><FileText className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{f.name}</span></span>)}</div> : null}
                  {editing === i
                    ? <div className="w-[85%] rounded-2xl border border-slate-300 p-2">
                        <textarea value={editText} onChange={(e) => setEditText(e.target.value)} rows={3} autoFocus aria-label="Edit your message" className="w-full resize-none rounded-xl px-2 py-1 text-base outline-none" />
                        <div className="flex justify-end gap-2"><button type="button" onClick={() => setEditing(null)} className="min-h-9 rounded-lg px-3 text-sm font-semibold text-slate-600 hover:bg-slate-100">Cancel</button>
                          <button type="button" onClick={() => resend(i, editText)} disabled={!editText.trim()} className={`min-h-9 rounded-lg px-3 text-sm font-semibold text-white disabled:opacity-40 ${accent}`}>Send</button></div>
                      </div>
                    : <p className={`max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md px-3.5 py-2 text-sm text-white ${accent}`}>{t.content}</p>}
                  {editing !== i && <button type="button" onClick={() => { setEditing(i); setEditText(t.content); }} aria-label="Edit this message" className="inline-flex min-h-8 items-center gap-1 rounded-lg px-2 text-xs text-slate-500 hover:bg-slate-100"><Pencil className="h-3 w-3" /> Edit</button>}
                </div>
              : <div key={i} className="max-w-[92%] space-y-1.5">
                  {t.searched && <p className="inline-flex items-center gap-1 text-xs text-slate-500"><Globe className="h-3.5 w-3.5" /> Looked up: {t.searched}</p>}
                  {t.onPhone && <p className="inline-flex items-center gap-1 text-xs text-slate-500" data-testid="ai-on-phone"><Smartphone className="h-3.5 w-3.5" /> Answered on {t.onPhone === "computer" ? "this computer" : "your iPhone"} · private</p>}
                  {t.content && <div className="break-words rounded-2xl rounded-bl-md bg-slate-100 px-3.5 py-2.5 text-sm leading-relaxed text-slate-800"><Rich text={t.content} /></div>}
                  {t.content && <div className="flex flex-wrap gap-0.5 text-xs text-slate-500">
                    <button type="button" onClick={() => void copy(i)} aria-label="Copy the answer" className="inline-flex min-h-8 items-center gap-1 rounded-lg px-2 hover:bg-slate-100">{copied === i ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />} {copied === i ? "Copied" : "Copy"}</button>
                    {<button type="button" onClick={() => saveNote(i)} disabled={t.saved} aria-label="Save the answer to Notes" className="inline-flex min-h-8 items-center gap-1 rounded-lg px-2 hover:bg-slate-100 disabled:opacity-50"><Bookmark className="h-3.5 w-3.5" /> {t.saved ? "Saved" : "Save to Notes"}</button>}
                    {i === turns.length - 1 && !busy && <button type="button" onClick={() => regenerate(i)} aria-label="Ask again" className="inline-flex min-h-8 items-center gap-1 rounded-lg px-2 hover:bg-slate-100"><RotateCcw className="h-3.5 w-3.5" /> Try again</button>}
                    <button type="button" onClick={() => void report(i)} disabled={t.reported} aria-label="Tell us this answer is wrong" data-testid="ai-report" className="inline-flex min-h-8 items-center gap-1 rounded-lg px-2 hover:bg-slate-100 disabled:opacity-60"><Flag className="h-3.5 w-3.5" /> {t.reported ? "Thanks, we'll fix it" : "That's wrong"}</button>
                  </div>}
                  {(() => { const cards = cardsOf(t); return cards.length ? <div className="grid gap-1.5 sm:grid-cols-2" data-testid="ai-fact-cards">
                    {cards.map((c) => <button key={c.ref} type="button" onClick={() => openCard(c)} data-testid="ai-fact-card"
                      className={`flex min-h-12 items-start gap-2 rounded-xl border bg-white px-3 py-2 text-left hover:bg-slate-50 ${c.tone === "bad" ? "border-rose-200" : c.tone === "warn" ? "border-amber-200" : c.tone === "ok" ? "border-emerald-200" : "border-slate-200"}`}>
                      <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${c.tone === "bad" ? "bg-rose-500" : c.tone === "warn" ? "bg-amber-500" : c.tone === "ok" ? "bg-emerald-500" : "bg-slate-300"}`} aria-hidden />
                      <span className="min-w-0 flex-1"><span className="block truncate text-[13px] font-semibold text-slate-800">{c.title}</span>
                        {c.lines.map((l, k) => <span key={k} className={`block truncate text-xs ${k === 0 ? "text-slate-600" : "text-slate-500"}`}>{l}</span>)}</span>
                      {c.open.length > 0 && <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-slate-400" aria-hidden />}
                    </button>)}
                  </div> : null; })()}
                  {t.changes?.map((c, j) => <div key={j} className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-sm ${c.undone ? "border-slate-200 bg-white text-slate-400 line-through" : "border-emerald-200 bg-emerald-50 text-emerald-900"}`} data-testid="ai-change">
                    <Check className="h-4 w-4 shrink-0" /><span className="flex-1">{c.label}</span>
                    {!c.undone && !c.fixed && <button type="button" onClick={() => undo(i, j)} className="inline-flex min-h-8 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"><Undo2 className="h-3.5 w-3.5" /> Undo</button>}
                  </div>)}
                </div>)}
            {busy && <p className="inline-flex items-center gap-2 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> {turns[turns.length - 1]?.files?.length ? "Reading…" : "Thinking…"}</p>}
            {error && <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900" role="alert">{error}</p>}
          </div>
          <form onSubmit={submit} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { if (e.dataTransfer.files.length) { e.preventDefault(); void addFiles(e.dataTransfer.files); } }} className="border-t border-slate-100 px-3 pb-[max(0.75rem,var(--sab-live))] kb-pad-anim pt-3">
            {files.length > 0 && <div className="mb-2 flex flex-wrap gap-1.5" data-testid="ai-attached">{files.map((f, k) => <span key={k} className="relative inline-flex items-center">
              {f.thumb ? <img src={f.thumb} alt={f.name} className="h-14 w-14 rounded-xl object-cover" /> : <span className="inline-flex max-w-[11rem] items-center gap-1 rounded-xl bg-slate-100 px-2.5 py-2 text-xs text-slate-700"><FileText className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{f.name}</span></span>}
              <button type="button" onClick={() => setFiles((x) => x.filter((_, j) => j !== k))} aria-label={`Remove ${f.name}`} className="absolute -right-1.5 -top-1.5 inline-flex h-6 w-6 items-center justify-center rounded-full bg-slate-800 text-white"><X className="h-3.5 w-3.5" /></button>
            </span>)}</div>}
            {talk && <div className="mb-2 flex items-center gap-2 rounded-2xl bg-violet-50 px-3 py-2 text-sm text-violet-900" data-testid="ai-talk" aria-live="polite">
              {talk === "speaking" ? <Volume2 className="h-4 w-4 shrink-0" /> : talk === "thinking" ? <Loader2 className="h-4 w-4 shrink-0 animate-spin" /> : <span className="relative flex h-3 w-3 shrink-0"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-violet-400 opacity-75" /><span className="relative inline-flex h-3 w-3 rounded-full bg-violet-600" /></span>}
              <span className="flex-1 font-semibold">{talk === "listening" ? "Listening… just talk" : talk === "thinking" ? "Thinking…" : "Speaking… (tap to cut in)"}</span>
              {talk === "speaking" && <button type="button" onClick={() => { stopSpeaking(); }} className="min-h-9 rounded-lg px-2 text-xs font-bold hover:bg-violet-100">Skip</button>}
              <button type="button" onClick={endTalk} data-testid="ai-talk-end" className="min-h-9 rounded-lg bg-white px-3 text-xs font-bold text-violet-800 shadow-sm">End</button>
            </div>}
            <div className="flex items-end gap-2">
              <input ref={picker} type="file" multiple hidden accept="image/*,.pdf,.docx,.xlsx,.pptx,.csv,.txt,.md,.json,.html,.htm,.xml,.rtf,.log" onChange={(e) => { if (e.target.files) void addFiles(e.target.files); e.target.value = ""; }} data-testid="ai-file-input" />
              <button type="button" onClick={() => picker.current?.click()} disabled={files.length >= 6} aria-label="Attach a photo, screenshot or file" data-testid="ai-attach" className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 disabled:opacity-40"><Paperclip className="h-5 w-5" /></button>
              <textarea ref={box} value={draft} onChange={(e) => setDraft(e.target.value)} onPaste={onPaste} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(draft); } }}
                rows={1} maxLength={8000} placeholder={busy ? "Type to send now…" : "Ask anything, or paste a link…"} aria-label="Message"
                className="max-h-32 min-h-11 flex-1 resize-none rounded-2xl border border-slate-200 px-3.5 py-2.5 text-base outline-none focus:border-slate-400" />
              {canTalk && !draft.trim() && !files.length && !busy && <button type="button" onClick={startTalk} aria-label={talk ? "Stop talking" : "Talk to Ari"} aria-pressed={!!talk} data-testid="ai-mic" className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${talk ? "bg-violet-600 text-white" : "text-slate-600 hover:bg-slate-100"}`}><Mic className="h-5 w-5" /></button>}
              {busy && !draft.trim() && !files.length
                ? <button type="button" onClick={stop} aria-label="Stop" data-testid="ai-stop" className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-slate-900 text-white"><Square className="h-4 w-4 fill-current" /></button>
                : <button type="submit" disabled={!draft.trim() && !files.length} aria-label={busy ? "Send now" : "Send"} className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white disabled:opacity-40 ${accent}`}><Send className="h-5 w-5" /></button>}
            </div>
          </form>
        </>}
      </section>
    </div>}
  </>;
}
