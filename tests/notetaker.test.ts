// Arise Notetaker (Dec 11, 2026): the premium AI meeting-notes plugin in LifeHub, FamilyHub and WorkHub. It records
// meetings, conversations and Messenger calls with Arise Notes' recorder and server, then sends action items to Tasks
// and saves the notes in Docs. These check the catalog entry, the notes document, the action items, the call flag
// that tells everyone in a call it's being recorded, and that each screen is wired where it should be.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PLUGINS, pluginShelf, pluginTier, pluginsFor, searchPlugins, officeAppPlugin, RETIRED_IDS } from "../shared/pluginStore";
import { actionTasks, defaultTitle, isNotetakerNote, kindOf, notesDocHtml, recordingLine, tagsFor } from "../shared/notetaker";
import { sanitizeHtml } from "../shared/office/docModel";
import type { NoteSummary } from "../shared/ariseNotes";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

const summary: NoteSummary = {
  title: "Budget sync", summary: "We agreed on the spring budget.", highlights: [],
  keyPoints: [{ text: "Costs are up 4%", t: 30 }], decisions: [{ text: "Keep the field trip", t: 60 }],
  actions: [
    { what: "Send the budget to Dana", who: "Sam", due: "2026-12-15", t: 90 },
    { what: "send the budget to dana ", who: "", due: null, t: 95 },
    { what: "Book the <bus>", who: "", due: "next week", t: 120 },
    { what: "  ", who: "", due: null, t: 130 },
  ],
  questions: [{ text: "Who drives?", t: 150 }], sections: [], dates: [], iep: null,
} as unknown as NoteSummary;

test("Arise Notetaker is a premium plugin in both hubs, opened inside the hub", () => {
  for (const hub of ["life", "work"] as const) {
    const p = PLUGINS.find((x) => x.id === `${hub}-notetaker`);
    assert.ok(p, `${hub} has Arise Notetaker`);
    assert.equal(p!.name, "Arise Notetaker");
    assert.equal(p!.category, "Premium");
    assert.deepEqual(p!.target, { kind: "officeApp", id: `${hub}-notetaker`, href: "#/pro?app=notetaker" });
    assert.equal(pluginTier(p!), "premium");
    assert.equal(pluginShelf(p!), "Super apps");
    assert.ok(!RETIRED_IDS.has(p!.id));
    assert.ok(officeAppPlugin(hub, p!.id), "it can be added like the other premium plugins");
    assert.ok(pluginsFor(hub, { teacher: hub === "work" }).some((x) => x.id === p!.id), "it shows in the store");
  }
});

test("people find it by the apps it replaces and the words they'd search", () => {
  const life = pluginsFor("life", { teacher: false });
  for (const q of ["otter", "fireflies", "meeting notes", "transcribe", "action items"]) {
    assert.ok(searchPlugins(life, q).slice(0, 5).some((p) => p.id === "life-notetaker"), `"${q}" finds Arise Notetaker`);
  }
});

test("the hub opens it inside the hub", () => {
  const pro = read("client/src/pages/ProApps.tsx");
  assert.match(pro, /import\("@\/components\/notetaker\/NotetakerApp"\)/);
  assert.match(pro, /id === "notetaker"\) return <Suspense/);
});

test("action items become tasks: trimmed, no repeats, only real dates", () => {
  const tasks = actionTasks(summary);
  assert.deepEqual(tasks, [
    { title: "Send the budget to Dana", who: "Sam", due: "2026-12-15", time: "" },
    { title: "Book the <bus>", who: "", due: "", time: "" },
  ]);
  assert.deepEqual(actionTasks(null), []);
});

test("the notes document has the summary, decisions and a checklist of action items, and keeps through Docs' cleaner", () => {
  const html = notesDocHtml({ title: "Budget <sync>", createdAt: "2026-12-11T18:00:00.000Z", durationSecs: 754, tags: ["meeting"], summary, segments: [{ idx: 0, start: 3, end: 6, speaker: "A", text: "Hello & welcome" }], speakers: { A: "Dana" } }, { transcript: true });
  assert.match(html, /<h1>Budget &lt;sync&gt;<\/h1>/, "the title is escaped");
  assert.match(html, /Decisions/);
  assert.match(html, /Keep the field trip/);
  assert.match(html, /<ul data-check=""><li data-checked="false">Send the budget to Dana/);
  assert.match(html, /Book the &lt;bus&gt;/, "words from the recording are escaped");
  assert.match(html, /Transcript/);
  assert.match(html, /Dana/);
  assert.match(html, /Hello &amp; welcome/);
  assert.doesNotMatch(html, /<bus>|<sync>/);
  const kept = sanitizeHtml(html);
  assert.match(kept, /data-check/, "Docs keeps the checklist");
  assert.match(kept, /data-checked="false"/);
  assert.match(kept, /Keep the field trip/);
  // Without a summary yet, the page says so instead of being blank.
  const empty = notesDocHtml({ title: "Call", createdAt: "2026-12-11T18:00:00.000Z", durationSecs: 0, summary: null, segments: [], speakers: {} });
  assert.match(empty, /summary isn't ready/i);
  assert.doesNotMatch(empty, /Transcript/);
});

test("meeting kinds, titles and which notes belong to Notetaker", () => {
  assert.equal(kindOf(["call", "work"]), "call");
  assert.equal(kindOf([]), "meeting");
  assert.deepEqual(tagsFor("in-person", ["call", "budget"]), ["in-person", "budget"]);
  const when = new Date(2026, 11, 11, 15, 5);
  assert.equal(defaultTitle("call", when, "Dana Reyes"), "Call with Dana Reyes · Dec 11");
  assert.match(defaultTitle("meeting", when), /^Meeting · Dec 11, 3:05\s?PM$/);
  assert.ok(isNotetakerNote({ source: "record" }));
  assert.ok(!isNotetakerNote({ source: "memo" }), "voice memos stay in Arise Notes");
});

test("everyone in a call is told who is recording it", () => {
  assert.equal(recordingLine([]), "");
  assert.equal(recordingLine(["You"]), "You are recording this call for notes");
  assert.equal(recordingLine(["Dana"]), "Dana is recording this call for notes");
  assert.equal(recordingLine(["You", "Dana", "Sam"]), "You, Dana and Sam are recording this call for notes");

  const server = read("server/teamChat.ts");
  assert.match(server, /rec: flag\(req\.body\?\.rec, !!p\.rec\)/, "the call state carries the recording flag");
  assert.match(server, /next\.rec !== !!p\.rec/, "turning it on tells everyone in the call");
  assert.match(read("server/teamCall.ts"), /rec: !!p\.rec/);

  const call = read("client/src/components/TeamCall.tsx");
  assert.match(call, /data-testid="call-notes"/, "the call has a Take notes button");
  assert.match(call, /data-testid="call-recording"/, "and a line everyone sees while it records");
  assert.match(call, /recordingLine\(recorders\)/);
  assert.match(call, /rec: true/);
  assert.match(call, /void notes\.current\?\.stop\(\)/, "leaving the call ends the recording and still makes the notes");
});

test("the call recording mixes the call's voices through Arise Notes' recorder", () => {
  const rec = read("client/src/components/arise-notes/recorder.ts");
  assert.match(rec, /stream\?: MediaStream/);
  assert.match(rec, /this\.o\.stream \?\? await navigator\.mediaDevices\.getUserMedia/, "it uses the given sound instead of opening the mic");
  const mix = read("client/src/components/notetaker/callNotes.ts");
  assert.match(mix, /createMediaStreamDestination/);
  assert.match(mix, /stream: this\.dest!\.stream/);
  assert.match(mix, /notesApi\.summary\(id\)/);
});

test("Notetaker screens: Tasks, Docs, and colours for light and dark", () => {
  const app = read("client/src/components/notetaker/NotetakerApp.tsx");
  assert.match(app, /notesApi\.send\(id, \{ hub,/, "action items go to Tasks");
  assert.match(app, /announceSaved\(/, "and the hub's Tasks refresh");
  assert.match(app, /docsApi\(token \?\? null\)\.create\("doc"/, "notes go to Docs");
  assert.match(app, /arise-office-open:doc/);
  assert.match(app, /className="nt-root/);
  const css = read("client/src/components/notetaker/notetaker.css");
  assert.match(css, /\.todo-night/, "LifeHub and FamilyHub night mode");
  assert.match(css, /\.hub-night \.nt-root/, "WorkHub night mode");
  assert.match(css, /html\[data-hub-night="1"\]/);
});
