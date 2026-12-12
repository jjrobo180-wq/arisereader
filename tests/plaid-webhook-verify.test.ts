// Plaid's webhooks are checked before Arise acts on them (Dec 12, 2026, from the safety audit): anyone could post to
// /api/bank/webhook. Plaid signs each one with a JWT in the Plaid-Verification header.
// Run with: npx tsx --test tests/plaid-webhook-verify.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { readFileSync } from "node:fs";
import { memoryMailStore } from "../server/ariseMail";
import { verifyPlaidWebhook, type BankDeps, type PlaidConfig } from "../server/plaidBank";

const NOW = Date.parse("2026-12-12T13:40:00Z");
const b64url = (b: Buffer | string) => Buffer.from(b).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const plaidKey = crypto.generateKeyPairSync("ec", { namedCurve: "P-256" });
const otherKey = crypto.generateKeyPairSync("ec", { namedCurve: "P-256" });
const jwk = plaidKey.publicKey.export({ format: "jwk" }) as crypto.JsonWebKey;

function jwt(body: string, o: { kid?: string; alg?: string; iat?: number; key?: crypto.KeyObject } = {}) {
  const head = b64url(JSON.stringify({ alg: o.alg ?? "ES256", kid: o.kid ?? "k1", typ: "JWT" }));
  const claims = b64url(JSON.stringify({ iat: o.iat ?? Math.floor(NOW / 1000) - 10, request_body_sha256: crypto.createHash("sha256").update(body).digest("hex") }));
  const sig = crypto.sign("sha256", Buffer.from(`${head}.${claims}`), { key: o.key ?? plaidKey.privateKey, dsaEncoding: "ieee-p1363" });
  return `${head}.${claims}.${b64url(sig)}`;
}
function deps() {
  const asked: string[] = [];
  const d: BankDeps = {
    store: memoryMailStore(), key: Buffer.alloc(32, 3), appUrl: "https://arisetodo.com", getSetting: async () => null, saveSetting: async () => undefined, now: () => NOW,
    fetch: (async (url: string, init: any) => {
      assert.equal(new URL(url).pathname, "/webhook_verification_key/get");
      const kid = JSON.parse(init.body).key_id;
      asked.push(kid);
      const expired = kid === "old" ? 1700000000 : null;
      return new Response(JSON.stringify({ key: { ...jwk, alg: "ES256", kid, use: "sig", created_at: 1700000000, expired_at: expired } }), { status: 200 });
    }) as any,
  };
  return { d, asked };
}
const cfg: PlaidConfig = { clientId: "abc123abc123", secret: "secret123secret123", env: "sandbox" };
const body = JSON.stringify({ webhook_type: "TRANSACTIONS", webhook_code: "SYNC_UPDATES_AVAILABLE", item_id: "item1" });

test("a webhook Plaid signed is accepted, and Plaid's key is asked for once", async () => {
  const { d, asked } = deps();
  assert.equal(await verifyPlaidWebhook(d, cfg, jwt(body, { kid: "fresh1" }), Buffer.from(body)), true);
  assert.equal(await verifyPlaidWebhook(d, cfg, jwt(body, { kid: "fresh1" }), Buffer.from(body)), true);
  assert.deepEqual(asked, ["fresh1"]);
});

test("anything else is refused: no header, another body, an old message, another key, no algorithm, an expired key", async () => {
  const { d } = deps();
  const raw = Buffer.from(body);
  assert.equal(await verifyPlaidWebhook(d, cfg, "", raw), false);
  assert.equal(await verifyPlaidWebhook(d, cfg, jwt(body, { kid: "k2" }), Buffer.from(body.replace("item1", "item2"))), false, "the body was changed");
  assert.equal(await verifyPlaidWebhook(d, cfg, jwt(body, { kid: "k3", iat: Math.floor(NOW / 1000) - 600 }), raw), false, "older than 5 minutes");
  assert.equal(await verifyPlaidWebhook(d, cfg, jwt(body, { kid: "k4", key: otherKey.privateKey }), raw), false, "not signed with Plaid's key");
  assert.equal(await verifyPlaidWebhook(d, cfg, jwt(body, { kid: "k5", alg: "none" }), raw), false);
  assert.equal(await verifyPlaidWebhook(d, cfg, jwt(body, { kid: "old" }), raw), false, "Plaid says the key has expired");
  assert.equal(await verifyPlaidWebhook(d, cfg, "a.b.c", raw), false);
});

test("the webhook route checks the signature before it syncs anything", () => {
  const server = readFileSync("server/plaidBank.ts", "utf8");
  const route = server.slice(server.indexOf('app.post("/api/bank/webhook"'));
  assert.ok(route.indexOf("verifyPlaidWebhook(") > 0 && route.indexOf("verifyPlaidWebhook(") < route.indexOf("syncItem("));
  assert.match(route, /res\.status\(401\)/);
  assert.match(readFileSync("server/index.ts", "utf8"), /req\.rawBody = buf;/, "the exact body Plaid signed is kept");
});
