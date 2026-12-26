// Live editing (server/liveDocs.ts): two people in one file see each other's changes at once; a viewer can't change
// it; the first one into an empty file is asked to fill it; the live copy is saved for next time.
import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import express, { type RequestHandler } from "express";
import WebSocket from "ws";
import * as Y from "yjs";
import * as syncProtocol from "y-protocols/sync";
import * as encoding from "lib0/encoding";
import * as decoding from "lib0/decoding";
import { registerLiveDocs, livePath } from "../server/liveDocs";
import type { DocStore } from "../server/userDocs";

async function setup() {
  const map = new Map<string, string>();
  const store: DocStore = { read: async (p) => map.get(p) ?? null, write: async (p, b) => { map.set(p, b); }, remove: async (ps) => { ps.forEach((p) => map.delete(p)); }, list: async () => [] };
  const app = express(); app.use(express.json());
  const auth: RequestHandler = (req: any, _res, next) => { req.user = { id: req.header("x-test-user") }; next(); };
  const server = createServer(app);
  registerLiveDocs(app, auth, server, { store, access: async (me, owner, id) => (id !== "doc123" ? null : me === owner ? { kind: "doc", access: "owner" } : me === "2" ? { kind: "doc", access: "edit" } : me === "3" ? { kind: "doc", access: "view" } : null) });
  await new Promise<void>((r) => server.listen(0, r));
  const port = (server.address() as any).port;
  const connect = async (user: string) => {
    const t = await fetch(`http://127.0.0.1:${port}/api/docs/doc123/live?owner=1`, { method: "POST", headers: { "x-test-user": user } });
    if (t.status !== 200) return { status: t.status } as any;
    const { ticket, access } = await t.json() as any;
    const doc = new Y.Doc(); const got: number[] = [];
    const ws = new WebSocket(`ws://127.0.0.1:${port}/api/docs/live?ticket=${ticket}`); ws.binaryType = "arraybuffer";
    ws.on("message", (raw: ArrayBuffer) => {
      const dec = decoding.createDecoder(new Uint8Array(raw)); const type = decoding.readVarUint(dec); got.push(type);
      if (type === 0) { const e = encoding.createEncoder(); encoding.writeVarUint(e, 0); syncProtocol.readSyncMessage(dec, e, doc, "server"); if (encoding.length(e) > 1) ws.send(encoding.toUint8Array(e)); }
    });
    doc.on("update", (u: Uint8Array, origin: unknown) => { if (origin === "server") return; const e = encoding.createEncoder(); encoding.writeVarUint(e, 0); syncProtocol.writeUpdate(e, u); ws.send(encoding.toUint8Array(e)); });
    await new Promise((r) => ws.once("open", r));
    const e = encoding.createEncoder(); encoding.writeVarUint(e, 0); syncProtocol.writeSyncStep1(e, doc); ws.send(encoding.toUint8Array(e));
    return { status: 200, access, doc, ws, got, text: () => doc.getText("t").toString() };
  };
  return { connect, map, close: () => server.close() };
}
const wait = (ms = 150) => new Promise((r) => setTimeout(r, ms));

test("two people type into one file and see each other's letters at once", async () => {
  const { connect, map, close } = await setup();
  try {
    assert.equal((await connect("9")).status, 404, "not shared with them");
    const ann = await connect("1"); await wait();
    assert.ok(ann.got.includes(2), "the first one into an empty file is asked to fill it");
    ann.doc.getText("t").insert(0, "Hello"); await wait();
    const ben = await connect("2"); await wait();
    assert.equal(ben.text(), "Hello");
    assert.ok(!ben.got.includes(2), "a file that already has something isn't filled again");
    ben.doc.getText("t").insert(5, " world"); ann.doc.getText("t").insert(0, ">"); await wait();
    assert.equal(ann.text(), ">Hello world"); assert.equal(ben.text(), ">Hello world");
    // A viewer sees it but can't change it.
    const cara = await connect("3"); await wait();
    assert.equal(cara.access, "view"); assert.equal(cara.text(), ">Hello world"); assert.ok(cara.got.includes(3));
    cara.doc.getText("t").insert(0, "X"); await wait();
    assert.equal(ann.text(), ">Hello world");
    // Everyone leaves: the live copy is kept, and the next person gets it back.
    ann.ws.close(); ben.ws.close(); cara.ws.close(); await wait(300);
    assert.ok(map.get(livePath("1", "doc123")));
    const again = await connect("1"); await wait();
    assert.equal(again.text(), ">Hello world"); again.ws.close(); await wait();
  } finally { close(); }
});

test("Docs is a live editor: a shared document joins its live room with everyone's cursors; mine alone stays as it was", async () => {
  const { readFileSync } = await import("node:fs");
  const docs = readFileSync("client/src/components/office/DocsEditor.tsx", "utf8");
  const tip = readFileSync("client/src/components/office/docsTiptap.ts", "utf8");
  assert.match(docs, /const live = doc\.shared && !lock\.locked;/);
  assert.match(docs, /new LiveRoom\(id, token,/);
  assert.match(docs, /<EditorContent editor=\{editor\}/);
  assert.doesNotMatch(docs, /contentEditable suppressContentEditableWarning/);
  assert.match(tip, /Collaboration\.configure\(\{ document: live\.room\.doc, field: "default" \}\)/);
  assert.match(tip, /CollaborationCaret\.configure/);
  // The saved HTML stays what Docs always kept: checklists, page breaks and handwriting.
  assert.match(tip, /\["ul", mergeAttributes\(HTMLAttributes, \{ "data-check": "" \}\), 0\]/);
  assert.match(tip, /\["div", \{ "data-page-break": "" \}\]/);
  assert.match(tip, /"data-ink": a\.ink/);
  const lib = readFileSync("client/src/lib/cloudDocs.ts", "utf8");
  assert.match(lib, /force: force \|\| liveRef\.current, \.\.\.\(liveRef\.current \? \{ live: true \} : \{\}\)/);
});
