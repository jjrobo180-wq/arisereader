// Member activity (shared/memberActivity.ts): keeps the list of sign-ups, free trials, payments and
// cancellations in the settings table, and sends each one to the admin's iPhone as it happens.
//
// - Sign-ups: every account is made in one table, by many routes (email, Apple, Google, a teacher's
//   class list…), so instead of a hook in each, a check once a minute picks up accounts newer than the
//   last one seen. Several at once become one notification.
// - Memberships: server/plans.ts reports what each Apple purchase and App Store notice changed.
// Nothing here ever throws into the request that caused it.
import { isDemoUsername } from "./adminStats";
import { isSampleAccount } from "../shared/sampleAccounts";
import { addMemberEvents, cleanMemberEvents, memberPush, signupDetail, type MemberEvent, type MemberEventKind } from "../shared/memberActivity";

type Db = { from: (table: string) => any };
export type MemberPushMessage = { title: string; body: string; url: string; tag: string };
export type MemberReport = { kind: MemberEventKind; userId: number; detail: string; test?: boolean; at?: string; key?: string };

export const ACTIVITY_KEY = "member_activity";
export const LAST_USER_KEY = "member_activity_last_user";
const CHECK_MS = 60_000;
const SIGNUPS_PER_CHECK = 50;
const BACKFILL_DAYS = 30;
/** Tapping the notification opens the app; the full list is on the website's admin page. */
const PUSH_URL = "/#/lifehub";

export function createMemberActivity(deps: {
  db: () => Db;
  notify: (message: MemberPushMessage) => Promise<unknown>;
  now?: () => number;
  log?: (message: string) => void;
}) {
  const now = deps.now ?? Date.now;
  const log = deps.log ?? ((m: string) => console.warn(`[members] ${m}`));
  let queue: Promise<unknown> = Promise.resolve();
  const serial = <T,>(fn: () => Promise<T>): Promise<T> => { const run = queue.then(fn, fn); queue = run.catch(() => undefined); return run; };

  const readSetting = async (key: string): Promise<string | null> => {
    const { data, error } = await deps.db().from("settings").select("value").eq("key", key).maybeSingle();
    if (error) throw new Error(error.message);
    return data ? String(data.value ?? "") : null;
  };
  const writeSetting = async (key: string, value: string) => {
    const { error } = await deps.db().from("settings").upsert({ key, value }, { onConflict: "key" });
    if (error) throw new Error(error.message);
  };

  const list = async (): Promise<MemberEvent[]> => {
    try { return cleanMemberEvents(JSON.parse((await readSetting(ACTIVITY_KEY)) || "[]")); } catch { return []; }
  };

  const people = async (ids: number[]) => {
    const out = new Map<number, { name: string; email: string }>();
    if (!ids.length) return out;
    const { data } = await deps.db().from("users").select("id, display_name, username, email").in("id", ids);
    for (const u of (data || []) as any[]) out.set(Number(u.id), { name: String(u.display_name || u.username || ""), email: String(u.email || "") });
    return out;
  };

  /** Saves events and sends one notification for the real ones. */
  const save = async (events: MemberEvent[]) => {
    if (!events.length) return;
    await serial(async () => writeSetting(ACTIVITY_KEY, JSON.stringify(addMemberEvents(await list(), events))));
    const push = memberPush(events);
    if (push) await deps.notify({ ...push, url: PUSH_URL, tag: `members-${events[0].id}` }).catch((e: any) => log(`notification failed: ${e?.message || e}`));
  };

  /** A change plans.ts saw. Never throws. */
  const report = async (r: MemberReport) => {
    try {
      const who = (await people([r.userId])).get(r.userId) ?? { name: "", email: "" };
      const at = r.at ?? new Date(now()).toISOString();
      await save([{ id: r.key ?? `${r.kind}-${r.userId}-${at}`, at, kind: r.kind, userId: r.userId, name: who.name, email: who.email, detail: r.detail, ...(r.test ? { test: true } : {}) }]);
    } catch (e: any) { log(`could not save ${r.kind} for ${r.userId}: ${e?.message || e}`); }
  };

  const signupEvents = (rows: any[]): MemberEvent[] => rows
    .filter((u) => u.is_admin !== true && !isDemoUsername(u.username) && !isSampleAccount(u))
    .map((u) => ({
      id: `signup-${u.id}`, at: u.created_at ? new Date(u.created_at).toISOString() : new Date(now()).toISOString(), kind: "signup" as const,
      userId: Number(u.id), name: String(u.display_name || u.username || ""), email: String(u.email || ""), detail: signupDetail(u.role),
    }));

  /** One pass: accounts made since the last pass. The first pass notes where to start and lists the last 30 days quietly. */
  const checkSignups = async (): Promise<number> => {
    try {
      const raw = await readSetting(LAST_USER_KEY);
      const last = Number(raw);
      if (raw === null || !Number.isInteger(last) || last < 0) {
        const { data } = await deps.db().from("users").select("id").order("id", { ascending: false }).limit(1);
        await writeSetting(LAST_USER_KEY, String(Number((data || [])[0]?.id) || 0));
        // The list starts with the last 30 days' sign-ups, quietly (no notification for those).
        const since = new Date(now() - BACKFILL_DAYS * 86_400_000).toISOString();
        const { data: recent } = await deps.db().from("users").select("id, username, display_name, email, role, is_admin, created_at").gte("created_at", since).order("id", { ascending: false }).limit(200);
        const past = signupEvents((recent || []) as any[]);
        if (past.length) await serial(async () => writeSetting(ACTIVITY_KEY, JSON.stringify(addMemberEvents(await list(), past))));
        return 0;
      }
      const { data, error } = await deps.db().from("users").select("id, username, display_name, email, role, is_admin, created_at").gt("id", last).order("id", { ascending: true }).limit(SIGNUPS_PER_CHECK);
      if (error) throw new Error(error.message);
      const rows = (data || []) as any[];
      if (!rows.length) return 0;
      const top = Math.max(...rows.map((u) => Number(u.id)));
      // Only one server sends them: the one that moves the marker from where it was.
      const { data: moved, error: moveError } = await deps.db().from("settings").update({ value: String(top) }).eq("key", LAST_USER_KEY).eq("value", String(raw)).select("key");
      if (moveError) throw new Error(moveError.message);
      if (!moved?.length) return 0;
      const fresh = signupEvents(rows);
      await save(fresh);
      return fresh.length;
    } catch (e: any) { log(`sign-up check failed: ${e?.message || e}`); return 0; }
  };

  let started = false;
  /** Checks for sign-ups every minute, starting a little after the server starts. */
  const start = (firstDelayMs = 30_000) => {
    if (started) return;
    started = true;
    const first = setTimeout(() => { void checkSignups(); const timer = setInterval(() => void checkSignups(), CHECK_MS); (timer as any).unref?.(); }, firstDelayMs);
    (first as any).unref?.();
  };

  return { list, report, checkSignups, start };
}

export type MemberActivity = ReturnType<typeof createMemberActivity>;
