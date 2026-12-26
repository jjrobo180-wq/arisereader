// Dec 25, 2026: every pop-up is the iPhone's own sheet (no web-form look, no jump when the keyboard comes up),
// Arise CRM's sample deals can be left behind, and the Marketplace's "New plugin" opens Plugin Maker.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { emptyCrm, hasSample, sampleCrm, withoutSample } from "../shared/ariseCrm";

const read = (p: string) => readFileSync(p, "utf8");

test("every shared pop-up frame is the native sheet, drawn the iPhone way", () => {
  const frames: [string, RegExp][] = [
    ["client/src/components/teacher-hub/HubModal.tsx", /<NativeSheet[^>]*legacy/],
    ["client/src/components/family-hub/ui.tsx", /<NativeSheet[^>]*legacy inPlace/],
    ["client/src/components/premium-kit/kit.tsx", /<NativeSheet[^>]*legacy inPlace/],
    ["client/src/components/arise-notes/ui.tsx", /<NativeSheet[^>]*legacy inPlace/],
    ["client/src/components/pro/kit.tsx", /<NativeSheet[^>]*legacy/],
    ["client/src/components/office/officeUi.tsx", /<NativeSheet[^>]*legacy/],
    ["client/src/components/quiet-plugin/QuietKit.tsx", /<NativeSheet[^>]*legacy inPlace/],
    ["client/src/components/collab/SharedSection.tsx", /<NativeSheet[^>]*legacy/],
    ["client/src/components/templates/TableView.tsx", /<NativeSheet[^>]*legacy inPlace/],
    ["client/src/components/TeamChat.tsx", /<NativeSheet[^>]*legacy inPlace/],
  ];
  for (const [file, shape] of frames) assert.match(read(file), shape, file);
  // LifeHub and FamilyHub's task sheet is the same one as WorkHub's (Every hub, every time).
  assert.match(read("client/src/pages/AriseTodo.tsx"), /<NativeSheet title=\{saved \? "Details" : "New Task"\}/);
  assert.match(read("client/src/components/teacher-hub/HubTaskEdit.tsx"), /<NativeSheet title=\{task \? "Details" : "New To-do"\}/);
});

test("the sheet fills the phone under the clock and waits for its slide before the keyboard comes up", () => {
  const s = read("client/src/components/NativeSheet.tsx");
  assert.match(s, /h-\[calc\(100dvh-max\(0\.75rem,var\(--sat/, "full height, so the keyboard can't push it up");
  assert.match(s, /animationend/);
  assert.match(s, /document\.activeElement\.matches\("input, textarea, select"\)/, "a box React focused waits too");
  assert.match(s, /legacy \? "ios-form" : ""/);
  const css = read("client/src/index.css");
  assert.match(css, /\.ios-form input:not\(\[type="checkbox"\]\)/);
  assert.match(css, /\.ios-form input:focus, \.ios-form select:focus, \.ios-form textarea:focus \{ box-shadow: none !important/);
});

test("CRM: sample deals go, what you added stays", () => {
  const today = "2026-12-25";
  const sample = sampleCrm(today, "2026-12-25T12:00:00.000Z");
  assert.equal(hasSample(sample), true);
  assert.equal(hasSample(emptyCrm()), false);
  const mine = { ...sample, deals: [...sample.deals, { ...sample.deals[0], id: "mk3x9a1b2c", title: "My deal", contactId: "sc1" }], tasks: [...sample.tasks, { ...sample.tasks[0], id: "mk3x9a1b2d", text: "Call Ana", dealId: "sd1" }] };
  const left = withoutSample(mine);
  assert.equal(hasSample(left), false);
  assert.deepEqual(left.deals.map((d) => d.title), ["My deal"]);
  assert.equal(left.deals[0].contactId, "", "no link to a sample contact that's gone");
  assert.deepEqual(left.tasks.map((t) => [t.text, t.dealId]), [["Call Ana", ""]]);
  assert.equal(left.meetings.length, 0);
  const app = read("client/src/components/crm/CrmApp.tsx"), phone = read("client/src/components/crm/CrmPhone.tsx");
  assert.match(app, /data-testid="crm-start-own">Start Fresh/);
  assert.match(phone, /p\.demo && p\.onStartOwn && <SampleBanner/);
});

test("Marketplace: New plugin opens Plugin Maker, not the old form", () => {
  const s = read("client/src/components/plugin-store/CreatorStudio.tsx");
  assert.match(s, /lazy\(\(\) => import\("@\/components\/plugin-maker\/MakerApp"\)\)/);
  assert.match(s, /onClick=\{\(\) => setMaking\(true\)\}[^>]*data-testid="creator-new"/);
  assert.doesNotMatch(s, /setEditing\(\{ def: blank\("checklist"\)/);
});
