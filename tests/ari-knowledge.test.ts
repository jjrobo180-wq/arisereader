// Ari's knowledge base and its "ask before removing" guard (Dec 13, 2026; shared/ariKnowledge.ts, server/lifeAssistant.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { guideTopics, guideFor, guideIndex, guideLooks } from "../shared/ariKnowledge";
import { PLUGINS, RETIRED_IDS } from "../shared/pluginStore";
import { PLANS } from "../shared/plans";
import { ALL_ACCESS } from "../shared/allAccess";
import { FREE_APPS, FREE_AI_TRIES } from "../shared/todoPlan";
import { isRemoval, readAnswer, removalAsked } from "../shared/lifeAssistant";
const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("every plugin in the Plugin Store has a guide topic, made from its own store entry", () => {
  const topics = guideTopics();
  assert.equal(new Set(topics.map((t) => t.id)).size, topics.length, "topic ids are unique");
  for (const p of PLUGINS) {
    if (RETIRED_IDS.has(p.id) || (p.teacherOnly && p.hub !== "work")) continue;
    const t = topics.find((x) => x.title === p.name && x.text.includes(p.tagline) && x.text.includes(p.description.slice(0, 60).replace(/\s+/g, " ")));
    assert.ok(t, `${p.id} (${p.name}) has a topic with its own tagline and description`);
  }
  for (const t of topics) assert.match(t.id, /^[a-z0-9-]{1,48}$/, t.id);
  assert.ok(guideIndex().split("\n").length > topics.length);
  const looks = guideLooks();
  assert.ok(looks.guide && looks["guide.plans"]);
});

test("prices and limits come from the numbers billing uses, never typed in", () => {
  const plans = guideTopics().find((t) => t.id === "plans")!.text;
  assert.ok(plans.includes(`$${PLANS.allAccess.monthlyCents / 100} a month`), plans);
  assert.ok(plans.includes(`up to ${FREE_APPS} plugins`));
  assert.ok(plans.includes(`${FREE_AI_TRIES} tries`));
  assert.ok(plans.includes(`${ALL_ACCESS.trialDays}-day free trial`));
  assert.ok(plans.includes(`${ALL_ACCESS.storageGb} GB`));
  for (const p of PLUGINS.filter((x) => x.premium && !RETIRED_IDS.has(x.id))) {
    const t = guideTopics().find((x) => x.title === p.name)!;
    assert.match(t.text, /Paid add-on: \$[\d.]+ a month/, p.id);
  }
  const src = read("shared/ariKnowledge.ts");
  assert.doesNotMatch(src.replace(/\/\/.*$/gm, ""), /\$\d/, "no dollar amount is written by hand");
});

test("questions find the right topics", () => {
  const ids = (q: string) => guideFor(q).map((t) => t.id);
  assert.deepEqual(ids("how much is unlimited?"), ["plans"]);
  assert.ok(ids("what does arise local do").includes("p-local"));
  assert.ok(ids("can I share my grocery list with my wife").includes("sharing"));
  assert.ok(ids("turn off email notifications for promotions").includes("notifications"));
  assert.ok(ids("what can arise design do").includes("p-office-design"));
  assert.deepEqual(ids("what's the capital of France"), []);
  assert.deepEqual(ids("money for fun?"), [], "about their own money, not the Money plugin");
  assert.deepEqual(ids("I spent 20 on lunch"), []);
  assert.ok(guideFor("plugins plugin store add a plugin themes dark mode price sharing", 4).length <= 4);
});

test("the guide's menu names are the app's real ones", () => {
  const menu = read("client/src/components/HubMoreMenu.tsx");
  const text = guideTopics().filter((t) => !t.id.startsWith("p-")).map((t) => t.text).join(" ");
  for (const m of text.match(/\.\.\. > ([A-Z][\w &]+?)(?= \(| holds| can| links|:|\.|,)/g) || []) {
    const label = m.replace("... > ", "").trim();
    assert.ok(menu.includes(`label: "${label}"`), `"${label}" is in the ... menu`);
  }
});

test("Ari answers about the app from the guide, and can look topics up", () => {
  const sys = read("shared/lifeAssistant.ts");
  assert.match(sys, /answered ONLY from the Arise guide/);
  assert.match(sys, /If the guide doesn't\s+cover it, say plainly you're not sure/);
  assert.deepEqual(readAnswer('{"reply":"x","look":["guide.p-local","guide","guide.x;drop","money"]}').look, ["guide.p-local", "guide", "money"]);
  const srv = read("server/lifeAssistant.ts");
  assert.match(srv, /Object\.assign\(more, guideLooks\(\)\)/);
  assert.match(srv, /!k\.startsWith\("guide"\)/, "the app can't send its own guide");
  assert.match(srv, /guideFor\(lastText\)/);
});

test("nothing is removed unless they asked", () => {
  assert.ok(isRemoval({ type: "remove_task" })); assert.ok(isRemoval({ type: "remove_plugin" })); assert.ok(isRemoval({ type: "data_remove" }));
  assert.ok(isRemoval({ type: "app", do: "remove_item" })); assert.ok(!isRemoval({ type: "app", do: "add" })); assert.ok(!isRemoval({ type: "add_task" }));
  assert.ok(removalAsked("delete the dentist task"));
  assert.ok(removalAsked("I didn't eat the cookie"));
  assert.ok(removalAsked("yes", "Want me to remove the Chores plugin?"));
  assert.ok(!removalAsked("yes", "Want me to add a reminder for 5pm?"));
  assert.ok(!removalAsked("clean up my day for me please".replace("clean", "tidy")));
  assert.ok(!removalAsked("what's on my list today"));
  const srv = read("server/lifeAssistant.ts");
  assert.match(srv, /if \(actions\.some\(isRemoval\) && !removalAsked\(lastText, lastReply\)\)/);
});
