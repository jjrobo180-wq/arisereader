// Todo Super App: where a tap on a Home Screen widget goes. The widgets open the app with an arisetodo:// link
// (client/src/lib/duoWidgets.ts makes them): "open?s=calendar" opens a LifeHub section, and "link?u=…" (a link on
// the Link page widget) opens that web address in Safari. Focus timer links (arisetodo://focus/…) are duoFocus.ts's.
import { isNativeApp, nativeCall, nativeFlavor, nativeListen, openOutside } from "@/lib/nativeApp";

/** The Todo Super App iPhone app (the one with these widgets). */
export const isTodoApp = () => isNativeApp() && nativeFlavor() === "todo";

export type DuoLink = { kind: "section"; section: string } | { kind: "web"; url: string } | { kind: "ai"; text: string; attach: boolean; send: boolean; talk: boolean; voice: boolean };
/** What an Arise Intelligence link asks for: text to type in (and send now), the file picker, talk mode, the answer read aloud. */
export type AiAsk = { text: string; attach: boolean; send: boolean; talk: boolean; voice: boolean; /** Its own first words (a check-in's question). */ opener?: string; /** Answered by Arise Offline AI on the device (its plugin's Try it). */ offline?: boolean };

/** What an arisetodo:// widget link asks for, or null for anything else. */
export function readDuoLink(url: string): DuoLink | null {
  // The Arise Intelligence widget: arisetodo://ai, with a question typed in (?q=...) or the attach button (?attach=1).
  const ai = /^arisetodo:\/\/ai\/?(?:\?(.*))?$/i.exec(String(url || "").trim());
  if (ai) { const q = new URLSearchParams(ai[1] || ""); const text = (q.get("q") || "").replace(/\s+/g, " ").trim().slice(0, 500); return { kind: "ai", text, attach: q.get("attach") === "1", send: !!text && q.get("send") === "1", talk: q.get("talk") === "1", voice: q.get("voice") === "1" }; }
  const m = /^arisetodo:\/\/(open|link)\/?\?(.*)$/i.exec(String(url || "").trim());
  if (!m) return null;
  const q = new URLSearchParams(m[2]);
  if (m[1].toLowerCase() === "open") {
    const section = (q.get("s") || "").trim();
    return /^[a-z][a-z0-9-]{0,40}$/i.test(section) ? { kind: "section", section } : null;
  }
  const u = (q.get("u") || "").trim();
  return /^https?:\/\/[^\s"<>]{3,2000}$/i.test(u) ? { kind: "web", url: u } : null;
}

/** A web address a widget tapped straight to (older Link widgets): plain http(s), but never this app's own site. */
export function widgetWebUrl(url: string): string {
  const u = String(url || "").trim();
  if (!/^https?:\/\/[^\s"<>]{3,2000}$/i.test(u)) return "";
  try { if (/(^|\.)(arisetodo\.com|todosuperapp\.com|arisereader\.com|localhost)$/i.test(new URL(u).hostname)) return ""; } catch { return ""; }
  return u;
}

let handled = "";
/** Listens for widget taps on a section (and the link the app was opened with); `open` shows it. LifeHub's. */
export function listenForDuoLinks(open: (section: string) => void): void {
  const run = (url?: string, launch = false) => {
    const link = url ? readDuoLink(url) : null;
    if (!link || link.kind !== "section") return;
    // The launch link is read once: coming back to the app later must not open it again.
    if (launch) { if (handled === url) return; handled = url!; }
    open(link.section);
  };
  nativeCall(/^App$/, "App", "getLaunchUrl").then((r: any) => run(r?.url, true)).catch(() => {});
  void nativeListen("App", "appUrlOpen", (e: any) => run(e?.url));
}

/** A premium plugin's widget ("open?s=p-crm", native/widget-extension/DuoPremium.swift): that plugin, in the hub on
 *  screen (LifeHub otherwise). Set once at start-up (main.tsx). */
export function premiumLinkHash(url: string, hash: string): string | null {
  const link = readDuoLink(url);
  if (link?.kind !== "section" || !/^p-[a-z0-9]/.test(link.section)) return null;
  const hub = /^#\/(lifehub|familyhub|workhub)/i.exec(hash)?.[1].toLowerCase() ?? "lifehub";
  return `#/${hub}?go=plugin&plugin=${encodeURIComponent(link.section.slice(2))}`;
}
export function listenForPremiumLinks(): void {
  const run = (url?: string, launch = false) => {
    const to = url ? premiumLinkHash(url, window.location.hash) : null;
    if (!to) return;
    if (launch) { try { if (sessionStorage.getItem("duo-premium-launch") === url) return; sessionStorage.setItem("duo-premium-launch", url!); } catch { /* open it */ } }
    window.location.hash = to.slice(1);
  };
  nativeCall(/^App$/, "App", "getLaunchUrl").then((r: any) => run(r?.url, true)).catch(() => {});
  void nativeListen("App", "appUrlOpen", (e: any) => run(e?.url));
}

/** Link widget taps open Safari from anywhere in the app (WorkHub, LifeHub, any screen): set once at start-up (main.tsx). */
export function listenForWidgetWebLinks(): void {
  let last = "";
  const run = (url?: string, launch = false) => {
    const link = url ? readDuoLink(url) : null;
    const web = link?.kind === "web" ? link.url : widgetWebUrl(url || "");
    if (!web) return;
    if (launch) { try { if (sessionStorage.getItem("duo-web-launch") === url) return; sessionStorage.setItem("duo-web-launch", url!); } catch { /* open it */ } }
    const key = `${url}@${Math.floor(Date.now() / 2000)}`;
    if (key === last) return;
    last = key;
    openOutside(web);
  };
  nativeCall(/^App$/, "App", "getLaunchUrl").then((r: any) => run(r?.url, true)).catch(() => {});
  void nativeListen("App", "appUrlOpen", (e: any) => run(e?.url));
}

/** What the Arise Intelligence widget asked for, kept until Arise Intelligence is on screen to take it (components/LifeAssistant.tsx). */
export const AI_LINK_EVENT = "arise-ai-open";
let aiWaiting: AiAsk | null = null;
export const takeAiLink = () => { const a = aiWaiting; aiWaiting = null; return a; };
/** Opens Arise Intelligence in whichever hub is on screen (LifeHub, FamilyHub or WorkHub). If that hub doesn't have it
 *  yet, the hub adds it (pages/AriseTodo.tsx, pages/TeacherHub.tsx listen) and it opens once it's there. */
export function openAi(ask: Partial<AiAsk> = {}): void {
  aiWaiting = { text: "", attach: false, send: false, talk: false, voice: false, ...ask };
  window.dispatchEvent(new CustomEvent(AI_LINK_EVENT, { detail: { ...aiWaiting, fromLink: true } }));
}
/** Arise Intelligence widget taps open the chat from anywhere in the app: set once at start-up (main.tsx). */
export function listenForAiLinks(): void {
  let last = "";
  const run = (url?: string, launch = false) => {
    const link = url ? readDuoLink(url) : null;
    if (link?.kind !== "ai") return;
    if (launch) { try { if (sessionStorage.getItem("duo-ai-launch") === url) return; sessionStorage.setItem("duo-ai-launch", url!); } catch { /* open it */ } }
    const key = `${url}@${Math.floor(Date.now() / 2000)}`;
    if (key === last) return;
    last = key;
    const { kind: _k, ...ask } = link;
    aiWaiting = ask;
    window.dispatchEvent(new CustomEvent(AI_LINK_EVENT, { detail: { ...ask, fromLink: true } }));
  };
  nativeCall(/^App$/, "App", "getLaunchUrl").then((r: any) => run(r?.url, true)).catch(() => {});
  void nativeListen("App", "appUrlOpen", (e: any) => run(e?.url));
}
