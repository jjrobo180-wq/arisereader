// Arise Chat (shared/teamChat.ts): Teams-style chat in every hub. Teams with channels, 1:1 and group chats, threads,
// reactions, @mentions, files, polls, meetings, pinned and saved messages, Files/Notes/To-dos tabs, send later,
// presence and status, an Activity feed, search, and Arise's AI (catch me up, help me write). FamilyHub's family is
// a team by itself, kept in step with who is in the family. Kept in the site's key-value store; each chat's messages
// are changed one at a time, so two people sending at once never lose a message.
import type { Express, RequestHandler } from "express";
import { randomBytes } from "node:crypto";
import type { KV } from "./podcastDirectory";
import { createAttemptLimiter, waitWords } from "./attemptLimiter";
import { CallHub, iceServersFor, type Call } from "./teamCall";
import {
  CHAT_LIMITS, REACTIONS, channelConv, chatTitle, cleanColor, cleanMe, cleanName, cleanPoll, cleanText, convParts, directChatId, findMentions,
  CALL_LIMITS, callLine, isCallId, isConvId, isHub, isItemId, isSignalKind, isTeamCode, matches, mentionsMe, metaAfter, newTeamCode, presenceOf, preview, summaryFor, toggleReaction, vote,
  type Activity, type CallNote, type Channel, type Chat, type ChatFile, type ChatHub, type ChatNotes, type ChatTask, type ConvMeta, type Importance, type Member, type MeState, type Msg, type Presence, type Reaction, type Team,
} from "../shared/teamChat";

export type Person = { id: number; name: string };
export type TeamChatDeps = {
  kv: KV;
  /** Someone by their exact email or username (to add them to a chat or team). */
  findUser(who: string): Promise<Person | null>;
  /** The family this person is in: its owner, name and members, or null. */
  familyOf(userId: number): Promise<{ ownerId: number; name: string; members: Person[] } | null>;
  /** The companies this person works in (Arise Business Hub), each with everyone in it but guests; owners and admins
   *  run its channels. */
  businessOf?(userId: number): Promise<{ id: string; name: string; color: string; ownerId: number; members: (Person & { admin: boolean })[] }[]>;
  notify(userId: number, message: { title: string; body: string; url: string; tag: string }): Promise<unknown>;
  files: { put(path: string, data: Buffer, type: string): Promise<void>; url(path: string, name: string): Promise<string | null> };
  /** The site's AI, answering in JSON. */
  ai(system: string, user: string): Promise<string>;
  aiMeter: RequestHandler;
  now?: () => number;
  random?: (n: number) => Uint8Array;
};

type Saved<T> = T | null;
type MsgDoc = { seq: number; msgs: Msg[] };
type StoredFile = ChatFile & { by: string; at: string; msg?: string };
type Scheduled = { id: string; conv: string; by: number; name: string; sendAt: string; body: any };

const K = {
  team: (id: string) => `tc:team:${id}`, chat: (id: string) => `tc:chat:${id}`, code: (c: string) => `tc:code:${c}`, me: (u: number) => `tc:me:${u}`,
  msgs: (c: string) => `tc:msgs:${c}`, meta: (c: string) => `tc:meta:${c}`, files: (c: string) => `tc:files:${c}`, notes: (c: string) => `tc:notes:${c}`,
  tasks: (c: string) => `tc:tasks:${c}`, act: (u: number) => `tc:act:${u}`, sched: "tc:sched", connect: (c: string) => `tc:connect:${c}`,
};
const hubUrl = (hub: ChatHub, conv: string, msg?: string) =>
  `/#/${hub === "work" ? "workhub" : hub === "family" ? "familyhub" : hub === "business" ? "businesshub" : "lifehub"}?go=teamchat&c=${encodeURIComponent(conv)}${msg ? `&m=${msg}` : ""}`;

/**
 * Everyone this person shares a chat or a team with, in any hub (tagging people on to-dos, server/taskTags.ts).
 * Read straight from Chat's own records, so it is always who they talk to now.
 */
export async function chatPeopleOf(kv: KV, userId: number): Promise<Person[]> {
  const me = cleanMe((await kv.get(K.me(userId)))?.value);
  const keys = [...me.teams.map(K.team), ...me.chats.map(K.chat)];
  const rows = kv.getMany ? await kv.getMany(keys) : new Map((await Promise.all(keys.map(async (k) => [k, await kv.get(k)] as const))).filter((r) => r[1]) as [string, { value: any; at: number }][]);
  const people = new Map<number, string>();
  for (const k of keys) {
    const v = rows.get(k)?.value as Team | Chat | undefined;
    if (!v || !Array.isArray(v.members) || !v.members.some((m) => m.id === userId)) continue;
    for (const m of v.members) if (m.id !== userId && Number.isSafeInteger(m.id)) people.set(m.id, String(m.name || "Someone").slice(0, 60));
  }
  return [...people].map(([id, name]) => ({ id, name }));
}

export function registerTeamChatRoutes(app: Express, auth: RequestHandler, deps: TeamChatDeps) {
  const kv = deps.kv;
  const nowMs = () => (deps.now ?? Date.now)();
  const now = () => new Date(nowMs()).toISOString();
  const random = deps.random ?? ((n: number) => new Uint8Array(randomBytes(n)));
  const newId = () => Array.from(random(12), (b) => "abcdefghijklmnopqrstuvwxyz0123456789"[b % 36]).join("");
  const sends = createAttemptLimiter({ max: 240, windowMs: 10 * 60_000 });
  const lookups = createAttemptLimiter({ max: 40, windowMs: 10 * 60_000 });
  /** Counts one try; false once there have been too many lately. */
  const allow = (l: ReturnType<typeof createAttemptLimiter>, key: string) => { if (l.retryAfter(key)) return false; l.fail(key); return true; };
  // Changes to one thing happen one at a time (two people sending at once both land).
  const chains = new Map<string, Promise<unknown>>();
  const serial = <T>(key: string, work: () => Promise<T>): Promise<T> => {
    const run = (chains.get(key) ?? Promise.resolve()).then(work);
    // What waits in line never fails (so a refused change leaves nothing unhandled); the caller still gets the error.
    const tail: Promise<unknown> = run.catch(() => {}).finally(() => { if (chains.get(key) === tail) chains.delete(key); });
    chains.set(key, tail);
    return run;
  };
  const get = async <T>(key: string): Promise<Saved<T>> => ((await kv.get(key))?.value ?? null) as Saved<T>;
  const getMany = async (keys: string[]) => (kv.getMany ? kv.getMany(keys) : new Map(await Promise.all(keys.map(async (k) => [k, await kv.get(k)] as const)).then((rows) => rows.filter((r) => r[1]) as [string, { value: any; at: number }][])));
  const update = <T>(key: string, fn: (v: Saved<T>) => T | Promise<T>) => serial(key, async () => { const next = await fn(await get<T>(key)); await kv.set(key, next); return next; });
  const meOf = async (u: number) => cleanMe(await get(K.me(u)));
  const updateMe = (u: number, fn: (m: MeState) => MeState) => update<MeState>(K.me(u), (v) => fn(cleanMe(v)));

  // Who's here and who's typing: kept in memory (it only matters for the next few seconds).
  const seen = new Map<number, number>();
  const typing = new Map<string, Map<number, { name: string; until: number }>>();

  const userOf = (req: any, res: any): Person | null => {
    const id = Number(req.user?.id);
    if (!req.user || req.adminPreview || !Number.isSafeInteger(id)) { res.status(403).json({ message: "Sign in to your own account to use Chat." }); return null; }
    seen.set(id, nowMs());
    return { id, name: String(req.user.displayName || req.user.display_name || req.user.username || "Someone").slice(0, 60) };
  };
  const fail = (res: any, where: string, e: any) => {
    if (e?.status) return res.status(e.status).json({ message: e.message });
    console.error(`[team-chat] ${where}:`, e?.message);
    return res.status(503).json({ message: "Chat is unavailable for a moment. Nothing was lost. Please try again." });
  };
  const oops = (status: number, message: string) => Object.assign(new Error(message), { status });
  const route = (fn: (req: any, res: any, me: Person) => Promise<unknown>) => async (req: any, res: any) => {
    const me = userOf(req, res); if (!me) return;
    try { await fn(req, res, me); } catch (e) { fail(res, req.path, e); }
  };

  // ── Family: the family is a team, with the family's members (kept up to date). ──
  async function familyTeam(me: Person): Promise<Team | null> {
    const fam = await deps.familyOf(me.id).catch(() => null);
    if (!fam) return null;
    const id = `fam-${fam.ownerId}`;
    const want = fam.members.map((p) => ({ id: p.id, name: p.name, role: (p.id === fam.ownerId ? "owner" : "member") as Member["role"] }));
    const have = await get<Team>(K.team(id));
    const same = have && have.name === (fam.name || "Family") && have.members.length === want.length && want.every((w) => have.members.some((m) => m.id === w.id && m.name === w.name));
    if (same) return have;
    return update<Team>(K.team(id), (t) => ({
      id, kind: "team", hub: "family", name: fam.name || "Family", color: t?.color ?? "#e11d48", ownerId: fam.ownerId, members: want, code: "",
      channels: t?.channels?.length ? t.channels : [{ id: "general", name: "General", topic: "Everyone in the family", createdAt: now() }, { id: "plans", name: "Plans", topic: "Trips, weekends and what's for dinner", createdAt: now() }],
      createdAt: t?.createdAt ?? now(), family: fam.ownerId,
    }));
  }

  // ── Business Hub: each company is a team, with everyone in it but guests (kept up to date, like the family). ──
  async function businessTeams(me: Person): Promise<Team[]> {
    const list = deps.businessOf ? await deps.businessOf(me.id).catch(() => []) : [];
    const out: Team[] = [];
    for (const ws of list) {
      const id = `biz-${ws.id}`;
      const want = ws.members.map((p) => ({ id: p.id, name: p.name, role: (p.admin ? "owner" : "member") as Member["role"] }));
      const have = await get<Team>(K.team(id));
      const same = have && have.name === ws.name && have.members.length === want.length && want.every((w) => have.members.some((m) => m.id === w.id && m.name === w.name && m.role === w.role));
      out.push(same ? have! : await update<Team>(K.team(id), (t) => ({
        id, kind: "team", hub: "business", name: ws.name, color: t?.color ?? "#2f5bea", ownerId: ws.ownerId, members: want, code: "",
        channels: t?.channels?.length ? t.channels : [{ id: "general", name: "General", topic: `Everyone at ${ws.name}`, createdAt: now() }, { id: "announcements", name: "Announcements", topic: "News for the whole company", createdAt: now() }],
        createdAt: t?.createdAt ?? now(), business: ws.id, ...(t?.linked?.length ? { linked: t.linked } : {}),
      })));
    }
    return out;
  }

  /** The team or chat behind a conversation, if this person is in it. */
  async function place(conv: string, me: Person): Promise<{ team?: Team; chat?: Chat; channel?: Channel; members: Member[]; hub: ChatHub; title: string }> {
    if (!isConvId(conv)) throw oops(404, "That chat isn't there.");
    const p = convParts(conv);
    if ("teamId" in p) {
      let team = await get<Team>(K.team(p.teamId));
      // The family's team is only for who is in the family now.
      if (team?.family) { const f = await familyTeam(me); team = f && f.id === team.id ? f : null; }
      // A company's team is only for who works there now.
      if (team?.business) {
        const mine = await businessTeams(me);
        const own = mine.find((b) => b.id === team!.id);
        const ch = team.channels.find((c) => c.id === p.channelId);
        // A channel shared between companies: people at a partner company are in it too.
        const partners = (await Promise.all((ch?.partners ?? []).map((pid) => get<Team>(K.team(pid))))).filter((t): t is Team => !!t?.business);
        const everyone = (base: Member[]) => [...base, ...partners.flatMap((t) => t.members.map((m) => ({ ...m, role: "member" as const }))).filter((m, i, all) => !base.some((b) => b.id === m.id) && all.findIndex((x) => x.id === m.id) === i)];
        if (own) {
          team = own;
          if (ch && partners.length) return { team, channel: ch, members: everyone(team.members), hub: "business", title: `${team.name} › ${ch.name}` };
        } else {
          const mineThere = partners.find((t) => mine.some((b) => b.id === t.id));
          if (!ch || !mineThere) throw oops(404, "That channel isn't there, or you're not in its team.");
          return { team, channel: ch, members: everyone(team.members.map((m) => ({ ...m, role: "member" as const }))), hub: "business", title: `${team.name} › ${ch.name}` };
        }
      }
      const channel = team?.channels.find((c) => c.id === p.channelId);
      if (!team || !channel || !team.members.some((m) => m.id === me.id)) throw oops(404, "That channel isn't there, or you're not in its team.");
      return { team, channel, members: team.members, hub: team.hub, title: `${team.name} › ${channel.name}` };
    }
    const chat = await get<Chat>(K.chat(p.chatId));
    if (!chat || !chat.members.some((m) => m.id === me.id)) throw oops(404, "That chat isn't there, or you're not in it.");
    return { chat, members: chat.members, hub: chat.hub ?? "life", title: chatTitle(chat, me.id) };
  }
  const isOwner = (t: Team, id: number) => t.members.some((m) => m.id === id && m.role === "owner");

  async function addActivity(userId: number, a: Omit<Activity, "id" | "at">) {
    await update<Activity[]>(K.act(userId), (l) => [{ ...a, id: newId(), at: now() }, ...(l ?? [])].slice(0, CHAT_LIMITS.activity));
  }

  // ── Sending ──
  /** A message. `extra.call` is a call line, which only the server writes (never from what an app sends). */
  async function send(conv: string, me: Person, body: any, extra: { call?: CallNote; quiet?: boolean } = {}): Promise<Msg> {
    const where = await place(conv, me);
    const text = cleanText(body?.text);
    const files: ChatFile[] = (Array.isArray(body?.files) ? body.files : []).slice(0, CHAT_LIMITS.files)
      .filter((f: any) => f && isItemId(f.id)).map((f: any) => ({ id: f.id, name: cleanName(f.name, 120) || "file", size: Math.max(0, Number(f.size) || 0), type: String(f.type || "").slice(0, 80) }));
    const poll = cleanPoll(body?.poll);
    // A meeting is a title and a time; it's joined inside Arise (never a link to another site).
    const meeting = body?.meeting ? { title: cleanName(body.meeting.title, 100) || "Meeting", at: typeof body.meeting.at === "string" && !Number.isNaN(Date.parse(body.meeting.at)) ? new Date(body.meeting.at).toISOString() : undefined } : undefined;
    const call = extra.call;
    if (!text && !files.length && !poll && !meeting && !call) throw oops(400, "Type a message first.");
    const important: Importance | undefined = body?.important === "urgent" || body?.important === "important" ? body.important : undefined;
    const subject = where.team ? cleanName(body?.subject, CHAT_LIMITS.subject) || undefined : undefined;
    const at = now();
    let root: Msg | undefined;
    const doc = await update<MsgDoc>(K.msgs(conv), (d) => {
      const cur = d ?? { seq: 0, msgs: [] };
      root = typeof body?.replyTo === "string" ? cur.msgs.find((m) => m.id === body.replyTo && !m.replyTo) : undefined;
      const q = typeof body?.quote === "string" ? cur.msgs.find((m) => m.id === body.quote && !m.deleted) : undefined;
      const msg: Msg = {
        id: newId(), n: cur.seq + 1, by: me.id, name: me.name, at, text, files, reactions: {}, mentions: findMentions(text, where.members), up: at,
        ...(subject && !root ? { subject } : {}), ...(important ? { important } : {}), ...(root ? { replyTo: root.id } : {}),
        ...(q ? { quote: { id: q.id, name: q.name, text: preview(q).slice(0, 160) } } : {}), ...(poll ? { poll } : {}), ...(meeting ? { meeting } : {}), ...(call ? { call } : {}),
      };
      let msgs = [...cur.msgs, msg];
      // The oldest go first once there are too many, but never a pinned one.
      while (msgs.length > CHAT_LIMITS.msgs) { const i = msgs.findIndex((m) => !m.pinned); if (i < 0) break; msgs.splice(i, 1); }
      return { seq: msg.n, msgs };
    });
    const msg = doc.msgs[doc.msgs.length - 1];
    await update<ConvMeta>(K.meta(conv), (m) => metaAfter(m, msg));
    await updateMe(me.id, (s) => ({ ...s, read: { ...s.read, [conv]: msg.n } }));
    typing.get(conv)?.delete(me.id);
    if (files.length) await update<StoredFile[]>(K.files(conv), (l) => (l ?? []).map((f) => (files.some((x) => x.id === f.id) ? { ...f, msg: msg.id } : f)));
    if (!extra.quiet) void tell(conv, where, me, msg, root).catch((e) => console.error("[team-chat] notify:", e?.message));
    return msg;
  }

  /** Notifications and Activity: chats tell everyone in them; channels tell people named, a thread's people, and
   *  everyone for @team or an urgent message. Muted chats and Do not disturb stay quiet unless it's urgent. */
  async function tell(conv: string, where: Awaited<ReturnType<typeof place>>, me: Person, msg: Msg, root?: Msg) {
    const others = where.members.filter((m) => m.id !== me.id);
    if (!others.length) return;
    const states = await getMany(others.map((m) => K.me(m.id)));
    let thread = new Set<number>();
    if (root) {
      const d = await get<MsgDoc>(K.msgs(conv));
      thread = new Set([root.by, ...(d?.msgs ?? []).filter((m) => m.replyTo === root.id).map((m) => m.by)]);
    }
    const urgent = msg.important === "urgent";
    for (const o of others) {
      const st = cleanMe(states.get(K.me(o.id))?.value);
      const named = mentionsMe(msg, o.id);
      const inThread = thread.has(o.id);
      if (named) await addActivity(o.id, { kind: "mention", conv, msg: msg.id, by: me.name, text: preview(msg) });
      else if (inThread && root?.by === o.id) await addActivity(o.id, { kind: "reply", conv, msg: msg.id, by: me.name, text: preview(msg) });
      else if (urgent) await addActivity(o.id, { kind: "urgent", conv, msg: msg.id, by: me.name, text: preview(msg) });
      const wanted = urgent || named || inThread || !!where.chat;
      const quiet = (st.muted.includes(conv) || st.presence === "dnd") && !urgent && !named;
      if (!wanted || quiet) continue;
      const title = where.chat ? (where.chat.members.length > 2 ? `${me.name} in ${where.title}` : me.name) : `${me.name} in ${where.title}`;
      await deps.notify(o.id, { title: `${urgent ? "Urgent: " : ""}${title}`.slice(0, 90), body: preview(msg).slice(0, 170), url: hubUrl(where.hub, conv, msg.id), tag: `tc-${conv}` }).catch(() => {});
    }
  }

  // Messages set to go later are sent when their time comes.
  let sending = false;
  const sendDue = async () => {
    if (sending) return; sending = true;
    try {
      const list = (await get<Scheduled[]>(K.sched)) ?? [];
      const due = list.filter((s) => Date.parse(s.sendAt) <= nowMs());
      if (!due.length) return;
      await update<Scheduled[]>(K.sched, (l) => (l ?? []).filter((s) => !due.some((d) => d.id === s.id)));
      for (const s of due) await send(s.conv, { id: s.by, name: s.name }, s.body).catch((e) => console.error("[team-chat] send later:", e?.message));
    } catch (e: any) { console.error("[team-chat] send later:", e?.message); } finally { sending = false; }
  };
  if (!deps.now) setInterval(() => void sendDue(), 30_000).unref?.();

  // ── State: my teams (for this hub), chats, unread counts, Activity ──
  app.get("/api/team-chat/state", auth, route(async (req, res, me) => {
    res.set("Cache-Control", "no-store");
    const hub: ChatHub = isHub(req.query.hub) ? req.query.hub : "life";
    const st = await meOf(me.id);
    const rows = await getMany([...st.teams.map(K.team), ...st.chats.map(K.chat)]);
    let teams = st.teams.map((id) => rows.get(K.team(id))?.value as Team | undefined).filter((t): t is Team => !!t && t.members.some((m) => m.id === me.id) && t.hub === hub);
    if (hub === "family") { const fam = await familyTeam(me); if (fam) teams = [fam, ...teams.filter((t) => t.id !== fam.id)]; }
    if (hub === "business") {
      const biz = await businessTeams(me);
      // Channels other companies share with mine show as their own team, holding just those channels.
      const shared: Team[] = [];
      for (const mineT of biz) for (const l of mineT.linked ?? []) {
        const src = await get<Team>(K.team(l.teamId));
        const ch = src?.channels.find((c) => c.id === l.channelId && (c.partners ?? []).includes(mineT.id));
        if (src && ch && !shared.some((x) => x.id === src.id)) shared.push({ ...src, name: `${src.name} (shared)`, channels: [ch], members: [...src.members, ...mineT.members].map((m) => ({ ...m, role: "member" as const })) });
        else if (src && ch) { const x = shared.find((y) => y.id === src.id)!; if (!x.channels.some((c) => c.id === ch.id)) x.channels.push(ch); }
      }
      teams = [...biz, ...shared, ...teams.filter((t) => !t.business)];
    }
    const chats = st.chats.map((id) => rows.get(K.chat(id))?.value as Chat | undefined).filter((c): c is Chat => !!c && c.members.some((m) => m.id === me.id) && (c.hub ?? "life") === hub);
    const convs = [...teams.flatMap((t) => t.channels.map((c) => channelConv(t.id, c.id))), ...chats.map((c) => c.id)];
    const metas = await getMany(convs.map(K.meta));
    const summaries = Object.fromEntries(convs.map((c) => [c, summaryFor(metas.get(K.meta(c))?.value, st.read[c] ?? 0, me.id)]));
    const act = (await get<Activity[]>(K.act(me.id))) ?? [];
    const people = new Map<number, string>();
    for (const x of [...teams, ...chats]) for (const m of x.members) if (m.id !== me.id) people.set(m.id, m.name);
    res.json({
      me: { ...me, status: st.status, presence: st.presence }, teams, chats: chats.map((c) => ({ ...c, title: chatTitle(c, me.id) })), summaries,
      muted: st.muted, saved: st.saved, activityUnread: act.filter((a) => !a.read).length,
      presence: Object.fromEntries([...people.keys()].map((id) => [id, presenceOf("auto", seen.get(id), nowMs())])),
      people: [...people].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name)),
    });
  }));

  // ── Teams ──
  app.post("/api/team-chat/teams", auth, route(async (req, res, me) => {
    const name = cleanName(req.body?.name);
    const hub: ChatHub = isHub(req.body?.hub) && req.body.hub !== "family" ? req.body.hub : req.body?.hub === "family" ? "family" : "work";
    if (!name) return res.status(400).json({ message: "Give the team a name." });
    let code = newTeamCode(random);
    for (let i = 0; i < 5 && (await get(K.code(code))); i++) code = newTeamCode(random);
    const extra = (Array.isArray(req.body?.channels) ? req.body.channels : []).map((c: unknown) => cleanName(c, 40)).filter(Boolean).slice(0, 5);
    const team: Team = { id: newId(), kind: "team", hub, name, color: cleanColor(req.body?.color), ownerId: me.id, members: [{ id: me.id, name: me.name, role: "owner" }], code, createdAt: now(),
      channels: [{ id: "general", name: "General", topic: "", createdAt: now() }, ...extra.map((n: string) => ({ id: newId(), name: n, topic: "", createdAt: now() }))] };
    await kv.set(K.team(team.id), team);
    await kv.set(K.code(code), team.id);
    await updateMe(me.id, (s) => ({ ...s, teams: [...s.teams.filter((t) => t !== team.id), team.id] }));
    res.json({ team });
  }));
  const editTeam = (id: string, me: Person, fn: (t: Team) => Team) => update<Team>(K.team(id), (t) => {
    if (!t || !t.members.some((m) => m.id === me.id)) throw oops(404, "That team isn't there.");
    return fn(t);
  });
  app.patch("/api/team-chat/teams/:id", auth, route(async (req, res, me) => {
    const team = await editTeam(req.params.id, me, (t) => {
      if (!isOwner(t, me.id)) throw oops(403, "Only the team's owners can change it.");
      return { ...t, name: t.family || t.business ? t.name : cleanName(req.body?.name) || t.name, color: req.body?.color ? cleanColor(req.body.color) : t.color };
    });
    res.json({ team });
  }));
  app.delete("/api/team-chat/teams/:id", auth, route(async (req, res, me) => {
    const t = await get<Team>(K.team(req.params.id));
    if (!t || !isOwner(t, me.id) || t.family || t.business) return res.status(403).json({ message: t?.business ? "This is the company's own team. It goes when the workspace is deleted." : "Only the team's owner can delete it." });
    await kv.set(K.team(t.id), null);
    if (t.code) await kv.set(K.code(t.code), null);
    for (const m of t.members) await updateMe(m.id, (s) => ({ ...s, teams: s.teams.filter((x) => x !== t.id) }));
    res.json({ ok: true });
  }));
  app.post("/api/team-chat/teams/:id/code", auth, route(async (req, res, me) => {
    let code = newTeamCode(random);
    for (let i = 0; i < 5 && (await get(K.code(code))); i++) code = newTeamCode(random);
    const old = await get<Team>(K.team(req.params.id));
    const team = await editTeam(req.params.id, me, (t) => { if (!isOwner(t, me.id) || t.family || t.business) throw oops(403, "Only the team's owners can change its code."); return { ...t, code }; });
    if (old?.code) await kv.set(K.code(old.code), null);
    await kv.set(K.code(code), team.id);
    res.json({ team });
  }));
  app.post("/api/team-chat/join", auth, route(async (req, res, me) => {
    const code = String(req.body?.code || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (!allow(lookups, `join:${me.id}`)) return res.status(429).json({ message: `Too many tries. Try again in ${waitWords(lookups.retryAfter(`join:${me.id}`))}.` });
    const id = isTeamCode(code) ? await get<string>(K.code(code)) : null;
    if (!id) return res.status(404).json({ message: "No team has that code. Check it and try again." });
    const team = await update<Team>(K.team(id), (t) => {
      if (!t) throw oops(404, "That team isn't there any more.");
      if (t.members.some((m) => m.id === me.id)) return t;
      if (t.members.length >= CHAT_LIMITS.teamMembers) throw oops(400, "That team is full.");
      return { ...t, members: [...t.members, { id: me.id, name: me.name, role: "member" }] };
    });
    await updateMe(me.id, (s) => ({ ...s, teams: [...s.teams.filter((t) => t !== team.id), team.id] }));
    res.json({ team });
  }));
  async function findPeople(list: unknown, me: Person): Promise<Person[]> {
    const asks = (Array.isArray(list) ? list : [list]).map((w) => String(w ?? "").trim()).filter(Boolean).slice(0, 20);
    const out: Person[] = [];
    for (const w of asks) {
      if (/^\d+$/.test(w)) { out.push({ id: Number(w), name: "" }); continue; }
      if (!allow(lookups, `find:${me.id}`)) throw oops(429, `Too many lookups. Try again in ${waitWords(lookups.retryAfter(`find:${me.id}`))}.`);
      const p = await deps.findUser(w);
      if (!p) throw oops(404, `No Arise account uses “${w.slice(0, 60)}”. Check the email or username.`);
      out.push(p);
    }
    return out;
  }
  /** Names for people picked from "people you chat with" (ids), from the teams and chats they share with me. */
  async function named(people: Person[], me: Person): Promise<Person[]> {
    if (people.every((p) => p.name)) return people;
    const st = await meOf(me.id);
    const rows = await getMany([...st.teams.map(K.team), ...st.chats.map(K.chat)]);
    const known = new Map<number, string>();
    for (const r of rows.values()) for (const m of (r.value?.members ?? []) as Member[]) known.set(m.id, m.name);
    const fam = await deps.familyOf(me.id).catch(() => null);
    for (const m of fam?.members ?? []) known.set(m.id, m.name);
    return people.map((p) => (p.name ? p : known.has(p.id) ? { id: p.id, name: known.get(p.id)! } : null)).filter((p): p is Person => !!p);
  }
  app.post("/api/team-chat/teams/:id/members", auth, route(async (req, res, me) => {
    const add = await named(await findPeople(req.body?.who, me), me);
    if (!add.length) return res.status(400).json({ message: "Who should be added?" });
    const team = await editTeam(req.params.id, me, (t) => {
      if (t.family) throw oops(400, "Everyone in the family is in this team. Invite people to FamilyHub to add them.");
      if (t.business) throw oops(400, "Everyone at the company is in this team. Invite people in the Business Hub (People) to add them.");
      const fresh = add.filter((p) => !t.members.some((m) => m.id === p.id));
      if (t.members.length + fresh.length > CHAT_LIMITS.teamMembers) throw oops(400, "That's more than a team can hold.");
      return { ...t, members: [...t.members, ...fresh.map((p) => ({ id: p.id, name: p.name, role: "member" as const }))] };
    });
    for (const p of add) {
      await updateMe(p.id, (s) => ({ ...s, teams: [...s.teams.filter((x) => x !== team.id), team.id] }));
      if (p.id !== me.id) {
        await addActivity(p.id, { kind: "added", conv: channelConv(team.id, "general"), by: me.name, text: `added you to ${team.name}` });
        await deps.notify(p.id, { title: `${me.name} added you to ${team.name}`, body: "Open Chat to say hi.", url: hubUrl(team.hub, channelConv(team.id, "general")), tag: `tc-added-${team.id}` }).catch(() => {});
      }
    }
    res.json({ team });
  }));
  app.patch("/api/team-chat/teams/:id/members/:uid", auth, route(async (req, res, me) => {
    const uid = Number(req.params.uid), role = req.body?.role === "owner" ? "owner" : "member";
    const team = await editTeam(req.params.id, me, (t) => {
      if (!isOwner(t, me.id) || t.family || t.business) throw oops(403, "Only the team's owners can do that.");
      const members = t.members.map((m) => (m.id === uid ? { ...m, role } as Member : m));
      if (!members.some((m) => m.role === "owner")) throw oops(400, "A team needs at least one owner.");
      return { ...t, members };
    });
    res.json({ team });
  }));
  app.delete("/api/team-chat/teams/:id/members/:uid", auth, route(async (req, res, me) => {
    const uid = req.params.uid === "me" ? me.id : Number(req.params.uid);
    const team = await editTeam(req.params.id, me, (t) => {
      if (t.family) throw oops(400, "This is your family's team. Leave FamilyHub to leave it.");
      if (t.business) throw oops(400, "This is your company's team. Leave the workspace in the Business Hub to leave it.");
      if (uid !== me.id && !isOwner(t, me.id)) throw oops(403, "Only the team's owners can remove people.");
      let members = t.members.filter((m) => m.id !== uid);
      if (members.length && !members.some((m) => m.role === "owner")) members = [{ ...members[0], role: "owner" }, ...members.slice(1)];
      return { ...t, members, ownerId: members.find((m) => m.role === "owner")?.id ?? t.ownerId };
    });
    await updateMe(uid, (s) => ({ ...s, teams: s.teams.filter((x) => x !== team.id) }));
    res.json({ team });
  }));
  // ── Business Hub: a channel shared between two companies. An owner or admin makes a code for one of their company's
  // channels; an owner or admin at the other company enters it; both companies are then in that channel. ──
  app.post("/api/team-chat/teams/:id/channels/:cid/connect", auth, route(async (req, res, me) => {
    const team = (await businessTeams(me)).find((t) => t.id === req.params.id);
    const ch = team?.channels.find((c) => c.id === req.params.cid);
    if (!team || !ch) return res.status(404).json({ message: "That channel isn't there." });
    if (!isOwner(team, me.id)) return res.status(403).json({ message: "Only the company's owners and admins can share a channel with another company." });
    if ((ch.partners ?? []).length >= 5) return res.status(400).json({ message: "A channel can be shared with up to 5 companies." });
    const code = Array.from(random(8), (b) => "ABCDEFGHJKMNPQRSTUVWXYZ23456789"[b % 31]).join("");
    await kv.set(K.connect(code), { teamId: team.id, channelId: ch.id, by: me.id, until: nowMs() + 7 * 86_400_000 });
    res.json({ code });
  }));
  app.post("/api/team-chat/connect", auth, route(async (req, res, me) => {
    if (!allow(lookups, String(me.id))) return res.status(429).json({ message: "Too many tries. Wait a few minutes." });
    const code = String(req.body?.code ?? "").trim().toUpperCase().replace(/[\s-]/g, "");
    const mine = (await businessTeams(me)).find((t) => t.id === req.body?.teamId);
    if (!mine || !isOwner(mine, me.id)) return res.status(403).json({ message: "Only your company's owners and admins can join a shared channel." });
    const ask = /^[A-HJ-NP-Z2-9]{8}$/.test(code) ? await get<{ teamId: string; channelId: string; until: number }>(K.connect(code)) : null;
    if (!ask || ask.until < nowMs()) return res.status(404).json({ message: "That code isn't right, or it has run out. Ask for a new one." });
    if (ask.teamId === mine.id) return res.status(400).json({ message: "That's your own company's channel." });
    let channelName = "";
    await update<Team>(K.team(ask.teamId), (t) => {
      const ch = t?.channels.find((c) => c.id === ask.channelId);
      if (!t || !ch) throw oops(404, "That channel isn't there any more.");
      channelName = ch.name;
      return { ...t, channels: t.channels.map((c) => (c.id === ch.id ? { ...c, partners: [...new Set([...(c.partners ?? []), mine.id])].slice(0, 5) } : c)) };
    });
    await update<Team>(K.team(mine.id), (t) => (t ? { ...t, linked: [...(t.linked ?? []).filter((l) => !(l.teamId === ask.teamId && l.channelId === ask.channelId)), { teamId: ask.teamId, channelId: ask.channelId }] } : t!));
    await kv.set(K.connect(code), null);
    res.json({ ok: true, conv: channelConv(ask.teamId, ask.channelId), channel: channelName });
  }));
  app.delete("/api/team-chat/teams/:id/channels/:cid/partners/:pid", auth, route(async (req, res, me) => {
    const mine = await businessTeams(me);
    const owner = mine.find((t) => (t.id === req.params.id || t.id === req.params.pid) && isOwner(t, me.id));
    if (!owner) return res.status(403).json({ message: "Only an owner or admin at either company can stop sharing it." });
    await update<Team>(K.team(req.params.id), (t) => (t ? { ...t, channels: t.channels.map((c) => (c.id === req.params.cid ? { ...c, partners: (c.partners ?? []).filter((p) => p !== req.params.pid) } : c)) } : t!));
    await update<Team>(K.team(req.params.pid), (t) => (t ? { ...t, linked: (t.linked ?? []).filter((l) => !(l.teamId === req.params.id && l.channelId === req.params.cid)) } : t!));
    res.json({ ok: true });
  }));

  app.post("/api/team-chat/teams/:id/channels", auth, route(async (req, res, me) => {
    const name = cleanName(req.body?.name, 40);
    if (!name) return res.status(400).json({ message: "Give the channel a name." });
    const team = await editTeam(req.params.id, me, (t) => {
      if (t.channels.length >= CHAT_LIMITS.channels) throw oops(400, "A team can have 30 channels.");
      if (t.channels.some((c) => c.name.toLowerCase() === name.toLowerCase())) throw oops(400, "There's already a channel with that name.");
      return { ...t, channels: [...t.channels, { id: newId(), name, topic: cleanName(req.body?.topic, CHAT_LIMITS.topic), createdAt: now() }] };
    });
    res.json({ team });
  }));
  app.patch("/api/team-chat/teams/:id/channels/:cid", auth, route(async (req, res, me) => {
    const team = await editTeam(req.params.id, me, (t) => ({ ...t, channels: t.channels.map((c) => c.id !== req.params.cid ? c : {
      ...c, name: c.id === "general" ? c.name : cleanName(req.body?.name, 40) || c.name, topic: req.body?.topic !== undefined ? cleanName(req.body.topic, CHAT_LIMITS.topic) : c.topic }) }));
    res.json({ team });
  }));
  app.delete("/api/team-chat/teams/:id/channels/:cid", auth, route(async (req, res, me) => {
    const team = await editTeam(req.params.id, me, (t) => {
      if (req.params.cid === "general") throw oops(400, "General can't be deleted.");
      if (!isOwner(t, me.id)) throw oops(403, "Only the team's owners can delete a channel.");
      return { ...t, channels: t.channels.filter((c) => c.id !== req.params.cid) };
    });
    res.json({ team });
  }));

  // ── Chats (1:1 and group) ──
  app.post("/api/team-chat/chats", auth, route(async (req, res, me) => {
    const hub: ChatHub = isHub(req.body?.hub) ? req.body.hub : "life";
    const people = (await named(await findPeople(req.body?.who, me), me)).filter((p) => p.id !== me.id);
    if (!people.length) return res.status(400).json({ message: "Who do you want to chat with?" });
    if (people.length + 1 > CHAT_LIMITS.chatMembers) return res.status(400).json({ message: "A group chat can have 50 people." });
    const name = cleanName(req.body?.name);
    const id = people.length === 1 && !name ? directChatId(hub, me.id, people[0].id) : newId();
    const members: Member[] = [{ id: me.id, name: me.name, role: "owner" }, ...people.map((p) => ({ id: p.id, name: p.name, role: "member" as const }))];
    const chat = await update<Chat>(K.chat(id), (c) => c ?? { id, kind: "chat", hub, name, members, ownerId: me.id, createdAt: now() });
    for (const m of chat.members) await updateMe(m.id, (s) => (s.chats.includes(chat.id) ? s : { ...s, chats: [...s.chats, chat.id] }));
    res.json({ chat: { ...chat, title: chatTitle(chat, me.id) } });
  }));
  const editChat = (id: string, me: Person, fn: (c: Chat) => Chat) => update<Chat>(K.chat(id), (c) => {
    if (!c || !c.members.some((m) => m.id === me.id)) throw oops(404, "That chat isn't there.");
    return fn(c);
  });
  app.patch("/api/team-chat/chats/:id", auth, route(async (req, res, me) => {
    const chat = await editChat(req.params.id, me, (c) => (c.id.startsWith("dm-") ? c : { ...c, name: cleanName(req.body?.name) }));
    res.json({ chat: { ...chat, title: chatTitle(chat, me.id) } });
  }));
  app.post("/api/team-chat/chats/:id/members", auth, route(async (req, res, me) => {
    if (req.params.id.startsWith("dm-")) return res.status(400).json({ message: "Start a group chat to add more people." });
    const add = await named(await findPeople(req.body?.who, me), me);
    const chat = await editChat(req.params.id, me, (c) => {
      const fresh = add.filter((p) => !c.members.some((m) => m.id === p.id));
      if (c.members.length + fresh.length > CHAT_LIMITS.chatMembers) throw oops(400, "A group chat can have 50 people.");
      return { ...c, members: [...c.members, ...fresh.map((p) => ({ id: p.id, name: p.name, role: "member" as const }))] };
    });
    for (const p of add) await updateMe(p.id, (s) => (s.chats.includes(chat.id) ? s : { ...s, chats: [...s.chats, chat.id] }));
    res.json({ chat: { ...chat, title: chatTitle(chat, me.id) } });
  }));
  app.delete("/api/team-chat/chats/:id/members/me", auth, route(async (req, res, me) => {
    if (!req.params.id.startsWith("dm-")) await editChat(req.params.id, me, (c) => ({ ...c, members: c.members.filter((m) => m.id !== me.id) }));
    await updateMe(me.id, (s) => ({ ...s, chats: s.chats.filter((x) => x !== req.params.id) }));
    res.json({ ok: true });
  }));

  // ── Messages ──
  app.get("/api/team-chat/c/:conv/messages", auth, route(async (req, res, me) => {
    res.set("Cache-Control", "no-store");
    const conv = req.params.conv;
    const where = await place(conv, me);
    const doc = (await get<MsgDoc>(K.msgs(conv))) ?? { seq: 0, msgs: [] };
    const since = typeof req.query.since === "string" ? req.query.since : "";
    const before = Number(req.query.before) || 0;
    let msgs: Msg[];
    if (since) msgs = doc.msgs.filter((m) => m.up > since);
    else if (before) msgs = doc.msgs.filter((m) => m.n < before).slice(-200);
    else msgs = doc.msgs.slice(-200);
    const t = typing.get(conv);
    const typingNow = t ? [...t].filter(([id, x]) => id !== me.id && x.until > nowMs()).map(([, x]) => x.name) : [];
    // Who has seen what (chats: "Seen by"), who's here and their status (for up to 60 people; bigger teams show who's here).
    let seenBy: Record<string, number> = {};
    const states = where.members.length <= 60 ? await getMany(where.members.map((m) => K.me(m.id))) : new Map();
    const stOf = (id: number) => cleanMe(states.get(K.me(id))?.value);
    if (where.chat) seenBy = Object.fromEntries(where.members.filter((m) => m.id !== me.id).map((m) => [m.id, stOf(m.id).read[conv] ?? 0]));
    const presence = Object.fromEntries(where.members.map((m) => [m.id, presenceOf(stOf(m.id).presence, seen.get(m.id), nowMs())]));
    const status = Object.fromEntries(where.members.map((m) => [m.id, stOf(m.id).status]).filter(([, v]) => v));
    const pinned = doc.msgs.filter((m) => m.pinned && !m.deleted).map((m) => ({ id: m.id, name: m.name, text: preview(m) }));
    res.json({ msgs: msgs.map(noOutsideLink), call: calls.view(calls.calls.get(conv)), seq: doc.seq, status, older: !since && (before ? doc.msgs.some((m) => m.n < (msgs[0]?.n ?? before)) : doc.msgs.length > msgs.length), typing: typingNow, seenBy, presence, pinned, at: now() });
  }));
  app.post("/api/team-chat/c/:conv/messages", auth, route(async (req, res, me) => {
    if (!allow(sends, `send:${me.id}`)) return res.status(429).json({ message: `You're sending very fast. Try again in ${waitWords(sends.retryAfter(`send:${me.id}`))}.` });
    const conv = req.params.conv;
    const sendAt = typeof req.body?.sendAt === "string" ? Date.parse(req.body.sendAt) : NaN;
    if (Number.isFinite(sendAt) && sendAt > nowMs() + 30_000) {
      await place(conv, me);
      if (sendAt > nowMs() + 60 * 86_400_000) return res.status(400).json({ message: "Pick a time in the next 60 days." });
      const item: Scheduled = { id: newId(), conv, by: me.id, name: me.name, sendAt: new Date(sendAt).toISOString(), body: { ...req.body, sendAt: undefined } };
      await update<Scheduled[]>(K.sched, (l) => [...(l ?? []), item].slice(-5000));
      return res.json({ scheduled: { id: item.id, sendAt: item.sendAt, text: cleanText(req.body?.text).slice(0, 140) } });
    }
    const msg = await send(conv, me, req.body);
    res.json({ msg });
  }));
  app.get("/api/team-chat/c/:conv/scheduled", auth, route(async (req, res, me) => {
    await place(req.params.conv, me);
    const list = ((await get<Scheduled[]>(K.sched)) ?? []).filter((s) => s.conv === req.params.conv && s.by === me.id);
    res.json({ scheduled: list.map((s) => ({ id: s.id, sendAt: s.sendAt, text: cleanText(s.body?.text).slice(0, 140) })) });
  }));
  app.delete("/api/team-chat/scheduled/:id", auth, route(async (req, res, me) => {
    await update<Scheduled[]>(K.sched, (l) => (l ?? []).filter((s) => !(s.id === req.params.id && s.by === me.id)));
    res.json({ ok: true });
  }));
  /** Changes one message (in order with everything else in that chat). */
  const editMsg = async (conv: string, id: string, me: Person, fn: (m: Msg, where: Awaited<ReturnType<typeof place>>) => Msg) => {
    const where = await place(conv, me);
    let out: Msg | undefined;
    await update<MsgDoc>(K.msgs(conv), (d) => {
      const cur = d ?? { seq: 0, msgs: [] };
      const i = cur.msgs.findIndex((m) => m.id === id);
      if (i < 0) throw oops(404, "That message isn't there any more.");
      out = { ...fn(cur.msgs[i], where), up: now() };
      const msgs = cur.msgs.slice(); msgs[i] = out;
      return { ...cur, msgs };
    });
    return out!;
  };
  app.patch("/api/team-chat/c/:conv/messages/:id", auth, route(async (req, res, me) => {
    const text = cleanText(req.body?.text);
    const msg = await editMsg(req.params.conv, req.params.id, me, (m, where) => {
      if (m.by !== me.id || m.deleted) throw oops(403, "You can only edit your own messages.");
      if (!text && !m.files.length && !m.poll) throw oops(400, "A message can't be empty. Delete it instead.");
      return { ...m, text, mentions: findMentions(text, where.members), editedAt: now(), ...(req.body?.subject !== undefined && where.team && !m.replyTo ? { subject: cleanName(req.body.subject, CHAT_LIMITS.subject) || undefined } : {}) };
    });
    res.json({ msg });
  }));
  app.delete("/api/team-chat/c/:conv/messages/:id", auth, route(async (req, res, me) => {
    const msg = await editMsg(req.params.conv, req.params.id, me, (m, where) => {
      const owner = where.team ? isOwner(where.team, me.id) : false;
      if (m.by !== me.id && !owner) throw oops(403, "You can only delete your own messages.");
      return { ...m, text: "", subject: undefined, files: [], poll: undefined, meeting: undefined, quote: undefined, reactions: {}, deleted: true, pinned: false };
    });
    res.json({ msg });
  }));
  app.post("/api/team-chat/c/:conv/messages/:id/react", auth, route(async (req, res, me) => {
    const r = req.body?.reaction as Reaction;
    if (!(REACTIONS as readonly string[]).includes(r)) return res.status(400).json({ message: "Pick a reaction." });
    let added = false;
    const msg = await editMsg(req.params.conv, req.params.id, me, (m) => { if (m.deleted) return m; const next = toggleReaction(m, me.id, r); added = !!next.reactions[r]?.includes(me.id); return next; });
    if (added && msg.by !== me.id) await addActivity(msg.by, { kind: "reaction", conv: req.params.conv, msg: msg.id, by: me.name, text: `reacted to “${preview(msg).slice(0, 80)}”` }).catch(() => {});
    res.json({ msg });
  }));
  app.post("/api/team-chat/c/:conv/messages/:id/pin", auth, route(async (req, res, me) => {
    const msg = await editMsg(req.params.conv, req.params.id, me, (m) => (m.deleted ? m : { ...m, pinned: !m.pinned }));
    res.json({ msg });
  }));
  app.post("/api/team-chat/c/:conv/messages/:id/vote", auth, route(async (req, res, me) => {
    const option = Number(req.body?.option);
    const msg = await editMsg(req.params.conv, req.params.id, me, (m) => {
      if (!m.poll) throw oops(400, "That isn't a poll.");
      if (req.body?.close === true) { if (m.by !== me.id) throw oops(403, "Only who asked can close the poll."); return { ...m, poll: { ...m.poll, closed: !m.poll.closed } }; }
      return { ...m, poll: vote(m.poll, me.id, option) };
    });
    res.json({ msg });
  }));
  app.post("/api/team-chat/c/:conv/read", auth, route(async (req, res, me) => {
    const conv = req.params.conv;
    await place(conv, me);
    const n = Math.max(0, Number(req.body?.n) || 0);
    await updateMe(me.id, (s) => ({ ...s, read: { ...s.read, [conv]: Math.max(s.read[conv] ?? 0, n) } }));
    res.json({ ok: true });
  }));
  app.post("/api/team-chat/c/:conv/typing", auth, (req: any, res: any) => {
    const me = userOf(req, res); if (!me) return;
    const conv = String(req.params.conv);
    if (!isConvId(conv)) return res.status(400).json({ ok: false });
    const t = typing.get(conv) ?? new Map();
    t.set(me.id, { name: me.name.split(" ")[0], until: nowMs() + 6000 });
    typing.set(conv, t);
    res.json({ ok: true });
  });

  // ── Files, Notes and To-dos tabs ──
  app.post("/api/team-chat/c/:conv/files", auth, route(async (req, res, me) => {
    const conv = req.params.conv;
    await place(conv, me);
    const name = cleanName(req.body?.name, 120) || "file";
    const type = String(req.body?.type || "application/octet-stream").slice(0, 80);
    const data = typeof req.body?.data === "string" ? Buffer.from(req.body.data, "base64") : null;
    if (!data?.length) return res.status(400).json({ message: "That file is empty." });
    if (data.length > CHAT_LIMITS.fileBytes) return res.status(400).json({ message: "Files can be up to 25 MB." });
    const file: StoredFile = { id: newId(), name, size: data.length, type, by: me.name, at: now() };
    await deps.files.put(`tc/${conv}/${file.id}`, data, type);
    await update<StoredFile[]>(K.files(conv), (l) => [file, ...(l ?? [])].slice(0, 2000));
    res.json({ file: { id: file.id, name, size: file.size, type } });
  }));
  app.get("/api/team-chat/c/:conv/files", auth, route(async (req, res, me) => {
    await place(req.params.conv, me);
    res.json({ files: (await get<StoredFile[]>(K.files(req.params.conv))) ?? [] });
  }));
  app.get("/api/team-chat/c/:conv/files/:id", auth, route(async (req, res, me) => {
    await place(req.params.conv, me);
    const f = ((await get<StoredFile[]>(K.files(req.params.conv))) ?? []).find((x) => x.id === req.params.id);
    if (!f) return res.status(404).json({ message: "That file isn't there any more." });
    const url = await deps.files.url(`tc/${req.params.conv}/${f.id}`, f.name);
    if (!url) return res.status(503).json({ message: "That file can't be opened right now. Try again in a moment." });
    res.json({ url, name: f.name, type: f.type });
  }));
  app.get("/api/team-chat/c/:conv/notes", auth, route(async (req, res, me) => {
    await place(req.params.conv, me);
    res.json({ notes: (await get<ChatNotes>(K.notes(req.params.conv))) ?? { text: "" } });
  }));
  app.put("/api/team-chat/c/:conv/notes", auth, route(async (req, res, me) => {
    await place(req.params.conv, me);
    const text = String(req.body?.text ?? "").slice(0, CHAT_LIMITS.notes);
    const notes = await update<ChatNotes>(K.notes(req.params.conv), () => ({ text, by: me.name, at: now() }));
    res.json({ notes });
  }));
  app.get("/api/team-chat/c/:conv/tasks", auth, route(async (req, res, me) => {
    await place(req.params.conv, me);
    res.json({ tasks: (await get<ChatTask[]>(K.tasks(req.params.conv))) ?? [] });
  }));
  const cleanDue = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined);
  app.post("/api/team-chat/c/:conv/tasks", auth, route(async (req, res, me) => {
    const conv = req.params.conv;
    const where = await place(conv, me);
    const title = cleanName(req.body?.title, CHAT_LIMITS.taskTitle);
    if (!title) return res.status(400).json({ message: "What's the to-do?" });
    const assignee = where.members.some((m) => m.id === Number(req.body?.assignee)) ? Number(req.body.assignee) : undefined;
    const task: ChatTask = { id: newId(), title, done: false, by: me.id, at: now(), ...(assignee ? { assignee } : {}), ...(cleanDue(req.body?.due) ? { due: cleanDue(req.body.due) } : {}), ...(isItemId(req.body?.fromMsg) ? { fromMsg: req.body.fromMsg } : {}) };
    const tasks = await update<ChatTask[]>(K.tasks(conv), (l) => { if ((l ?? []).length >= CHAT_LIMITS.tasks) throw oops(400, "That's a lot of to-dos. Clear some done ones first."); return [...(l ?? []), task]; });
    if (assignee && assignee !== me.id) {
      await addActivity(assignee, { kind: "task", conv, by: me.name, text: `gave you a to-do: ${title}` });
      await deps.notify(assignee, { title: `${me.name} gave you a to-do`, body: title, url: hubUrl(where.hub, conv), tag: `tc-task-${task.id}` }).catch(() => {});
    }
    res.json({ tasks });
  }));
  app.patch("/api/team-chat/c/:conv/tasks/:id", auth, route(async (req, res, me) => {
    const where = await place(req.params.conv, me);
    const tasks = await update<ChatTask[]>(K.tasks(req.params.conv), (l) => (l ?? []).map((t) => t.id !== req.params.id ? t : {
      ...t, ...(typeof req.body?.done === "boolean" ? { done: req.body.done } : {}), ...(req.body?.title ? { title: cleanName(req.body.title, CHAT_LIMITS.taskTitle) || t.title } : {}),
      ...(req.body?.assignee !== undefined ? { assignee: where.members.some((m) => m.id === Number(req.body.assignee)) ? Number(req.body.assignee) : undefined } : {}),
      ...(req.body?.due !== undefined ? { due: cleanDue(req.body.due) } : {}),
    }));
    res.json({ tasks });
  }));
  app.delete("/api/team-chat/c/:conv/tasks/:id", auth, route(async (req, res, me) => {
    await place(req.params.conv, me);
    const tasks = await update<ChatTask[]>(K.tasks(req.params.conv), (l) => (l ?? []).filter((t) => t.id !== req.params.id));
    res.json({ tasks });
  }));

  // ── Me: status, presence, mute, save; Activity; Saved; Search ──
  app.post("/api/team-chat/me", auth, route(async (req, res, me) => {
    const b = req.body ?? {};
    const st = await updateMe(me.id, (s) => {
      let n = { ...s };
      if (typeof b.status === "string") n.status = b.status.replace(/\s+/g, " ").trim().slice(0, 100);
      if (["auto", "busy", "dnd", "away", "offline"].includes(b.presence)) n.presence = b.presence as Presence;
      if (isConvId(b.mute)) n.muted = n.muted.includes(b.mute) ? n.muted.filter((x) => x !== b.mute) : [...n.muted, b.mute];
      if (typeof b.save === "string" && /^[a-z0-9.-]+\/[a-z0-9-]+$/.test(b.save)) n.saved = n.saved.includes(b.save) ? n.saved.filter((x) => x !== b.save) : [...n.saved, b.save].slice(-CHAT_LIMITS.saved);
      return n;
    });
    res.json({ status: st.status, presence: st.presence, muted: st.muted, saved: st.saved });
  }));
  app.get("/api/team-chat/activity", auth, route(async (_req, res, me) => {
    res.set("Cache-Control", "no-store");
    res.json({ activity: (await get<Activity[]>(K.act(me.id))) ?? [] });
  }));
  app.post("/api/team-chat/activity/read", auth, route(async (_req, res, me) => {
    await update<Activity[]>(K.act(me.id), (l) => (l ?? []).map((a) => ({ ...a, read: true })));
    res.json({ ok: true });
  }));
  /** Every chat and channel this person is in (for search and Saved). */
  async function myConvs(me: Person) {
    const st = await meOf(me.id);
    const rows = await getMany([...st.teams.map(K.team), ...st.chats.map(K.chat)]);
    const out: { conv: string; title: string; hub: ChatHub }[] = [];
    const fam = await familyTeam(me).catch(() => null);
    const teams = [...st.teams.map((id) => rows.get(K.team(id))?.value as Team | undefined), fam ?? undefined];
    for (const t of teams) if (t?.members.some((m) => m.id === me.id)) for (const c of t.channels) out.push({ conv: channelConv(t.id, c.id), title: `${t.name} › ${c.name}`, hub: t.hub });
    for (const id of st.chats) { const c = rows.get(K.chat(id))?.value as Chat | undefined; if (c?.members.some((m) => m.id === me.id)) out.push({ conv: c.id, title: chatTitle(c, me.id), hub: c.hub ?? "life" }); }
    return { st, convs: out.filter((c, i, a) => a.findIndex((x) => x.conv === c.conv) === i) };
  }
  app.get("/api/team-chat/saved", auth, route(async (_req, res, me) => {
    const { st, convs } = await myConvs(me);
    const want = st.saved.map((s) => { const [conv, id] = s.split("/"); return { conv, id }; });
    const docs = await getMany([...new Set(want.map((w) => w.conv))].map(K.msgs));
    const out = want.map((w) => {
      const m = (docs.get(K.msgs(w.conv))?.value as MsgDoc | undefined)?.msgs.find((x) => x.id === w.id);
      const c = convs.find((x) => x.conv === w.conv);
      return m && c && !m.deleted ? { conv: w.conv, where: c.title, hub: c.hub, msg: m } : null;
    }).filter(Boolean).reverse();
    res.json({ saved: out });
  }));
  app.get("/api/team-chat/search", auth, route(async (req, res, me) => {
    const q = String(req.query.q || "").trim().slice(0, 100);
    if (q.length < 2) return res.json({ results: [] });
    const { convs } = await myConvs(me);
    const docs = await getMany(convs.map((c) => K.msgs(c.conv)));
    const results: { conv: string; where: string; hub: ChatHub; msg: Msg }[] = [];
    for (const c of convs) for (const m of ((docs.get(K.msgs(c.conv))?.value as MsgDoc | undefined)?.msgs ?? [])) if (matches(m, q)) results.push({ conv: c.conv, where: c.title, hub: c.hub, msg: m });
    results.sort((a, b) => b.msg.at.localeCompare(a.msg.at));
    res.json({ results: results.slice(0, 60) });
  }));

  // ── Arise's AI: catch me up on a chat, or help write a message ──
  app.post("/api/team-chat/ai", auth, (req: any, res: any, next: any) => (userOf(req, res) ? next() : undefined), deps.aiMeter, route(async (req, res, me) => {
    const mode = req.body?.mode === "rewrite" ? "rewrite" : "catchup";
    if (mode === "rewrite") {
      const text = cleanText(req.body?.text);
      const tone = ["clearer", "friendlier", "shorter", "professional", "fix"].includes(req.body?.tone) ? req.body.tone : "clearer";
      if (!text) return res.status(400).json({ message: "Type a message first." });
      const out = await deps.ai(`You help someone write a chat message to colleagues or family. Rewrite it ${tone === "fix" ? "with spelling and grammar fixed and nothing else changed" : `to be ${tone}`}, in the same language and voice, keeping every fact, name, date and @name exactly. Plain text, no greeting or sign-off added. Answer as JSON: {"text": "..."}.`, text);
      const j = JSON.parse(out || "{}");
      return res.json({ text: cleanText(j.text) || text });
    }
    const conv = String(req.body?.conv || "");
    const where = await place(conv, me);
    const doc = (await get<MsgDoc>(K.msgs(conv))) ?? { seq: 0, msgs: [] };
    const st = await meOf(me.id);
    const read = st.read[conv] ?? 0;
    const unread = doc.msgs.filter((m) => m.n > read && !m.deleted);
    const pick = (unread.length >= 3 ? unread : doc.msgs.filter((m) => !m.deleted)).slice(-80);
    if (!pick.length) return res.json({ summary: ["Nothing has been said here yet."], actions: [] });
    const lines = pick.map((m) => `${m.name} (${m.at.slice(0, 16).replace("T", " ")}): ${preview(m)}`).join("\n");
    const out = await deps.ai(`You catch someone up on a group chat called "${where.title}". Their name is ${me.name}. In plain, short words: what was decided, what's coming up (with days and times), and anything they were asked to do. 3 to 6 short bullet points, most important first. Then the to-dos for ${me.name} only, if any. Answer as JSON: {"summary": ["..."], "actions": ["..."]}. Never invent anything not in the messages.`, lines);
    const j = JSON.parse(out || "{}");
    const list = (v: unknown) => (Array.isArray(v) ? v : []).map((x) => String(x).slice(0, 300)).filter(Boolean).slice(0, 8);
    res.json({ summary: list(j.summary), actions: list(j.actions), count: pick.length, unread: unread.length });
  }));

  // ── Calls: video and voice, in 1:1 chats, group chats and channels (server/teamCall.ts) ──
  // The browsers connect to each other with WebRTC; these routes only pass along who's calling and how to connect.
  // Every route checks sign-in and that you're in this chat, like the rest of Chat.
  const calls = new CallHub(nowMs);
  const callRoutes = createAttemptLimiter({ max: 3000, windowMs: 10 * 60_000 });
  const newCallId = () => Array.from(random(12), (b) => "abcdefghijklmnopqrstuvwxyz0123456789"[b % 36]).join("");
  /** A call line in the chat ("Call started", "Call ended · 12 min", "Missed call"), from whoever started the call. */
  const callNote = (c: Call, note: CallNote, quiet: boolean) =>
    send(c.conv, c.startedBy, {}, { call: note, quiet }).catch((e) => console.error("[team-chat] call line:", e?.message));
  /** Someone leaves (or stops answering); the last one out ends the call. */
  const leaveCall = async (c: Call, userId: number) => {
    if (!c.peers.delete(userId)) return;
    calls.tell(c, userId, { kind: "leave", from: userId });
    if (c.peers.size) return;
    calls.calls.delete(c.conv);
    for (const id of c.ringing.keys()) calls.push(id, { kind: "ring-stop", conv: c.conv, callId: c.id });
    c.ringing.clear();
    const missed = c.dm && c.everyone.size < 2;
    await callNote(c, { kind: "ended", callId: c.id, video: c.video, mins: (nowMs() - c.startedAt) / 60_000, ...(missed ? { missed: true } : {}) }, true);
  };
  // People who stop answering (closed the app, lost signal) leave; a ring nobody answers stops.
  const sweep = async () => {
    const t = nowMs();
    for (const c of [...calls.calls.values()]) {
      for (const [id, until] of [...c.ringing]) if (until <= t) { c.ringing.delete(id); calls.push(id, { kind: "ring-stop", conv: c.conv, callId: c.id }); calls.tell(c, 0, { kind: "declined", from: id }); }
      for (const p of [...c.peers.values()]) if (t - p.seen > CALL_LIMITS.staleMs) await leaveCall(c, p.id);
    }
  };
  if (!deps.now) setInterval(() => void sweep().catch(() => {}), 10_000).unref?.();
  const callRoute = (fn: (req: any, res: any, me: Person) => Promise<unknown>) => route(async (req, res, me) => {
    if (!allow(callRoutes, `call:${me.id}`)) return res.status(429).json({ message: "Too many call updates. Try again in a minute." });
    await fn(req, res, me);
  });
  const flag = (v: unknown, d: boolean) => (typeof v === "boolean" ? v : d);
  const inCall = (conv: string, me: Person, callId: unknown) => {
    const c = calls.calls.get(conv);
    if (!c || (callId !== undefined && c.id !== callId) || !c.peers.has(me.id)) throw oops(404, "That call has ended.");
    return c;
  };

  /** How a browser connects: our own STUN/TURN server, with a TURN login that expires (none set up yet: no servers). */
  app.get("/api/team-chat/rtc/config", auth, route(async (_req, res, me) => {
    res.set("Cache-Control", "no-store");
    res.json({ ...iceServersFor(me.id, nowMs()), max: CALL_LIMITS.people, heartbeatMs: CALL_LIMITS.heartbeatMs });
  }));
  /** News about calls for this person: a call ringing, people joining and leaving, and connection messages. Waits up
   *  to 25 seconds for something to happen (?wait= sets less). ?since=-1 starts from now. */
  app.get("/api/team-chat/rtc/poll", auth, route(async (req, res, me) => {
    res.set("Cache-Control", "no-store");
    const since = Number(req.query.since);
    if (!Number.isFinite(since) || since < 0) {
      // Starting to listen: anything ringing for this person right now comes first.
      const ringing = [...calls.calls.values()].filter((c) => (c.ringing.get(me.id) ?? 0) > nowMs());
      return res.json({ events: ringing.map((c) => ({ n: calls.latest, at: nowMs(), kind: "ring", conv: c.conv, callId: c.id, from: c.startedBy.id, name: c.startedBy.name, video: c.video, hub: c.hub, title: c.title })), n: calls.latest });
    }
    const wait = Math.max(0, Math.min(CALL_LIMITS.pollMs, req.query.wait !== undefined ? Number(req.query.wait) || 0 : CALL_LIMITS.pollMs));
    res.json(await calls.poll(me.id, since, wait));
  }));
  app.get("/api/team-chat/c/:conv/call", auth, callRoute(async (req, res, me) => {
    res.set("Cache-Control", "no-store");
    await place(req.params.conv, me);
    res.json({ call: calls.view(calls.calls.get(req.params.conv)), max: CALL_LIMITS.people });
  }));
  /** Join the call in this chat, or start one (a 1:1 chat rings the other person). */
  app.post("/api/team-chat/c/:conv/call/join", auth, callRoute(async (req, res, me) => {
    const conv = req.params.conv;
    const where = await place(conv, me);
    let c = calls.calls.get(conv);
    const startedNow = !c;
    if (c && !c.peers.has(me.id) && c.peers.size >= CALL_LIMITS.people) return res.status(409).json({ message: `This call is full: ${CALL_LIMITS.people} people can be in a call at once.` });
    if (!c) {
      c = { id: newCallId(), conv, startedAt: nowMs(), startedBy: { id: me.id, name: me.name }, video: req.body?.video === true, peers: new Map(), everyone: new Set(), ringing: new Map(),
        dm: !!where.chat && where.chat.id.startsWith("dm-") && where.members.length === 2, hub: where.hub, title: where.title };
      calls.calls.set(conv, c);
    }
    const already = c.peers.get(me.id);
    const peer = { id: me.id, name: me.name, joinedAt: already?.joinedAt ?? nowMs(), seen: nowMs(), mic: flag(req.body?.mic, true), cam: flag(req.body?.cam, c.video), screen: false, rec: false };
    c.peers.set(me.id, peer);
    c.everyone.add(me.id);
    // Answering stops the ring, here and on their other devices.
    if (c.ringing.delete(me.id)) calls.push(me.id, { kind: "ring-stop", conv, callId: c.id });
    if (!already) calls.tell(c, me.id, { kind: "join", from: me.id, name: me.name, data: { mic: peer.mic, cam: peer.cam } });
    if (startedNow) {
      await callNote(c, { kind: "started", callId: c.id, video: c.video }, c.dm);
      if (c.dm) {
        const other = where.members.find((m) => m.id !== me.id)!;
        const st = await meOf(other.id);
        c.ringing.set(other.id, nowMs() + CALL_LIMITS.ringMs);
        calls.push(other.id, { kind: "ring", conv, callId: c.id, from: me.id, name: me.name, video: c.video, hub: c.hub, title: me.name });
        // Do not disturb: it still rings in the app, without a notification.
        if (st.presence !== "dnd") await deps.notify(other.id, { title: `${me.name} is calling`.slice(0, 90), body: c.video ? "Video call in Arise Chat. Tap to answer." : "Call in Arise Chat. Tap to answer.", url: `${hubUrl(where.hub, conv)}&call=1`, tag: `tc-call-${conv}` }).catch(() => {});
      }
    }
    res.json({ call: calls.view(c), you: me.id, peers: [...c.peers.values()].filter((p) => p.id !== me.id).map((p) => ({ id: p.id, name: p.name, mic: p.mic, cam: p.cam, screen: p.screen, rec: !!p.rec })), ...iceServersFor(me.id, nowMs()) });
  }));
  /** Passes a connection message (offer, answer, network route) to one other person in the same call. */
  app.post("/api/team-chat/c/:conv/call/signal", auth, callRoute(async (req, res, me) => {
    const conv = req.params.conv;
    await place(conv, me);
    const c = inCall(conv, me, req.body?.callId);
    const to = Number(req.body?.to), kind = req.body?.kind, data = req.body?.data;
    if (!c.peers.has(to) || to === me.id) return res.status(404).json({ message: "They've left the call." });
    if (!isSignalKind(kind)) return res.status(400).json({ message: "That isn't a call message." });
    const size = JSON.stringify(data ?? null).length;
    if (size > (kind === "ice" ? CALL_LIMITS.candidate : CALL_LIMITS.sdp)) return res.status(413).json({ message: "That call message is too big." });
    if (kind !== "ice" && !(data && typeof data.sdp === "string" && (data.type === "offer" || data.type === "answer"))) return res.status(400).json({ message: "That isn't a call message." });
    c.peers.get(me.id)!.seen = nowMs();
    calls.push(to, { kind, conv, callId: c.id, from: me.id, name: me.name, data });
    res.json({ ok: true });
  }));
  /** Mic, camera, screen sharing and Notetaker recording on or off; also says "still here". */
  app.post("/api/team-chat/c/:conv/call/state", auth, callRoute(async (req, res, me) => {
    const conv = req.params.conv;
    await place(conv, me);
    const c = inCall(conv, me, req.body?.callId);
    const p = c.peers.get(me.id)!;
    const next = { mic: flag(req.body?.mic, p.mic), cam: flag(req.body?.cam, p.cam), screen: flag(req.body?.screen, p.screen), rec: flag(req.body?.rec, !!p.rec) };
    const changed = next.mic !== p.mic || next.cam !== p.cam || next.screen !== p.screen || next.rec !== !!p.rec;
    Object.assign(p, next, { seen: nowMs() });
    if (changed) calls.tell(c, me.id, { kind: "state", from: me.id, data: next });
    res.json({ call: calls.view(c) });
  }));
  app.post("/api/team-chat/c/:conv/call/leave", auth, callRoute(async (req, res, me) => {
    const conv = req.params.conv;
    await place(conv, me);
    const c = calls.calls.get(conv);
    if (c && (req.body?.callId === undefined || c.id === req.body.callId)) await leaveCall(c, me.id);
    res.json({ ok: true });
  }));
  /** Not answering a 1:1 call: the ring stops and the caller hears they declined. */
  app.post("/api/team-chat/c/:conv/call/decline", auth, callRoute(async (req, res, me) => {
    const conv = req.params.conv;
    await place(conv, me);
    const c = calls.calls.get(conv);
    if (c && isCallId(req.body?.callId) && c.id === req.body.callId && c.ringing.delete(me.id)) {
      calls.push(me.id, { kind: "ring-stop", conv, callId: c.id });
      calls.tell(c, me.id, { kind: "declined", from: me.id, name: me.name });
    }
    res.json({ ok: true });
  }));
  // For tests: run the sweep now.
  (app as any).__teamCallSweep = sweep;
}

/** Messages leave the server without any outside meeting link (an old one from before Dec 1, 2026 is dropped). */
function noOutsideLink(m: Msg): Msg {
  if (!m.meeting?.url) return m;
  const { url: _old, ...meeting } = m.meeting;
  return { ...m, meeting };
}

