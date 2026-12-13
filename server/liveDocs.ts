// Live editing for Docs, Sheets, Slides and Designs (the owner, Dec 13, 2026: "I want live typing"; picked "rebuild
// Docs on a real live engine" and all four apps). Each open file is a Yjs document kept here in memory while anyone
// has it open: every change goes to everyone else in it at once, along with who's there and where their cursor is
// (the y-websocket protocol: sync and awareness). The live copy is saved to the file's storage, so the next person
// picks up where everyone left off; the app also keeps saving the file's ordinary copy (for lists, exports, search).
//
//   POST /api/docs/:id/live?owner=<id>   a one-minute ticket to join (mine, or shared with me)
//   WS   /api/docs/live?ticket=…         the live room
import type { Express, RequestHandler } from "express";
import type { IncomingMessage, Server } from "node:http";
import type { Duplex } from "node:stream";
import { randomBytes } from "node:crypto";
import { WebSocketServer, WebSocket } from "ws";
import * as Y from "yjs";
import * as syncProtocol from "y-protocols/sync";
import * as awarenessProtocol from "y-protocols/awareness";
import * as encoding from "lib0/encoding";
import * as decoding from "lib0/decoding";
import type { DocStore } from "./userDocs";

const MSG_SYNC = 0, MSG_AWARENESS = 1, MSG_SEED = 2, MSG_READONLY = 3;
const SAVE_AFTER_MS = 2000;
export const livePath = (owner: string, id: string) => `${owner}/live/${id}.txt`;

type Access = { kind: string; access: "owner" | "view" | "edit" };
export type LiveDeps = {
  store: DocStore;
  access(me: string, owner: string, id: string): Promise<Access | null>;
};
type Ticket = { me: string; owner: string; id: string; canEdit: boolean; exp: number };
type Conn = { ws: WebSocket; canEdit: boolean; clients: Set<number>; alive: boolean };
type Room = { key: string; owner: string; id: string; doc: Y.Doc; awareness: awarenessProtocol.Awareness; conns: Set<Conn>; seeder: Conn | null; ready: Promise<void>; timer: NodeJS.Timeout | null; closing: boolean };

const send = (c: Conn, data: Uint8Array) => { if (c.ws.readyState === WebSocket.OPEN) try { c.ws.send(data); } catch { /* gone */ } };
const isEmpty = (doc: Y.Doc) => Y.encodeStateAsUpdate(doc).length <= 2;

export function registerLiveDocs(app: Express, auth: RequestHandler, httpServer: Server | null, deps: LiveDeps) {
  const tickets = new Map<string, Ticket>();
  const rooms = new Map<string, Room>();

  app.post("/api/docs/:id/live", auth, async (req: any, res) => {
    const me = req.user?.id ? String(req.user.id) : "";
    if (!me) return res.status(401).json({ message: "Sign in first." });
    const owner = req.query?.owner ? String(req.query.owner) : me;
    if (!/^\d+$/.test(owner)) return res.status(400).json({ message: "That isn't a file." });
    const a = await deps.access(me, owner, String(req.params.id)).catch(() => null);
    if (!a) return res.status(404).json({ message: "This file isn't shared with you anymore." });
    const ticket = randomBytes(18).toString("base64url");
    tickets.set(ticket, { me, owner, id: String(req.params.id), canEdit: a.access !== "view", exp: Date.now() + 60_000 });
    res.set("Cache-Control", "no-store");
    res.json({ ticket, access: a.access });
  });

  /** A file changed some other way (an older app, a restored version, AI): its live copy is dropped. */
  const dropLive = async (owner: string, id: string) => { if (!rooms.has(`${owner}/${id}`)) await deps.store.remove([livePath(owner, id)]).catch(() => {}); };

  async function persist(r: Room) {
    if (r.timer) { clearTimeout(r.timer); r.timer = null; }
    if (isEmpty(r.doc)) return;
    await deps.store.write(livePath(r.owner, r.id), Buffer.from(Y.encodeStateAsUpdate(r.doc)).toString("base64")).catch((e) => console.error("[live-docs] save failed:", e?.message));
  }
  function roomFor(owner: string, id: string): Room {
    const key = `${owner}/${id}`;
    let r = rooms.get(key);
    if (r && !r.closing) return r;
    const doc = new Y.Doc();
    const awareness = new awarenessProtocol.Awareness(doc);
    awareness.setLocalState(null);
    const room: Room = { key, owner, id, doc, awareness, conns: new Set(), seeder: null, timer: null, closing: false, ready: Promise.resolve() };
    room.ready = deps.store.read(livePath(owner, id)).then((raw) => { if (raw) Y.applyUpdate(doc, new Uint8Array(Buffer.from(raw, "base64"))); }).catch(() => {});
    doc.on("update", (update: Uint8Array, origin: unknown) => {
      const e = encoding.createEncoder(); encoding.writeVarUint(e, MSG_SYNC); syncProtocol.writeUpdate(e, update);
      const msg = encoding.toUint8Array(e);
      room.conns.forEach((c) => { if (c !== origin) send(c, msg); });
      if (!room.timer) room.timer = setTimeout(() => void persist(room), SAVE_AFTER_MS);
      if (room.seeder && !isEmpty(doc)) room.seeder = null;
    });
    awareness.on("update", ({ added, updated, removed }: { added: number[]; updated: number[]; removed: number[] }, origin: unknown) => {
      const changed = added.concat(updated, removed);
      const c = origin as Conn | null;
      if (c && room.conns.has(c)) { added.forEach((x) => c.clients.add(x)); removed.forEach((x) => c.clients.delete(x)); }
      const e = encoding.createEncoder(); encoding.writeVarUint(e, MSG_AWARENESS);
      encoding.writeVarUint8Array(e, awarenessProtocol.encodeAwarenessUpdate(awareness, changed));
      const msg = encoding.toUint8Array(e);
      room.conns.forEach((x) => send(x, msg));
    });
    rooms.set(key, room);
    return room;
  }
  /** The first person into an empty file fills it from its saved copy; everyone else waits for that. */
  function offerSeed(r: Room) {
    if (!isEmpty(r.doc) || (r.seeder && r.conns.has(r.seeder))) return;
    const next = Array.from(r.conns).find((c) => c.canEdit) ?? null;
    r.seeder = next;
    if (next) { const e = encoding.createEncoder(); encoding.writeVarUint(e, MSG_SEED); send(next, encoding.toUint8Array(e)); }
  }
  async function join(r: Room, ws: WebSocket, canEdit: boolean) {
    const c: Conn = { ws, canEdit, clients: new Set(), alive: true };
    r.conns.add(c);
    ws.binaryType = "arraybuffer";
    ws.on("pong", () => { c.alive = true; });
    ws.on("message", (raw: ArrayBuffer | Buffer) => {
      try {
        const dec = decoding.createDecoder(new Uint8Array(raw as ArrayBuffer));
        const type = decoding.readVarUint(dec);
        if (type === MSG_SYNC) {
          const e = encoding.createEncoder(); encoding.writeVarUint(e, MSG_SYNC);
          // View only: their step 1 is answered, their changes are never applied.
          if (!c.canEdit) {
            const sub = decoding.readVarUint(dec);
            if (sub === syncProtocol.messageYjsSyncStep1) syncProtocol.writeSyncStep2(e, r.doc, decoding.readVarUint8Array(dec));
          } else syncProtocol.readSyncMessage(dec, e, r.doc, c);
          if (encoding.length(e) > 1) send(c, encoding.toUint8Array(e));
        } else if (type === MSG_AWARENESS) {
          awarenessProtocol.applyAwarenessUpdate(r.awareness, decoding.readVarUint8Array(dec), c);
        }
      } catch (e: any) { console.error("[live-docs] bad message:", e?.message); }
    });
    ws.on("close", () => {
      r.conns.delete(c);
      awarenessProtocol.removeAwarenessStates(r.awareness, Array.from(c.clients), null);
      if (r.seeder === c) { r.seeder = null; offerSeed(r); }
      if (!r.conns.size) {
        r.closing = true;
        void persist(r).finally(() => { if (rooms.get(r.key) === r && !r.conns.size) { rooms.delete(r.key); r.doc.destroy(); } else r.closing = false; });
      }
    });
    await r.ready;
    if (ws.readyState !== WebSocket.OPEN) return;
    if (!canEdit) { const e = encoding.createEncoder(); encoding.writeVarUint(e, MSG_READONLY); send(c, encoding.toUint8Array(e)); }
    // Sync step 1, then who's here.
    const e = encoding.createEncoder(); encoding.writeVarUint(e, MSG_SYNC); syncProtocol.writeSyncStep1(e, r.doc); send(c, encoding.toUint8Array(e));
    const states = Array.from(r.awareness.getStates().keys());
    if (states.length) { const a = encoding.createEncoder(); encoding.writeVarUint(a, MSG_AWARENESS); encoding.writeVarUint8Array(a, awarenessProtocol.encodeAwarenessUpdate(r.awareness, states)); send(c, encoding.toUint8Array(a)); }
    offerSeed(r);
  }

  if (httpServer) {
    const wss = new WebSocketServer({ noServer: true, maxPayload: 8 * 1024 * 1024 });
    httpServer.on("upgrade", (req: IncomingMessage, socket: Duplex, head: Buffer) => {
      let url: URL;
      try { url = new URL(req.url || "", "http://localhost"); } catch { return; }
      if (url.pathname !== "/api/docs/live") return;
      const key = url.searchParams.get("ticket") || "";
      const t = tickets.get(key);
      tickets.delete(key);
      if (!t || t.exp < Date.now()) { try { socket.write("HTTP/1.1 401 Unauthorized\r\nConnection: close\r\nContent-Length: 0\r\n\r\n"); } catch { /* gone */ } socket.destroy(); return; }
      wss.handleUpgrade(req, socket, head, (ws) => void join(roomFor(t.owner, t.id), ws, t.canEdit));
    });
    const honest = setInterval(() => {
      const now = Date.now();
      tickets.forEach((t, k) => { if (t.exp < now) tickets.delete(k); });
      rooms.forEach((r) => r.conns.forEach((c) => { if (!c.alive) { try { c.ws.terminate(); } catch { /* gone */ } return; } c.alive = false; try { c.ws.ping(); } catch { /* gone */ } }));
    }, 25_000);
    honest.unref?.();
  }
  return { dropLive, rooms, join, roomFor };
}
