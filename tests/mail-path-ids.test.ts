import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// "%2F" in an address turns into "/" in req.params, and the storage address then folds "u/1/m/../../5/m/x"
// into another account's folder. Mail ids are one name, so a route checks the id before it builds a path.
test("Arise Email checks an email's id (and a file's id) before reading it", () => {
  const src = readFileSync("server/ariseMail.ts", "utf8");
  const one = src.slice(src.indexOf('app.get("/api/mail/m/:id"'), src.indexOf('app.post("/api/mail/update"'));
  assert.ok(one.indexOf("ids([id]).length") > 0 && one.indexOf("ids([id]).length") < one.indexOf("msgPath("), "email id checked before the path");
  const file = src.slice(src.indexOf('app.get("/api/mail/file/:id/:file"'), src.indexOf('app.put("/api/mail/settings"'));
  assert.ok(file.indexOf("ids([fileId]).length") > 0 && file.indexOf("ids([fileId]).length") < file.indexOf("msgPath("), "file id checked before the path");
  const idsRule = /const ids = \(v: unknown\) => .*\/\^\[a-z\]\[\\w-\]\{1,80\}\$\/i/.test(src);
  assert.ok(idsRule, "ids() allows letters, digits, _ and - only");
});

test("an id with a slash or dots is not a mail id", () => {
  const ok = (x: string) => /^[a-z][\w-]{1,80}$/i.test(x);
  assert.equal(ok("d3kf9Ab_x-2"), true);
  assert.equal(ok("../../5/m/x"), false);
  assert.equal(ok("a/b"), false);
  assert.equal(ok("a..b"), false);
});
