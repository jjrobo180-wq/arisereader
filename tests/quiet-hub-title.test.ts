// On a computer or an iPad the hub's name opens the hubs, like the phone menu (the owner, Dec 31, 2026).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (f: string) => readFileSync(f, "utf8");

test("the name at the top of the side menu opens a list of every hub, in LifeHub, FamilyHub and WorkHub", () => {
  const c = read("client/src/components/QuietHubTitle.tsx");
  assert.match(c, /onClick=\{\(\) => \(canSwitch \? setOpen\(\(v\) => !v\) : onHome\(\)\)\}/);
  assert.match(c, /<HubSwitch current=\{current\} list \/>/);
  assert.match(c, /e\.key === "Escape"/);
  for (const f of ["client/src/pages/AriseTodo.tsx", "client/src/pages/TeacherHub.tsx"]) {
    const s = read(f);
    assert.match(s, /<div className="quiet-ws-row"><QuietHubTitle /, f);
    assert.doesNotMatch(s, /className="quiet-ws" data-testid="quiet-workspace"/, f); // the old name that only went Home
  }
  const css = read("client/src/quiet-menu.css");
  assert.match(css, /\.quiet-ws-drop \{ position: absolute;/);
  assert.match(css, /\[data-quiet-night\] \.quiet-ws-drop/);
});

test("on a computer, Settings and Sign out (the ⋯ menu) show in every look, Marquee and Spotlight too (Dec 31, 2026)", () => {
  for (const f of ["client/src/pages/AriseTodo.tsx", "client/src/pages/TeacherHub.tsx"]) {
    const s = read(f);
    assert.match(s, /\{\(quiet \|\| \(phoneLook && !spotHome && !spotTasks && !mqHome\)\) && <div className=\{`quiet-page-head/, f);
    assert.match(s, /!spotHome && !spotTasks && !mqHome && (shown === "home"|tab === "overview") && !kitOpen/, f); // their own Home heading stays
  }
});
