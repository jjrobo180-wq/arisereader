import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { plainError, PLAIN_SERVER_ERROR } from "../server/plainError";

test("a route's own sentence for people still shows", () => {
  assert.equal(plainError(new Error("Could not create parent account.")), "Could not create parent account.");
  assert.equal(plainError(new Error("Child account wasn't created")), "Child account wasn't created");
});

test("a crash's own words become one plain line", () => {
  for (const raw of [
    'relation "books" does not exist',
    "Cannot read properties of undefined (reading 'id')",
    "no Resend API key on the site",
    'duplicate key value violates unique constraint "users_pkey"',
    "fetch failed",
    "Unexpected token < in JSON at position 0",
    "connect ECONNREFUSED 127.0.0.1:5432",
    "",
  ]) assert.equal(plainError(new Error(raw)), PLAIN_SERVER_ERROR, raw);
  assert.equal(plainError(undefined), PLAIN_SERVER_ERROR);
  assert.equal(plainError(new Error("fetch failed"), "Could not load the catalog."), "Could not load the catalog.");
});

test("no server route sends a 5xx with its raw error text", () => {
  const raw = /status\(5\d\d\)\.json\(\{[^}]*\b(err|error|e|createErr)\??\.message *(\}|\|\||\+)/;
  const raw2 = /status\(5\d\d\)\.json\(\{ *error: *\(e as Error\)\.message/;
  const bad: string[] = [];
  for (const name of readdirSync("server")) {
    if (!name.endsWith(".ts")) continue;
    readFileSync(`server/${name}`, "utf8").split("\n").forEach((line, i) => {
      if ((raw.test(line) || raw2.test(line)) && !/instanceof|e\?\.status|=== "(busy|auth)"/.test(line)) bad.push(`${name}:${i + 1}`);
    });
  }
  assert.deepEqual(bad, []);
});
