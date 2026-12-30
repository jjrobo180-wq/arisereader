// Premium widgets, on this device (shared/premiumWidgets.ts says what each one shows): asks the server for what the
// added premium plugins need, works out their cards, and hands them to the iPhone's Home Screen widgets
// (native/widget-extension/DuoPremium.swift, one slot each: "duo.p.<key>") and to the ones on Home in every hub
// (components/widgets/PremiumFace.tsx). A website visit only asks for the widgets that are on that Home.
import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { hasNativePlugin, isNativeApp, nativeFlavor } from "@/lib/nativeApp";
import { API_BASE } from "@/lib/queryClient";
import { publishRaw } from "@/lib/duoBoard";
import type { PremiumCard, PremiumInput, PremiumWidgetDef } from "@shared/premiumWidgets";
import type { FitData } from "@shared/fit";
import type { AcctWidget } from "@shared/lifeWidgets";

type Lib = typeof import("@shared/premiumWidgets");
type Hub = PremiumInput["hub"];
let lib: Lib | null = null, loading: Promise<Lib> | null = null;
/** The catalog and its cards: a chunk of its own, so the app's first screen doesn't wait on it. */
const load = () => (loading ??= import("@shared/premiumWidgets").then((m) => { lib = m; tell(); return m; }).catch((e) => { loading = null; throw e; }));

const listeners = new Set<() => void>();
let version = 0;
const tell = () => { version++; listeners.forEach((l) => l()); };
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

const cards: Partial<Record<Hub, Record<string, PremiumCard>>> = {};
const added: Partial<Record<Hub, readonly string[]>> = {};
let fit: FitData | null = null;
/** Health & Fitness's diary (components/daily/useDailyCheckins.ts): Water, Sleep Score, Medicine and Period. */
export function setPremiumFit(d: FitData | null): void { if (fit !== d) { fit = d; tell(); } }

const read = <T,>(k: string, none: T): T => { try { return JSON.parse(localStorage.getItem(k) || "null") ?? none; } catch { return none; } };
const write = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* this visit only */ } };
const PLAYED = "arise-premium-played", FROM = "arise-premium-from", ACCT = "arise-premium-acct";
/** What Podcasts, Audiobooks, Music, Radio or Study Podster played last (lib/nowPlaying.ts), for "pick up where you left off". */
export function rememberPlayed(section: string, title: string, sub: string): void {
  if (!section || !title) return;
  const all = read<Record<string, { title: string; sub: string }>>(PLAYED, {});
  if (all[section]?.title === title && all[section]?.sub === sub) return;
  write(PLAYED, { ...all, [section]: { title: title.slice(0, 160), sub: sub.slice(0, 120) } }); tell();
}
/** Accountability works its own numbers out (components/family-hub/Accountability.tsx); kept for its Large widget. */
export function rememberAcct(a: AcctWidget): void { write(ACCT, a); tell(); }

const supported = () => isNativeApp() && nativeFlavor() === "todo" && hasNativePlugin(/arise.?widgets/i);

const FRESH = 15 * 60_000, LIVE = 3 * 60_000;
const answers: Record<string, { at: number; value: unknown }> = {};
const busy = new Set<string>();
async function ask(hub: Hub, key: string, url: string, token: string): Promise<boolean> {
  const id = `${hub}|${url}`, had = answers[id];
  if (busy.has(id) || (had && Date.now() - had.at < (key === "sports" || key === "teamchat" || key === "mail" ? LIVE : FRESH))) return false;
  busy.add(id);
  try {
    const r = await fetch(`${API_BASE}${url}`, { cache: "no-store", headers: { Authorization: `Bearer ${token}` } });
    // A refusal or an outage keeps what was there, and isn't asked again until it's due.
    answers[id] = { at: Date.now(), value: r.ok ? await r.json() : had?.value };
    return r.ok;
  } catch { answers[id] = { at: Date.now() - FRESH + 60_000, value: had?.value }; return false; } finally { busy.delete(id); }
}

/** Reader's own address depends on who's asking. */
const readerUrl = (role?: string) => (role === "parent" ? "/api/parent/students" : role === "teacher" ? "/api/teacher/students" : "");

/**
 * Keeps one hub's premium widgets fresh: called by pages/AriseTodo.tsx (LifeHub, FamilyHub) and pages/TeacherHub.tsx
 * (WorkHub). `keys` are the premium plugins added there; `board` the ones on its Home.
 */
export function usePremiumWidgets(o: { on: boolean; hub: Hub; token: string | null | undefined; role?: string; today: string; keys: readonly string[]; board: readonly string[]; family: PremiumInput["family"]; forecast: PremiumInput["forecast"] }): void {
  useSyncExternalStore(subscribe, () => version, () => version);
  const now = useRef(o); now.current = o;
  const keys = o.keys.join(","), board = o.board.join(",");
  const want = useMemo(() => (supported() ? Array.from(new Set([...o.keys, ...o.board])) : o.board.filter((k) => o.keys.includes(k))), [keys, board]); // eslint-disable-line react-hooks/exhaustive-deps
  // Ask, a few at a time: when the hub opens, when it comes back to the front, and every five minutes while it's open.
  useEffect(() => {
    if (!o.on || !o.token || !want.length) return;
    let live = true;
    const run = async () => {
      if (document.visibilityState !== "visible") return;
      const m = await load().catch(() => null); if (!m || !live) return;
      const c = now.current, queue = want.map((k) => ({ k, url: k === "reader" ? readerUrl(c.role) : m.feedUrl(k, { family: c.family, today: c.today, hub: c.hub }) })).filter((q) => q.url);
      let got = false;
      await Promise.all(Array.from({ length: 4 }, async () => { for (let q = queue.shift(); q && live; q = queue.shift()) if (await ask(c.hub, q.k, q.url, c.token!)) got = true; }));
      if (live && got) tell();
    };
    const first = window.setTimeout(() => void run(), 2500), every = window.setInterval(() => void run(), 5 * 60_000), seen = () => void run();
    document.addEventListener("visibilitychange", seen);
    return () => { live = false; window.clearTimeout(first); window.clearInterval(every); document.removeEventListener("visibilitychange", seen); };
  }, [o.on, o.token, o.hub, o.today, want, o.family?.sports?.teams]);
  // Work the cards out once things settle, and send the ones that changed.
  useEffect(() => {
    if (!o.on) return;
    const t = window.setTimeout(async () => {
      const m = await load().catch(() => null); if (!m) return;
      const c = now.current, feeds: Record<string, unknown> = {};
      for (const k of want) { const url = k === "reader" ? readerUrl(c.role) : m.feedUrl(k, { family: c.family, today: c.today, hub: c.hub }); if (url) feeds[k] = answers[`${c.hub}|${url}`]?.value; }
      const x: PremiumInput = { hub: c.hub, today: c.today, now: Date.now(), family: c.family, forecast: c.forecast, fit, acct: read<AcctWidget | null>(ACCT, null), played: read(PLAYED, {}), feeds };
      const next: Record<string, PremiumCard> = {};
      const native = supported(), from = native ? read<Record<string, Hub>>(FROM, {}) : {};
      for (const k of want) {
        const slot = m.premiumSlot(k, x);
        next[k] = slot.premium;
        if (!native || !c.keys.includes(k)) continue;
        // A plugin in two hubs has one widget: a hub with nothing in it never wipes out the other's.
        if (slot.premium.empty && from[k] && from[k] !== c.hub) continue;
        // Nor does "nothing yet" replace a full card while its answer is still on the way.
        if (slot.premium.empty && m.FEEDS[k] && feeds[k] === undefined) continue;
        from[k] = c.hub; publishRaw(slot);
      }
      if (native) {
        // Taken out of this hub: its widget goes back to saying how to start.
        for (const k of Object.keys(from)) if (from[k] === c.hub && !c.keys.includes(k)) { publishRaw({ ...m.premiumSlot(k, { ...x, family: null, fit: null, forecast: null, acct: null, played: {}, feeds: {} }) }); delete from[k]; }
        write(FROM, from);
      }
      const same = JSON.stringify(cards[c.hub]) === JSON.stringify(next) && JSON.stringify(added[c.hub]) === JSON.stringify(c.keys);
      cards[c.hub] = next; added[c.hub] = c.keys;
      if (!same) tell();
    }, 1800);
    return () => window.clearTimeout(t);
  }, [o.on, o.hub, o.today, o.family, o.forecast, want, version]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** Where a tap on a premium widget goes: the hub's "?go=plugin" link (each hub opens it, or its Plugin Store page). */
export const pluginGoHash = (hub: Hub, key: string) => `#/${hub === "work" ? "workhub" : hub === "family" ? "familyhub" : "lifehub"}?go=plugin&plugin=${encodeURIComponent(key)}`;

/** For the Widgets board: the catalog once it's loaded, this hub's cards, and which plugins are added. */
export function usePremiumBoard(hub: Hub): { defs: readonly PremiumWidgetDef[]; card: (key: string) => PremiumCard | null; isAdded: (key: string) => boolean } {
  useSyncExternalStore(subscribe, () => version, () => version);
  useEffect(() => { void load().catch(() => {}); }, []);
  return {
    defs: lib?.PREMIUM_WIDGETS ?? [],
    card: (key) => cards[hub]?.[key] ?? (lib ? lib.premiumCard(key, { hub, today: new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 10), now: Date.now(), feeds: {} }) : null),
    isAdded: (key) => !!added[hub]?.includes(key),
  };
}
