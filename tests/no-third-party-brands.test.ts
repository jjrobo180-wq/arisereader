// App Store guideline 4.1 (Apple, Dec 23, 2026): no other company's names, logos or look in the app. Plugin names
// and taglines, game names, the email tabs and the office colours are the app's own; connections may still say
// which account they sign in to in their descriptions and setup steps.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PLUGINS, pluginsFor } from "../shared/pluginStore";
import { GAMES } from "../shared/arcade/catalog";
import { CATEGORY_NAME } from "../shared/ariseMail";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

const BRANDS = /\b(Google|Gmail|Apple Reminders|iCloud|Outlook|Microsoft|Excel|PowerPoint|Teams|Notion|Canva|Canvas|Kahoot|Quizlet|Jeopardy|Millionaire|Connect Four|Gobblet?|Netflix|Spotify|TikTok|Instagram|YouTube|DocuSign|CapCut|Slack|Zoom|ChatGPT|OpenAI|Venmo|PayPal|Plaid|Chase|American Express|Amazon|Disney|Facebook|WhatsApp)\b/;

test("no plugin is named or described in its tagline after another company", () => {
  const all = [...PLUGINS, ...pluginsFor("life", { teacher: true, arise: true }), ...pluginsFor("work", { teacher: true, arise: true })];
  for (const p of all) {
    assert.doesNotMatch(p.name, BRANDS, `${p.id}: ${p.name}`);
    if (p.tagline) assert.doesNotMatch(p.tagline, BRANDS, `${p.id}: ${p.tagline}`);
  }
});

test("Arcade games use plain names, not other companies' game names", () => {
  for (const g of GAMES) assert.doesNotMatch(`${g.name} ${g.title}`, BRANDS, g.id);
  assert.equal(GAMES.find((g) => g.id === "four")?.name, "Four in a Row");
});

test("the email tabs have the app's own names", () => {
  assert.deepEqual(Object.values(CATEGORY_NAME), ["Main", "Updates", "Deals"]);
});

test("Docs, Sheets and Slides use Arise colours, not Google's", () => {
  const google = /#(4285f4|0f9d58|34a853|fbbc04|f4b400|1a73e8|ea4335|188038)\b/i;
  for (const f of ["client/src/components/office/officeKinds.tsx", "client/src/components/office/ChartSvg.tsx", "client/src/components/office/SheetsEditor.tsx"])
    assert.doesNotMatch(read(f), google, f);
});

test("restaurants show a letter, not their logo", () => {
  assert.doesNotMatch(read("client/src/pages/fit/FitNearby.tsx"), /s2\/favicons/);
});

test("no screen compares the app to another company's product", () => {
  for (const f of ["client/src/components/plugin-store/PluginStore.tsx", "client/src/components/templates/HubTables.tsx", "client/src/components/templates/TableView.tsx", "client/src/components/arise-notes/notesAppsCatalog.tsx", "client/src/pages/LiveQuiz.tsx", "client/src/components/bank/BankApp.tsx"])
    assert.doesNotMatch(read(f), /like (Notion|Canva|Excel|Venmo)|(Kahoot|Quizlet|Teams|Canvas)-style/, f);
});

// The audit, Dec 25, 2026: the new plugins compared themselves to other products in their store descriptions.
test("no plugin's description or features compares it to another company's product", () => {
  const like = /\b(like|unlike|similar to|alternative to|instead of)\s+(Typeform|Jotform|Pocket|Readwise|Calendly|Pipedrive|HubSpot|Salesforce|Smoke Free|Google|Microsoft|Notion|Canva|Kahoot|Quizlet|Excel|Teams|Trello|Asana|Todoist|Evernote|Duolingo|MyFitnessPal|Headspace|Linktree|Squarespace|Wix|Shopify|Netflix|Spotify|TikTok|Instagram|YouTube|DocuSign|CapCut|ChatGPT)\b/i;
  const named = /\b(Typeform|Jotform|Readwise|Calendly|Pipedrive|HubSpot|Smoke Free|Google Forms|Microsoft Teams|Venmo|PayPal|Cash App|OpenAI|ChatGPT|Spotify|YouTube)\b/;
  for (const hub of ["life", "work"] as const) for (const p of pluginsFor(hub, { teacher: true, arise: true })) {
    for (const t of [p.description, ...(p.features || [])]) {
      if (!t) continue;
      assert.doesNotMatch(t, like, `${p.id}: ${t.slice(0, 80)}`);
      assert.doesNotMatch(t, named, `${p.id}: ${t.slice(0, 80)}`);
    }
  }
});
