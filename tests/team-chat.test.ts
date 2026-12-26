// Arise Chat (shared/teamChat.ts, server/teamChat.ts, client/src/components/TeamChat.tsx): Teams-style chat in every hub.
// Run with: npx tsx --test tests/team-chat.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  chatTitle, cleanMe, directChatId, findMentions, mergeMsgs, metaAfter, msgHtml, presenceOf, summaryFor, threads, toggleReaction, vote, type Msg, type Poll,
} from "../shared/teamChat";
import { registerTeamChatRoutes } from "../server/teamChat";
import { memoryKV } from "../server/podcastDirectory";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const people = [{ id: 1, name: "Dana Brooks", role: "owner" as const }, { id: 2, name: "Dan Lee", role: "member" as const }, { id: 3, name: "Priya Shah", role: "member" as const }];

test("@mentions: the longest name wins, first names work, and @team means everyone", () => {
  assert.deepEqual(findMentions("@Dana Brooks can you look?", people), [1]);
  assert.deepEqual(findMentions("thanks @Dan!", people), [2]);
  assert.deepEqual(findMentions("@priya and @Dana", people).sort(), [1, 3]);
  assert.equal(findMentions("heads up @team", people), "everyone");
  assert.deepEqual(findMentions("email me at dana@school.org", people), []);
});

test("a message's words are safe HTML, with formatting, links and @names", () => {
  const h = msgHtml('**Due** *Friday* <script>x</script> see https://example.com/a?b=1 and `code <b>` @Dana', people);
  assert.match(h, /<b>Due<\/b> <i>Friday<\/i> &lt;script&gt;x&lt;\/script&gt;/);
  assert.match(h, /<a href="https:\/\/example.com\/a\?b=1" target="_blank" rel="noopener noreferrer">/);
  assert.match(h, /<code>code &lt;b&gt;<\/code>/);
  assert.match(h, /<span class="tc-mention">@Dana<\/span>/);
  assert.doesNotMatch(h, /<script>/);
});

test("polls: one choice moves, several can be picked, tapping again takes it back", () => {
  let p: Poll = { question: "Day?", options: ["Mon", "Tue"], votes: [[], []], multi: false };
  p = vote(p, 7, 0); p = vote(p, 7, 1);
  assert.deepEqual(p.votes, [[], [7]]);
  p = vote(p, 7, 1);
  assert.deepEqual(p.votes, [[], []]);
  let m: Poll = { ...p, multi: true };
  m = vote(m, 7, 0); m = vote(m, 7, 1);
  assert.deepEqual(m.votes, [[7], [7]]);
  assert.deepEqual(vote({ ...m, closed: true }, 8, 0).votes, m.votes);
});

test("reactions toggle; unread counts only other people's messages; threads group replies", () => {
  const base: Msg = { id: "aaaa1", n: 1, by: 1, name: "Dana", at: "2026-12-01T10:00:00Z", text: "hi", files: [], reactions: {}, mentions: [], up: "2026-12-01T10:00:00Z" };
  const liked = toggleReaction(base, 2, "like");
  assert.deepEqual(liked.reactions.like, [2]);
  assert.equal(toggleReaction(liked, 2, "like").reactions.like, undefined);
  let meta = metaAfter(null, base);
  meta = metaAfter(meta, { ...base, id: "aaaa2", n: 2, by: 2, mentions: [1] });
  meta = metaAfter(meta, { ...base, id: "aaaa3", n: 3, by: 1 });
  assert.equal(summaryFor(meta, 0, 1).unread, 1);
  assert.equal(summaryFor(meta, 0, 1).mentioned, true);
  assert.equal(summaryFor(meta, 2, 1).unread, 0);
  const t = threads([base, { ...base, id: "aaaa2", n: 2, replyTo: "aaaa1" }]);
  assert.equal(t.roots.length, 1); assert.equal(t.replies.get("aaaa1")?.length, 1);
  assert.deepEqual(mergeMsgs([base], [{ ...base, text: "edited" }]).map((m) => m.text), ["edited"]);
});

test("chat names, one id per pair of people (per hub), presence and a clean saved state", () => {
  assert.equal(directChatId("work", 9, 4), directChatId("work", 4, 9));
  assert.notEqual(directChatId("work", 4, 9), directChatId("life", 4, 9));
  assert.equal(chatTitle({ id: "x", kind: "chat", hub: "work", name: "", members: people, ownerId: 1, createdAt: "" }, 1), "Dan, Priya");
  assert.equal(presenceOf("auto", 1000, 1000 + 60_000), "available");
  assert.equal(presenceOf("auto", 1000, 1000 + 5 * 60_000), "away");
  assert.equal(presenceOf("dnd", 1000, 2000), "dnd");
  assert.equal(presenceOf("auto", undefined, 2000), "offline");
  assert.deepEqual(cleanMe({ read: { a: 2, b: "x" }, presence: "nope" }).read, { a: 2 });
});

// ── The server, end to end, with a fake app and storage ──────────────────────────────────────────
function harness() {
  const routes: { method: string; re: RegExp; keys: string[]; handlers: any[] }[] = [];
  const add = (method: string) => (path: string, ...handlers: any[]) => {
    const keys: string[] = [];
    const re = new RegExp(`^${path.replace(/:(\w+)/g, (_, k) => { keys.push(k); return "([^/]+)"; })}$`);
    routes.push({ method, re, keys, handlers });
  };
  const app: any = { get: add("GET"), post: add("POST"), put: add("PUT"), patch: add("PATCH"), delete: add("DELETE") };
  const users: Record<number, string> = { 1: "Dana Brooks", 2: "Marcus Lee", 3: "Priya Shah", 4: "Mom", 5: "Kid Reader" };
  const pushes: { to: number; title: string; url: string }[] = [];
  const family = { ownerId: 4, name: "The Rivera family", members: [{ id: 4, name: "Mom" }, { id: 3, name: "Priya Shah" }] };
  let clock = Date.parse("2026-12-01T15:00:00Z");
  let seq = 0;
  registerTeamChatRoutes(app, (_req: any, _res: any, next: any) => next(), {
    kv: memoryKV(),
    findUser: async (who) => { const id = Number(Object.entries(users).find(([, n]) => n.toLowerCase().replace(/\s/g, "") === who.toLowerCase())?.[0]); return id && id !== 5 ? { id, name: users[id] } : null; },
    familyOf: async (u) => (family.members.some((m) => m.id === u) ? family : null),
    notify: async (to, m) => { pushes.push({ to, title: m.title, url: m.url }); },
    files: { put: async () => {}, url: async (p) => `https://files.example/${p}` },
    ai: async () => JSON.stringify({ summary: ["Reports due Friday"], actions: [] }),
    aiMeter: (_req: any, _res: any, next: any) => next(),
    now: () => (clock += 1000),
    random: (n) => Uint8Array.from({ length: n }, () => (seq = (seq * 31 + 7) % 251)),
  });
  async function call(user: number, method: string, url: string, body?: any) {
    const [path, qs] = url.split("?");
    const r = routes.find((x) => x.method === method && x.re.test(path));
    if (!r) throw new Error(`no route ${method} ${path}`);
    const m = r.re.exec(path)!;
    const req: any = { user: { id: user, displayName: users[user] }, body: body ?? {}, query: Object.fromEntries(new URLSearchParams(qs || "")), params: Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])])), path };
    let status = 200, out: any;
    const res: any = { status(s: number) { status = s; return res; }, json(j: any) { out = j; return res; }, set() { return res; } };
    for (const h of r.handlers) { let next = false; await h(req, res, () => { next = true; }); if (!next) break; }
    // Notifications go out after the answer: let them finish.
    await new Promise((ok) => setTimeout(ok, 15));
    return { status, body: out };
  }
  return { call, pushes, tick: (ms: number) => { clock += ms; }, sweep: () => app.__teamCallSweep() as Promise<void> };
}

test("teams: make one, join with its code, post with an @mention, reply in a thread, react, pin, unread and Activity", async () => {
  const h = harness();
  const made = await h.call(1, "POST", "/api/team-chat/teams", { name: "7th Grade Team", hub: "work", channels: ["Lesson plans"] });
  const team = made.body.team;
  assert.equal(team.channels[0].id, "general"); assert.equal(team.channels.length, 2); assert.match(team.code, /^[A-HJ-NP-Z2-9]{6}$/);
  assert.equal((await h.call(2, "POST", "/api/team-chat/join", { code: "ZZZZZZ" })).status, 404);
  assert.equal((await h.call(2, "POST", "/api/team-chat/join", { code: team.code })).body.team.members.length, 2);
  const conv = `${team.id}.general`;
  // Someone not in the team can't read it.
  assert.equal((await h.call(3, "GET", `/api/team-chat/c/${conv}/messages`)).status, 404);
  const post = (await h.call(1, "POST", `/api/team-chat/c/${conv}/messages`, { text: "Reports due Friday @Marcus", subject: "Progress reports" })).body.msg;
  assert.deepEqual(post.mentions, [2]); assert.equal(post.subject, "Progress reports");
  assert.ok(h.pushes.some((p) => p.to === 2 && /Dana Brooks in 7th Grade Team › General/.test(p.title) && p.url.includes("#/workhub?go=teamchat&c=")));
  let st = (await h.call(2, "GET", "/api/team-chat/state?hub=work")).body;
  assert.equal(st.summaries[conv].unread, 1); assert.equal(st.summaries[conv].mentioned, true); assert.equal(st.activityUnread, 1);
  assert.equal((await h.call(2, "GET", "/api/team-chat/state?hub=life")).body.teams.length, 0, "work teams stay in WorkHub");
  const reply = (await h.call(2, "POST", `/api/team-chat/c/${conv}/messages`, { text: "On it", replyTo: post.id })).body.msg;
  assert.equal(reply.replyTo, post.id);
  assert.ok((await h.call(1, "GET", "/api/team-chat/activity")).body.activity.some((a: any) => a.kind === "reply"));
  const liked = (await h.call(2, "POST", `/api/team-chat/c/${conv}/messages/${post.id}/react`, { reaction: "like" })).body.msg;
  assert.deepEqual(liked.reactions.like, [2]);
  assert.equal((await h.call(2, "POST", `/api/team-chat/c/${conv}/messages/${post.id}/pin`)).body.msg.pinned, true);
  assert.equal((await h.call(2, "PATCH", `/api/team-chat/c/${conv}/messages/${post.id}`, { text: "changed" })).status, 403, "only your own messages can be edited");
  await h.call(2, "POST", `/api/team-chat/c/${conv}/read`, { n: 2 });
  st = (await h.call(2, "GET", "/api/team-chat/state?hub=work")).body;
  assert.equal(st.summaries[conv].unread, 0);
  const got = (await h.call(2, "GET", `/api/team-chat/c/${conv}/messages`)).body;
  assert.equal(got.msgs.length, 2); assert.equal(got.pinned.length, 1);
  const since = got.at;
  await h.call(1, "PATCH", `/api/team-chat/c/${conv}/messages/${post.id}`, { text: "Reports due Thursday" });
  const changed = (await h.call(2, "GET", `/api/team-chat/c/${conv}/messages?since=${encodeURIComponent(since)}`)).body.msgs;
  assert.deepEqual(changed.map((m: any) => m.text), ["Reports due Thursday"], "only what changed comes back");
  assert.equal((await h.call(2, "GET", "/api/team-chat/search?q=thursday")).body.results.length, 1);
  await h.call(2, "POST", "/api/team-chat/me", { save: `${conv}/${post.id}` });
  assert.equal((await h.call(2, "GET", "/api/team-chat/saved")).body.saved.length, 1);
});

test("chats: one 1:1 chat per pair, Seen by, polls, meetings, to-dos, notes, files, send later and AI catch-up", async () => {
  const h = harness();
  assert.equal((await h.call(1, "POST", "/api/team-chat/chats", { hub: "work", who: ["kidreader"] })).status, 404, "kids' accounts can't be found");
  const a = (await h.call(1, "POST", "/api/team-chat/chats", { hub: "work", who: ["marcuslee"] })).body.chat;
  const b = (await h.call(2, "POST", "/api/team-chat/chats", { hub: "work", who: ["danabrooks"] })).body.chat;
  assert.equal(a.id, b.id); assert.equal(a.title, "Marcus Lee");
  const conv = a.id;
  const sent = (await h.call(1, "POST", `/api/team-chat/c/${conv}/messages`, { text: "Lunch?" })).body.msg;
  assert.ok(h.pushes.some((p) => p.to === 2 && p.title === "Dana Brooks"), "chats tell everyone in them");
  await h.call(2, "POST", `/api/team-chat/c/${conv}/read`, { n: sent.n });
  assert.equal((await h.call(1, "GET", `/api/team-chat/c/${conv}/messages`)).body.seenBy["2"], sent.n);
  const poll = (await h.call(1, "POST", `/api/team-chat/c/${conv}/messages`, { poll: { question: "Where?", options: ["Cafe", "Park"] } })).body.msg;
  assert.deepEqual((await h.call(2, "POST", `/api/team-chat/c/${conv}/messages/${poll.id}/vote`, { option: 1 })).body.msg.poll.votes, [[], [2]]);
  const meet = (await h.call(1, "POST", `/api/team-chat/c/${conv}/messages`, { meeting: { title: "Planning", at: "2026-12-02T16:00:00Z" } })).body.msg;
  assert.deepEqual(meet.meeting, { title: "Planning", at: "2026-12-02T16:00:00.000Z" }, "a meeting is a title and a time, joined in the app: no link");
  const tasks = (await h.call(1, "POST", `/api/team-chat/c/${conv}/tasks`, { title: "Book the room", assignee: 2, due: "2026-12-03" })).body.tasks;
  assert.equal(tasks[0].assignee, 2);
  assert.ok(h.pushes.some((p) => p.to === 2 && /gave you a to-do/.test(p.title)));
  assert.equal((await h.call(2, "PATCH", `/api/team-chat/c/${conv}/tasks/${tasks[0].id}`, { done: true })).body.tasks[0].done, true);
  assert.equal((await h.call(2, "PUT", `/api/team-chat/c/${conv}/notes`, { text: "Room 12" })).body.notes.by, "Marcus Lee");
  const file = (await h.call(1, "POST", `/api/team-chat/c/${conv}/files`, { name: "plan.pdf", type: "application/pdf", data: Buffer.from("hello").toString("base64") })).body.file;
  assert.equal(file.size, 5);
  assert.match((await h.call(2, "GET", `/api/team-chat/c/${conv}/files/${file.id}`)).body.url, /files.example\/tc\//);
  assert.equal((await h.call(3, "GET", `/api/team-chat/c/${conv}/files/${file.id}`)).status, 404, "only people in the chat get its files");
  const later = (await h.call(1, "POST", `/api/team-chat/c/${conv}/messages`, { text: "Reminder!", sendAt: "2026-12-02T15:00:00Z" })).body;
  assert.ok(later.scheduled);
  assert.equal((await h.call(1, "GET", `/api/team-chat/c/${conv}/scheduled`)).body.scheduled.length, 1);
  const ai = (await h.call(2, "POST", "/api/team-chat/ai", { mode: "catchup", conv })).body;
  assert.deepEqual(ai.summary, ["Reports due Friday"]);
});

test("FamilyHub: the family is a team by itself, only for who is in the family", async () => {
  const h = harness();
  const st = (await h.call(4, "GET", "/api/team-chat/state?hub=family")).body;
  assert.equal(st.teams[0].id, "fam-4"); assert.equal(st.teams[0].name, "The Rivera family");
  assert.deepEqual(st.teams[0].members.map((m: any) => m.id).sort(), [3, 4]);
  assert.equal((await h.call(3, "POST", "/api/team-chat/c/fam-4.general/messages", { text: "Dinner at 6" })).status, 200);
  assert.equal((await h.call(1, "GET", "/api/team-chat/c/fam-4.general/messages")).status, 404, "not in the family, not in its chat");
  assert.equal((await h.call(4, "POST", "/api/team-chat/teams/fam-4/members", { who: ["danabrooks"] })).status, 400);
});

test("Chat is a plugin in every hub, opens from its notifications, and its AI asks first like every AI use", () => {
  const store = read("shared/pluginStore.ts");
  assert.match(store, /id: "work-teamchat", hub: "work", name: "Arise Messenger"[^\n]*target: tab\("teamchat"\)/);
  assert.match(store, /id: "life-teamchat", hub: "life", name: "Arise Messenger"[^\n]*target: section\("teamchat"\)/);
  assert.match(read("shared/familyHub.ts"), /"stepquizzes", "teamchat"/);
  assert.match(read("shared/teacherHub.ts"), /"stepquizzes", "teamchat"/);
  assert.match(read("shared/hubTabGroups.ts"), /\{ id: "teamchat", label: "Arise Messenger", tabs: \["teamchat"\] \}/);
  const life = read("client/src/pages/AriseTodo.tsx");
  assert.match(life, /shown === "teamchat" \? <TeamChat token=\{token\} hub=\{familySpace \? "family" : "life"\} \/>/);
  assert.match(life, /if \(go === "teamchat"\) \{ const c = params\.get\("c"\); if \(c\) openTeamChat\(c, params\.get\("m"\) \|\| undefined, params\.get\("call"\) === "1"\); \}/);
  // A call rings in every hub (LifeHub, FamilyHub, WorkHub), and Answer opens the call in Chat.
  assert.match(life, /isOn\("teamchat", family\) && <CallRinger token=\{token\} hub=\{familySpace \? "family" : "life"\}/);
  const work = read("client/src/pages/TeacherHub.tsx");
  assert.match(work, /\{tab === "teamchat" && <TeamChat token=\{token\} hub="work" \/>\}/);
  assert.match(work, /\} else if \(go === "teamchat"\) \{/);
  assert.match(work, /if \(c\) openTeamChat\(c, params\.get\("m"\) \|\| undefined, params\.get\("call"\) === "1"\);/);
  assert.match(work, /teamChatOn\.current && <CallRinger token=\{token\} hub="work"/);
  // Chat fills the page: no big WorkHub title on top of it.
  assert.match(work, /tab !== "stepquizzes" && tab !== "teamchat" && \(\s*<HubPageHead/);
  assert.match(read("client/src/lib/aiConsent.ts"), /\/\\\/api\\\/team-chat\\\/ai\$\//);
  assert.match(read("server/routes.ts"), /registerTeamChatRoutes\(app, authMiddleware, \{/);
  // The layout is "Classic Teams": the rail, the list, and Posts/Chat, Files, Notes and To-dos tabs.
  const ui = read("client/src/components/TeamChat.tsx");
  for (const id of ['id: "activity", label: "Activity"', 'id: "chat", label: "Chat"', "tc-rail-${r.id}", "tc-tab-${t}", "tc-meet", "tc-catchup", "tc-ai-write", "tc-later", "tc-attach"]) assert.ok(ui.includes(id), id);
});


// ── Calls: our own signaling and TURN; never an outside meeting or calling service ───────────────────────────────
import { iceServersFor, OUTSIDE_CALL_HOSTS } from "../server/teamCall";
import { createHmac } from "node:crypto";
import { callLength, callLine } from "../shared/teamChat";

test("Chat never links to, loads or connects through an outside meeting or calling site", () => {
  const files = ["client/src/components/TeamChat.tsx", "client/src/components/TeamCall.tsx", "client/src/lib/callSignals.ts", "server/teamChat.ts", "server/teamCall.ts", "shared/teamChat.ts"];
  const outside = /(https?:\/\/|wss?:\/\/|stuns?:|turns?:)[^\s"'`)]*(google|gstatic|jit\.si|jitsi|zoom\.(us|com)|meet\.|whereby|daily\.co|twilio|agora|livekit|webex|teams\.(microsoft|live)|skype|vonage|tokbox|xirsys|metered|stunprotocol|cloudflare)/i;
  for (const f of files) {
    const src = read(f);
    const bad = src.split("\n").map((l, i) => [i + 1, l] as const).filter(([, l]) => outside.test(l));
    assert.deepEqual(bad.map(([n, l]) => `${f}:${n}: ${l.trim().slice(0, 120)}`), [], `${f} links to an outside meeting or calling service`);
    assert.doesNotMatch(src, /\bmeetingUrl\b|meet\.jit\.si/, `${f} makes outside meeting links`);
  }
  // The call screen only uses the servers ours hands it, and joins happen inside the app.
  const callUi = read("client/src/components/TeamCall.tsx");
  assert.match(callUi, /new RTCPeerConnection\(\{ iceServers: cfg\.current\.iceServers/, "only the servers ours hands it");
  assert.doesNotMatch(read("client/src/components/TeamChat.tsx"), /meeting\.url|window\.open\([^)]*meeting/);
  // TURN_URLS pointing anywhere else is refused.
  const cfg = iceServersFor(9, 0, { TURN_URLS: "stun:stun.l.google.com:19302,turn:global.relay.metered.ca:80,turn:turn.arisetodo.com:3478?transport=udp", TURN_SECRET: "x".repeat(32) });
  assert.deepEqual(cfg.iceServers.flatMap((s) => s.urls), ["stun:turn.arisetodo.com:3478", "turn:turn.arisetodo.com:3478?transport=udp"]);
  assert.ok(OUTSIDE_CALL_HOSTS.test("stun.l.google.com") && OUTSIDE_CALL_HOSTS.test("meet.jit.si"));
});

test("TURN logins are made by our server, short-lived, and match what coturn checks", () => {
  const now = Date.parse("2026-12-01T15:00:00Z");
  const env = { TURN_URLS: "turn:turn.arisetodo.com:3478?transport=udp, turn:turn.arisetodo.com:3478?transport=tcp, turns:turn.arisetodo.com:5349", TURN_SECRET: "s3cret-s3cret-s3cret-s3cret" };
  const cfg = iceServersFor(42, now, env);
  assert.equal(cfg.relay, true);
  const turn = cfg.iceServers.find((s) => s.username)!;
  const expires = now / 1000 + 3600;
  assert.equal(turn.username, `${expires}:arise42`, "user name: when it stops working, and who");
  assert.equal(turn.credential, createHmac("sha1", env.TURN_SECRET).update(`${expires}:arise42`).digest("base64"), "coturn's use-auth-secret password");
  assert.equal(cfg.expires, new Date(expires * 1000).toISOString());
  assert.equal(iceServersFor(42, now, { ...env, TURN_TTL: "999999" }).expires, new Date((now / 1000 + 86400) * 1000).toISOString(), "never longer than a day");
  // Nothing set up yet: no servers at all (and certainly not anyone else's).
  assert.deepEqual(iceServersFor(42, now, {}), { iceServers: [], relay: false, expires: null });
  assert.equal(iceServersFor(42, now, { ...env, TURN_SECRET: "short" }).relay, false, "a weak secret isn't used");
});

test("call lines read naturally", () => {
  assert.equal(callLength(0.4), "less than a minute");
  assert.equal(callLength(12.2), "12 min");
  assert.equal(callLength(65), "1 hr 5 min");
  assert.equal(callLine({ kind: "started", callId: "a", video: true }), "Video call started");
  assert.equal(callLine({ kind: "ended", callId: "a", video: false, mins: 12 }), "Call ended · 12 min");
  assert.equal(callLine({ kind: "ended", callId: "a", video: false, mins: 0, missed: true }), "Missed call");
});

test("calls: a 1:1 call rings, connects through our server only, and ends with a call line", async () => {
  const h = harness();
  const conv = (await h.call(1, "POST", "/api/team-chat/chats", { hub: "work", who: ["marcuslee"] })).body.chat.id;
  const start1 = (await h.call(1, "GET", "/api/team-chat/rtc/poll?since=-1")).body.n;
  const start2 = (await h.call(2, "GET", "/api/team-chat/rtc/poll?since=-1")).body.n;
  // Sign-in and "you must be in this chat", like the rest of Chat.
  assert.equal((await h.call(3, "POST", `/api/team-chat/c/${conv}/call/join`, { video: true })).status, 404, "not in the chat: no call");
  const joined = await h.call(1, "POST", `/api/team-chat/c/${conv}/call/join`, { video: true, mic: true, cam: true });
  assert.equal(joined.status, 200);
  const callId = joined.body.call.id;
  assert.deepEqual(joined.body.peers, []);
  assert.ok(Array.isArray(joined.body.iceServers));
  // Marcus's phone rings: in the app, and as a notification that opens the call.
  const ring = (await h.call(2, "GET", `/api/team-chat/rtc/poll?since=${start2}&wait=0`)).body.events;
  assert.equal(ring[0].kind, "ring"); assert.equal(ring[0].name, "Dana Brooks"); assert.equal(ring[0].video, true);
  const push = h.pushes.find((p) => p.to === 2 && p.title === "Dana Brooks is calling")!;
  assert.match(push.url, /go=teamchat&c=.*&call=1$/);
  assert.deepEqual((await h.call(2, "GET", "/api/team-chat/rtc/poll?since=-1")).body.events.map((e: any) => e.kind), ["ring"], "opening the app while it rings shows the ring");
  // A "Video call started" line in the chat; the chat shows the call is on.
  const msgs = (await h.call(2, "GET", `/api/team-chat/c/${conv}/messages`)).body;
  assert.equal(msgs.msgs.at(-1).call.kind, "started");
  assert.equal(msgs.call.people.length, 1);
  // Marcus answers: Dana hears he joined; the offer, answer and routes pass only between people in the call.
  const answer = await h.call(2, "POST", `/api/team-chat/c/${conv}/call/join`, { mic: true, cam: false });
  assert.deepEqual(answer.body.peers.map((p: any) => p.id), [1]);
  const dEvents = (await h.call(1, "GET", `/api/team-chat/rtc/poll?since=${start1}&wait=0`)).body.events;
  assert.deepEqual(dEvents.map((e: any) => e.kind), ["join"]);
  assert.equal((await h.call(2, "POST", `/api/team-chat/c/${conv}/call/signal`, { callId, to: 1, kind: "offer", data: { type: "offer", sdp: "v=0..." } })).status, 200);
  assert.equal((await h.call(1, "POST", `/api/team-chat/c/${conv}/call/signal`, { callId, to: 2, kind: "answer", data: { type: "answer", sdp: "v=0..." } })).status, 200);
  assert.equal((await h.call(1, "POST", `/api/team-chat/c/${conv}/call/signal`, { callId, to: 2, kind: "ice", data: { candidate: "candidate:1 1 udp 2122260223 10.0.0.2 5000 typ host", sdpMid: "0" } })).status, 200);
  assert.equal((await h.call(1, "POST", `/api/team-chat/c/${conv}/call/signal`, { callId, to: 3, kind: "ice", data: {} })).status, 404, "only to someone in the call");
  assert.equal((await h.call(1, "POST", `/api/team-chat/c/${conv}/call/signal`, { callId, to: 2, kind: "script", data: {} })).status, 400);
  assert.equal((await h.call(1, "POST", `/api/team-chat/c/${conv}/call/signal`, { callId, to: 2, kind: "offer", data: { type: "offer", sdp: "x".repeat(50_000) } })).status, 413);
  assert.equal((await h.call(3, "POST", `/api/team-chat/c/${conv}/call/signal`, { callId, to: 1, kind: "ice", data: {} })).status, 404, "outsiders can't pass messages in");
  const got = (await h.call(1, "GET", `/api/team-chat/rtc/poll?since=${dEvents.at(-1).n}&wait=0`)).body.events;
  assert.deepEqual(got.map((e: any) => [e.kind, e.from]), [["offer", 2]]);
  // Mute, camera, screen: everyone else hears.
  await h.call(1, "POST", `/api/team-chat/c/${conv}/call/state`, { callId, mic: false, screen: true });
  const mEvents = (await h.call(2, "GET", `/api/team-chat/rtc/poll?since=${start2}&wait=0`)).body.events;
  assert.deepEqual(mEvents.find((e: any) => e.kind === "state").data, { mic: false, cam: true, screen: true, rec: false });
  // Arise Notetaker: recording the call for notes is shown to everyone in it (Dec 11, 2026).
  await h.call(1, "POST", `/api/team-chat/c/${conv}/call/state`, { callId, rec: true });
  const rEvents = (await h.call(2, "GET", `/api/team-chat/rtc/poll?since=${mEvents.at(-1).n}&wait=0`)).body.events;
  assert.equal(rEvents.find((e: any) => e.kind === "state")?.data.rec, true, "everyone in the call hears that it's being recorded");
  assert.equal((await h.call(2, "GET", `/api/team-chat/c/${conv}/call`)).body.call.people.find((p: any) => p.id === 1).rec, true);
  assert.deepEqual(mEvents.filter((e: any) => e.kind === "ring-stop").length, 1, "answering stops the ring on his other devices");
  // Twelve minutes later both hang up: "Call ended · 12 min".
  h.tick(12 * 60_000);
  await h.call(1, "POST", `/api/team-chat/c/${conv}/call/leave`, { callId });
  assert.deepEqual((await h.call(2, "GET", `/api/team-chat/c/${conv}/call`)).body.call.people.map((p: any) => p.id), [2]);
  await h.call(2, "POST", `/api/team-chat/c/${conv}/call/leave`, { callId });
  const after = (await h.call(1, "GET", `/api/team-chat/c/${conv}/messages`)).body;
  assert.equal(after.call, null);
  assert.equal(after.msgs.at(-1).call.kind, "ended");
  assert.equal(after.msgs.at(-1).call.mins >= 12 && after.msgs.at(-1).call.mins < 13, true);
  assert.equal((await h.call(1, "POST", `/api/team-chat/c/${conv}/call/state`, { callId })).status, 404, "an ended call is gone");
  // A message can't pretend to be a call line.
  const fake = (await h.call(1, "POST", `/api/team-chat/c/${conv}/messages`, { text: "hi", call: { kind: "ended", callId: "x", mins: 99 } })).body.msg;
  assert.equal(fake.call, undefined);
});

test("calls: a declined 1:1 call is a missed call; people whose app stops answering drop out", async () => {
  const h = harness();
  const conv = (await h.call(1, "POST", "/api/team-chat/chats", { hub: "work", who: ["marcuslee"] })).body.chat.id;
  const callId = (await h.call(1, "POST", `/api/team-chat/c/${conv}/call/join`, {})).body.call.id;
  const n1 = (await h.call(1, "GET", "/api/team-chat/rtc/poll?since=-1")).body.n;
  await h.call(2, "POST", `/api/team-chat/c/${conv}/call/decline`, { callId });
  assert.deepEqual((await h.call(1, "GET", `/api/team-chat/rtc/poll?since=${n1}&wait=0`)).body.events.map((e: any) => [e.kind, e.name]), [["declined", "Marcus Lee"]]);
  await h.call(1, "POST", `/api/team-chat/c/${conv}/call/leave`, { callId });
  const line = (await h.call(2, "GET", `/api/team-chat/c/${conv}/messages`)).body.msgs.at(-1);
  assert.equal(line.call.missed, true);
  assert.equal(line.call.video, false);
  // Someone whose app stops answering is taken out after 45 seconds; the call ends when nobody's left.
  const team = (await h.call(1, "POST", "/api/team-chat/teams", { hub: "work", name: "Grade 4" })).body.team;
  const ch = `${team.id}.general`;
  await h.call(1, "POST", `/api/team-chat/c/${ch}/call/join`, { video: true });
  h.tick(60_000);
  await h.sweep();
  assert.equal((await h.call(1, "GET", `/api/team-chat/c/${ch}/call`)).body.call, null);
  const chLine = (await h.call(1, "GET", `/api/team-chat/c/${ch}/messages`)).body.msgs.at(-1);
  assert.equal(chLine.call.kind, "ended"); assert.equal(chLine.call.missed, undefined, "channels have no missed calls");
});

test("Chat never sends anyone to an outside website (no Jitsi or other meeting site): calls and meetings are in the app", () => {
  for (const f of ["client/src/components/TeamChat.tsx", "client/src/components/TeamCall.tsx", "client/src/lib/callSignals.ts", "server/teamChat.ts", "server/teamCall.ts", "shared/teamChat.ts"]) {
    // (server/teamCall.ts names outside hosts only in the list it refuses: no link to any of them.)
    const src = f === "server/teamCall.ts" ? read(f).replace(/export const OUTSIDE_CALL_HOSTS = .*\n/, "") : read(f);
    assert.doesNotMatch(src, /jit\.si|meet\.google|zoom\.us|whereby|daily\.co/i, f);
  }
  // Meet now and Schedule a meeting open the call inside Arise.
  const ui = read("client/src/components/TeamChat.tsx");
  assert.match(ui, /data-testid="tc-meet"/);
  assert.match(ui, /Schedule a meeting/);
  assert.match(ui, /data-testid="tc-meeting-join"/);
  assert.doesNotMatch(ui, /href=\{m\.meeting/);
  assert.doesNotMatch(read("shared/pluginStore.ts"), /video meeting/i);
  assert.match(read("shared/pluginStore.ts"), /"Video and voice calls, right in the app"/);
});

test("the call relay can be set up with one pasted line, from our own site; nothing secret is served", () => {
  const routes = read("server/routes.ts");
  assert.match(routes, /app\.get\("\/turn\/:file"/);
  assert.match(routes, /\["setup\.sh", "turnserver\.conf", "README\.md"\]\.includes\(file\)/);
  const setup = read("deploy/turn/setup.sh");
  assert.match(setup, /curl -fsSL https:\/\/arisetodo\.com\/turn\/turnserver\.conf/);
  assert.match(setup, /SECRET="\$\{TURN_SECRET:-\$\(openssl rand -hex 32\)\}"/, "the secret is made on the relay itself");
  assert.doesNotMatch(read("deploy/turn/turnserver.conf"), /static-auth-secret=[a-f0-9]{16,}/, "no real secret in the files");
  assert.doesNotMatch(setup, /ifconfig|ipify|icanhazip|google/i, "no outside site is asked anything");
});

test("Chat looks like a messenger (Dec 2, 2026): bubbles in chats, a tidy phone rail, no old Join buttons, room above the tab bar", () => {
  const src = readFileSync("client/src/components/TeamChat.tsx", "utf8");
  assert.match(src, /<MessageView bubble=\{!isChannel\}/, "chats are bubbles; a channel's posts stay posts");
  assert.match(src, /data-bubble=\{mine \? "mine" : "theirs"\}/);
  assert.match(src, /const meetOpen = !!m\.meeting && \(!!liveCall \|\| /, "Join only while a call is on, or for one still to come");
  assert.match(src, /\{meetOpen && onJoinCall && <button/);
  assert.match(src, /data-testid="tc-phone-rail"/);
  assert.match(src, /h-\[calc\(100dvh-15rem-env\(safe-area-inset-bottom\)\)\]/, "the message box sits above the phone's tab bar");
});
