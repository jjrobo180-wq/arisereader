// WorkHub's first load can't hang on "Opening your Arise WorkHub…" for good (Dec 4, 2026).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { openWithTimeLimit } from "../client/src/lib/openWithTimeLimit";

const hang = (calls: { n: number }) => (_u: string, init: RequestInit) => { calls.n++; return new Promise<Response>((_r, reject) => init.signal!.addEventListener("abort", () => reject(new Error("aborted")))); };

test("a load that never answers is given up on, tried three times, then fails with a clear message", async () => {
  const calls = { n: 0 };
  await assert.rejects(openWithTimeLimit("/x", {}, () => true, 20, 3, hang(calls)), /didn't answer/);
  assert.equal(calls.n, 3);
});

test("a load that answers on a later try opens the hub", async () => {
  const calls = { n: 0 }, stuck = hang(calls);
  const res = await openWithTimeLimit("/x", {}, () => true, 20, 3, (u, i) => (calls.n < 1 ? stuck(u, i) : Promise.resolve(new Response("ok"))));
  assert.equal(await res.text(), "ok");
});

test("leaving the hub stops the tries", async () => {
  const calls = { n: 0 };
  await assert.rejects(openWithTimeLimit("/x", {}, () => false, 20, 3, hang(calls)));
  assert.equal(calls.n, 1);
});

test("WorkHub's first load uses it", () => {
  assert.match(readFileSync("client/src/components/teacher-hub/useHubWorkspace.ts", "utf8"), /openWithTimeLimit\(wsUrl, \{ headers: authHeaders\(token\), cache: "no-store" \}, live\)/);
});
