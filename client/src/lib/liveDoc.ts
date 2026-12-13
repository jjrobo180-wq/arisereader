// Live editing in the app (server/liveDocs.ts): joins an open file's live room so everyone in it sees each other's
// changes, cursors and names as they happen. Used by Docs (with the Tiptap editor), Sheets, Slides and Designs.
import * as Y from "yjs";
import * as syncProtocol from "y-protocols/sync";
import * as awarenessProtocol from "y-protocols/awareness";
import * as encoding from "lib0/encoding";
import * as decoding from "lib0/decoding";
import { API_BASE } from "@/lib/queryClient";
import { splitShareId } from "@/lib/cloudDocs";

const MSG_SYNC = 0, MSG_AWARENESS = 1, MSG_SEED = 2, MSG_READONLY = 3;
export type LiveStatus = "connecting" | "live" | "offline";
export type LivePerson = { clientId: number; name: string; color: string; you: boolean; where?: string };

const COLORS = ["#2563eb", "#db2777", "#16a34a", "#ea580c", "#7c3aed", "#0891b2", "#ca8a04", "#dc2626"];
export const colorFor = (seed: string | number) => { let h = 0; for (const ch of String(seed)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return COLORS[h % COLORS.length]; };

export class LiveRoom {
  readonly doc = new Y.Doc();
  readonly awareness = new awarenessProtocol.Awareness(this.doc);
  status: LiveStatus = "connecting";
  readOnly = false;
  /** True once the first sync with the server finished (what's on screen is everyone's copy). */
  synced = false;
  private ws: WebSocket | null = null;
  private stopped = false;
  private tries = 0;
  private timer: number | null = null;
  private listeners = new Set<() => void>();
  /** Called when this person is the first one into an empty file: fill it from the saved copy. */
  onSeed: (() => void) | null = null;

  constructor(private fileId: string, private token: string | null, me: { name: string; id: string | number }) {
    this.awareness.setLocalStateField("user", { name: me.name, color: colorFor(me.id) });
    this.doc.on("update", (update: Uint8Array, origin: unknown) => {
      if (origin === this) return;
      const e = encoding.createEncoder(); encoding.writeVarUint(e, MSG_SYNC); syncProtocol.writeUpdate(e, update); this.send(encoding.toUint8Array(e));
    });
    this.awareness.on("update", ({ added, updated, removed }: { added: number[]; updated: number[]; removed: number[] }, origin: unknown) => {
      if (origin !== "local") { this.emit(); if (origin === this) return; }
      const changed = added.concat(updated, removed);
      const e = encoding.createEncoder(); encoding.writeVarUint(e, MSG_AWARENESS);
      encoding.writeVarUint8Array(e, awarenessProtocol.encodeAwarenessUpdate(this.awareness, changed)); this.send(encoding.toUint8Array(e));
    });
    window.addEventListener("online", this.reconnectNow);
    void this.connect();
  }
  private reconnectNow = () => { if (this.status === "offline" && !this.stopped) { this.tries = 0; void this.connect(); } };
  private send(data: Uint8Array) { if (this.ws?.readyState === WebSocket.OPEN) try { this.ws.send(data); } catch { /* reconnects */ } }
  private set(status: LiveStatus) { this.status = status; this.emit(); }
  private emit() { this.listeners.forEach((f) => f()); }
  subscribe(f: () => void) { this.listeners.add(f); return () => { this.listeners.delete(f); }; }

  private async connect() {
    if (this.stopped) return;
    this.set("connecting");
    try {
      const { id, owner } = splitShareId(this.fileId);
      const res = await fetch(`${API_BASE}/api/docs/${id}/live${owner ? `?owner=${owner}` : ""}`, { method: "POST", headers: { ...(this.token ? { Authorization: `Bearer ${this.token}` } : {}) } });
      if (!res.ok) throw new Error(String(res.status));
      const { ticket } = await res.json();
      const base = (API_BASE || window.location.origin).replace(/^http/, "ws");
      const ws = new WebSocket(`${base}/api/docs/live?ticket=${encodeURIComponent(ticket)}`);
      ws.binaryType = "arraybuffer";
      this.ws = ws;
      ws.onopen = () => {
        this.tries = 0; this.set("live");
        const e = encoding.createEncoder(); encoding.writeVarUint(e, MSG_SYNC); syncProtocol.writeSyncStep1(e, this.doc); this.send(encoding.toUint8Array(e));
        const a = encoding.createEncoder(); encoding.writeVarUint(a, MSG_AWARENESS);
        encoding.writeVarUint8Array(a, awarenessProtocol.encodeAwarenessUpdate(this.awareness, [this.doc.clientID])); this.send(encoding.toUint8Array(a));
      };
      ws.onmessage = (ev) => {
        const dec = decoding.createDecoder(new Uint8Array(ev.data as ArrayBuffer));
        const type = decoding.readVarUint(dec);
        if (type === MSG_SYNC) {
          const e = encoding.createEncoder(); encoding.writeVarUint(e, MSG_SYNC);
          const kind = syncProtocol.readSyncMessage(dec, e, this.doc, this);
          if (encoding.length(e) > 1) this.send(encoding.toUint8Array(e));
          if (kind === syncProtocol.messageYjsSyncStep2 && !this.synced) { this.synced = true; this.emit(); }
        } else if (type === MSG_AWARENESS) awarenessProtocol.applyAwarenessUpdate(this.awareness, decoding.readVarUint8Array(dec), this);
        else if (type === MSG_SEED) { this.onSeed?.(); }
        else if (type === MSG_READONLY) { this.readOnly = true; this.emit(); }
      };
      ws.onclose = () => { if (this.ws === ws) { this.ws = null; this.retry(); } };
    } catch { this.retry(); }
  }
  private retry() {
    if (this.stopped) return;
    this.set("offline");
    awarenessProtocol.removeAwarenessStates(this.awareness, Array.from(this.awareness.getStates().keys()).filter((c) => c !== this.doc.clientID), this);
    const wait = Math.min(15000, 600 * 2 ** this.tries++);
    this.timer = window.setTimeout(() => void this.connect(), wait);
  }
  /** Where I am (a cell, a slide, an element), shown to everyone else. */
  setWhere(where: string | null) { this.awareness.setLocalStateField("where", where); }
  people(): LivePerson[] {
    const out: LivePerson[] = [];
    this.awareness.getStates().forEach((st: any, clientId) => { if (st?.user) out.push({ clientId, name: String(st.user.name || "Someone"), color: String(st.user.color || "#64748b"), you: clientId === this.doc.clientID, where: typeof st.where === "string" ? st.where : undefined }); });
    return out;
  }
  destroy() {
    this.stopped = true;
    if (this.timer) window.clearTimeout(this.timer);
    window.removeEventListener("online", this.reconnectNow);
    awarenessProtocol.removeAwarenessStates(this.awareness, [this.doc.clientID], "local");
    try { this.ws?.close(); } catch { /* gone */ }
    this.ws = null;
    this.doc.destroy();
  }
}
