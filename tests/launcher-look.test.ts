// Launcher (MenuLook "launcher"), the owner, Dec 29, 2026: theme 3 of the canvas "Fun super app themes" ("a funner
// theme that sells the super app idea", "I want to be able to open the plugin menu on all these as well").
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { MENU_LOOKS, SETUP_LOOKS, cleanLayout, phoneLookOf } from "../shared/hubLayout";
import { folderPreview, launcherFolders, launcherNext } from "../shared/launcher";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("Launcher is a look people can pick, in Customize and in setup, and keeps itself at night", () => {
  assert.equal(MENU_LOOKS.find((l) => l.id === "launcher")?.label, "Launcher");
  assert.ok(SETUP_LOOKS.some((l) => l.id === "launcher"));
  assert.equal(cleanLayout({ menuLook: "launcher" }).menuLook, "launcher");
  assert.equal(phoneLookOf("launcher", false), "launcher");
  assert.equal(phoneLookOf("launcher", true), "launcher");
  assert.ok(existsSync(new URL("../client/public/setup2/look-launcher.webp", import.meta.url)), "setup's picture");
  assert.ok(existsSync(new URL("../client/public/setup-looks/launcher.jpg", import.meta.url)));
});

test("the date card says what's next today", () => {
  const ev = [{ title: "Dentist", date: "2026-12-29", time: "14:00" }, { title: "Lunch", date: "2026-12-29", time: "12:00" }, { title: "Trip", date: "2026-12-29" }, { title: "Later", date: "2026-12-30", time: "09:00" }];
  assert.equal(launcherNext(ev, "2026-12-29", "13:00"), "Dentist at 2:00 PM");
  assert.equal(launcherNext(ev, "2026-12-29", "11:00"), "Lunch at 12:00 PM");
  assert.equal(launcherNext(ev, "2026-12-29", "15:00"), "Trip today");
  assert.equal(launcherNext([], "2026-12-29", "15:00"), null);
});

test("the App Library's folders: Essentials first, no empty ones, three icons and a count when there are more", () => {
  const f = launcherFolders(["tasks"], [{ group: "Money", items: ["a", "b"] }, { group: "Empty", items: [] }]);
  assert.deepEqual(f.map((x) => x.name), ["Essentials", "Money"]);
  assert.deepEqual(folderPreview([1, 2, 3, 4]), { icons: [1, 2, 3, 4], more: 0 });
  assert.deepEqual(folderPreview([1, 2, 3, 4, 5, 6]), { icons: [1, 2, 3], more: 3 });
});

test("Home, the dock and the App Library are in every hub", () => {
  assert.match(read("client/src/pages/AriseTodo.tsx"), /const launcherOn = phoneLook === "launcher" && shown === "home"/);
  assert.match(read("client/src/pages/TeacherHub.tsx"), /if \(phoneLook === "launcher" && noAppOverW\) \{/);
  const bar = read("client/src/components/family-hub/PhoneTabBar.tsx");
  assert.match(bar, /data-phone-bar="launcher"/);
  assert.match(bar, /aria-label="App Library"/);
  const menu = read("client/src/components/family-hub/PhoneLookMenu.tsx");
  assert.match(menu, /if \(look === "launcher"\) \{/);
  assert.match(menu, /aria-label="App Library" className="plm-panel plm-lb-panel"/);
  assert.match(menu, /data-testid="phone-look-folder-open"/);
});
