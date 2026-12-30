// Screen fixes from the Dec 12, 2026 audit: Plugin Store cards, night-mode scrollbars, the sample's save line,
// and the not-found page naming the right app.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("no Plugin Store poster is a button with its Add button inside it", () => {
  const kit = read("client/src/components/plugin-store/StorePosters.tsx");
  const poster = kit.slice(kit.indexOf("export function Poster("), kit.indexOf("export function CornerButton"));
  assert.ok(poster.indexOf("</button>") > 0 && poster.indexOf("</button>") < poster.indexOf("{corner && "), "the Add button sits beside the poster's own button");
});

test("a dark hub gives the page dark scrollbars, and puts them back after", () => {
  const src = read("client/src/lib/nativeBackdrop.ts");
  assert.match(src, /html\.style\.scrollbarColor = isDarkHex\(hex\) \? `rgba\(255,255,255,\.28\) \$\{hex\}` : before\[2\]/);
  assert.match(src, /html\.style\.scrollbarColor = before\[2\];/);
});

test("the sample profile never says it saved to an account", () => {
  assert.match(read("client/src/pages/AriseTodo.tsx"), /status=\{isSampleMode\(\) \? "Sample profile: nothing is saved"/);
});

test("the not-found page names Arise Reader only on Arise Reader", () => {
  assert.match(read("client/src/pages/not-found.tsx"), /isReaderHost\(\) \? "Go to Arise Reader" : "Go back home"/);
});

test("the hub menu is named for the hub it belongs to, not always Family Hub", () => {
  const src = readFileSync("client/src/pages/AriseTodo.tsx", "utf8");
  assert.match(src, /<nav aria-label=\{hubTitle\}/);
  assert.doesNotMatch(src, /<nav aria-label="Family Hub"/);
});

// A menu row that shows "Inbox" was read out as "Notifications": the spoken name now matches the shown one.
test("a labelled notifications row is read by the name it shows", () => {
  const src = readFileSync("client/src/components/NotificationBell.tsx", "utf8");
  assert.match(src, /aria-label=\{`\$\{label \|\| "Notifications"\}\$\{badge \? `, \$\{badge\} new` : ""\}`\}/);
});
