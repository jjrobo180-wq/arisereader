// The full-screen quick launch widgets inside the app (the Widgets board on Home, in LifeHub, FamilyHub and WorkHub;
// components/widgets/LaunchFaces.tsx), the same ten designs as the iPhone Home Screen ones (DuoLaunch.swift).
// Each hub hands over what its widgets show: its task board, today's events and a way to check a task off.
// Mail and Messenger are asked here, like lib/duoLaunch.ts does for the iPhone widgets.
import { useEffect, useSyncExternalStore } from "react";
import type { DuoBoard } from "@/lib/duoBoard";
import { API_BASE, apiAuthToken } from "@/lib/queryClient";
import { launchData, type LaunchData, type LaunchHub } from "@shared/launchWidget";

export type LaunchEvent = { time: string; title: string; color: string };
export type LaunchHubData = { board: DuoBoard | null; events: LaunchEvent[]; check?: (taskId: string) => void };

const hubs: Partial<Record<LaunchHub, LaunchHubData>> = {};
const mail: Partial<Record<LaunchHub, { data: LaunchData; at: number }>> = {};
const listeners = new Set<() => void>();
let version = 0;
const tell = () => { version++; listeners.forEach((l) => l()); };
const subscribe = (l: () => void) => { listeners.add(l); return () => listeners.delete(l); };

/** A hub's part: called by AriseTodo.tsx (LifeHub, FamilyHub) and TeacherHub.tsx (WorkHub) when their tasks change. */
export function setLaunchHub(hub: LaunchHub, data: LaunchHubData): void { hubs[hub] = data; tell(); }

/** Which hub the page on screen is: the Widgets board doesn't know, the address does. */
export function hubOnScreen(): LaunchHub {
  const h = typeof window === "undefined" ? "" : window.location.hash;
  return /^#\/familyhub/i.test(h) ? "family" : /^#\/workhub/i.test(h) ? "work" : "life";
}

let asking: Partial<Record<LaunchHub, boolean>> = {};
/** Asks Mail and Messenger (at most once a minute per hub). */
async function askMail(hub: LaunchHub): Promise<void> {
  const had = mail[hub];
  if (asking[hub] || (had && Date.now() - had.at < 60_000)) return;
  const token = apiAuthToken();
  if (!token) return;
  asking[hub] = true;
  try {
    const get = async (path: string) => {
      const r = await fetch(`${API_BASE}${path}`, { cache: "no-store", headers: { Authorization: `Bearer ${token}` }, credentials: "include" });
      if (!r.ok) throw new Error(String(r.status));
      return r.json();
    };
    const [m, c] = await Promise.allSettled([get("/api/mail"), get(`/api/team-chat/state?hub=${hub}`)]);
    mail[hub] = { data: launchData(m.status === "fulfilled" ? m.value : null, c.status === "fulfilled" ? c.value : null, new Date()), at: Date.now() };
    tell();
  } catch { /* the widget shows what it had */ } finally { asking[hub] = false; }
}

/** Everything one hub's launch widget shows, kept fresh: the hub's board and events, and Mail and Messenger every 5 minutes. */
export function useLaunch(hub: LaunchHub): { hub: LaunchHub; data: LaunchHubData; launch: LaunchData } {
  useSyncExternalStore(subscribe, () => version, () => version);
  useEffect(() => {
    void askMail(hub);
    const t = window.setInterval(() => void askMail(hub), 5 * 60_000);
    return () => window.clearInterval(t);
  }, [hub]);
  return {
    hub,
    data: hubs[hub] ?? { board: null, events: [] },
    launch: mail[hub]?.data ?? { hasMail: false, mailUnread: 0, mail: [], chatUnread: 0 },
  };
}

/** For tests: forget everything. */
export function resetLaunchBoard(): void { for (const k of Object.keys(hubs)) delete hubs[k as LaunchHub]; for (const k of Object.keys(mail)) delete mail[k as LaunchHub]; asking = {}; tell(); }
