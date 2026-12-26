// Arise Podcasts in a hub, prototype 1 ("Quiet home", Dec 7, 2026): the hubs' new look on every page: Inter, white,
// hairlines, lilac, and the pages as an underlined tab row; on Home one line for hours back, Pod Modes as plain
// cards, and the episodes as an "Up next" list.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("Home: hours back is one line, Pod Modes are cards, the episodes are a list (only in the hubs)", () => {
  const home = readFileSync("podscroll/Home.tsx", "utf8");
  assert.match(home, /<HoursBackCard light member quiet=\{!!embed\}/);
  assert.match(home, /<ModesRow quiet=\{!!embed\} /);
  assert.match(home, /\{embed \? <><h2 [^>]*>Up next<\/h2><QuietList list=\{shown\} onOpen=\{openEp\} \/><\/> : <Grid /);
  const hubs = readFileSync("podscroll/Hubs.tsx", "utf8");
  assert.match(hubs, /if \(quiet && !arranging\) \{/);
  for (const t of ["hub-fit-drive", "hub-news-radio", "hub-news-stations", "hub-news-now"]) assert.ok(hubs.includes(`"${t}")`), t);
  assert.match(readFileSync("client/src/components/family-hub/earshot/EarshotListen.tsx", "utf8"), /if \(quiet\) return <p aria-label="Hours back"/);
});

test("every page: no card around it, the tab row underlined, Inter and the quiet greys", () => {
  const duo = readFileSync("client/src/components/super-apps/PodsterInDuo.tsx", "utf8");
  assert.match(duo, /className="pod-quiet" data-testid="podster-home"/);
  assert.match(duo, /className=\{`pod-quiet-setup \$\{day \? "ps-light" : ""\}`\} data-testid="podster-setup"/);
  const css = readFileSync("client/src/components/super-apps/podster-duo.css", "utf8");
  assert.match(css, /\.pod-duo \.sx-tab\[aria-selected="true"\] \{ background: transparent !important; box-shadow: none !important; color: #191919; font-weight: 600; border-bottom-color: #6e5ae0; \}/);
  assert.match(css, /\.pod-duo \[data-ps-root\], \.pod-duo \[data-testid="podster-player"\], \.pod-duo \[data-testid="podster-setup"\], \.pod-duo \.sx-head \{ font-family: 'Inter'/);
  assert.match(css, /\.pod-duo \.text-\\\[\\#606060\\\], \.pod-duo \.text-\\\[\\#767676\\\] \{ color: #787774 !important \}/);
});
