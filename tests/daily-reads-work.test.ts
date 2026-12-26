// News, Today in history, What's trending and Dictionary in WorkHub too (the owner, Dec 16, 2026, "every hub").
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pluginsFor, pluginTier } from "../shared/pluginStore";
import { cleanHubNotify } from "../shared/hubNotify";
import { dueHubReminders } from "../shared/hubReminders";
import { normalizeWorkspace } from "../shared/teacherHub";
import { workApps } from "../shared/todoPlan";
import { cleanWorkReads } from "../shared/workReads";

const at = (hm: string) => Date.parse(`2026-12-16T${hm}:00-07:00`); // a Wednesday

test("the four are WorkHub plugins too, premium, opening inside WorkHub", () => {
  const shown = pluginsFor("work", { teacher: true });
  for (const app of ["news", "history", "trending", "dictionary"]) {
    const p = shown.find((x) => x.id === `work-${app}`)!;
    assert.ok(p, app);
    assert.deepEqual(p.target, { kind: "officeApp", id: `work-${app}`, href: `#/pro?app=${app}` });
    assert.equal(pluginTier(p), "premium");
    assert.equal(p.shelf, "Daily reads");
  }
  const apps = workApps({ sheetsInstalled: ["work-news", "work-history", "work-trending", "work-dictionary"] });
  assert.deepEqual(apps.filter((a) => a.startsWith("sheets:")), ["sheets:work-news", "sheets:work-history", "sheets:work-trending", "sheets:work-dictionary"], "each one counts (Dec 22, 2026)");
});

test("WorkHub keeps its own reads, cleaned like LifeHub's", () => {
  const r = cleanWorkReads({ news: { topics: ["SPORTS"], place: "Denver", follows: ["Broncos", "broncos"] }, reads: { saved: [{ id: "n", kind: "news", title: "T" }] }, savedWords: [{ id: "w", word: "serendipity", definition: "luck" }], junk: 1 });
  assert.deepEqual(r.news.follows, ["Broncos"]);
  assert.equal(r.reads.saved.length, 1);
  assert.equal(r.savedWords[0].word, "serendipity");
  assert.deepEqual(Object.keys(r).sort(), ["news", "reads", "savedWords"]);
  assert.equal(cleanHubNotify({}).news.on, false, "News alerts start off");
  assert.equal(cleanHubNotify({ news: { on: true, perDay: 2 } }).news.perDay, 2);
});

test("WorkHub sends News alerts once News is added, and opens News inside WorkHub", () => {
  const ws = (installed: string[]) => normalizeWorkspace({
    sheetsInstalled: installed, reads: { news: { topics: ["top"], place: "", follows: ["Nuggets"] } },
    notify: { morning: { on: false, time: "07:00" }, news: { on: true, perDay: 1, from: "08:00", until: "18:00", topic: "top", days: [0, 1, 2, 3, 4, 5, 6], brief: { on: true, time: "07:30" }, follow: { on: true, perDay: 1 } } },
  });
  const due = dueHubReminders(ws(["work-news"]), at("08:01"), "America/Denver", {});
  const news = due.filter((r) => r.news);
  assert.deepEqual(news.map((r) => r.key).sort(), ["work:news:2026-12-16:0", "work:newsbrief:2026-12-16", "work:newsfollow:2026-12-16:nuggets:0"]);
  assert.ok(news.every((r) => r.url.endsWith("?go=pro&app=news")));
  assert.ok(dueHubReminders(ws(["work-news"]), at("07:31"), "America/Denver", {}).some((r) => r.key === "work:newsbrief:2026-12-16"));
  assert.equal(dueHubReminders(ws([]), at("08:01"), "America/Denver", {}).some((r) => r.news), false, "not without News");
  const push = readFileSync(new URL("../server/pushNotifications.ts", import.meta.url), "utf8");
  assert.match(push, /sendTo\(row, await withHeadlines\(dueHubReminders\(/);
});

test("WorkHub draws the same pages and has the alerts in its Notifications", () => {
  const read = (f: string) => readFileSync(new URL(`../client/src/${f}`, import.meta.url), "utf8");
  const hub = read("pages/TeacherHub.tsx");
  assert.match(hub, /isWorkRead\(kitOpen\.slice\("in:pro:"\.length\)\) \? <WorkReadsApp /);
  assert.match(hub, /go === "notifications"[\s\S]{0,200}setNotifyOpen\(true\)/);
  const app = read("components/teacher-hub/WorkReadsApp.tsx");
  for (const v of ["News", "TodayInHistory", "Trending", "Dictionary"]) assert.match(app, new RegExp(`import ${v} from`));
  assert.match(read("components/teacher-hub/HubNotifySettings.tsx"), /<NewsAlertsEditor /);
  assert.match(read("components/family-hub/NotificationSettings.tsx"), /<NewsAlertsEditor /, "LifeHub uses the same editor");
});
