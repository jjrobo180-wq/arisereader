// Sports notifications (Dec 29, 2026): each person's followed teams and alert choices are saved here (settings key
// sports_alerts_<userId>, written by the Sports plugin), and a ticker reads the scoreboards of the leagues someone
// follows every minute, and trades and injuries every ten, and sends what changed (shared/sportsAlerts.ts) through the
// usual notifications (server/pushNotifications.ts notifyUser) to the iPhone app and the web.
import { supabase } from "./supabase";
import { notifyUser } from "./pushNotifications";
import { fetchGames, sportsFeeds } from "./todoSports";
import { cleanAlerts, leagueOf, viewDates, type Game, type SportsAlerts } from "../shared/todoSports";
import { gameAlerts, injuryAlerts, injuryKey, moveAlerts, moveKey, recipients, teamKey, type SportsAlert, type Subscriber } from "../shared/sportsAlerts";

const KEY = (userId: number) => `sports_alerts_${userId}`;
type Saved = { teams: { league: string; id: string }[]; alerts: SportsAlerts };

export async function readSportsAlerts(userId: number): Promise<Saved> {
  const { data } = await supabase.from("settings").select("value").eq("key", KEY(userId)).maybeSingle();
  let v: any = null; try { v = data?.value ? JSON.parse(data.value) : null; } catch { v = null; }
  return { teams: Array.isArray(v?.teams) ? v.teams : [], alerts: cleanAlerts(v?.alerts) };
}

export async function saveSportsAlerts(userId: number, teams: Saved["teams"], alerts: SportsAlerts) {
  if (!Number.isFinite(userId) || userId <= 0) throw new Error("no user");
  const { error } = await supabase.from("settings").upsert({ key: KEY(userId), value: JSON.stringify({ teams, alerts }) }, { onConflict: "key" });
  if (error) throw error;
  subsAt = 0; // read again on the next tick
}

let subs: Subscriber[] = [], subsAt = 0;
async function subscribers(): Promise<Subscriber[]> {
  if (Date.now() - subsAt < 2 * 60_000) return subs;
  const { data, error } = await supabase.from("settings").select("key, value").like("key", "sports_alerts_%").limit(5000);
  if (error) throw error;
  subs = (data || []).map((row: any) => {
    let v: any = null; try { v = JSON.parse(row.value); } catch { v = null; }
    const userId = Number(String(row.key).slice("sports_alerts_".length));
    const alerts = cleanAlerts(v?.alerts);
    const teams = new Set<string>((Array.isArray(v?.teams) ? v.teams : []).filter((t: any) => leagueOf(String(t?.league))).map((t: any) => teamKey(String(t.league), String(t.id))));
    return { userId, teams, alerts };
  }).filter((u) => u.userId > 0 && u.alerts.on && u.teams.size);
  subsAt = Date.now();
  return subs;
}

const lastGames = new Map<string, Game>();
const seenMoves = new Map<string, Set<string>>(), seenInjuries = new Map<string, Set<string>>();
const sent = new Set<string>();
let movesAt = 0;

async function deliver(alerts: SportsAlert[], people: Subscriber[], league: string, gameId?: string) {
  for (const al of alerts) {
    for (const userId of recipients(al, people)) {
      const k = `${userId}:${al.key}`;
      if (sent.has(k)) continue;
      sent.add(k);
      if (sent.size > 50_000) sent.clear();
      const url = `/#/lifehub?go=sports${gameId ? `&game=${league}:${gameId}` : ""}`;
      await notifyUser(userId, { title: al.title.slice(0, 120), body: al.body.slice(0, 240), url, tag: `sports-${al.key}`.slice(0, 120) }).catch(() => 0);
    }
  }
}

/** One pass: the scoreboards (every minute), and trades and injuries (every ten). */
export async function sportsAlertPass(now = Date.now()) {
  const people = await subscribers();
  if (!people.length) return;
  const follows = new Set<string>(people.flatMap((u) => Array.from(u.teams)));
  const leagues = Array.from(new Set(Array.from(follows).map((t) => t.split(":")[0])));
  const today = new Date(now).toISOString().slice(0, 10);
  for (const league of leagues) {
    try {
      const { items } = await fetchGames(league, viewDates("today", today), true);
      for (const g of items) {
        const key = `${league}:${g.id}`;
        const before = lastGames.get(key);
        lastGames.set(key, g);
        await deliver(gameAlerts(before, g, follows), people, league, g.id);
      }
    } catch (e: any) { console.error("[sports-alerts] scores:", league, e?.message); }
  }
  if (lastGames.size > 4000) for (const k of Array.from(lastGames.keys()).slice(0, 1000)) lastGames.delete(k);
  if (now - movesAt < 10 * 60_000) return;
  movesAt = now;
  for (const league of leagues) {
    if (people.some((u) => u.alerts.moves)) {
      try {
        const moves = await sportsFeeds.moves(league);
        const seen = seenMoves.get(league);
        if (seen) await deliver(moveAlerts(league, moves, seen, follows), people, league);
        seenMoves.set(league, new Set([...Array.from(seen ?? []), ...moves.map(moveKey)]));
      } catch (e: any) { console.error("[sports-alerts] moves:", league, e?.message); }
    }
    if (people.some((u) => u.alerts.injuries)) {
      try {
        const teams = await sportsFeeds.injuries(league);
        const seen = seenInjuries.get(league);
        // The first reading of a league only learns what's already known.
        if (seen) await deliver(injuryAlerts(league, teams, seen, follows), people, league);
        seenInjuries.set(league, new Set([...Array.from(seen ?? []), ...teams.flatMap((t) => t.items.map((i) => injuryKey(t.teamId, i)))]));
      } catch (e: any) { console.error("[sports-alerts] injuries:", league, e?.message); }
    }
  }
}

let running = false;
export function startSportsAlerts() {
  const timer = setInterval(async () => {
    if (running) return;
    running = true;
    try { await sportsAlertPass(); } catch (e: any) { console.error("[sports-alerts] pass failed", e?.message); }
    finally { running = false; }
  }, 60_000);
  timer.unref?.();
}
