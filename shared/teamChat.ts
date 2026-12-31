// Arise Chat: Microsoft Teams-style chat inside every hub (server/teamChat.ts, client/src/components/TeamChat.tsx).
// Teams have channels (General first), plus 1:1 and group chats. Messages can be replied to in a thread, quoted,
// reacted to, edited, deleted, pinned, saved, marked important or urgent, carry files, a poll or a meeting, and be
// sent later. Each chat and channel also has Files, Notes and To-dos tabs. FamilyHub's family is a team by itself.
// Everything here is plain logic shared by the server and the app (and tested in tests/team-chat.test.ts).

export type ChatHub = "work" | "life" | "family";
export type Member = { id: number; name: string; role: "owner" | "member" };
export type Channel = { id: string; name: string; topic: string; createdAt: string };
export type Team = {
  id: string; kind: "team"; hub: ChatHub; name: string; color: string; ownerId: number; members: Member[]; channels: Channel[];
  /** Made in a sub hub (shared/subHubScope.ts, Dec 13, 2026): shown only there. None: the main hub's. */ sub?: string;
  /** 6 letters anyone can join with (Join a team). FamilyHub's family has none: it is the family. */ code: string;
  createdAt: string; /** FamilyHub's own team: the family's owner. */ family?: number;
};
export type Chat = { id: string; kind: "chat"; hub: ChatHub; name: string; members: Member[]; ownerId: number; createdAt: string; /** Its sub hub, like a Team's. */ sub?: string };

export const REACTIONS = ["like", "heart", "laugh", "wow", "sad", "check"] as const;
export type Reaction = (typeof REACTIONS)[number];
export const REACTION_LABEL: Record<Reaction, string> = { like: "Like", heart: "Love", laugh: "Laugh", wow: "Surprised", sad: "Sad", check: "Done" };
export type ChatFile = { id: string; name: string; size: number; type: string };
export type Poll = { question: string; options: string[]; votes: number[][]; multi: boolean; closed?: boolean };
/** A meeting: a time and a title. Joining opens the call inside Arise (TeamCall.tsx), never another site. (Messages
 *  made before Dec 1, 2026 may still carry an old outside link in `url`: it is never shown or opened.) */
export type Meeting = { title: string; at?: string; url?: string };
/** A line in the chat about a call: "Call started", "Call ended · 12 min" or "Missed call". */
export type CallNote = { kind: "started" | "ended"; callId: string; video: boolean; mins?: number; missed?: boolean };
export type Importance = "important" | "urgent";
export type Msg = {
  id: string; n: number; by: number; name: string; at: string; text: string;
  /** A channel post's headline (Teams' "Subject"). */ subject?: string;
  important?: Importance;
  /** The message this one answers in a thread (only top-level messages have threads). */ replyTo?: string;
  quote?: { id: string; name: string; text: string };
  files: ChatFile[]; reactions: Partial<Record<Reaction, number[]>>;
  /** People named with @, or "everyone" for @team / @channel / @everyone. */ mentions: number[] | "everyone";
  editedAt?: string; deleted?: boolean; pinned?: boolean; poll?: Poll; meeting?: Meeting; call?: CallNote;
  /** When the message last changed (sent, edited, reacted to): the app asks for what changed since. */ up: string;
};
export type ChatTask = { id: string; title: string; done: boolean; assignee?: number; due?: string; by: number; at: string; fromMsg?: string };
export type ChatNotes = { text: string; by?: string; at?: string };
export type Activity = { id: string; kind: "mention" | "reply" | "reaction" | "added" | "urgent" | "task"; conv: string; msg?: string; by: string; text: string; at: string; read?: boolean };
export type Summary = { last?: { name: string; text: string; at: string }; seq: number; unread: number; mentioned?: boolean };
export type MeState = { read: Record<string, number>; saved: string[]; muted: string[]; status: string; presence: Presence; chats: string[]; teams: string[]; notify: ChatNotify };

/** Which messages ring this phone (Dec 13, 2026). Kept with the person's Chat state, so Messenger's own setting and
 *  the hub's Notifications page change the same thing. Muted chats (`muted`) stay quiet whatever this says. */
export type ChatNotify = {
  on: boolean;
  /** "all": every message in your chats, and channels when you're named or in the thread; "direct": one-to-one
   *  chats, mentions and urgent; "mentions": only when you're named, and urgent. */
  level: "all" | "direct" | "mentions";
  /** Calls ring as notifications. */
  calls: boolean;
  /** Show who wrote and what; off says only "New message". */
  preview: boolean;
};
export const DEFAULT_CHAT_NOTIFY: ChatNotify = { on: true, level: "all", calls: true, preview: true };
export function cleanChatNotify(raw: unknown): ChatNotify {
  const d: any = raw && typeof raw === "object" ? raw : {};
  return {
    on: typeof d.on === "boolean" ? d.on : true,
    level: d.level === "direct" || d.level === "mentions" ? d.level : "all",
    calls: typeof d.calls === "boolean" ? d.calls : true,
    preview: typeof d.preview === "boolean" ? d.preview : true,
  };
}
/** Whether a new message should ring someone, by their choices. Urgent rings through a muted chat and Do not
 *  disturb (as before), but not through notifications turned off. */
export function chatShouldNotify(n: ChatNotify, m: { chat: boolean; direct: boolean; named: boolean; inThread: boolean; urgent: boolean; muted: boolean; dnd: boolean }): boolean {
  if (!n.on) return false;
  const wanted = m.urgent || m.named || m.inThread || m.chat;
  if (!wanted) return false;
  if ((m.muted || m.dnd) && !m.urgent && !m.named) return false;
  if (m.urgent || m.named) return true;
  if (n.level === "mentions") return false;
  if (n.level === "direct") return m.direct;
  return true;
}
/** What's kept about each chat and channel so lists don't read every message: the newest one, the newest numbers
 *  and who sent them (for unread counts), and the newest message naming each person. */
export type ConvMeta = { seq: number; last?: { name: string; text: string; at: string }; recent: [number, number][]; mentionN: Record<string, number>; everyoneN: number };
export const emptyMeta = (): ConvMeta => ({ seq: 0, recent: [], mentionN: {}, everyoneN: 0 });
export function summaryFor(meta: ConvMeta | null | undefined, readSeq: number, me: number): Summary {
  const m = meta ?? emptyMeta();
  const unread = m.recent.filter(([n, by]) => n > readSeq && by !== me).length;
  const mentioned = (m.mentionN[String(me)] ?? 0) > readSeq || m.everyoneN > readSeq;
  return { last: m.last, seq: m.seq, unread, mentioned: unread > 0 && mentioned };
}
export function metaAfter(meta: ConvMeta | null | undefined, msg: Msg): ConvMeta {
  const m = meta ?? emptyMeta();
  const mentionN = { ...m.mentionN };
  if (Array.isArray(msg.mentions)) for (const id of msg.mentions) mentionN[String(id)] = msg.n;
  return { seq: Math.max(m.seq, msg.n), last: { name: msg.name, text: preview(msg), at: msg.at }, recent: [...m.recent, [msg.n, msg.by] as [number, number]].slice(-60),
    mentionN, everyoneN: msg.mentions === "everyone" ? msg.n : m.everyoneN };
}
export function cleanMe(raw: any): MeState {
  const r = raw && typeof raw === "object" ? raw : {};
  const ids = (v: unknown, max: number) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(-max) : []);
  const read: Record<string, number> = {};
  if (r.read && typeof r.read === "object") for (const [k, v] of Object.entries(r.read)) if (typeof v === "number" && Number.isFinite(v)) read[k] = v;
  return { read, saved: ids(r.saved, CHAT_LIMITS.saved), muted: ids(r.muted, 500), status: typeof r.status === "string" ? r.status.slice(0, 100) : "",
    presence: (PRESENCES as readonly string[]).includes(r.presence) ? r.presence : "auto", chats: ids(r.chats, 1000), teams: ids(r.teams, 500), notify: cleanChatNotify(r.notify) };
}
/** Available, away or offline from when the app last checked in, unless the person set their own. */
export function presenceOf(set: Presence, lastSeen: number | undefined, now: number): "available" | "busy" | "dnd" | "away" | "offline" {
  if (set === "offline") return "offline";
  const since = lastSeen === undefined ? Infinity : now - lastSeen;
  if (since > 15 * 60_000) return "offline";
  if (set === "busy" || set === "dnd") return set;
  if (set === "away" || since > 3 * 60_000) return "away";
  return "available";
}
export const PRESENCES = ["auto", "busy", "dnd", "away", "offline"] as const;
export type Presence = (typeof PRESENCES)[number];
export const PRESENCE_LABEL: Record<Presence, string> = { auto: "Available", busy: "Busy", dnd: "Do not disturb", away: "Be right back", offline: "Appear offline" };

export const CHAT_LIMITS = {
  text: 4000, subject: 120, name: 60, topic: 200, notes: 20000, channels: 30, teamMembers: 300, chatMembers: 50,
  msgs: 3000, files: 10, fileBytes: 25 * 1024 * 1024, pollOptions: 10, taskTitle: 200, tasks: 300, saved: 300, activity: 200,
} as const;
export const TEAM_COLORS = ["#6e5ae0", "#0f766e", "#db2777", "#d97706", "#0284c7", "#16a34a", "#9333ea", "#e11d48"] as const;

const str = (v: unknown, max: number) => (typeof v === "string" ? v : "").replace(/\u0000/g, "").trim().slice(0, max);
/** A name for a team, channel or chat: one line, no extra spaces. */
export const cleanName = (v: unknown, max: number = CHAT_LIMITS.name) => str(v, max * 2).replace(/\s+/g, " ").slice(0, max);
/** A message's words: lines kept, at most two blank lines in a row. */
export const cleanText = (v: unknown) => str(v, CHAT_LIMITS.text * 2).replace(/\r\n?/g, "\n").replace(/\n{4,}/g, "\n\n\n").slice(0, CHAT_LIMITS.text);
export const cleanColor = (v: unknown) => (TEAM_COLORS as readonly string[]).includes(String(v)) ? String(v) : TEAM_COLORS[0];
export const isHub = (v: unknown): v is ChatHub => v === "work" || v === "life" || v === "family";

const CODE_LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const isTeamCode = (v: unknown): v is string => typeof v === "string" && /^[A-HJ-NP-Z2-9]{6}$/.test(v);
export function newTeamCode(random: (n: number) => Uint8Array): string {
  return Array.from(random(6), (b) => CODE_LETTERS[b % CODE_LETTERS.length]).join("");
}

/** A conversation's id: a channel is "<team id>.<channel id>", a chat is its own id. */
export const channelConv = (teamId: string, channelId: string) => `${teamId}.${channelId}`;
export const convParts = (conv: string): { teamId: string; channelId: string } | { chatId: string } => {
  const i = conv.indexOf(".");
  return i > 0 ? { teamId: conv.slice(0, i), channelId: conv.slice(i + 1) } : { chatId: conv };
};
export const isConvId = (v: unknown): v is string => typeof v === "string" && /^[a-z0-9-]{4,40}(\.[a-z0-9-]{2,40})?$/.test(v);
export const isItemId = (v: unknown): v is string => typeof v === "string" && /^[a-z0-9-]{4,40}$/.test(v);

/** A 1:1 chat has the same id whoever starts it, so starting it again opens the same one. */
export const directChatId = (hub: ChatHub, a: number, b: number, sub: string | null = null) => `dm-${hub[0]}-${sub ? `${sub.slice(-8)}-` : ""}${Math.min(a, b)}-${Math.max(a, b)}`;
/** The name a chat shows for this person: its own name, else the other people's first names. */
export function chatTitle(chat: Chat, me: number): string {
  if (chat.name) return chat.name;
  const others = chat.members.filter((m) => m.id !== me);
  if (!others.length) return "Just you";
  if (others.length === 1) return others[0].name;
  const firsts = others.map((m) => m.name.split(" ")[0]);
  return firsts.length <= 3 ? firsts.join(", ") : `${firsts.slice(0, 3).join(", ")} +${firsts.length - 3}`;
}
export const initials = (name: string) => (name.trim().split(/\s+/).map((w) => w[0] || "").join("").slice(0, 2) || "?").toUpperCase();
const AVATAR_COLORS = ["#6e5ae0", "#0f766e", "#db2777", "#d97706", "#0284c7", "#16a34a", "#9333ea", "#e11d48", "#0891b2", "#ea580c"];
export const personColor = (id: number) => AVATAR_COLORS[Math.abs(id) % AVATAR_COLORS.length];

/** Who a message names: "@Dana", "@Dana Brooks" (longest name first, so Dana Brooks beats Dana), and @team,
 *  @channel or @everyone for everyone. */
export function findMentions(text: string, members: readonly Member[]): number[] | "everyone" {
  if (/(^|\s)@(team|channel|everyone|all)\b/i.test(text)) return "everyone";
  const found = new Set<number>();
  const lower = text.toLowerCase();
  const names = members.flatMap((m) => [{ id: m.id, n: m.name.toLowerCase() }, { id: m.id, n: m.name.split(" ")[0].toLowerCase() }])
    .filter((x) => x.n.length >= 2).sort((a, b) => b.n.length - a.n.length);
  let i = lower.indexOf("@");
  while (i >= 0) {
    const rest = lower.slice(i + 1);
    const hit = names.find((x) => rest.startsWith(x.n) && !/[a-z0-9]/.test(rest.charAt(x.n.length)));
    if (hit) found.add(hit.id);
    i = lower.indexOf("@", i + 1);
  }
  return [...found];
}
export const mentionsMe = (m: Pick<Msg, "mentions">, me: number) => m.mentions === "everyone" || (Array.isArray(m.mentions) && m.mentions.includes(me));

/** A message's words as safe HTML: **bold**, *italic*, ~~struck~~, `code`, links, @names, and line breaks. */
export function msgHtml(text: string, members: readonly Member[] = []): string {
  let h = text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const codes: string[] = [];
  h = h.replace(/`([^`\n]{1,400})`/g, (_, c) => { codes.push(c); return `\u0001${codes.length - 1}\u0001`; });
  h = h.replace(/\bhttps?:\/\/[^\s<]+[^\s<.,:;!?)'"]/g, (u) => `<a href="${u}" target="_blank" rel="noopener noreferrer">${u}</a>`);
  h = h.replace(/\*\*([^*\n]+)\*\*/g, "<b>$1</b>").replace(/(^|[\s(])\*([^*\n]+)\*/g, "$1<i>$2</i>").replace(/~~([^~\n]+)~~/g, "<s>$1</s>");
  const names = members.flatMap((m) => [m.name, m.name.split(" ")[0]]).filter((n) => n.length >= 2).sort((a, b) => b.length - a.length);
  const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/&/g, "&amp;");
  const re = new RegExp(`@(${["team", "channel", "everyone", ...names.map(esc)].join("|")})(?![\\w])`, "gi");
  h = h.replace(re, (m) => `<span class="tc-mention">${m}</span>`);
  h = h.replace(/\u0001(\d+)\u0001/g, (_, i) => `<code>${codes[Number(i)]}</code>`);
  return h.replace(/\n/g, "<br>");
}
/** One line of a message, for lists and notifications. */
/** `max`: 140 in lists; a notification shows up to 600 (shared/notifyPreview.ts, Dec 31, 2026). */
export function preview(m: Pick<Msg, "text" | "files" | "poll" | "meeting" | "deleted" | "subject"> & { call?: CallNote }, max = 140): string {
  if (m.deleted) return "Message deleted";
  if (m.call) return callLine(m.call);
  if (m.poll) return `Poll: ${m.poll.question}`;
  if (m.meeting) return `Meeting: ${m.meeting.title}`;
  const words = (m.subject ? `${m.subject}: ` : "") + m.text.replace(/[*~`]/g, "").replace(/\s+/g, " ").trim();
  if (words) return words.length > max ? `${words.slice(0, max - 1).trimEnd()}…` : words;
  return m.files.length ? `Sent ${m.files.length === 1 ? m.files[0].name : `${m.files.length} files`}` : "";
}

export function cleanPoll(raw: any): Poll | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const question = cleanName(raw.question, 200);
  const options = (Array.isArray(raw.options) ? raw.options : []).map((o: unknown) => cleanName(o, 100)).filter(Boolean).slice(0, CHAT_LIMITS.pollOptions);
  if (!question || options.length < 2) return undefined;
  return { question, options, votes: options.map(() => []), multi: raw.multi === true };
}
/** A vote: one option (switching moves it), or several when the poll allows it (tapping again takes it back). */
export function vote(poll: Poll, who: number, option: number): Poll {
  if (poll.closed || option < 0 || option >= poll.options.length) return poll;
  const had = poll.votes[option]?.includes(who);
  const votes = poll.options.map((_, i) => {
    // One choice: this person's vote comes off every option. Several: only off the one tapped.
    const v = (poll.votes[i] ?? []).filter((x) => x !== who || (poll.multi && i !== option));
    return i === option && !had ? [...v, who] : v;
  });
  return { ...poll, votes };
}
export function toggleReaction(m: Msg, who: number, r: Reaction): Msg {
  const had = m.reactions[r]?.includes(who);
  const next = { ...m.reactions, [r]: had ? (m.reactions[r] ?? []).filter((x) => x !== who) : [...(m.reactions[r] ?? []), who] };
  if (!next[r]?.length) delete next[r];
  return { ...m, reactions: next };
}

/** How many messages from other people came after what this person last read (own messages never count). */
export function unreadIn(msgs: readonly Pick<Msg, "n" | "by" | "deleted">[], readSeq: number, me: number): number {
  let c = 0;
  for (const m of msgs) if (m.n > readSeq && m.by !== me && !m.deleted) c++;
  return c;
}
// ── Calls (TeamCall.tsx, server/teamCall.ts): the browser's own WebRTC, signaled by our server, relayed only by our
// own TURN server. No outside meeting or calling service is ever used or linked (tests/team-chat.test.ts checks). ──
export const CALL_LIMITS = {
  /** People in one call: every person sends to every other, so about 8 is the most that works well. */ people: 8,
  /** A heartbeat this often while in a call… */ heartbeatMs: 15_000,
  /** …and someone not heard from in this long has left. */ staleMs: 45_000,
  /** A 1:1 call rings for this long. */ ringMs: 45_000,
  /** The longest a check for news waits for something to happen. */ pollMs: 25_000,
  /** Sizes of what's passed between people (a connection offer, one network route). */ sdp: 40_000, candidate: 2_000,
  /** How long a TURN login lasts, in seconds (made fresh for each call). */ turnTtl: 3_600,
} as const;
/** How long a call lasted, in words: "less than a minute", "1 min", "12 min", "1 hr 5 min". */
export function callLength(mins: number): string {
  const m = Math.max(0, Math.round(mins));
  if (m < 1) return "less than a minute";
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} hr${m % 60 ? ` ${m % 60} min` : ""}`;
}
/** The words of a call line: "Call started", "Video call started", "Call ended · 12 min", "Missed call". */
export function callLine(c: CallNote): string {
  if (c.kind === "started") return c.video ? "Video call started" : "Call started";
  if (c.missed) return c.video ? "Missed video call" : "Missed call";
  return `Call ended · ${callLength(c.mins ?? 0)}`;
}
export type SignalKind = "offer" | "answer" | "ice";
export const isSignalKind = (k: unknown): k is SignalKind => k === "offer" || k === "answer" || k === "ice";
/** A call's id: 12 letters and digits. */
export const isCallId = (v: unknown): v is string => typeof v === "string" && /^[a-z0-9]{12}$/.test(v);

/** Messages that match a search: every word, in the words, the headline or a file's name. */
export function matches(m: Pick<Msg, "text" | "subject" | "files" | "deleted" | "name">, q: string): boolean {
  if (m.deleted) return false;
  const hay = `${m.subject || ""} ${m.text} ${m.name} ${m.files.map((f) => f.name).join(" ")}`.toLowerCase();
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  return words.length > 0 && words.every((w) => hay.includes(w));
}

/** Top-level messages, and how many replies each has (and who replied). */
export function threads(msgs: readonly Msg[]): { roots: Msg[]; replies: Map<string, Msg[]> } {
  const replies = new Map<string, Msg[]>();
  const roots: Msg[] = [];
  const ids = new Set(msgs.map((m) => m.id));
  for (const m of msgs) {
    if (m.replyTo && ids.has(m.replyTo)) { const l = replies.get(m.replyTo) ?? []; l.push(m); replies.set(m.replyTo, l); }
    else roots.push(m);
  }
  return { roots, replies };
}
/** Merges what changed since last time into what the app has, in order. */
export function mergeMsgs(have: readonly Msg[], changed: readonly Msg[]): Msg[] {
  if (!changed.length) return have as Msg[];
  const map = new Map(have.map((m) => [m.id, m]));
  for (const m of changed) map.set(m.id, m);
  return [...map.values()].sort((a, b) => a.n - b.n);
}
export const fileSize = (b: number) => (b < 1024 ? `${b} B` : b < 1024 * 1024 ? `${Math.round(b / 1024)} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`);
export const isImage = (f: Pick<ChatFile, "type">) => /^image\/(png|jpe?g|gif|webp)$/i.test(f.type);
