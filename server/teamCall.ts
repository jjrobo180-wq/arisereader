// Calls in Arise Chat: who's in each call, and the messages people's browsers pass to each other to connect
// (offer/answer and network routes, "ICE candidates"). The browsers then talk directly with WebRTC, or through our
// own TURN server (deploy/turn) when a school or phone network is in the way. No outside calling service is used.
//
// Kept in memory: a call only matters while it's happening, and the routes in server/teamChat.ts check sign-in and
// "you're in this chat" before anything here runs. One server holds all calls (as it holds typing and presence).
import { createHmac } from "node:crypto";
import { CALL_LIMITS } from "../shared/teamChat";

/** `rec`: recording the call for notes with Arise Notetaker, shown to everyone in the call. */
export type CallPeer = { id: number; name: string; joinedAt: number; seen: number; mic: boolean; cam: boolean; screen: boolean; rec?: boolean };
export type Call = {
  id: string; conv: string; startedAt: number; startedBy: { id: number; name: string }; video: boolean;
  peers: Map<number, CallPeer>;
  /** Everyone who was in it at some point (a 1:1 call nobody answered is a missed call). */ everyone: Set<number>;
  /** People a 1:1 call is ringing, until when. */ ringing: Map<number, number>;
  dm: boolean; hub: string; title: string;
};
export type CallEvent = {
  n: number; at: number; conv: string; callId: string;
  kind: "ring" | "ring-stop" | "join" | "leave" | "state" | "end" | "declined" | "offer" | "answer" | "ice";
  from?: number; name?: string; data?: unknown; video?: boolean; hub?: string; title?: string;
};
export type CallView = { id: string; startedAt: string; video: boolean; startedBy: string; people: { id: number; name: string; mic: boolean; cam: boolean; screen: boolean; rec: boolean }[] };

/** The calls happening now, and each person's queue of news (long-polled by GET /api/team-chat/rtc/poll). */
export class CallHub {
  calls = new Map<string, Call>();
  private queues = new Map<number, CallEvent[]>();
  private waiters = new Map<number, Set<() => void>>();
  private seq = 0;
  constructor(private nowMs: () => number) {}

  view(c: Call | undefined): CallView | null {
    if (!c) return null;
    return { id: c.id, startedAt: new Date(c.startedAt).toISOString(), video: c.video, startedBy: c.startedBy.name,
      people: [...c.peers.values()].map((p) => ({ id: p.id, name: p.name, mic: p.mic, cam: p.cam, screen: p.screen, rec: !!p.rec })) };
  }
  /** News for one person. */
  push(to: number, ev: Omit<CallEvent, "n" | "at">) {
    const q = this.queues.get(to) ?? [];
    q.push({ ...ev, n: ++this.seq, at: this.nowMs() });
    // Only recent news is kept: what's older than two minutes, or past the newest 300, is gone.
    const cut = this.nowMs() - 120_000;
    while (q.length && (q.length > 300 || q[0].at < cut)) q.shift();
    this.queues.set(to, q);
    for (const wake of this.waiters.get(to) ?? []) wake();
  }
  /** Everyone in a call but one person. */
  tell(c: Call, except: number, ev: Omit<CallEvent, "n" | "at" | "conv" | "callId">) {
    for (const id of c.peers.keys()) if (id !== except) this.push(id, { ...ev, conv: c.conv, callId: c.id });
  }
  /** The newest news number (a new listener starts from here). */
  get latest() { return this.seq; }
  /** News for this person after `since`, waiting up to `waitMs` for some to come. */
  async poll(user: number, since: number, waitMs: number): Promise<{ events: CallEvent[]; n: number }> {
    const take = () => (this.queues.get(user) ?? []).filter((e) => e.n > since);
    let events = take();
    if (!events.length && waitMs > 0) {
      await new Promise<void>((done) => {
        const set = this.waiters.get(user) ?? new Set();
        const finish = () => { clearTimeout(t); set.delete(finish); if (!set.size) this.waiters.delete(user); done(); };
        const t = setTimeout(finish, waitMs);
        set.add(finish);
        this.waiters.set(user, set);
      });
      events = take();
    }
    return { events, n: events.length ? events[events.length - 1].n : Math.max(since, 0) };
  }
}

/** Every outside meeting or calling service, and public STUN/TURN servers: never used, never linked, never configured. */
export const OUTSIDE_CALL_HOSTS = /(google\.com|googleapis|gstatic|jit\.si|jitsi|zoom\.us|zoom\.com|whereby|daily\.co|twilio|agora|livekit|webex|teams\.microsoft|teams\.live|skype|vonage|tokbox|xirsys|metered\.ca|stunprotocol|voipbuster|ekiga|cloudflare)/i;

/**
 * The servers a browser uses to find a way to connect: our own STUN/TURN server only (TURN_URLS, e.g.
 * "turn:turn.arisetodo.com:3478?transport=udp,turn:turn.arisetodo.com:3478?transport=tcp,turns:turn.arisetodo.com:5349"),
 * with a TURN login that our server makes and that expires (coturn's "use-auth-secret": the user name is the expiry
 * time, the password an HMAC of it with TURN_SECRET, which coturn also knows). Nothing set: no servers (calls still
 * connect when both people can reach each other directly). An outside server in TURN_URLS is refused.
 */
export function iceServersFor(userId: number, nowMs: number, env: { TURN_URLS?: string; TURN_SECRET?: string; TURN_TTL?: string } = process.env) {
  const urls = String(env.TURN_URLS || "").split(/[,\s]+/).map((u) => u.trim()).filter(Boolean)
    .filter((u) => /^(stun|turns?):[a-z0-9.-]+(:\d{1,5})?(\?transport=(udp|tcp))?$/i.test(u) && !OUTSIDE_CALL_HOSTS.test(u)).slice(0, 8);
  const secret = String(env.TURN_SECRET || "");
  const ttl = Math.max(300, Math.min(86_400, Number(env.TURN_TTL) || CALL_LIMITS.turnTtl));
  const stun = urls.filter((u) => u.startsWith("stun:"));
  const turn = urls.filter((u) => /^turns?:/.test(u));
  const servers: { urls: string[]; username?: string; credential?: string }[] = [];
  // Our TURN server also answers STUN on the same port, so a turn: host is a stun: host too.
  const stunFromTurn = [...new Set(turn.filter((u) => u.startsWith("turn:")).map((u) => `stun:${u.slice(5).split("?")[0]}`))];
  const allStun = [...new Set([...stun, ...stunFromTurn])];
  if (allStun.length) servers.push({ urls: allStun });
  let relay = false, expires = 0;
  if (turn.length && secret.length >= 16) {
    expires = Math.floor(nowMs / 1000) + ttl;
    const username = `${expires}:arise${userId}`;
    const credential = createHmac("sha1", secret).update(username).digest("base64");
    servers.push({ urls: turn, username, credential });
    relay = true;
  }
  return { iceServers: servers, relay, expires: expires ? new Date(expires * 1000).toISOString() : null };
}
