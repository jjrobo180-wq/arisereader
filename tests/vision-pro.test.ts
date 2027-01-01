// Todo Super App on Apple Vision Pro (native/duo-vision, Dec 13, 2026): a native visionOS app with glass windows, an
// ornament tab bar, windows to place around the room, and look-and-tap check-offs (to-dos, chores, groceries)
// with Undo. Run with: npx tsx --test tests/vision-pro.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { applyLifeTv, applyWorkTv, readTvAction } from "../shared/tvActions";
import { emptyFamily } from "../shared/familyHub";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const day = "2026-12-13", now = "2026-12-13T20:00:00.000Z";
const id = () => "n1";
const withGroceries = () => ({ version: 2, lists: [], tasks: [], family: { ...emptyFamily(), groceries: [
  { id: "g1", name: "Milk", qty: "1 gal", aisle: "Dairy", checked: false },
  { id: "g2", name: "Eggs", qty: "", aisle: "Dairy", checked: false },
] } });

test("groceries check off (and back on, for Undo) from the headset", () => {
  assert.deepEqual(readTvAction({ action: "grocery", id: "g1" }), { action: "grocery", id: "g1" });
  assert.equal(readTvAction({ action: "grocery" }), null);
  let r = applyLifeTv(withGroceries(), { action: "grocery", id: "g1" }, day, now, id);
  assert.ok(!("error" in r)); if ("error" in r) return;
  assert.equal(r.workspace.family.groceries.find((g: any) => g.id === "g1").checked, true);
  assert.equal(r.workspace.family.groceries.find((g: any) => g.id === "g2").checked, false);
  assert.equal(r.message, "Got it: Milk");
  r = applyLifeTv(r.workspace, { action: "grocery", id: "g1" }, day, now, id);
  assert.ok(!("error" in r)); if ("error" in r) return;
  assert.equal(r.workspace.family.groceries.find((g: any) => g.id === "g1").checked, false);
  assert.equal(r.message, "Back on the list: Milk");
  const gone = applyLifeTv(withGroceries(), { action: "grocery", id: "nope" }, day, now, id);
  assert.ok("error" in gone);
  const work = applyWorkTv({ tasks: [] }, { action: "grocery", id: "g1" }, day, now, id);
  assert.deepEqual(work, { error: "WorkHub has no grocery list." });
  // Each grocery on the list carries its id, so it can be checked off.
  assert.match(read("server/tvLink.ts"), /map\(\(g\) => \(\{ id: g\.id, name: g\.name\.slice\(0, 60\)/);
});

test("the visionOS app: glass windows, an ornament tab bar, windows to place around the room, look-and-tap with Undo", () => {
  const app = read("native/duo-vision/DuoVisionApp.swift");
  assert.match(app, /@main\nstruct DuoVisionApp: App/);
  for (const w of ["main", "tasks", "calendar", "groceries"]) assert.match(app, new RegExp(`WindowGroup\\(id: "${w}"\\)`), w);
  // The tab bar (a TabView is an ornament along the window's side on visionOS): Today, Tasks, Calendar, Groceries, You.
  for (const [label, symbol] of [["Today", "sun.max"], ["Tasks", "checklist"], ["Calendar", "calendar"], ["Groceries", "cart"], ["You", "person.crop.circle"]])
    assert.match(app, new RegExp(`\\.tabItem \\{ Label\\("${label}", systemImage: "${symbol}"\\) \\}`), label);
  assert.match(app, /@Environment\(\\\.openWindow\) private var openWindow/);
  assert.match(app, /openWindow\(id: detach\)/);
  assert.match(app, /\.ornament\(attachmentAnchor: \.scene\(\.bottom\)/, "Done … Undo under the window");
  assert.match(app, /Button\("Undo"\)/);
  assert.match(app, /\.glassBackgroundEffect\(/);
  assert.match(app, /\.hoverEffect\(\)/, "rows light up where you look");
  assert.match(app, /\["action": "grocery", "id": gid\]/);
  assert.match(app, /\["action": "chore", "id": c\.id\]/);
  assert.match(app, /\["action": "toggle", "id": t\.id\]/);
  // Sign-in and data are the Apple TV app's (server/tvLink.ts).
  assert.match(app, /\/api\/tv-link\/start/);
  assert.match(app, /"app": "vision"/);
  assert.match(app, /arisetodo\.com\/tv\?code=/);
  for (const p of ["/api/arise-todo/tv", "/api/tv/family", "/api/tv/work", "/api/tv/work/act", "/api/tv/family/act", "/api/arise-todo/tv/act"]) assert.ok(app.includes(`"${p}"`), p);
  assert.match(read("client/src/pages/TvLink.tsx"), /Sign in your Apple TV, Vision Pro or Kindle/);
});

test("its layered icon: a front and a back layer, 1024 px, for visionOS", () => {
  const stack = "native/duo-vision/Assets.xcassets/AppIcon.solidimagestack";
  const layers = JSON.parse(read(`${stack}/Contents.json`)).layers.map((l: any) => l.filename);
  assert.deepEqual(layers, ["Front.solidimagestacklayer", "Back.solidimagestacklayer"]);
  for (const l of ["Front", "Back"]) {
    const set = JSON.parse(read(`${stack}/${l}.solidimagestacklayer/Content.imageset/Contents.json`));
    assert.equal(set.images[0].idiom, "vision");
    assert.ok(existsSync(new URL(`../${stack}/${l}.solidimagestacklayer/Content.imageset/${set.images[0].filename}`, import.meta.url)), l);
  }
});

test("add_companion.rb --kind vision: visionOS 2.0+, xros, device family 7, the iPhone app's bundle id, more than one window", () => {
  const rb = read(".github/scripts/add_companion.rb");
  assert.match(rb, /--kind watch\|tv\|vision/);
  assert.match(rb, /vision = opts\[:kind\] == "vision"/);
  assert.match(rb, /s\["SDKROOT"\] = "xros"/);
  assert.match(rb, /s\["TARGETED_DEVICE_FAMILY"\] = "7"/);
  assert.match(rb, /s\["XROS_DEPLOYMENT_TARGET"\] = "2\.0"/);
  assert.match(rb, /"UIApplicationSupportsMultipleScenes" => true/);
  assert.match(rb, /bundle = opts\[:bundle\] \|\| \(watch \? "#\{opts\[:host\]\}\.watchkitapp" : opts\[:host\]\)/, "one App Store listing");
});

// The name under the icon is "Super App" on every device since Dec 20, 2026 (61c2825b).
test("the signed release adds Vision Pro to the listing, then archives, validates and uploads it like the TV app", () => {
  const wf = read(".github/workflows/arisetodo-signed-release.yml");
  assert.match(wf, /PLATFORM=VISION_OS python3 \.github\/scripts\/add_tvos_platform\.py com\.arisereader\.arisetodo/);
  assert.match(wf, /--kind vision --name DuoVision --display "Super App" --host com\.arisereader\.arisetodo --sources native\/duo-vision\/DuoVisionApp\.swift --assets native\/duo-vision\/Assets\.xcassets/);
  const step = wf.slice(wf.indexOf("- name: Vision Pro build"), wf.indexOf("- name: Remove temporary signing keychain"));
  assert.ok(step.length > 100);
  assert.match(step, /if: env\.VISION_ADDED == '1'/);
  assert.match(step, /continue-on-error: true/, "a Vision Pro problem never holds up the iPhone build");
  assert.match(step, /xcodebuild -downloadPlatform visionOS/);
  assert.match(step, /-scheme DuoVision -configuration Release -destination 'generic\/platform=visionOS'/);
  assert.match(step, /altool --validate-app -f "\$\{IPA\[0\]\}" -t visionos/);
  assert.match(step, /if \[\[ "\$APPROVED_UPLOAD" == "true" \]\]; then\n\s+xcrun altool --upload-app -f "\$\{IPA\[0\]\}" -t visionos/);
  // The same approval as the TV step.
  const tv = wf.slice(wf.indexOf("- name: Apple TV build"), wf.indexOf("- name: Vision Pro build"));
  assert.equal(step.match(/APPROVED_UPLOAD: .*/)?.[0], tv.match(/APPROVED_UPLOAD: .*/)?.[0]);
  assert.match(read(".github/scripts/add_tvos_platform.py"), /platform = os\.environ\.get\("PLATFORM", "TV_OS"\)/);
});

test("Vision Pro goes to App Review: screenshots from its simulator, and the submit script knows visionOS", () => {
  const sim = read(".github/workflows/vision-sim.yml");
  assert.match(sim, /xcodebuild -downloadPlatform visionOS/);
  assert.match(sim, /-sdk xrsimulator -destination 'generic\/platform=visionOS Simulator'/);
  assert.match(sim, /shot 1-today -duoSample YES -visionTab today/);
  const app = read("native/duo-vision/DuoVisionApp.swift");
  assert.match(app, /static let sample = UserDefaults\.standard\.bool\(forKey: "duoSample"\)/);
  assert.match(app, /UserDefaults\.standard\.string\(forKey: "visionTab"\)/);
  const py = read(".github/scripts/app_store_submit.py");
  assert.match(py, /PLATFORM = \(os\.environ\.get\("PLATFORM"\) or "IOS"\)\.strip\(\)\.upper\(\)/);
  assert.ok(!/"filter\[platform\]": "IOS"\}/.test(py.replace('"filter[platform]": "IOS", "limit": 10', "")), "every lookup uses PLATFORM");
  // Since the Apple TV and Mac versions (Dec 16, 2026) the screenshot kind comes from one table by platform.
  assert.match(py, /"VISION_OS": \("vision", "APP_APPLE_VISION_PRO", "Apple Vision Pro", "3840x2160"\)/);
  assert.match(py, /"screenshotDisplayType": SHOTS\[1\]/);
  assert.match(py, /arisetodo\.com\/tv/, "the reviewer is told how the headset signs in");
  assert.match(read(".github/workflows/app-store-submit.yml"), /PLATFORM: \$\{\{ github\.event\.inputs\.platform \|\| 'IOS' \}\}/);
});

test("the sign-in code always shows whole, and violet text on glass is light enough to read (Dec 14, 2026)", () => {
  const app = read("native/duo-vision/DuoVisionApp.swift");
  assert.match(app, /size: 46, weight: \.heavy, design: \.monospaced\)\)\n\s+\.lineLimit\(1\)\.minimumScaleFactor\(0\.5\)/);
  assert.match(app, /Text\("arisetodo\.com\/tv"\)[^\n]*Arise\.violetText/);
});
