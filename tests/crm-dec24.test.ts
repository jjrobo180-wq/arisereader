// Arise CRM (Dec 24, 2026; the owner's pick of ten Home styles, "Executive", refined to look like Apple made it).
// Run with: npx tsx --test tests/crm-dec24.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PLUGINS, pluginShelf, pluginTier, searchPlugins } from "../shared/pluginStore";
import { pluginShotUrls } from "../shared/pluginShotFiles";
import { existsSync } from "node:fs";
import {
  addDays, agenda, chartPaths, cleanCrm, daySummary, emptyCrm, greeting, homeKpis, largestOpen, monogram, moveDeal, niceMax, priorities,
  removeContact, removeDeal, revenueByMonth, sampleCrm, searchCrm, stageTotals, timeLabel, toggleTask, usdShort,
} from "../shared/ariseCrm";

const TODAY = "2026-12-24";
const NOW = "2026-12-24T20:00:00.000Z";
let n = 0;
const nid = () => `n${++n}`;

test("Arise CRM is a premium plugin on the Super apps shelf in every hub, opened inside the hub", () => {
  for (const hub of ["life", "work"]) {
    const p = PLUGINS.find((x) => x.id === `${hub}-crm`);
    assert.ok(p, `${hub}-crm`);
    assert.equal(pluginTier(p!), "premium");
    assert.equal(pluginShelf(p!), "Super apps");
    assert.equal(p!.target.kind === "officeApp" && p!.target.href, "#/pro?app=crm");
    for (const q of ["crm", "pipedrive", "hubspot", "sales pipeline"]) assert.ok(searchPlugins(PLUGINS.filter((x) => x.hub === hub), q).some((x) => x.id === p!.id), `${hub}: ${q}`);
  }
  const pro = readFileSync("client/src/pages/ProApps.tsx", "utf8");
  assert.match(pro, /if \(id === "crm"\) return .*<CrmApp onClose=\{onClose\} \/>/);
  assert.match(pro, /import\("@\/components\/crm\/CrmApp"\)/);
  const app = readFileSync("client/src/components/crm/CrmApp.tsx", "utf8");
  assert.match(app, /useAppData<CrmData>\("crm", cleanCrm\)/);
  // Real screenshots in the store (taken by script/pluginShots/capture.mjs from the built app), in both hubs.
  for (const id of ["life-crm", "work-crm"]) {
    const urls = pluginShotUrls(id);
    assert.equal(urls.length, 3, id);
    for (const u of urls) assert.ok(existsSync(`client/public${u}`), u);
  }
});

test("the Home is the Executive design: dark agenda panel, four numbers, revenue chart, priorities, largest deals", () => {
  const app = readFileSync("client/src/components/crm/CrmApp.tsx", "utf8");
  // Full screen over the hub, edge to edge, with its own way back (the owner, Dec 24: "open this in to full screen
  // when a user taps it and also make sure to fill in the whole screen").
  assert.match(app, /createPortal\(body, document\.body\)/);
  assert.match(app, /data-testid="crm-close"/);
  // The prototype exactly: the app's own icon and name, the Sales menu, search, bell and avatar.
  assert.match(app, /src="\/app-icons\/todo\.svg"/);
  assert.match(app, />Todo Super App</);
  for (const id of ["crm-sales", "crm-bell", "crm-search"]) assert.match(app, new RegExp(`data-testid="${id}"`), id);
  for (const id of ["crm-greeting", "crm-summary", "crm-agenda", "crm-new-deal", "crm-log", "crm-kpis", "crm-chart", "crm-task", "crm-big-deal", "crm-board", "crm-contact"]) assert.match(app, new RegExp(`data-testid="${id}"`), id);
  const css = readFileSync("client/src/components/crm/crm.css", "utf8");
  assert.match(css, /\.crm-root\.crm-full \{ position: fixed; inset: 0;/);
  assert.match(css, /grid-template-columns: 420px minmax\(0, 1fr\)/);
  assert.match(css, /height: 100dvh/);
  assert.match(css, /safe-area-inset-top/);
  assert.doesNotMatch(css, /crm-shell/, "no rounded box inside the hub any more");
  // Apple's greys, one purple, and a night palette that follows the hub.
  for (const c of ["#f5f5f7", "#1d1d1f", "#6e6e73", "#86868b", "#5b3df5"]) assert.ok(css.includes(c), c);
  assert.match(css, /:is\(\.todo-night, \.hub-night, html\[data-hub-night="1"\]\) \.crm-root/);
  assert.match(css, /prefers-reduced-motion/);
});

test("on a phone it is built for the phone (Dec 25, 2026): dark header, 2x2 numbers, a tab bar and a + for adding", () => {
  const app = readFileSync("client/src/components/crm/CrmApp.tsx", "utf8");
  assert.match(app, /const q = "\(max-width: 1023px\)"/, "phones and iPads held upright get the phone design");
  assert.match(app, /\{phone \? <CrmPhone /);
  const phone = readFileSync("client/src/components/crm/CrmPhone.tsx", "utf8");
  for (const id of ["crm-phone", "crm-greeting", "crm-summary", "crm-agenda", "crm-m-agenda-toggle", "crm-new-deal", "crm-log", "crm-kpis", "crm-m-add", "crm-close", "crm-board", "crm-contact", "crm-search"]) assert.match(phone, new RegExp(`data-testid="${id}"`), id);
  assert.match(phone, /data-testid=\{`crm-m-tab-\$\{v\}`\}/, "Home, Deals and Contacts in a tab bar");
  assert.match(phone, /data-testid=\{`crm-m-stage-\$\{s\}`\}/, "deals one stage at a time, with a stage picker");
  assert.match(phone, /grid grid-cols-1 gap-4/, "a column never grows wider than the screen");
  const css = readFileSync("client/src/components/crm/crm.css", "utf8");
  assert.match(css, /\.crm-root\.crm-full\.crm-phone \{ display: block; overflow-y: auto; overflow-x: hidden; \}/);
  assert.match(css, /\.crm-root \.crm-m-tabs \{ position: fixed;[^}]*safe-area-inset-bottom/s);
  assert.match(css, /\.crm-root \.crm-m-hero \{[^}]*safe-area-inset-top/s);
});

test("cleanCrm keeps only what's safe, and drops links to things that are gone", () => {
  const c = cleanCrm({
    deals: [{ id: "d1", title: "A", company: "Co", value: "1200.5", stage: "won", closedOn: "2026-12-02", contactId: "gone" }, { id: "d1", title: "dupe" }, { id: "d2", title: "", company: "" }, { id: "d3", title: "B", stage: "nope", value: -5, closedOn: "2026-12-01" }],
    contacts: [{ id: "c1", name: "Ana" }, { id: "c2" }],
    tasks: [{ id: "t1", text: "Call", dealId: "d1", due: "2026-12-24", time: "25:00", done: true, doneOn: "2026-12-24" }, { id: "t2", text: "" }],
    meetings: [{ id: "m1", title: "Demo", date: "2026-12-24", start: "14:00", minutes: 9999 }, { id: "m2", title: "No time", date: "2026-12-24" }],
    activity: [{ id: "a1", text: "x", dealId: "d9" }],
  });
  assert.deepEqual(c.deals.map((d) => d.id), ["d1", "d3"]);
  assert.equal(c.deals[0].value, 1200.5);
  assert.equal(c.deals[0].contactId, "");
  assert.equal(c.deals[1].stage, "lead");
  assert.equal(c.deals[1].value, 0);
  assert.equal(c.deals[1].closedOn, "", "only won or lost deals keep a closed day");
  assert.deepEqual(c.contacts.map((x) => x.id), ["c1"]);
  assert.equal(c.tasks.length, 1);
  assert.equal(c.tasks[0].time, "");
  assert.equal(c.meetings.length, 1);
  assert.equal(c.meetings[0].minutes, 600);
  assert.equal(c.activity[0].dealId, "");
  assert.deepEqual(cleanCrm(null), emptyCrm());
  assert.deepEqual(cleanCrm("junk"), emptyCrm());
});

test("the four numbers: open pipeline, won this month, win rate and average deal, with changes", () => {
  const data = cleanCrm({
    deals: [
      { id: "o1", title: "Open 1", value: 5000, stage: "proposal", createdAt: "2026-10-01T00:00:00Z" },
      { id: "o2", title: "Open 2", value: 3000, stage: "lead", createdAt: "2026-12-20T00:00:00Z" },
      { id: "w1", title: "Won Dec", value: 4000, stage: "won", closedOn: "2026-12-10", createdAt: "2026-11-01T00:00:00Z" },
      { id: "w2", title: "Won Dec 2", value: 2000, stage: "won", closedOn: "2026-12-12", createdAt: "2026-11-01T00:00:00Z" },
      { id: "w3", title: "Won Nov", value: 5000, stage: "won", closedOn: "2026-11-15", createdAt: "2026-10-01T00:00:00Z" },
      { id: "l1", title: "Lost Dec", value: 9000, stage: "lost", closedOn: "2026-12-05", createdAt: "2026-10-01T00:00:00Z" },
      { id: "w0", title: "Won long ago", value: 1000, stage: "won", closedOn: "2026-08-01", createdAt: "2026-07-01T00:00:00Z" },
      { id: "l0", title: "Lost long ago", value: 1000, stage: "lost", closedOn: "2026-08-02", createdAt: "2026-07-01T00:00:00Z" },
    ],
  });
  const [pipe, won, rate, avg] = homeKpis(data, TODAY);
  assert.equal(pipe.value, "$8,000");
  assert.equal(pipe.sub, "2 deals");
  assert.equal(won.label, "Won in December");
  assert.equal(won.value, "$6,000");
  assert.deepEqual(won.change, { text: "+20%", up: true });
  // Last 90 days: 3 won of 4 closed = 75%; the 90 before: 1 of 2 = 50%.
  assert.equal(rate.value, "75%");
  assert.deepEqual(rate.change, { text: "+25 pts", up: true });
  assert.equal(avg.value, "$3,000");
  assert.deepEqual(avg.change, { text: "−40%", up: false });
  // Nothing yet: dashes, no made-up changes.
  const none = homeKpis(emptyCrm(), TODAY);
  assert.equal(none[0].value, "$0");
  assert.equal(none[2].value, "—");
  assert.equal(none[3].value, "—");
  assert.ok(none.every((k) => k.change === null));
});

test("revenue by month and the chart: six months, oldest first, a smooth line that never dips below zero", () => {
  const data = sampleCrm(TODAY, NOW);
  const months = revenueByMonth(data, TODAY);
  assert.deepEqual(months.map((m) => m.label), ["Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]);
  assert.deepEqual(months.map((m) => m.value), [9200, 11400, 10800, 14100, 16500, 18450], "the sample rises month by month");
  // The sample's numbers tell a believable story whatever today is.
  for (const t of [TODAY, "2026-12-01", "2027-03-10"]) {
    const k = homeKpis(sampleCrm(t, NOW), t);
    assert.equal(k[1].value, "$18,450", t);
    assert.deepEqual(k[1].change, { text: "+12%", up: true }, t);
    assert.ok(/^(39|40)%$/.test(k[2].value) && k[2].change?.up, `${t}: ${k[2].value}`);
    assert.deepEqual(k[3].change, { text: "+12%", up: true }, t);
  }
  assert.deepEqual(revenueByMonth(emptyCrm(), "2026-02-10").map((m) => m.month), ["2025-09", "2025-10", "2025-11", "2025-12", "2026-01", "2026-02"]);
  const p = chartPaths([0, 10, 0, 20, 0, 30]);
  assert.match(p.line, /^M8\.0 172\.0 C/);
  assert.equal(p.top, 30);
  const ys = [...p.line.matchAll(/(-?\d+\.\d) (-?\d+\.\d)/g)].map((m) => Number(m[2]));
  assert.ok(ys.every((y) => y >= 8 && y <= 172), "inside the box");
  assert.deepEqual(p.grid.map((g) => g.value), [30, 15, 0]);
  const flat = chartPaths([0, 0, 0]);
  assert.equal(flat.top, 0);
  assert.deepEqual(flat.grid, []);
  assert.equal(niceMax(18450), 20000);
  assert.equal(niceMax(9200), 10000);
  assert.equal(usdShort(20000), "$20k");
  assert.equal(usdShort(1500), "$1.5k");
});

test("today: priorities (overdue first), the agenda's next meeting, and the line under the greeting", () => {
  const data = sampleCrm(TODAY, NOW);
  const p = priorities(data, TODAY);
  assert.equal(p.left, 4);
  assert.equal(p.list[0].text, "Follow up on the spring campaign", "overdue first");
  assert.deepEqual(p.list.slice(1, 4).map((t) => t.time), ["10:00", "13:00", "16:30"]);
  assert.equal(p.list[p.list.length - 1].done, true, "done today stays, ticked, at the end");
  // 2:20 PM: the 10:00 call is over, the 2:00 demo (45 min) is still on, so it's next.
  const a = agenda(data, TODAY, 14 * 60 + 20);
  assert.deepEqual(a.map((m) => m.state), ["past", "next", "later"]);
  assert.deepEqual(agenda(data, TODAY, 23 * 60).map((m) => m.state), ["past", "past", "past"]);
  assert.equal(daySummary(data, TODAY, 14 * 60 + 20), "Four tasks left today, two meetings to go, and two deals closing this week.");
  assert.equal(daySummary(emptyCrm(), TODAY, 600), "No tasks left today.");
  assert.equal(greeting(9), "Good morning");
  assert.equal(greeting(14), "Good afternoon");
  assert.equal(greeting(19), "Good evening");
  assert.equal(timeLabel("14:00"), "2:00 PM");
  assert.equal(timeLabel("00:05"), "12:05 AM");
});

test("moving deals logs it and keeps the day it closed; tasks tick; deleting keeps the rest whole", () => {
  let d = sampleCrm(TODAY, NOW);
  d = moveDeal(d, "sd1", "won", TODAY, NOW, nid);
  const won = d.deals.find((x) => x.id === "sd1")!;
  assert.equal(won.stage, "won");
  assert.equal(won.closedOn, TODAY);
  assert.equal(d.activity[0].text, "Won Office plan, 30 seats, $7,200");
  assert.equal(homeKpis(d, TODAY)[1].value, "$25,650", "this month's wins went up");
  d = moveDeal(d, "sd1", "proposal", TODAY, NOW, nid);
  assert.equal(d.deals.find((x) => x.id === "sd1")!.closedOn, "", "reopened");
  assert.equal(moveDeal(d, "sd1", "proposal", TODAY, NOW, nid), d, "same stage: nothing changes");
  d = toggleTask(d, "st1", TODAY);
  assert.equal(d.tasks.find((t) => t.id === "st1")!.doneOn, TODAY);
  assert.equal(priorities(d, TODAY).left, 3);
  d = toggleTask(d, "st1", TODAY);
  assert.equal(d.tasks.find((t) => t.id === "st1")!.doneOn, "");
  d = removeDeal(d, "sd1");
  assert.ok(!d.deals.some((x) => x.id === "sd1"));
  assert.equal(d.tasks.find((t) => t.id === "st3")!.dealId, "", "its task stays, unlinked");
  d = removeContact(d, "sc4");
  assert.equal(d.deals.find((x) => x.id === "sd2")!.contactId, "", "their deal stays");
  assert.deepEqual(cleanCrm(JSON.parse(JSON.stringify(d))), d, "what's saved comes back the same");
});

test("largest deals, stage totals, search and monograms", () => {
  const data = sampleCrm(TODAY, NOW);
  assert.deepEqual(largestOpen(data).map((d) => d.company), ["Cedar & Co. Law", "Bright Smiles Dental", "Northside Fitness", "Riverbend Dental"]);
  assert.deepEqual(stageTotals(data).map((s) => [s.label, s.count, s.value]), [["Lead", 1, 2400], ["Qualified", 2, 5750], ["Demo scheduled", 1, 4250], ["Proposal", 2, 10800], ["Negotiation", 1, 2650]]);
  assert.deepEqual(searchCrm(data, "dental").deals.map((d) => d.id), ["sd2", "sd4"]);
  assert.deepEqual(searchCrm(data, "principal").contacts.map((c) => c.name), ["Sam Patel"]);
  assert.equal(monogram("Cedar & Co. Law"), "CC");
  assert.equal(monogram("peak climbing gym"), "PC");
  assert.equal(monogram(""), "·");
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
});
