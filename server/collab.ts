// Shared lists, notes, calendars and boards (shared/collab.ts): kept in the site's key-value store, one record per
// shared thing, so everyone on it reads and writes the same copy. Changes carry the version they were made on; a
// change made on an older version is refused with the newest copy, and the app makes it again on top (lib/collab.ts).
import type { Express, RequestHandler } from "express";
import { randomBytes } from "node:crypto";
import type { KV } from "./podcastDirectory";
import {
  COLLAB_LIMITS, KIND_NAME, accessOf, canEdit, canShare, cleanColor, cleanComment, cleanData, cleanTitle, collabUrl, describeChange, emptyData,
  findMentions, isCollabHub, isCollabId, isKind, isLevel,
  type Access, type CollabComment, type CollabEvent, type CollabHub, type CollabItem, type CollabKind, type CollabView, type Level,
} from "../shared/collab";

export type CollabPerson = { id: number; name: string };
export type CollabTeamInfo = { id: string; name: string; color: string; members: CollabPerson[] };
export type CollabDeps = {
  kv: KV;
  /** Someone by their exact email or username (grown-ups' accounts only). */
  findUser(who: string): Promise<CollabPerson | null>;
  /** The teams this person is in (Team Chat's teams, every hub). */
  teamsOf(userId: number): Promise<CollabTeamInfo[]>;
  /** One team, with everyone in it. */
  team(teamId: string): Promise<CollabTeamInfo | null>;
  /** People this person already works with (Chat, teams, family), for quick picks. */
  peopleOf?(userId: number): Promise<CollabPerson[]>;
  notify(userId: number, message: { title: string; body: string; url: string; tag: string }): Promise<unknown>;
  now?: () => number;
};

const K = { item: (id: string) => `co:item:${id}`, me: (u: number) => `co:me:${u}`, team: (t: string) => `co:team:${t}` };
class Oops extends Error { constructor(public status: number, message: string, public body?: unknown) { super(message); } }

export function registerCollabRoutes(app: Express, auth: RequestHandler, deps: CollabDeps) {
  const kv = deps.kv;
  const now = () => new Date((deps.now ?? Date.now)()).toISOString();
  const newId = () => Array.from(randomBytes(14), (b) => "abcdefghijklmnopqrstuvwxyz0123456789"[b % 36]).join("");
  // One change at a time per record (this server), so two people saving at once never lose either change.
  const locks = new Map<string, Promise<unknown>>();
  const serial = <T>(key: string, fn: () => Promise<T>): Promise<T> => {
    const run = (locks.get(key) ?? Promise.resolve()).catch(() => undefined).then(fn);
    locks.set(key, run); void run.finally(() => { if (locks.get(key) === run) locks.delete(key); }).catch(() => undefined);
    return run;
  };
  const getItem = async (id: string) => (isCollabId(id) ? ((await kv.get(K.item(id)))?.value as CollabItem | null) ?? null : null);
  const ids = async (key: string): Promise<string[]> => { const v = (await kv.get(key))?.value; return Array.isArray(v) ? v.filter(isCollabId) : []; };
  const addId = (key: string, id: string) => serial(key, async () => { const l = await ids(key); if (!l.includes(id)) await kv.set(key, [id, ...l].slice(0, COLLAB_LIMITS.mine)); });
  const dropId = (key: string, id: string) => serial(key, async () => { const l = await ids(key); if (l.includes(id)) await kv.set(key, l.filter((x) => x !== id)); });

  type Me = { id: number; name: string };
  const meOf = (req: any): Me => {
    const u = req.user; const id = Number(u?.id);
    if (!u || !Number.isSafeInteger(id) || id <= 0 || req.adminPreview) throw new Oops(401, "Sign in first.");
    if (u.role === "student") throw new Oops(403, "Sharing is for grown-ups' accounts.");
    return { id, name: String(u.displayName || u.display_name || u.username || "Someone").slice(0, 60) };
  };
  const route = (fn: (req: any, res: any, me: Me) => Promise<unknown>) => async (req: any, res: any) => {
    res.set("Cache-Control", "no-store");
    try { await fn(req, res, meOf(req)); }
    catch (e: any) {
      if (e instanceof Oops) return res.status(e.status).json({ message: e.message, ...(e.body ? { item: e.body } : {}) });
      console.error("[collab]", e?.message || e);
      res.status(500).json({ message: "That didn't work. Try again." });
    }
  };

  /** Everyone on it: the owner, people shared directly and the people in its teams. */
  async function everyone(item: CollabItem): Promise<CollabPerson[]> {
    const m = new Map<number, string>([[item.ownerId, item.ownerName]]);
    for (const p of item.people) m.set(p.id, p.name);
    for (const t of item.teams) for (const p of (await deps.team(t.id).catch(() => null))?.members ?? []) if (!m.has(p.id)) m.set(p.id, p.name);
    return [...m].map(([id, name]) => ({ id, name }));
  }
  async function view(item: CollabItem, me: Me, teamIds?: string[]): Promise<CollabView> {
    const mine = teamIds ?? (await deps.teamsOf(me.id).catch(() => [])).map((t) => t.id);
    const access = accessOf(item, me.id, mine);
    if (!access) throw new Oops(404, "This isn't shared with you anymore.");
    return { ...item, access, everyone: await everyone(item) };
  }
  async function load(id: string, me: Me): Promise<{ item: CollabItem; access: Access }> {
    const item = await getItem(id);
    if (!item) throw new Oops(404, "This isn't shared with you anymore.");
    const access = accessOf(item, me.id, (await deps.teamsOf(me.id).catch(() => [])).map((t) => t.id));
    if (!access) throw new Oops(404, "This isn't shared with you anymore.");
    return { item, access };
  }
  const event = (me: Me, text: string): CollabEvent => ({ id: newId().slice(0, 10), by: me.id, name: me.name, at: now(), text });
  const logged = (item: CollabItem, events: CollabEvent[]) => [...events.reverse(), ...item.activity].slice(0, COLLAB_LIMITS.activity);
  /** Changes a record (one at a time), and saves it. */
  const edit = (id: string, fn: (item: CollabItem) => CollabItem | Promise<CollabItem>) => serial(K.item(id), async () => {
    const item = await getItem(id);
    if (!item) throw new Oops(404, "This isn't shared with you anymore.");
    const next = await fn(item);
    await kv.set(K.item(id), next);
    return next;
  });
  const tell = (userIds: number[], me: Me, item: CollabItem, title: string, body: string) => {
    for (const u of new Set(userIds)) if (u !== me.id) void deps.notify(u, { title, body: body.slice(0, 180), url: collabUrl(item), tag: `collab-${item.id}` }).catch(() => undefined);
  };

  // ── What I can see: mine, shared with me, and shared with my teams ──
  app.get("/api/collab", auth, route(async (req, res, me) => {
    const kind = isKind(req.query.kind) ? req.query.kind : null;
    const hub = isCollabHub(req.query.hub) ? req.query.hub : null;
    const teams = await deps.teamsOf(me.id).catch(() => [] as CollabTeamInfo[]);
    const all = new Set(await ids(K.me(me.id)));
    for (const t of teams) for (const id of await ids(K.team(t.id))) all.add(id);
    const keys = [...all].map(K.item);
    const got = kv.getMany ? await kv.getMany(keys) : new Map((await Promise.all(keys.map(async (k) => [k, await kv.get(k)] as const))).filter((r) => r[1]) as [string, { value: any; at: number }][]);
    const out: CollabView[] = [];
    for (const k of keys) {
      const item = got.get(k)?.value as CollabItem | undefined;
      if (!item || (kind && item.kind !== kind) || (hub && !sameHub(item.hub, hub))) continue;
      const access = accessOf(item, me.id, teams.map((t) => t.id));
      if (access) out.push({ ...item, access, everyone: await everyone(item) });
    }
    out.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    res.json({ items: out });
  }));

  // ── Share sheet: my teams and the people I already work with ──
  app.get("/api/collab/people", auth, route(async (_req, res, me) => {
    const teams = await deps.teamsOf(me.id).catch(() => [] as CollabTeamInfo[]);
    const people = deps.peopleOf ? await deps.peopleOf(me.id).catch(() => []) : [];
    res.json({ teams: teams.map((t) => ({ id: t.id, name: t.name, color: t.color, size: t.members.length })), people: people.slice(0, 200) });
  }));

  // ── Activity across everything shared with me ──
  app.get("/api/collab/activity", auth, route(async (req, res, me) => {
    const hub = isCollabHub(req.query.hub) ? req.query.hub : null;
    const teams = await deps.teamsOf(me.id).catch(() => [] as CollabTeamInfo[]);
    const all = new Set(await ids(K.me(me.id)));
    for (const t of teams) for (const id of await ids(K.team(t.id))) all.add(id);
    const feed: (CollabEvent & { itemId: string; title: string; kind: CollabKind; url: string })[] = [];
    for (const id of all) {
      const item = await getItem(id);
      if (!item || (hub && !sameHub(item.hub, hub)) || !accessOf(item, me.id, teams.map((t) => t.id))) continue;
      for (const e of item.activity.slice(0, 30)) feed.push({ ...e, itemId: item.id, title: item.title, kind: item.kind, url: collabUrl(item) });
    }
    feed.sort((a, b) => b.at.localeCompare(a.at));
    res.json({ activity: feed.slice(0, 100) });
  }));

  // ── Make one (sharing something of mine starts here: its contents come along) ──
  app.post("/api/collab", auth, route(async (req, res, me) => {
    const kind = req.body?.kind;
    if (!isKind(kind)) throw new Oops(400, "Pick a list, note, calendar or board.");
    const hub: CollabHub = isCollabHub(req.body?.hub) ? req.body.hub : "life";
    const title = cleanTitle(req.body?.title) || `Shared ${KIND_NAME[kind]}`;
    if ((await ids(K.me(me.id))).length >= COLLAB_LIMITS.mine) throw new Oops(400, "You have a lot shared already. Delete some first.");
    const at = now();
    const item: CollabItem = {
      id: newId(), kind, hub, title, color: cleanColor(req.body?.color), ownerId: me.id, ownerName: me.name, people: [], teams: [],
      data: req.body?.data ? cleanData(kind, req.body.data) : emptyData(kind), rev: 1, createdAt: at, updatedAt: at, comments: [],
      activity: [{ id: newId().slice(0, 10), by: me.id, name: me.name, at, text: `started sharing this ${KIND_NAME[kind]}` }],
    };
    await kv.set(K.item(item.id), item);
    await addId(K.me(me.id), item.id);
    res.json({ item: await view(item, me) });
  }));

  app.get("/api/collab/:id", auth, route(async (req, res, me) => {
    const { item } = await load(req.params.id, me);
    res.json({ item: await view(item, me) });
  }));

  // ── Change it: its contents, name or colour. Made on an older version → refused with the newest one. ──
  app.put("/api/collab/:id", auth, route(async (req, res, me) => {
    const { access } = await load(req.params.id, me);
    if (!canEdit(access)) throw new Oops(403, "You can view this but not change it. Ask the owner for edit access.");
    const next = await edit(req.params.id, async (item) => {
      if (Number(req.body?.rev) !== item.rev) throw new Oops(409, "Someone else just changed this.", await view(item, me));
      const names = new Map((await everyone(item)).map((p) => [p.id, p.name] as const));
      const events: CollabEvent[] = [];
      let data = item.data;
      if (req.body?.data !== undefined) {
        data = cleanData(item.kind, req.body.data);
        for (const t of describeChange(item.kind, item.data as any, data as any, names)) events.push(event(me, t));
      }
      const title = req.body?.title !== undefined ? cleanTitle(req.body.title) || item.title : item.title;
      if (title !== item.title) events.push(event(me, `renamed it ${title}`));
      const color = req.body?.color !== undefined ? cleanColor(req.body.color) : item.color;
      // A to-do or card just given to someone tells them.
      if (item.kind === "list" || item.kind === "board") {
        const owners = (d: any) => new Map<string, number | null>((item.kind === "list" ? d.tasks : d.columns.flatMap((c: any) => c.cards)).map((t: any) => [t.id, t.assignee]));
        const was = owners(item.data);
        for (const [tid, who] of owners(data)) if (who && was.get(tid) !== who) {
          const thing = item.kind === "list" ? (data as any).tasks.find((t: any) => t.id === tid) : (data as any).columns.flatMap((c: any) => c.cards).find((c: any) => c.id === tid);
          tell([who], me, item, `${me.name} gave you a to-do`, `${thing?.title ?? "A to-do"} · ${item.title}`);
        }
      }
      return { ...item, data, title, color, rev: item.rev + 1, updatedAt: now(), activity: logged(item, events) };
    });
    res.json({ item: await view(next, me) });
  }));

  // ── Who it's shared with ──
  app.post("/api/collab/:id/people", auth, route(async (req, res, me) => {
    const { access } = await load(req.params.id, me);
    if (!canShare(access)) throw new Oops(403, "Only people who can edit this can share it.");
    const level: Level = isLevel(req.body?.level) ? req.body.level : "edit";
    let person: CollabPerson | null = null;
    const byId = Number(req.body?.userId);
    if (Number.isSafeInteger(byId) && byId > 0) {
      const known = deps.peopleOf ? await deps.peopleOf(me.id).catch(() => []) : [];
      const { item } = await load(req.params.id, me);
      person = known.find((p) => p.id === byId) ?? (await everyone(item)).find((p) => p.id === byId) ?? null;
    } else if (typeof req.body?.who === "string" && req.body.who.trim()) person = await deps.findUser(req.body.who.trim().slice(0, 200));
    if (!person) throw new Oops(404, "No Arise account has that email or username. Check it, or ask them to sign up first.");
    if (person.id === me.id) throw new Oops(400, "That's you.");
    let added = false;
    const next = await edit(req.params.id, (item) => {
      if (person!.id === item.ownerId) throw new Oops(400, `${person!.name} owns this.`);
      const had = item.people.find((p) => p.id === person!.id);
      // An editor adds people; only the owner changes someone's access.
      if (had && access !== "owner") throw new Oops(403, "Only the owner can change someone's access.");
      if (!had && item.people.length >= COLLAB_LIMITS.people) throw new Oops(400, "It's shared with as many people as it can be.");
      added = !had;
      const people = had ? item.people.map((p) => (p.id === person!.id ? { ...p, level } : p)) : [...item.people, { id: person!.id, name: person!.name, level }];
      const text = had ? `let ${person!.name} ${level === "edit" ? "edit" : "only view"}` : `shared it with ${person!.name}${level === "view" ? " (view only)" : ""}`;
      return { ...item, people, updatedAt: now(), activity: logged(item, [event(me, text)]) };
    });
    if (added) { await addId(K.me(person.id), next.id); tell([person.id], me, next, `${me.name} shared a ${KIND_NAME[next.kind]} with you`, next.title); }
    res.json({ item: await view(next, me) });
  }));
  app.delete("/api/collab/:id/people/:uid", auth, route(async (req, res, me) => {
    const { access } = await load(req.params.id, me);
    const uid = Number(req.params.uid);
    if (uid !== me.id && access !== "owner") throw new Oops(403, "Only the owner can take someone off.");
    const next = await edit(req.params.id, (item) => {
      const p = item.people.find((x) => x.id === uid);
      if (!p) return item;
      return { ...item, people: item.people.filter((x) => x.id !== uid), updatedAt: now(), activity: logged(item, [event(me, uid === me.id ? "left" : `took ${p.name} off`)]) };
    });
    await dropId(K.me(uid), next.id);
    res.json(uid === me.id ? { ok: true } : { item: await view(next, me) });
  }));
  app.post("/api/collab/:id/teams", auth, route(async (req, res, me) => {
    const { access } = await load(req.params.id, me);
    if (!canShare(access)) throw new Oops(403, "Only people who can edit this can share it.");
    const team = (await deps.teamsOf(me.id)).find((t) => t.id === req.body?.teamId);
    if (!team) throw new Oops(404, "You're not in that team.");
    const level: Level = isLevel(req.body?.level) ? req.body.level : "edit";
    let added = false;
    const next = await edit(req.params.id, (item) => {
      const had = item.teams.find((t) => t.id === team.id);
      if (had && access !== "owner") throw new Oops(403, "Only the owner can change a team's access.");
      if (!had && item.teams.length >= COLLAB_LIMITS.teams) throw new Oops(400, "It's shared with as many teams as it can be.");
      added = !had;
      const teams = had ? item.teams.map((t) => (t.id === team.id ? { ...t, level } : t)) : [...item.teams, { id: team.id, name: team.name, level }];
      return { ...item, teams, updatedAt: now(), activity: logged(item, [event(me, had ? `let ${team.name} ${level === "edit" ? "edit" : "only view"}` : `shared it with the team ${team.name}`)]) };
    });
    if (added) { await addId(K.team(team.id), next.id); tell(team.members.map((m) => m.id), me, next, `${me.name} shared a ${KIND_NAME[next.kind]} with ${team.name}`, next.title); }
    res.json({ item: await view(next, me) });
  }));
  app.delete("/api/collab/:id/teams/:tid", auth, route(async (req, res, me) => {
    const { access } = await load(req.params.id, me);
    if (access !== "owner") throw new Oops(403, "Only the owner can take a team off.");
    const next = await edit(req.params.id, (item) => {
      const t = item.teams.find((x) => x.id === req.params.tid);
      return t ? { ...item, teams: item.teams.filter((x) => x.id !== t.id), updatedAt: now(), activity: logged(item, [event(me, `took the team ${t.name} off`)]) } : item;
    });
    await dropId(K.team(String(req.params.tid)), next.id);
    res.json({ item: await view(next, me) });
  }));

  // ── Comments, with @mentions ──
  app.post("/api/collab/:id/comments", auth, route(async (req, res, me) => {
    await load(req.params.id, me); // anyone on it can comment, viewers too
    const text = cleanComment(req.body?.text);
    if (!text) throw new Oops(400, "Write a comment first.");
    const target = typeof req.body?.target === "string" && /^[A-Za-z0-9_-]{0,40}$/.test(req.body.target) ? req.body.target : "";
    let mentions: number[] = [];
    const next = await edit(req.params.id, async (item) => {
      const people = await everyone(item);
      mentions = findMentions(text, people).filter((id) => id !== me.id);
      const c: CollabComment = { id: newId().slice(0, 12), by: me.id, name: me.name, at: now(), text, target, mentions };
      return { ...item, comments: [...item.comments, c].slice(-COLLAB_LIMITS.comments), updatedAt: now(), activity: logged(item, [event(me, `commented: ${text.slice(0, 60)}${text.length > 60 ? "…" : ""}`)]) };
    });
    tell(mentions, me, next, `${me.name} mentioned you`, `${text.slice(0, 120)} · ${next.title}`);
    // Everyone else who commented on the same thing hears about the reply.
    const before = next.comments.filter((c) => c.target === target && c.by !== me.id).map((c) => c.by);
    tell(before.filter((u) => !mentions.includes(u)), me, next, `${me.name} replied`, `${text.slice(0, 120)} · ${next.title}`);
    res.json({ item: await view(next, me) });
  }));
  app.delete("/api/collab/:id/comments/:cid", auth, route(async (req, res, me) => {
    const { access } = await load(req.params.id, me);
    const next = await edit(req.params.id, (item) => {
      const c = item.comments.find((x) => x.id === req.params.cid);
      if (!c) return item;
      if (c.by !== me.id && access !== "owner") throw new Oops(403, "You can delete your own comments.");
      return { ...item, comments: item.comments.filter((x) => x.id !== c.id) };
    });
    res.json({ item: await view(next, me) });
  }));

  // ── Stop sharing: the owner deletes it for everyone (the app keeps a copy for the owner first) ──
  app.delete("/api/collab/:id", auth, route(async (req, res, me) => {
    const { item, access } = await load(req.params.id, me);
    if (access !== "owner") throw new Oops(403, "Only the owner can delete this. You can leave it instead.");
    await serial(K.item(item.id), () => kv.set(K.item(item.id), null));
    await dropId(K.me(me.id), item.id);
    for (const p of item.people) await dropId(K.me(p.id), item.id);
    for (const t of item.teams) await dropId(K.team(t.id), item.id);
    tell([...item.people.map((p) => p.id)], me, item, `${me.name} stopped sharing ${item.title}`, "It's no longer shared with you.");
    res.json({ ok: true });
  }));
}

/** LifeHub and FamilyHub show each other's shared things (they're one hub with two faces); WorkHub keeps its own. */
export const sameHub = (a: CollabHub, b: CollabHub) => (a === "work") === (b === "work");

/** Team Chat's teams for sharing (server/teamChat.ts keeps them under "tc:"). */
export function teamChatTeams(kv: KV) {
  const team = async (id: string) => {
    const t = (await kv.get(`tc:team:${id}`))?.value as { id: string; name: string; color: string; members: { id: number; name: string }[] } | null;
    return t && Array.isArray(t.members) ? { id: t.id, name: String(t.name || "Team").slice(0, 60), color: t.color || "#475569", members: t.members.map((m) => ({ id: Number(m.id), name: String(m.name || "Someone").slice(0, 60) })) } : null;
  };
  return {
    team,
    async teamsOf(userId: number) {
      const me = (await kv.get(`tc:me:${userId}`))?.value as { teams?: unknown } | null;
      const ids = Array.isArray(me?.teams) ? (me!.teams as unknown[]).filter((x): x is string => typeof x === "string").slice(0, 100) : [];
      const out = [];
      for (const id of ids) { const t = await team(id); if (t && t.members.some((m) => m.id === userId)) out.push(t); }
      return out;
    },
  };
}
