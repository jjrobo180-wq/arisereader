// A shared plugin opens the Plugin Store on that plugin, not the Arise Apps list (the owner, Dec 12, 2026).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { TODO_APP_STORE_URL, sharedNotifyUrl, storePluginForShared } from "../shared/sharedStoreLink";

test("one shared app opens its plugin in the store; anything else opens Linked profiles", () => {
  assert.equal(storePluginForShared("life:grocery")?.id, "life-kitchen");
  assert.equal(sharedNotifyUrl(["life:grocery"], "Sam"), "/#/lifehub?go=store&plugin=life-kitchen&by=Sam");
  assert.equal(sharedNotifyUrl(["life:grocery", "life:recipes"], "Sam"), "/#/lifehub?go=linked");
  assert.equal(sharedNotifyUrl(["nope"], "Sam"), "/#/lifehub?go=linked");
  assert.equal(sharedNotifyUrl(["life:grocery"], "A&B"), "/#/lifehub?go=store&plugin=life-kitchen&by=A%26B");
});

test("no share notification opens the Arise Apps list any more", () => {
  for (const f of ["server/profileLinks.ts", "server/routes.ts"]) assert.doesNotMatch(readFileSync(f, "utf8"), /#\/pro\?hub=life/);
  assert.match(readFileSync("server/profileLinks.ts", "utf8"), /sharedNotifyUrl\(ids, owner\)/);
});

test("LifeHub opens the store on the shared plugin and the plugin's page says who shared it", () => {
  const life = readFileSync("client/src/pages/AriseTodo.tsx", "utf8");
  assert.match(life, /if \(go === "store"\) \{/);
  const store = readFileSync("client/src/components/plugin-store/PluginStore.tsx", "utf8");
  assert.match(store, /data-testid="plugin-detail-shared"/);
  assert.match(store, /we brought you here to add it/);
});

test("the invite email says it's guiding them to download the app, with the real App Store link", () => {
  const links = JSON.parse(readFileSync("client/public/app-links.json", "utf8"));
  assert.equal(TODO_APP_STORE_URL, links.todo);
  assert.match(readFileSync("server/routes.ts", "utf8"), /This email guides you to download it/);
});
