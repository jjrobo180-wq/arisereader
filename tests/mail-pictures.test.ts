// Arise Email (the owner, Dec 22, 2026): "Emails on arise email always hid pictures for privacy, that's annoying- get
// rid of that and allow the user to manually put it on if they want. Also they are cut off".
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DEFAULT_SETTINGS, cleanSettings } from "../shared/ariseMail";

const app = readFileSync(new URL("../client/src/components/mail/MailApp.tsx", import.meta.url), "utf8");

test("pictures show unless you turn on Hide pictures, for everyone, also those with the old setting saved", () => {
  assert.equal(DEFAULT_SETTINGS.hidePictures, false);
  assert.equal(cleanSettings({}).hidePictures, false);
  assert.equal(cleanSettings({ loadImages: false }).hidePictures, false, "the old \"ask first\" default no longer hides them");
  assert.equal(cleanSettings({ hidePictures: true }).hidePictures, true);
  assert.ok(!("loadImages" in cleanSettings({ loadImages: true })));
  assert.match(app, /useState\(!settings\.hidePictures \|\| settings\.imageSenders\.includes\(message\.from\.email\)\)/);
  assert.match(app, /checked=\{draft\.hidePictures\} onChange=\{\(e\) => set\(\{ hidePictures: e\.target\.checked \}\)\} \/>Hide pictures until I ask/);
  assert.doesNotMatch(app, /loadImages/);
});

test("an email wider than the screen is shrunk to fit, not cut off on the right", () => {
  assert.match(app, /<body><div id="am-fit">\$\{body\}<\/div><\/body>/);
  assert.match(app, /if \(natural > room \+ 1\) \{\n\s+const scale = Math\.max\(0\.25, room \/ natural\);/);
  assert.match(app, /box\.style\.transform = `scale\(\$\{scale\}\)`;/);
  assert.match(app, /f\.style\.height = `\$\{Math\.min\(20000, Math\.max\(60, Math\.ceil\(box\.offsetHeight \* scale\) \+ 16\)\) \+ 4\}px`;/);
  assert.match(app, /if \(fitBox\) ro\?\.observe\(fitBox\);/, "measured again as its pictures arrive");
});
