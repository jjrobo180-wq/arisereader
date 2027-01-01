// Arise Intelligence: the LifeHub assistant that knows the person and changes their things (shared/lifeAssistant.ts).
// The ✦ button opens a full-screen chat. Each message goes with a short picture of the person (only the areas
// they share, in Settings here); the changes the AI makes show under its reply, each with Undo.
import { useEffect, useMemo, useRef, useState, type ClipboardEvent, type FormEvent } from "react";
import { ArrowUp, Bell, Bookmark, Brain, Check, Info, ChevronDown, ChevronRight, Copy, Flag, FileText, Globe, Loader2, MessageCircle, Mic, Paperclip, Pencil, Plus, RotateCcw, Search, Settings2, Smartphone, Sparkles, Square, Trash2, Volume2, Wifi, WifiOff, X } from "lucide-react";
import { useTodoPlan } from "@/components/hub-pieces/TodoPlan";
import { greeting, groupChats, todayLine, usageLine } from "@shared/ariChats";
import { FREE_AI_TRIES } from "@shared/todoPlan";
import "./ari/ari.css";
import { API_BASE } from "@/lib/queryClient";
import { OwnAiKeySettings, useOwnAiKey } from "./ari/OwnAiKey";
import { useNight } from "@/lib/useNight";
import { aiAllowed, askAiConsent } from "@/lib/aiConsent";
import { isNativeApp } from "@/lib/nativeApp";
import { useFitData } from "@/pages/fit/fitStore";
import { smartPlanForAi } from "@/pages/fit/smartPlan";
import { takeAiLink, type AiAsk } from "@/lib/duoLinks";
import { listen, speak, stopSpeaking, voiceSupport, type Listening } from "@/lib/voice";
import { askForCheckins, checkinsAvailable, installCheckinTaps, scheduleCheckins } from "@/lib/aiCheckins";
import { downloadComputerAi, localAiStatus, localAsk, localWhy, type LocalStatus } from "@/lib/localAi";
import OfflineAriInfo from "@/components/ari/OfflineAriInfo";
import AriVisual from "@/components/ari/AriVisual";
import { askAboutUploads, askOffline, checkPackNow, describeUploads, deviceWhere, isNetworkError, isOffline, loadOfflineAi, offlineFirst, readUploadsOffline, refreshFoods, type OfflineDoc, type OfflineReply, type OfflineVisual as Visual } from "@/lib/offlineAi";
import { premiumAppsOn, runAiAppAct } from "@/lib/aiAppActions";
import { docsApi } from "@/lib/cloudDocs";
import { fileContent, fileLabel, findFile } from "@shared/officeActions";
import { AREAS, LOCAL_SYSTEM, agreedAppAction, applyAll, saidYes, findPlugin, claimsWithoutDoing, emptyAssistant, isAppAction, localAnswerOk, localPrompt, onlyAsked, picture, quickCommand, readAnswer, refText, shares, wantsLocal, wantsUndo, type Action, type AppAction, type AppInfo, type AcctData, type AssistantPrefs, type ATask, type AList, type Done, type World } from "@shared/lifeAssistant";
import type { Family } from "@shared/familyHub";
import { factCards, type FactCard, type Ref } from "@shared/lifeAssistant";
import { PHONE_AI_SYSTEM, phoneAiPrompt, phoneAiReply, wantsPhoneAi } from "@shared/phoneAi";

type Change = { label: string; done: Done; undone?: boolean; /** Nothing to undo (an app was opened). */ fixed?: boolean };
type Turn = { role: "user" | "assistant"; content: string; changes?: Change[]; /** A chart or palette from offline Ari. */ visual?: Visual; searched?: string; /** Answered by the device itself. */ onPhone?: false | "iphone" | "computer"; /** Written by the device's own AI model (not one of offline Ari's checked answers). */ written?: boolean;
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
/** Offline mode, chosen with the button in Ari's header (this device). */
const OFFLINE_MODE_KEY = "arise-ari-offline-mode";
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
  // Their own OpenAI key (server/ownAiKey.ts): Ari answers with it, with no monthly limit here.
  const [ownKey, setOwnKey] = useOwnAiKey(token);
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
  // Offline mode (Dec 23, 2026, the owner: "a button to switch offline, and automatically switch offline when there is no
  // service, and let the user know it's being switched because of the service"). On: every answer comes from Arise
  // Offline AI on this device (lib/offlineAi.ts). The button is this device's choice; no service switches it by itself
  // and back again when service returns.
  const [offlineOn, setOfflineOn] = useState(() => { try { return localStorage.getItem(OFFLINE_MODE_KEY) === "1"; } catch { return false; } });
  const [noService, setNoService] = useState(isOffline);
  const [backOnline, setBackOnline] = useState(false);
  const offlineMode = offlineOn || noService;
  // "Check for new knowledge" in offline mode: asks our server for a newer knowledge pack now (text only).
  const [knowCheck, setKnowCheck] = useState<"" | "checking" | "new" | "same" | "offline" | "failed">("");
  // The banner can be closed (Dec 24, 2026); Unplugged stays closed on this device, the others until the next change.
  const UNPLUGGED_HIDDEN = "arise-ari-unplugged-hidden";
  const [unpluggedHidden, setUnpluggedHidden] = useState(() => { try { return localStorage.getItem(UNPLUGGED_HIDDEN) === "1"; } catch { return false; } });
  const [bannerClosed, setBannerClosed] = useState("");
  async function checkKnowledge() {
    setKnowCheck("checking");
    const r = await checkPackNow();
    setKnowCheck(r);
    window.setTimeout(() => setKnowCheck((x) => (x === r ? "" : x)), 6000);
  }
  const offlineRef = useRef(offlineMode); offlineRef.current = offlineMode;
  // While there's internet, the phone gets (and once a day checks) the food list offline Ari logs food from.
  useEffect(() => { if (!noService) void refreshFoods(); }, [noService]);
  // Files read on the device in offline mode, for questions about them later in this chat (kept on this screen only).
  const offDocs = useRef<OfflineDoc[]>([]);
  // The ⓘ sheet: what offline Ari can do, instead of explaining it in the chat.
  const [showInfo, setShowInfo] = useState(false);
  const serviceBack = () => setNoService((was) => { if (was) { setBackOnline(true); window.setTimeout(() => setBackOnline(false), 5000); } return false; });
  const serviceLost = () => { setNoService(true); setBackOnline(false); };
  const toggleOffline = () => setOfflineOn((v) => { try { if (v) localStorage.removeItem(OFFLINE_MODE_KEY); else localStorage.setItem(OFFLINE_MODE_KEY, "1"); } catch { /* this time only */ } return !v; });
  useEffect(() => {
    window.addEventListener("offline", serviceLost); window.addEventListener("online", serviceBack);
    return () => { window.removeEventListener("offline", serviceLost); window.removeEventListener("online", serviceBack); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // A request that failed for want of a connection counts as no service too (a weak signal can still look "online"):
  // Ari checks every 20 seconds and switches back once the server answers.
  useEffect(() => {
    if (!noService) return;
    const t = window.setInterval(async () => {
      if (isOffline()) return;
      try { const r = await fetch(`${API_BASE}/api/offline-ai/facts`, { cache: "no-store", signal: AbortSignal.timeout(5000) }); if (r.ok) serviceBack(); } catch { /* still none */ }
    }, 20_000);
    return () => window.clearInterval(t);
  }, [noService]); // eslint-disable-line react-hooks/exhaustive-deps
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
  const newChat = () => { abort.current?.abort(); offDocs.current = []; setChatId(uid()); setTurns([]); setFiles([]); setError(""); setShowChats(false); setEditing(null); };
  const openChat = (c: Chat) => { abort.current?.abort(); offDocs.current = []; setChatId(c.id); setTurns(c.turns.map((t) => ({ role: t.role, content: t.content, files: t.files }))); setShowChats(false); setError(""); setEditing(null); };
  const deleteChat = (id: string) => setChats((all) => { const next = all.filter((c) => c.id !== id); try { localStorage.setItem(CHATS, JSON.stringify(next)); } catch { /* */ } if (id === chatId) { setTurns([]); setChatId(uid()); } return next; });
  // Opened from elsewhere: the menu bar's Arise Intelligence button, the iPhone widget (?ai=1), a "Ask Arise Intelligence about this".
  useEffect(() => {
    // Arise Offline AI's Try it stays on the device: nothing goes to the cloud AI, so it doesn't ask about sharing.
    const show = (d: Partial<AiAsk> | null | undefined) => { if (d?.offline) { showNow(d); return; } void gate().then((ok) => { if (ok) showNow(d); }); };
    const showNow = (d: Partial<AiAsk> | null | undefined) => {
      setOpen(true); setSettings(false); setShowChats(false);
      // Siri: "ask Arise Intelligence …" sends it now (and reads the answer aloud); talk mode starts listening.
      if (d?.send && d.text?.trim()) { window.setTimeout(() => void sendRef.current(d.text!, { voice: !!d.voice, offline: !!d.offline }), 250); return; }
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
  async function send(text: string, opts: { base?: Turn[]; files?: Att[]; voice?: boolean; /** Arise Offline AI answers (its plugin's Try it). */ offline?: boolean } = {}) {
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
    // Offline mode keeps everything on the device: files are read here (Word, Excel, PowerPoint, CSV, web pages,
    // text, most PDFs), summed up, and kept for questions later in this chat. Nothing is sent anywhere.
    let fileOff: OfflineReply | null = null;
    if (sent.length && (opts.offline || offlineRef.current)) {
      const { docs, problems } = await readUploadsOffline(sent);
      if (ctl.signal.aborted) return;
      if (docs.length) offDocs.current = [...docs, ...offDocs.current].slice(0, 6);
      const asked = text.trim() ? await askAboutUploads(docs, text.trim(), now, true) : null;
      const reply = [docs.length ? (asked?.reply ?? await describeUploads(docs)) : "", ...problems].filter(Boolean).join("\n\n");
      fileOff = { reply, actions: asked?.actions ?? [], confident: true, kind: "file" };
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
      // Arise Offline AI (shared/offlineAi): with no internet, when they chose "Answer on this device first", or from its
      // plugin's Try it, the device answers itself, if it understood. Otherwise the cloud AI answers as always.
      const noNet = isOffline();
      const forced = !!opts.offline || offlineRef.current;
      const offOn = forced || noNet || offlineFirst();
      // A question about a file read earlier in this chat: answered from the file first.
      const docOff = !sent.length && offOn ? await askAboutUploads(offDocs.current, content, now) : null;
      let off = fileOff ?? docOff ?? (!sent.length && offOn ? await askOffline(content, pic, appNow && shares(latest.current.prefs, "app") ? appNow.info : undefined, now, name) : null);
      if (off && !off.confident && !fileOff && !docOff && offDocs.current.length) off = (await askAboutUploads(offDocs.current, content, now, true)) ?? off;
      // With no internet (or from Arise Offline AI's Try it), what offline Ari can't look up, and any request to write,
      // reword, summarize or plan, goes to the device's own AI model (Apple's on the iPhone, Chrome's on a computer),
      // which runs offline. It's handed the facts Ari knows that are closest to the question (shared/phoneAi.ts).
      let written = false;
      if ((noNet || forced) && !sent.length && latest.current.prefs.local !== false && wantsPhoneAi(content, !!off?.confident, !!off?.actions?.length)) {
        const here = await localAiStatus();
        if (here?.available && !ctl.signal.aborted) {
          const facts = await loadOfflineAi().then((m) => m.relatedFacts(content, 4)).catch(() => [] as string[]);
          const said = phoneAiReply(await localAsk(PHONE_AI_SYSTEM, phoneAiPrompt(content, facts, next.slice(-5, -1).map((t) => ({ role: t.role, content: t.content }))), 700, 30_000));
          if (said) { off = { ...(off ?? { kind: "answer" }), reply: said, actions: [], visual: undefined, confident: true } as OfflineReply; written = true; }
        }
      }
      const useOff = !!off && (off.confident || noNet || forced);
      const cloudCtl = new AbortController();
      ctl.signal.addEventListener("abort", () => cloudCtl.abort());
      let body: any = null;
      if (useOff && off) { body = { reply: off.reply, actions: off.actions, visual: off.visual }; onPhone = deviceWhere(); }
      else {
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
      const first = await Promise.race([cloud.then((b) => ({ from: "cloud" as const, b }), (e) => ({ from: "cloud" as const, e })), phone.then((p) => ({ from: "phone" as const, p }))]);
      if (first.from === "phone" && first.p) { body = first.p.body; onPhone = first.p.where as "iphone" | "computer"; cloudCtl.abort(); }
      else {
        try { body = await cloud; }
        catch (err) {
          // The internet dropped: the offline AI answers instead of an error.
          if (ctl.signal.aborted || sent.length || !isNetworkError(err)) throw err;
          const fb = off ?? await askOffline(content, pic, appNow && shares(latest.current.prefs, "app") ? appNow.info : undefined, now, name);
          if (!fb) throw err;
          body = { reply: fb.reply, actions: fb.actions }; onPhone = deviceWhere();
          serviceLost();
        }
      }
      }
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
      setTurns((t) => [...t, { role: "assistant", content: reply, changes, searched: body?.searched || undefined, onPhone, ...(written && onPhone ? { written: true } : {}), show, cardRefs, cardLines, pic: pic.text, ...(body?.visual ? { visual: body.visual as Visual } : {}) }]);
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
        if (why === "denied") { endTalk(); setError("Turn on the microphone and speech recognition for Todo Super App in Settings to talk to Ari."); return; }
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
  const [phoneAi, setPhoneAi] = useState<LocalStatus>({ available: false, reason: "none" });
  const [dl, setDl] = useState("");
  // Night mode (Day, Night or Automatic) reaches the chat too (Nov 30, 2026: the app went dark, the chat stayed white).
  const night = useNight(hub === "work" ? "work" : "life");
  useEffect(() => { if (open) void localAiStatus().then(setPhoneAi); }, [open, settings]);

  // ---- The Ari page (Dec 16, 2026, the owner's pick: the welcome screen with the chats list beside it) ----
  // A computer: it sits to the right of the hub's own menu (the menu stays, and tapping it closes Ari), with the saved
  // chats, then the welcome or the chat. A phone: one screen at a time, and the chat button opens the chats list.
  const [search, setSearch] = useState("");
  const [wide, setWide] = useState(() => typeof window !== "undefined" && window.innerWidth >= 1024);
  const [sideLeft, setSideLeft] = useState(0);
  // The quiet looks draw the hub at 90% (CSS zoom, quiet-menu.css), and a fixed box inside it is zoomed too: "inset 0"
  // then covered only 90% of the window and the menu's edge was measured in screen pixels (Dec 16, 2026: the page showed
  // under Ari and Ari cut into the menu). So the box is sized in its own zoomed pixels: screen pixels ÷ zoom.
  const [sheetBox, setSheetBox] = useState<{ left: number; width: number; height: number } | null>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const plan = useTodoPlan();
  useEffect(() => {
    if (!open) return;
    // The menu that's showing (with the menu hidden, the slim "Menu" strip).
    const sides = Array.from(document.querySelectorAll<HTMLElement>("[data-hub-side]"));
    const side = sides.find((el) => el.getBoundingClientRect().width > 0) ?? sides[0];
    const measure = () => {
      const w = window.innerWidth >= 1024; setWide(w);
      const r = side?.getBoundingClientRect();
      // Only a menu down the left side (not one across the top or bottom, and not a hidden one).
      const left = w && r && r.width > 40 && r.width < 420 && r.left < 8 && r.height > window.innerHeight * 0.6 ? Math.round(r.right) : 0;
      const el = sheet.current;
      const zoom = el && el.offsetWidth ? el.getBoundingClientRect().width / el.offsetWidth : 1;
      const z = zoom > 0.3 && zoom < 3 ? zoom : 1;
      setSideLeft(Math.round(left / z));
      setSheetBox(Math.abs(z - 1) < 0.01 ? null : { left: left / z, width: (window.innerWidth - left) / z, height: window.innerHeight / z });
    };
    measure();
    const again = window.requestAnimationFrame(measure);
    window.addEventListener("resize", measure);
    const leave = () => setOpen(false);
    side?.addEventListener("click", leave, true);
    return () => { window.cancelAnimationFrame(again); window.removeEventListener("resize", measure); side?.removeEventListener("click", leave, true); };
  }, [open]);
  const groups = useMemo(() => groupChats(chats, new Date(), search), [chats, search]);
  // Offline: only cards Arise Offline AI answers on the device (Dec 24, 2026).
  const cards = offlineMode
    ? [{ t: "What do I have today?", s: "Your to-dos and events, on this device" }, { t: hub === "work" ? "Remind me to email the team" : "Remind me to…", s: "A to-do with a reminder", ...(hub === "work" ? {} : { draft: "Remind me to " }) },
       hub === "work" ? { t: "What's 18% of 240?", s: "Math, worked out on this device" } : { t: "Log my breakfast", s: "Tell it what you ate, into your food diary", draft: "For breakfast I had " },
       { t: "What can you do offline?", s: "Everything Ari does with no internet", ask: "help" },
       ...(hub === "work" ? [] : [{ t: "Add to my grocery list", s: "Say what you need", draft: "Add " }]), { t: "How do you say thank you in Spanish?", s: "Words and translations, offline" }]
    : hub === "work"
    ? [{ t: "What's on my plate today?", s: "Your to-dos, meetings and lessons" }, { t: "My meetings this week", s: "From your WorkHub calendar" }, { t: "Remind me to email the team", s: "A to-do with a reminder" },
       { t: "Which emails need a reply?", s: "From your WorkHub mail" }, { t: "Add a plugin", s: "From the real Plugin Store list", ask: "Which plugins would help me most?" }, { t: "Read this file", s: "Photos, PDFs, Word and Excel", file: true }]
    : [{ t: "Plan my week", s: "Lays out your to-dos and events by day" }, { t: "What's new in Arise?", s: "Answers from the Arise guide" }, { t: "Log my breakfast", s: "Tell it what you ate, into your food diary", draft: "For breakfast I had " },
       { t: "How did I sleep?", s: "Your Sleep Score and what changed", ask: "How did I sleep last night?" }, { t: "Add a plugin", s: "From the real Plugin Store list", ask: "Which plugins would help me most?" }, { t: "Read this file", s: "Photos, PDFs, Word and Excel", file: true }];
  const pickCard = (c: { t: string; ask?: string; draft?: string; file?: boolean }) => {
    if (c.file) { picker.current?.click(); return; }
    if (c.draft) { setDraft(c.draft); window.setTimeout(() => box.current?.focus(), 30); return; }
    void send(c.ask || c.t);
  };
  const avatar = (size: number) => <span aria-hidden className="ari-avatar" style={{ width: size, height: size, fontSize: Math.round(size * 0.5) }}>A</span>;
  const pickChat = (c: Chat) => { openChat(c); setSearch(""); };
  const chatsList = (side: boolean) => <nav aria-label="Saved chats" className={`ari-chats${side ? " is-side" : ""}`} data-testid={side ? "ari-chats-column" : "ai-chat-list"} style={side ? undefined : { flex: "1 1 auto", border: 0, padding: "12px 16px" }}>
    {side && <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 0 0 8px" }}>
      <h2 style={{ margin: 0, fontSize: 15, fontWeight: 600, color: "var(--a-strong)" }}>Chats</h2>
      <button type="button" onClick={newChat} aria-label="New chat" data-testid="ai-new-chat" className="ari-ib"><Plus className="h-4 w-4" /></button>
    </div>}
    <label className="ari-search" style={side ? { margin: "12px 4px 0" } : { height: 44, borderRadius: 10, fontSize: 15 }}><Search className="h-3.5 w-3.5 shrink-0" />
      <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search chats" aria-label="Search chats" style={side ? undefined : { fontSize: 15 }} /></label>
    {groups.map((g) => <div key={g.label}><p className="ari-group" style={side ? undefined : { margin: "16px 4px 4px" }}>{g.label}</p>
      {g.chats.map((c) => <div key={c.id} className={`ari-mi${c.id === chatId && turns.length ? " is-on" : ""}`}>
        <button type="button" onClick={() => pickChat(c)} style={{ flex: 1, minWidth: 0, textAlign: "left", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", minHeight: "inherit" }}>{c.title}</button>
        <button type="button" onClick={() => deleteChat(c.id)} aria-label={`Delete chat: ${c.title}`} className="ari-ib ari-mi-x" style={{ width: 28, height: 28 }}><Trash2 className="h-3.5 w-3.5" /></button>
      </div>)}</div>)}
    {!chats.length && <p className="ari-group" style={{ fontWeight: 400 }}>No saved chats yet. Chats are kept on this device.</p>}
    {chats.length > 0 && !groups.length && <p className="ari-group" style={{ fontWeight: 400 }}>No chats match.</p>}
  </nav>;
  /** Online | Offline, always in sight at the top of Ari (Dec 23, 2026, the owner: "the wifi logo isn't obvious enough").
   *  Offline: every answer comes from this device. With no service, Online waits until service is back. */
  const modeSwitch = (compact: boolean) => <div role="radiogroup" aria-label="Ari's mode" data-testid="ai-offline-toggle" style={{ display: "inline-flex", alignItems: "center", gap: 2, padding: 3, borderRadius: 999, background: "var(--a-sunk)", border: "1px solid var(--a-line)", flexShrink: 0 }}>
    {([["online", "Online", Wifi], ["offline", "Offline", WifiOff]] as const).map(([k, label, Icon]) => {
      const on = (k === "offline") === offlineMode;
      const blocked = k === "online" && noService;
      return <button key={k} type="button" role="radio" aria-checked={on} disabled={blocked && !on} data-testid={`ai-mode-${k}`}
        title={blocked ? "No service right now: Ari goes back online by itself when it's back" : k === "offline" ? "Answer on this device, no internet needed" : "Use the full AI"}
        onClick={() => { if (!on && !blocked && (k === "offline") !== offlineOn) toggleOffline(); }}
        style={{ display: "inline-flex", alignItems: "center", gap: 5, minHeight: compact ? 30 : 28, padding: compact ? "0 11px" : "0 10px", borderRadius: 999, fontSize: 13, fontWeight: 650, lineHeight: 1,
          ...(on ? { background: k === "offline" ? "#d97706" : "var(--a-ink)", color: k === "offline" ? "#ffffff" : "var(--a-ink-text)", boxShadow: "0 1px 2px rgb(0 0 0 / .12)" } : { background: "transparent", color: "var(--a-muted)", opacity: blocked ? 0.5 : 1 }) }}>
        <Icon style={{ width: 14, height: 14 }} aria-hidden />{label}</button>;
    })}
  </div>;
  const askBox = (placeholder: string) => <form onSubmit={submit} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { if (e.dataTransfer.files.length) { e.preventDefault(); void addFiles(e.dataTransfer.files); } }} className="pb-[max(0.75rem,var(--sab-live))] kb-pad-anim">
    {files.length > 0 && <div className="mb-2 flex flex-wrap gap-1.5" data-testid="ai-attached">{files.map((f, k) => <span key={k} className="relative inline-flex items-center">
      {f.thumb ? <img src={f.thumb} alt={f.name} className="h-14 w-14 rounded-lg object-cover" /> : <span className="ari-file"><FileText className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{f.name}</span></span>}
      <button type="button" onClick={() => setFiles((x) => x.filter((_, j) => j !== k))} aria-label={`Remove ${f.name}`} className="ari-ib is-ink" style={{ position: "absolute", right: -6, top: -6, width: 22, height: 22, borderRadius: 999 }}><X className="h-3 w-3" /></button>
    </span>)}</div>}
    {talk && <div className="ari-alert mb-2 flex items-center gap-2" style={{ background: "var(--a-raised)", color: "var(--a-text)" }} data-testid="ai-talk" aria-live="polite">
      {talk === "speaking" ? <Volume2 className="h-4 w-4 shrink-0" /> : <Loader2 className={`h-4 w-4 shrink-0 ${talk === "thinking" ? "animate-spin" : ""}`} />}
      <span className="flex-1 font-semibold">{talk === "listening" ? "Listening… just talk" : talk === "thinking" ? "Thinking…" : "Speaking… (tap to cut in)"}</span>
      {talk === "speaking" && <button type="button" onClick={() => { stopSpeaking(); }} className="ari-btn is-small">Skip</button>}
      <button type="button" onClick={endTalk} data-testid="ai-talk-end" className="ari-btn is-small is-main">End</button>
    </div>}
    {(() => {
      const kind = !offlineMode ? (backOnline ? "back" : "") : noService && !offlineOn ? "noservice" : "unplugged";
      if (!kind || (kind === "unplugged" ? unpluggedHidden : bannerClosed === kind)) return null;
      const close = () => { if (kind === "unplugged") { setUnpluggedHidden(true); try { localStorage.setItem(UNPLUGGED_HIDDEN, "1"); } catch { /* closed for now */ } } else setBannerClosed(kind); };
      return <div className="ari-alert mb-2 flex items-center gap-2" style={{ background: kind === "back" ? "#ecfdf5" : "#fff7ed", color: kind === "back" ? "#065f46" : "#9a3412", paddingRight: 6 }} role="status" aria-live="polite" data-testid="ai-offline-banner">
        <WifiOff className="h-4 w-4 shrink-0" />
        <span className="flex-1 font-semibold">{kind === "back" ? "You're back online, so Ari switched back to the full AI."
          : kind === "noservice" ? `No service, so Ari switched to offline mode. Answers come from your ${deviceWhere() === "iphone" ? "iPhone" : "computer"} until you're back online.`
          : "Unplugged mode: private, free, and it never asks a data center for a drink of water."}</span>
        {offlineOn && <button type="button" onClick={toggleOffline} className="ari-btn is-small is-warn shrink-0" data-testid="ai-go-online">{noService ? "Turn off" : "Go online"}</button>}
        <button type="button" onClick={close} aria-label="Close" data-testid="ai-offline-banner-close" className="grid h-8 w-8 shrink-0 place-items-center rounded-full" style={{ color: "inherit", background: "transparent" }}><X className="h-4 w-4" /></button>
      </div>;
    })()}
    <div className="ari-ask">
      <input ref={picker} type="file" multiple hidden accept="image/*,.pdf,.docx,.xlsx,.pptx,.csv,.txt,.md,.json,.html,.htm,.xml,.rtf,.log" onChange={(e) => { if (e.target.files) void addFiles(e.target.files); e.target.value = ""; }} data-testid="ai-file-input" />
      <button type="button" onClick={() => picker.current?.click()} disabled={files.length >= 6} aria-label="Attach a photo, screenshot or file" data-testid="ai-attach" className="ari-ib" style={{ width: 40, height: 40 }}><Paperclip className="h-[18px] w-[18px]" /></button>
      <textarea ref={box} value={draft} onChange={(e) => setDraft(e.target.value)} onPaste={onPaste} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(draft); } }}
        rows={1} maxLength={8000} placeholder={busy ? "Type to send now…" : placeholder} aria-label="Message" />
      {canTalk && !draft.trim() && !files.length && !busy && <button type="button" onClick={startTalk} aria-label={talk ? "Stop talking" : "Talk to Ari"} aria-pressed={!!talk} data-testid="ai-mic" className={`ari-ib${talk ? " is-ink" : ""}`} style={{ width: 40, height: 40 }}><Mic className="h-[18px] w-[18px]" /></button>}
      {busy && !draft.trim() && !files.length
        ? <button type="button" onClick={stop} aria-label="Stop" data-testid="ai-stop" className="ari-ib is-ink" style={{ width: 40, height: 40 }}><Square className="h-3.5 w-3.5 fill-current" /></button>
        : <button type="submit" disabled={!draft.trim() && !files.length} aria-label={busy ? "Send now" : "Send"} className="ari-ib is-ink" style={{ width: 40, height: 40 }}><ArrowUp className="h-[18px] w-[18px]" /></button>}
    </div>
    {/* Offline: two quiet text buttons (Dec 24, 2026: the pill was "horrible"). Inline styles, so ari.css can't squash them. */}
    {offlineMode && <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", alignItems: "center", gap: 2, marginTop: 4 }}>
      <button type="button" onClick={() => setShowInfo(true)} data-testid="ai-offline-info" aria-haspopup="dialog"
        style={{ display: "inline-flex", alignItems: "center", gap: 6, minHeight: 36, padding: "6px 12px", border: 0, borderRadius: 10, background: "transparent", cursor: "pointer", font: "inherit", fontSize: 13, fontWeight: 600, letterSpacing: "-.005em", color: "var(--a-muted)" }}>
        <Info style={{ width: 14, height: 14 }} />What can offline Ari do?
      </button>
      <span aria-hidden style={{ color: "var(--a-line)" }}>|</span>
      <button type="button" onClick={() => void checkKnowledge()} disabled={knowCheck === "checking"} data-testid="ai-check-knowledge" aria-live="polite"
        style={{ display: "inline-flex", alignItems: "center", gap: 6, minHeight: 36, padding: "6px 12px", border: 0, borderRadius: 10, background: "transparent", cursor: "pointer",
          font: "inherit", fontSize: 13, fontWeight: 600, letterSpacing: "-.005em",
          color: knowCheck === "new" || knowCheck === "same" ? "var(--a-ok)" : knowCheck === "offline" || knowCheck === "failed" ? "#b45309" : "var(--a-muted)" }}>
        {knowCheck === "checking" ? <Loader2 className="animate-spin" style={{ width: 14, height: 14 }} /> : knowCheck === "new" || knowCheck === "same" ? <Check style={{ width: 14, height: 14 }} /> : knowCheck === "offline" ? <WifiOff style={{ width: 14, height: 14 }} /> : <RotateCcw style={{ width: 13, height: 13 }} />}
        <span>{knowCheck === "checking" ? "Checking for new knowledge…" : knowCheck === "new" ? "New knowledge added" : knowCheck === "same" ? "Knowledge is up to date" : knowCheck === "offline" ? "Connect to the internet to check" : knowCheck === "failed" ? "Couldn't check. Try again" : "Check for new knowledge"}</span>
      </button>
    </div>}
    {showInfo && <OfflineAriInfo onClose={() => setShowInfo(false)} onTry={(t) => { setShowInfo(false); setDraft(t); window.setTimeout(() => box.current?.focus(), 50); }} />}
    <p className="ari-note">{offlineMode ? "Offline mode · answered on this device, nothing leaves it" : ownKey?.connected ? `Answering with your OpenAI account (${ownKey.model || "GPT-4.1"})${wide ? " · Ari asks before removing anything" : ""}` : wide ? usageLine(plan, FREE_AI_TRIES) : usageLine(plan, FREE_AI_TRIES).replace(" · Ari asks before removing anything", "")}</p>
  </form>;
  const settingsView = <div className="ari-scroll" style={{ padding: wide ? "56px 0 32px" : "16px 0 32px" }}><div className="ari-col is-chat">
    <h2 style={{ margin: "0 0 6px", fontSize: 24, fontWeight: 700, letterSpacing: "-.01em", color: "var(--a-strong)" }}>What Ari knows</h2>
    <p style={{ margin: "0 0 16px", color: "var(--a-muted)" }}>Ari sees a short summary of what's on, each time you send a message, so it can answer about your day and make changes for you. Nothing is kept by the AI. Turn off anything you'd rather keep out.</p>
    {hub === "family" && <p className="ari-alert" style={{ marginBottom: 12 }}>This FamilyHub is shared: what Ari remembers here, everyone in it can see. Keep personal things in LifeHub.</p>}
    {AREAS.filter((a) => (hub === "work" ? ["tasks", "students", "app"].includes(a.id) : a.id !== "students")).map((a) => {
      const on = shares(prefs, a.id);
      return <label key={a.id} className="ari-check"><span style={{ flex: 1, minWidth: 0 }}><span style={{ display: "block", fontWeight: 600, color: "var(--a-strong)" }}>{a.label}</span><span style={{ display: "block", fontSize: 13, color: "var(--a-muted)" }}>{a.about}</span></span>
        <input type="checkbox" checked={on} onChange={() => setPrefs((p) => ({ ...p, share: { ...p.share, [a.id]: !on } }))} /></label>;
    })}
    <p className="ari-note" style={{ textAlign: "left" }}>It never sees apps you've locked with your passcode.</p>
    {phoneAi.reason !== "none" && <label className="ari-check" style={{ marginTop: 16 }}>
      <Smartphone className="h-5 w-5 shrink-0" style={{ color: "var(--a-muted)" }} />
      <span style={{ flex: 1, minWidth: 0 }}><span style={{ display: "block", fontWeight: 600, color: "var(--a-strong)" }}>Answer on this {phoneAi.where === "computer" ? "computer" : "iPhone"} when it can</span>
        <span style={{ display: "block", fontSize: 13, color: "var(--a-muted)" }}>{phoneAi.available ? `Quick things (to-dos, food, calendar) are answered by ${phoneAi.where === "computer" ? "Chrome's" : "Apple's"} built-in AI, right on this ${phoneAi.where === "computer" ? "computer" : "iPhone"}: private, free and works offline. Bigger questions use the cloud AI.` : localWhy(phoneAi)}</span>
        {phoneAi.reason === "downloadable" && <button type="button" disabled={!!dl} onClick={(e) => { e.preventDefault(); setDl("0%"); void downloadComputerAi((p) => setDl(`${p}%`)).then((ok) => { setDl(ok ? "" : "Couldn't download it."); void localAiStatus().then(setPhoneAi); }); }} className="ari-btn is-small is-main" style={{ marginTop: 6 }}>{dl ? `Downloading ${dl}` : "Download it"}</button>}</span>
      <input type="checkbox" checked={prefs.local !== false} disabled={!phoneAi.available} onChange={() => setPrefs((p) => ({ ...p, local: p.local === false }))} />
    </label>}
    {checkinsAvailable() && <label className="ari-check">
      <Bell className="h-5 w-5 shrink-0" style={{ color: "var(--a-muted)" }} />
      <span style={{ flex: 1, minWidth: 0 }}><span style={{ display: "block", fontWeight: 600, color: "var(--a-strong)" }}>Check-ins</span>
        <span style={{ display: "block", fontSize: 13, color: "var(--a-muted)" }}>A few friendly notifications a day (morning, midday, evening): how your day's going, what's left, and how things you mentioned turned out.</span></span>
      <input type="checkbox" checked={prefs.checkins !== false} onChange={() => { const on = prefs.checkins === false; setPrefs((p) => ({ ...p, checkins: on })); if (on) void askForCheckins(true); }} data-testid="ai-checkins" />
    </label>}
    <OwnAiKeySettings token={token} state={ownKey} setState={setOwnKey} />
    <h3 style={{ margin: "28px 0 4px", fontSize: 15, fontWeight: 600, color: "var(--a-strong)", display: "flex", alignItems: "center", gap: 8 }}><Brain className="h-4 w-4" /> What it remembers</h3>
    <p style={{ margin: "0 0 8px", fontSize: 13, color: "var(--a-muted)" }}>Tell it things like “I'm vegetarian” or “My son Leo is 7” and it remembers. Tap × to forget one.</p>
    {prefs.memory.length ? prefs.memory.map((m) => <div key={m.id} className="ari-mi" style={{ background: "var(--a-raised)", marginBottom: 6, minHeight: 40 }}>
      <span style={{ flex: 1 }}>{m.text}</span>
      <button type="button" onClick={() => setPrefs((p) => ({ ...p, memory: p.memory.filter((x) => x.id !== m.id) }))} aria-label={`Forget: ${m.text}`} className="ari-ib" style={{ width: 32, height: 32 }}><X className="h-4 w-4" /></button>
    </div>) : <p className="ari-mi" style={{ background: "var(--a-raised)", color: "var(--a-muted)" }}>Nothing yet.</p>}
    {prefs.memory.length > 0 && <button type="button" onClick={() => setPrefs((p) => ({ ...p, memory: [] }))} className="ari-btn" style={{ marginTop: 8, color: "var(--a-bad)" }}>Forget everything</button>}
    <p className="ari-note" style={{ textAlign: "left", marginTop: 24 }}>Answers come from our AI providers and can be wrong; check what matters. Food numbers are estimates. For health, money or legal decisions, ask a professional.</p>
    <button type="button" onClick={() => setSettings(false)} className="ari-btn is-main" style={{ marginTop: 16 }}>Back to the chat</button>
  </div></div>;
  const welcome = <div className="ari-scroll" style={{ display: "flex", flexDirection: "column" }}>
    <div className="ari-col" data-testid="ari-welcome" style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "center", gap: wide ? 28 : 12, padding: wide ? "40px 40px" : "24px 16px 0" }}>
      <div style={{ textAlign: "center", ...(wide ? {} : { flex: 1, display: "flex", flexDirection: "column", justifyContent: "center" }) }}>
        <div style={{ display: "flex", justifyContent: "center", marginBottom: wide ? 18 : 16 }}>{avatar(40)}</div>
        <h1 className="ari-h1">{greeting(new Date())}.{wide ? " " : <br />}What can I do?</h1>
        <p className="ari-sub" style={wide ? undefined : { fontSize: 14, marginTop: 8 }}>{todayLine(data.tasks as any[], today())}</p>
      </div>
      {wide && askBox("Ask Ari, or tell it what to change…")}
      <div className="ari-cards" data-testid="ari-cards">{cards.map((c) => <button key={c.t} type="button" className="ari-card" onClick={() => pickCard(c)}><b>{c.t}</b><span>{c.s}</span></button>)}</div>
      {!wide && <div style={{ marginTop: 4 }}>{askBox("Ask Ari anything…")}</div>}
      {error && <p className="ari-alert" role="alert">{error}</p>}
    </div>
  </div>;
  const conversation = <>
    <div ref={list} className="ari-scroll"><div className="ari-col is-chat" style={{ display: "flex", flexDirection: "column", gap: 20, padding: wide ? "64px 40px 24px" : "18px 16px 16px" }}>
      {turns.map((t, i) => t.role === "user"
        ? <div key={i} style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 4 }}>
            {t.files?.length ? <div className="flex max-w-[85%] flex-wrap justify-end gap-1.5">{t.files.map((f, k) => f.thumb
              ? <img key={k} src={f.thumb} alt={f.name} className="h-20 w-20 rounded-lg object-cover" />
              : <span key={k} className="ari-file"><FileText className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{f.name}</span></span>)}</div> : null}
            {editing === i
              ? <div className="ari-ask" style={{ width: "85%", flexDirection: "column", alignItems: "stretch" }}>
                  <textarea value={editText} onChange={(e) => setEditText(e.target.value)} rows={3} autoFocus aria-label="Edit your message" />
                  <div style={{ display: "flex", justifyContent: "flex-end", gap: 6 }}><button type="button" onClick={() => setEditing(null)} className="ari-btn is-small">Cancel</button>
                    <button type="button" onClick={() => resend(i, editText)} disabled={!editText.trim()} className="ari-btn is-small is-main">Send</button></div>
                </div>
              : <p className="ari-you" style={{ margin: 0 }}>{t.content}</p>}
            {editing !== i && <button type="button" onClick={() => { setEditing(i); setEditText(t.content); }} aria-label="Edit this message" className="ari-tool" style={{ fontSize: 12, color: "var(--a-muted)" }}><Pencil className="h-3 w-3" /> Edit</button>}
          </div>
        : <div key={i} style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>{avatar(28)}<div className="ari-said">
            {t.searched && <p className="ari-meta" style={{ margin: "0 0 6px" }}><Globe className="h-3.5 w-3.5" /> Looked up: {t.searched}</p>}
            {t.onPhone && <p className="ari-meta" style={{ margin: "0 0 6px" }} data-testid="ai-on-phone"><Smartphone className="h-3.5 w-3.5" /> {t.written ? `Written by ${t.onPhone === "computer" ? "Chrome's" : "Apple's"} AI on ${t.onPhone === "computer" ? "this computer" : "your iPhone"} · private` : `Answered on ${t.onPhone === "computer" ? "this computer" : "your iPhone"} · private`}</p>}
            {t.content && <Rich text={t.content} />}
            {t.visual && <AriVisual v={t.visual} />}
            {(() => { const fc = cardsOf(t); return fc.length ? <div className="mt-2.5 grid gap-1.5 sm:grid-cols-2" data-testid="ai-fact-cards">
              {fc.map((c) => <button key={c.ref} type="button" onClick={() => openCard(c)} data-testid="ai-fact-card" className="ari-fact">
                <span aria-hidden style={{ marginTop: 6, width: 8, height: 8, borderRadius: 999, flex: "none", background: c.tone === "bad" ? "#d44c47" : c.tone === "warn" ? "#cb912f" : c.tone === "ok" ? "#448361" : "var(--a-line)" }} />
                <span style={{ flex: 1, minWidth: 0 }}><span style={{ display: "block", fontSize: 13, fontWeight: 600, color: "var(--a-strong)" }} className="truncate">{c.title}</span>
                  {c.lines.map((l, k) => <span key={k} className="truncate" style={{ display: "block", fontSize: 12, color: "var(--a-muted)" }}>{l}</span>)}</span>
                {c.open.length > 0 && <ChevronRight className="mt-1 h-4 w-4 shrink-0" style={{ color: "var(--a-muted)" }} aria-hidden />}
              </button>)}
            </div> : null; })()}
            {t.changes?.map((c, j) => <div key={j} className={`ari-change${c.undone ? " is-undone" : ""}`} data-testid="ai-change">
              <span className="ari-tick"><Check className="h-3.5 w-3.5" /></span><span className="ari-change-label">{c.label}</span>
              {!c.undone && !c.fixed && <button type="button" onClick={() => undo(i, j)} className="ari-btn is-small">Undo</button>}
            </div>)}
            {t.content && <div className="ari-tools">
              <button type="button" onClick={() => void copy(i)} aria-label="Copy the answer" className="ari-tool">{copied === i ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />} {copied === i ? "Copied" : "Copy"}</button>
              <button type="button" onClick={() => saveNote(i)} disabled={t.saved} aria-label="Save the answer to Notes" className="ari-tool"><Bookmark className="h-3.5 w-3.5" /> {t.saved ? "Saved" : "Save to Notes"}</button>
              {i === turns.length - 1 && !busy && <button type="button" onClick={() => regenerate(i)} aria-label="Ask again" className="ari-tool"><RotateCcw className="h-3.5 w-3.5" /> Try again</button>}
              <button type="button" onClick={() => void report(i)} disabled={t.reported} aria-label="Tell us this answer is wrong" data-testid="ai-report" className="ari-tool"><Flag className="h-3.5 w-3.5" /> {t.reported ? "Thanks, we'll fix it" : "That's wrong"}</button>
            </div>}
          </div></div>)}
      {busy && <p className="ari-meta" style={{ margin: 0, fontSize: 14 }}><Loader2 className="h-4 w-4 animate-spin" /> {turns[turns.length - 1]?.files?.length ? "Reading…" : "Thinking…"}</p>}
      {error && <p className="ari-alert" role="alert" style={{ margin: 0 }}>{error}</p>}
    </div></div>
    <div className="ari-col is-chat" style={{ padding: wide ? "0 40px 20px" : "0 12px 12px" }}>{askBox(wide ? "Ask Ari anything, or paste a link…" : "Ask Ari anything…")}</div>
  </>;
  const phoneChats = !wide && showChats && !settings;

  return <>
    {!open && <button type="button" onClick={() => void gate().then((ok) => { if (ok) setOpen(true); })} aria-label="Open Arise Intelligence" data-testid="hub-chat-open" data-duo-chrome=""
      className={`fixed right-4 z-40 h-14 w-14 items-center justify-center rounded-full text-white shadow-xl transition active:scale-90 max-sm:hidden sm:inline-flex ${accent}`} style={{ bottom: `calc(max(1.25rem, env(safe-area-inset-bottom)) + ${(lift ? 4.25 : 0) + raiseRem}rem)` }}>
      <Sparkles className="h-6 w-6" />
    </button>}
    {/* Always solid, beside the hub's menu on a computer and the whole screen on a phone. In night mode it's charcoal
        (ari.css), white otherwise, whatever the theme. */}
    {open && <div {...(night ? { "data-dark-island": "" } : { "data-light-island": "" })} data-chat-night={night ? "1" : "0"} ref={sheet} className="fixed inset-0 kb-sheet z-[650]" style={sheetBox ? { top: 0, left: sheetBox.left, width: sheetBox.width, height: sheetBox.height, right: "auto", bottom: "auto" } : { left: sideLeft }}>
      <div role="dialog" aria-modal="true" aria-label="Arise Intelligence" data-testid="hub-chat" className="ari-sheet flex ari h-[100dvh] w-full flex-col overflow-hidden" style={sheetBox ? { height: "100%", ...(sideLeft ? { animation: "none" } : {}) } : sideLeft ? { animation: "none" } : undefined}>
        <header className="ari-bar" data-testid="ari-phone-bar">
          {phoneChats || settings
            ? <button type="button" onClick={() => { setShowChats(false); setSettings(false); }} aria-label={settings ? "Back to the chat" : "Close chats"} className="ari-ib is-big"><X className="h-5 w-5" /></button>
            : <span style={{ display: "flex" }}><button type="button" onClick={() => setShowChats(true)} aria-label="Saved chats" aria-pressed={showChats} data-testid="ai-chats" className="ari-ib is-big"><MessageCircle className="h-5 w-5" /></button></span>}
          <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}>
            {!phoneChats && !settings && avatar(22)}{phoneChats || settings ? <h1 style={{ margin: 0, fontSize: 16, fontWeight: 600, color: "var(--a-strong)" }}>{phoneChats ? "Chats" : "What Ari knows"}</h1>
              : <><h1 className="sr-only">Ari</h1>{modeSwitch(true)}</>}</div>
          {phoneChats ? <button type="button" onClick={() => { setShowChats(false); setSettings(true); }} aria-label="What Ari knows" className="ari-ib is-big"><Settings2 className="h-5 w-5" /></button>
            : !settings ? <span style={{ display: "flex" }}><button type="button" onClick={newChat} aria-label="New chat" className="ari-ib is-big"><Plus className="h-5 w-5" /></button>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="ari-ib is-big"><ChevronDown className="h-5 w-5" /></button></span> : <span style={{ width: 44 }} />}
        </header>
        <div className="ari-row" style={{ flex: 1 }}>
          {chatsList(true)}
          <main className="ari-main">
            <div className="ari-corner">
              {!settings && modeSwitch(false)}
              
              <button type="button" onClick={() => setSettings((v) => !v)} aria-label="What Ari knows" aria-pressed={settings} className="ari-ib"><Settings2 className="h-4 w-4" /></button>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="ari-ib"><X className="h-4 w-4" /></button>
            </div>
            {settings ? settingsView : phoneChats ? <>
              {chatsList(false)}
              <div style={{ padding: "12px 16px 20px", borderTop: "1px solid var(--a-line)" }} className="pb-[max(1.25rem,var(--sab-live))]"><button type="button" onClick={newChat} className="ari-btn is-main" style={{ width: "100%", minHeight: 44, fontSize: 15, fontWeight: 600 }}><Plus className="h-4 w-4" /> New chat</button></div>
            </> : turns.length ? conversation : welcome}
          </main>
        </div>
      </div>
    </div>}
  </>;
}
