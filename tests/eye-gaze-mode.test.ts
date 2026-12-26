// Arise Reader's eye gaze mode (Dec 26, 2026; the owner: "I want the option for arise reader the app and website to
// also support eye gazers, nothing changes except for the ability for users to use their eye gazer device to access
// the content, so bigger buttons, each question on separate pages"). Run: npx tsx --test tests/eye-gaze-mode.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { NEWS_ARTICLES } from "../shared/ariseNews";
import { cleanGazeSettings, dwellMs, gazeQuizSteps, pageStory, resumeMs, sentences, typeKey, wordsForScreen, GAZE_KEYS } from "../shared/eyeGazeMode";
import { todoLeavesOut } from "../script/todoBundle.mjs";

const words = (t: string) => t.split(/\s+/).filter(Boolean).length;

test("settings: off and Normal unless saved; on by default for an eye gaze account; Pause's Keep going needs a longer look", () => {
  assert.deepEqual(cleanGazeSettings(null), { on: false, speed: "normal" });
  assert.deepEqual(cleanGazeSettings(null, true), { on: true, speed: "normal" });
  assert.deepEqual(cleanGazeSettings({ on: false, speed: "slow" }, true), { on: false, speed: "slow" });
  assert.deepEqual(cleanGazeSettings({ on: "yes", speed: "warp" }), { on: false, speed: "normal" });
  assert.equal(dwellMs({ on: true, speed: "quick" }), 800);
  assert.equal(dwellMs({ on: true, speed: "slow" }), 2000);
  assert.equal(resumeMs({ on: true, speed: "normal" }), 1800);
});

test("a story turns page by page: every word kept in order, pages short enough, no heading left at the bottom", () => {
  for (const a of NEWS_ARTICLES.slice(0, 40)) {
    for (const budget of [40, 90, 130]) {
      const pages = pageStory(a.body, budget);
      const text = (bs: any[]) => bs.map((b) => [b.title, b.text, ...(b.items || []), b.by].filter(Boolean).join(" ")).join(" ").replace(/\s+/g, " ").trim();
      assert.equal(text(pages.flat()), text(a.body as any[]), a.slug);
      for (const pg of pages) {
        assert.ok(pg.length > 0);
        assert.notEqual(pg[pg.length - 1].kind, "h", `${a.slug}: a heading alone at the bottom`);
        const w = words(text(pg));
        // A page can go over only when one sentence or box is longer than the page by itself.
        assert.ok(w <= budget + 12 || pg.length === 1 || words(text([pg[pg.length - 1]])) > budget / 2, `${a.slug} @${budget}: ${w} words`);
      }
    }
  }
  assert.deepEqual(sentences("Dr. Smith ran 100.5 meters. Then he rested! \"Wow,\" said Sam."), ["Dr. Smith ran 100.5 meters.", "Then he rested!", "\"Wow,\" said Sam."]);
});

test("words on a page fit the screen: fewer on a short or narrow screen", () => {
  assert.ok(wordsForScreen(844, 390) < wordsForScreen(900, 1440));
  assert.ok(wordsForScreen(620, 1200) < wordsForScreen(900, 1200));
  for (const [h, w] of [[300, 300], [5000, 5000]]) { const n = wordsForScreen(h, w); assert.ok(n >= 30 && n <= 130); }
});

test("the big letter keys type sentences: a capital to start, no double spaces, a space after a full stop, Delete", () => {
  let t = "";
  for (const k of ["T", "H", "E", " ", " ", "C", "A", "T", "."]) t = typeKey(t, k);
  assert.equal(t, "The cat. ");
  t = typeKey(t, "I");
  assert.equal(t, "The cat. I");
  assert.equal(typeKey("ab", "⌫"), "a");
  assert.equal(typeKey("", " "), "");
  assert.equal(typeKey("so ", "?"), "so? ");
  assert.equal(typeKey("abc", "D", 3), "abc");
  assert.ok(GAZE_KEYS.includes("⌫") && GAZE_KEYS.includes(" ") && GAZE_KEYS.length === 30);
});

test("a quiz in eye gaze mode: each question on its own page, then each written answer, then hand in", () => {
  assert.deepEqual(gazeQuizSteps(2, 0), [{ kind: "question", index: 0 }, { kind: "question", index: 1 }, { kind: "hand-in" }]);
  const steps = gazeQuizSteps(5, 3);
  assert.equal(steps.length, 9);
  assert.deepEqual(steps[5], { kind: "written", index: 0 });
});

test("it is wired into the Reader: the menu, the quiz, the stories, the whole app; not in the To Do app", () => {
  const quiz = readFileSync("client/src/pages/Quiz.tsx", "utf8");
  assert.match(quiz, /useGazeMode\(\)/);
  assert.match(quiz, /gazeShows\("question", idx\)/);
  assert.match(quiz, /only=\{gazeOn && gazeStep\.kind === "written"/);
  const story = readFileSync("client/src/pages/news/NewsArticle.tsx", "utf8");
  assert.match(story, /pageStory\(article\.body, wordsForScreen/);
  const lib = readFileSync("client/src/pages/Library.tsx", "utf8");
  assert.match(lib, /data-testid="menu-eye-gaze"[^\n]*openGazeSettings\(\)/);
  const app = readFileSync("client/src/App.tsx", "utf8");
  assert.match(app, /<ReaderEyeGaze \/>/);
  assert.ok(todoLeavesOut("client/src/components/eye-gaze/ReaderEyeGaze.tsx"));
  const layer = readFileSync("client/src/components/eye-gaze/ReaderEyeGaze.tsx", "utf8");
  // Taps never press by looking; the eye gaze accounts' own pages keep their own look-to-press; Pause has a way back.
  assert.match(layer, /pointerType === "touch"\) return/);
  assert.match(layer, /\^\\\/eye-gaze/);
  assert.match(layer, /data-gaze-resume/);
  assert.ok(!/speechSynthesis/.test(layer));
});
