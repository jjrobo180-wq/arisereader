// Arise Podcasts in the car from Todo Super App (CarPlay, native/arise-carplay).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { emptyEarshot } from "../shared/earshot";
import { carPlayLibrary } from "../podscroll/carplay";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("the car is signed in as the To Do account when there is one", () => {
  const es = emptyEarshot();
  const withAuth = carPlayLibrary(es, { api: "https://arisetodo.com", device: "d".repeat(24), session: "", auth: "tok", spots: {} }) as Record<string, unknown>;
  assert.equal(withAuth.auth, "tok");
  const podster = carPlayLibrary(es, { api: "https://arisereader.onrender.com", device: "d".repeat(24), session: "s", spots: {} }) as Record<string, unknown>;
  assert.equal("auth" in podster, false, "Podster's own app sends no To Do sign-in");
});

test("the To Do iPhone app has CarPlay and hands Arise Podcasts' library to it", () => {
  assert.match(read("arisetodo/ios-app/package.json"), /"arise-carplay": "file:\.\.\/\.\.\/native\/arise-carplay"/);
  const duo = read("client/src/components/super-apps/PodsterInDuo.tsx");
  assert.match(duo, /installCarPlay\(\{[^}]*auth: \(\) => tokenRef\.current/);
  assert.match(duo, /car\.current\?\.publish\(\)/);
});

test("the build adds the car's scene, and the entitlement only when the profile has it", () => {
  const wf = read(".github/workflows/arisetodo-signed-release.yml");
  assert.match(wf, /configure-carplay\.py ios\/App\/App\/Info\.plist\n/);
  assert.match(wf, /CARPLAY_AUDIO \|\| true/);
  assert.match(wf, /Print :Entitlements:com\.apple\.developer\.carplay-audio'[^\n]*\n\s+python3 podscroll\/ios-app\/configure-carplay\.py [^\n]*--entitlements "\$ENT"/);
});

test("inside To Do the car's player is Arise Podcasts and leaves the watch link to the To Do watch app", () => {
  const dir = "native/arise-carplay/ios/Sources/AriseCarPlayPlugin/";
  const core = read(dir + "PodCore.swift");
  assert.match(core, /hasPrefix\("com\.arisereader\.arisetodo"\)/);
  assert.match(core, /"Arise Podcasts" : "Podster"/);
  assert.match(core, /forHTTPHeaderField: "Authorization"/);
  const plugin = read(dir + "AriseCarPlayPlugin.swift");
  assert.match(plugin, /if !PodBrand\.inToDo \{ PodLink\.shared\.start\(\) \}/);
  assert.match(plugin, /if !PodBrand\.inToDo \{ PodLink\.shared\.sendLibrary\(raw\) \}/);
  assert.doesNotMatch(read(dir + "PodCarPlayScene.swift"), /"Open Podster on your phone/);
});

test("opening Podcasts again reuses the one link to the car", () => {
  const src = read("podscroll/carplay.ts");
  assert.match(src, /source = given;\n\s+if \(installed\) return installed;/);
});
