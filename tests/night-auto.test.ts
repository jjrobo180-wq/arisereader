import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { quickCommand, cleanActions } from "../shared/lifeAssistant";
import { cleanLook } from "../server/accountLook";

const app: any = { apps: [], gallery: [], themes: [], theme: "classic", night: false, plan: "" };

test("Automatic: asked for in the chat, kept on the account, and offered beside Day and Night in every hub", () => {
  for (const q of ["Switch to automatic mode", "automatic mode", "auto dark mode", "match my phone", "night mode automatic"]) assert.deepEqual(quickCommand(q, app), [{ type: "set_night", on: true, auto: true }], q);
  assert.deepEqual(quickCommand("night mode", app), [{ type: "set_night", on: true }]);
  assert.deepEqual(cleanActions([{ type: "set_night", auto: true }] as any).map((a: any) => a.auto), [true]);
  assert.deepEqual(cleanLook({ night: true, auto: true, at: "2026-11-30T00:00:00Z" }), { night: true, auto: true, at: "2026-11-30T00:00:00Z" });
  assert.deepEqual(cleanLook({ night: false, at: "2026-11-30T00:00:00Z" }), { night: false, at: "2026-11-30T00:00:00Z" });
  const look = readFileSync("client/src/lib/sharedLook.ts", "utf8");
  assert.match(look, /export function readNight[\s\S]*if \(nightAuto\(\)\) return systemDark\(\);/);
  assert.match(look, /export function writeNight\([^)]*\) \{\n  set\(AUTO_KEY, "0"\);/, "picking Day or Night turns Automatic off");
  assert.match(look, /prefers-color-scheme: dark[\s\S]*addEventListener\("change"/, "follows the device as it changes");
  for (const hub of ["client/src/pages/AriseTodo.tsx", "client/src/pages/TeacherHub.tsx"]) {
    const s = readFileSync(hub, "utf8");
    assert.match(s, /\["auto", "Automatic", <SunMoon/, hub);
    assert.match(s, /setNightAuto: \(\) => setNightMode\("auto"\)/, hub);
  }
});

test("the chat goes dark in night mode (its own dark colors), and stays light otherwise", () => {
  const chat = readFileSync("client/src/components/LifeAssistant.tsx", "utf8");
  assert.match(chat, /const night = useNight\(hub === "work" \? "work" : "life"\);/);
  assert.match(chat, /\.\.\.\(night \? \{ "data-dark-island": "" \} : \{ "data-light-island": "" \}\)/);
  const css = readFileSync("client/src/index.css", "utf8");
  for (const c of ["section", ".bg-white", ".text-slate-900", ".text-slate-500", ".border-slate-200", ".bg-emerald-50", ".bg-amber-50", "textarea"]) assert.ok(css.includes(`html body [data-dark-island] ${c}`), c);
});
