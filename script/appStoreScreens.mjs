// Phone-size screenshots of Todo Super App and Podster for checking layouts before an App Store release
// (.github/workflows/app-store-screens.yml). Serves the two built sites locally and opens them in an
// iPhone-sized Chromium. Arise's hubs use the built-in sample profile (lib/sampleMode.ts), so no
// account is needed; Podster reads the live Podster server for podcasts.
import { createServer } from "node:http";
import { readFile, stat, mkdir, writeFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { chromium } from "playwright";

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".webmanifest": "application/manifest+json", ".woff2": "font/woff2", ".mp3": "audio/mpeg" };
function serve(root, port, fallback) {
  return new Promise((ok) => createServer(async (req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^(\.\.[/\\])+/, "");
    const tries = [join(root, path), join(root, path, "index.html"), join(root, fallback)];
    for (const file of tries) {
      try { if ((await stat(file)).isFile()) { res.writeHead(200, { "Content-Type": TYPES[extname(file)] || "application/octet-stream" }); res.end(await readFile(file)); return; } } catch { /* next */ }
    }
    res.writeHead(404); res.end("not found");
  }).listen(port, ok));
}

const out = "screens";
await mkdir(out, { recursive: true });
await serve("dist/public", 4173, "index.html");
await serve("podscroll/dist", 4174, "app/index.html");
const browser = await chromium.launch();
const results = [];
async function shot(name, fn, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: opts.dark ? "dark" : "light", userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1" });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e?.message || e)));
  try { await fn(page); await page.screenshot({ path: `${out}/${name}.png` }); results.push(`ok   ${name}${errors.length ? `  (page errors: ${errors.slice(0, 3).join(" | ")})` : ""}`); }
  catch (e) { results.push(`FAIL ${name}: ${e?.message || e}`); try { await page.screenshot({ path: `${out}/${name}-fail.png` }); } catch { /* none */ } }
  await ctx.close();
}
const A = "http://localhost:4173", P = "http://localhost:4174";
const wait = (page, ms) => page.waitForTimeout(ms);
/** The sample profile only runs inside /duo-preview.html?sample=1, so the app is framed full screen there. */
const sample = async (page, hash) => {
  await page.goto(`${A}/duo-preview.html?sample=1`);
  await page.evaluate((src) => { document.body.innerHTML = `<iframe id="f" src="${src}" style="position:fixed;inset:0;width:100%;height:100%;border:0"></iframe>`; document.body.style.margin = "0"; }, `/app#${hash}`);
  await wait(page, 7000);
  // First open of the day shows the Daily brief over the hub: close it like a person would.
  const brief = page.frameLocator("#f").getByRole("button", { name: "Close the brief" });
  if (await brief.count()) { await brief.first().click(); await wait(page, 800); }
};
/** Podster asks for interests the first time: skip it like a person would. */
const pod = async (page) => {
  await page.goto(`${P}/app/`); await wait(page, 7000);
  const skip = page.getByRole("button", { name: "Skip for now" });
  if (await skip.count()) { await skip.first().click(); await wait(page, 1500); }
};

await shot("arise-signin", async (p) => { await p.goto(`${A}/#/signin`); await wait(p, 3000); });
await shot("arise-privacy", async (p) => { await p.goto(`${A}/privacy/`); await wait(p, 500); });
await shot("arise-support", async (p) => { await p.goto(`${A}/support/`); await wait(p, 500); });
await shot("arise-terms-dark", async (p) => { await p.goto(`${A}/terms/`); await wait(p, 500); }, { dark: true });
await shot("lifehub-home", (p) => sample(p, "/lifehub?pane=home"));
await shot("lifehub-tasks", (p) => sample(p, "/lifehub?pane=tasks"));
await shot("lifehub-calendar", (p) => sample(p, "/lifehub?go=calendar"));
await shot("lifehub-notifications", (p) => sample(p, "/lifehub?go=notifications"));
await shot("lifehub-more-menu", async (p) => {
  await sample(p, "/lifehub?pane=home");
  const f = p.frameLocator("#f");
  await f.getByTestId("life-more").click();
  await wait(p, 600);
});
await shot("lifehub-account-privacy", async (p) => {
  await sample(p, "/lifehub?pane=home");
  const f = p.frameLocator("#f");
  await f.getByTestId("life-more").click();
  await f.getByTestId("life-more-privacy").click();
  await wait(p, 600);
});
await shot("lifehub-account-delete", async (p) => {
  await sample(p, "/lifehub?pane=home");
  const f = p.frameLocator("#f");
  await f.getByTestId("life-more").click();
  await f.getByTestId("life-more-privacy").click();
  await f.getByTestId("account-delete-open").click();
  await wait(p, 600);
});
await shot("duo-split", (p) => sample(p, "/duo"));
await shot("podplus-home", (p) => pod(p));
await shot("podplus-home-dark", (p) => pod(p), { dark: true });
await shot("podplus-menu", async (p) => {
  await pod(p);
  await p.getByRole("button", { name: /menu/i }).first().click(); await wait(p, 800);
});
await shot("podplus-account-privacy", async (p) => {
  await pod(p);
  await p.getByRole("button", { name: /menu/i }).first().click(); await wait(p, 600);
  await p.getByRole("button", { name: "Account & privacy" }).last().click(); await wait(p, 600);
});
await shot("podplus-account-delete", async (p) => {
  await pod(p);
  await p.getByRole("button", { name: /menu/i }).first().click(); await wait(p, 600);
  await p.getByRole("button", { name: "Account & privacy" }).last().click(); await wait(p, 600);
  await p.getByTestId("pod-delete-account").click(); await wait(p, 600);
});
await shot("podplus-social", async (p) => {
  await pod(p);
  await p.getByRole("button", { name: /menu/i }).first().click(); await wait(p, 600);
  await p.getByRole("button", { name: /^Social/ }).first().click(); await wait(p, 6000);
});
await shot("podplus-music", async (p) => {
  await p.goto(`${P}/app/#/music`); await wait(p, 6000);
  const skip = p.getByRole("button", { name: "Skip for now" });
  if (await skip.count()) { await skip.first().click(); }
  await wait(p, 10000);
});
await shot("podplus-tab-you", async (p) => { await pod(p); await p.getByTestId("pod-tab-you").click(); await wait(p, 800); });
await shot("podplus-tab-create", async (p) => { await pod(p); await p.getByTestId("pod-tab-create").click(); await wait(p, 800); });
await shot("lifehub-add-menu", async (p) => {
  await sample(p, "/lifehub?pane=home");
  await p.frameLocator("#f").getByTestId("life-tab-add").click();
  await wait(p, 600);
});
await shot("lifehub-tab-you", async (p) => {
  await sample(p, "/lifehub?pane=home");
  await p.frameLocator("#f").getByTestId("life-tab-you").click();
  await wait(p, 600);
});
await shot("lifehub-tab-apps", async (p) => {
  await sample(p, "/lifehub?pane=tasks");
  await p.frameLocator("#f").getByTestId("life-tab-apps").click();
  await wait(p, 900);
});
await shot("podplus-study-pod", async (p) => { await p.goto(`${P}/app/#/study`); await wait(p, 6000); const skip = p.getByRole("button", { name: "Skip for now" }); if (await skip.count()) await skip.first().click(); await wait(p, 1500); });
await shot("podplus-meeting-pod", async (p) => { await p.goto(`${P}/app/#/meeting`); await wait(p, 6000); const skip = p.getByRole("button", { name: "Skip for now" }); if (await skip.count()) await skip.first().click(); await wait(p, 1500); });
await shot("podplus-create-sheet", async (p) => { await pod(p); await p.getByTestId("pod-tab-create").click(); await wait(p, 800); });
await shot("workhub-home", (p) => sample(p, "/hub"));
await shot("workhub-tab-you", async (p) => { await sample(p, "/hub"); await p.frameLocator("#f").getByTestId("hub-tab-you").click(); await wait(p, 600); });
await shot("podplus-continue", async (p) => {
  await p.addInitScript(() => { try { localStorage.setItem("earshot.spots", JSON.stringify({ "1000650000001": { t: 1260, secs: 3300, title: "How the Universe Began, Part 2", show: "Sample Science Show", showId: "1", art: "", at: Date.now() }, "1000650000002": { t: 600, secs: 2900, title: "The Hunt for a Lost City: the Long Version of a Very Long Title", show: "History Hour", showId: "2", art: "", at: Date.now() - 9e5 } })); } catch {} });
  await pod(p);
});
await shot("podplus-import", async (p) => { await p.goto(`${P}/app/#/import`); await wait(p, 6000); const skip = p.getByRole("button", { name: "Skip for now" }); if (await skip.count()) await skip.first().click(); await wait(p, 1200); });
await shot("todo-walkthrough", async (p) => {
  await sample(p, "/lifehub?pane=home");
  await p.frameLocator("#f").locator("body").evaluate(() => window.dispatchEvent(new Event("arise:walkthrough")));
  await wait(p, 700);
});
await shot("todo-walkthrough-split", async (p) => {
  await sample(p, "/lifehub?pane=home");
  const f = p.frameLocator("#f");
  await f.locator("body").evaluate(() => window.dispatchEvent(new Event("arise:walkthrough")));
  await wait(p, 500);
  for (let k = 0; k < 7; k++) { await f.getByTestId("walkthrough-next").click(); await wait(p, 150); }
  await wait(p, 400);
});
await shot("workhub-more-menu", async (p) => { await sample(p, "/hub"); await p.frameLocator("#f").getByTestId("hub-more").click(); await wait(p, 600); });
await shot("workhub-gallery", async (p) => { await sample(p, "/hub"); const f = p.frameLocator("#f"); await f.getByTestId("hub-more").click(); await wait(p, 300); await f.getByTestId("hub-more-gallery").click(); await wait(p, 1500); });
await shot("lifehub-gallery-search", async (p) => { await sample(p, "/lifehub?pane=home"); const f = p.frameLocator("#f"); await f.getByTestId("life-more").click(); await wait(p, 300); await f.getByTestId("life-more-gallery").click(); await wait(p, 1200); const box = f.getByRole("searchbox").first(); if (await box.count()) { await box.fill("calorie"); await wait(p, 800); } });
await shot("podplus-could-save", async (p) => {
  await p.addInitScript(() => { try { const d = new Date(); const m = new Date(d.getFullYear(), d.getMonth(), d.getDate()); m.setDate(m.getDate() - ((m.getDay() + 6) % 7)); const wk = `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, "0")}-${String(m.getDate()).padStart(2, "0")}`; localStorage.setItem("earshot.couldSave", JSON.stringify({ total: { ads: 4300, intros: 0, speed: 0 }, weeks: { [wk]: { ads: 1850, intros: 0, speed: 0 } } })); } catch {} });
  await pod(p);
});
await shot("podplus-privacy", async (p) => { await p.goto(`${P}/privacy/`); await wait(p, 500); });
await shot("podplus-support-dark", async (p) => { await p.goto(`${P}/support/`); await wait(p, 500); }, { dark: true });

// Each look is its own system: its main screens in the real app, on the sample profile.
// LOOKS_ONLY=a,b limits the run to those looks (and their night and start-menu screens).
const ALL_LOOKS = ["vinyl", "hush", "aurora", "atelier", "blueprint", "arcade", "typewriter", "darkroom", "zen", "cockpit", "pocket", "glass", "desktop", "millennium", "workstation", "retro", "monolith", "ink", "neon", "orbit", "spinner", "bubbles", "lava", "marbles", "synth", "jelly", "orrery", "dial", "ferro", "slots"];
const ONLY = process.env.LOOKS_ONLY ? new Set(process.env.LOOKS_ONLY.split(",")) : null;
// By default, the ten newest looks (set LOOKS_ONLY for others).
const LOOKS = ONLY ? ALL_LOOKS.filter((l) => ONLY.has(l)) : ALL_LOOKS.slice(-10);
const withLook = async (p, id, hash) => { await p.addInitScript((look) => { try { sessionStorage.setItem("arise-sample:arise-shared-look", JSON.stringify({ theme: look })); } catch { /* none */ } }, id); await sample(p, hash); };
const inBatches = async (jobs, size = 6) => { for (let i = 0; i < jobs.length; i += size) await Promise.all(jobs.slice(i, i + size).map((j) => j())); };
const lookJobs = [];
for (const id of LOOKS) {
  for (const [name, hash] of [["home", "/lifehub?pane=home"], ["tasks", "/lifehub?pane=tasks"], ["calendar", "/lifehub?go=calendar"], ["notes", "/lifehub?go=notes"], ["app", "/lifehub?go=notifications"]])
    lookJobs.push(() => shot(`look-${id}-${name}`, (p) => withLook(p, id, hash)));
  lookJobs.push(() => shot(`look-work-${id}-home`, (p) => withLook(p, id, "/hub")));
  for (const nav of ["tasks", "calendar", "notes"]) lookJobs.push(() => shot(`look-work-${id}-${nav}`, async (p) => { await withLook(p, id, "/hub"); await p.frameLocator("#f").locator(`[data-nav="${nav}"]`).click(); await wait(p, 1200); }));
}
for (const nav of ["you", "add", "apps"]) lookJobs.push(() => shot(`look-studio-${nav}`, async (p) => { await withLook(p, "studio", "/lifehub?pane=home"); await p.frameLocator("#f").locator(`[data-nav="${nav}"]`).click(); await wait(p, 800); }));
for (const id of ["studio", "frost"]) { lookJobs.push(() => shot(`look-work-${id}-add`, async (p) => { await withLook(p, id, "/hub"); await p.frameLocator("#f").locator('[data-nav="add"]').click(); await wait(p, 800); })); lookJobs.push(() => shot(`look-work-${id}-apps`, async (p) => { await withLook(p, id, "/hub"); await p.frameLocator("#f").locator('[data-nav="apps"]').click(); await wait(p, 800); })); }
// Night mode, on the looks that are light by day.
const nightOf = async (p, id, hash) => { await p.addInitScript(() => { try { for (const k of ["arise-todo-night", "arise-hub-night"]) sessionStorage.setItem(`arise-sample:${k}`, "1"); } catch { /* none */ } }); await withLook(p, id, hash); };
// The taskbar looks' start menus, and Arise Notes in each new look.
for (const id of ["millennium", "workstation", "retro"].filter((l) => LOOKS.includes(l))) lookJobs.push(() => shot(`look-${id}-start`, async (p) => { await withLook(p, id, "/lifehub?pane=home"); await p.frameLocator("#f").getByTestId("sys-start").click(); await wait(p, 800); }));
for (const id of ["pocket", "glass", "desktop", "millennium", "workstation", "retro", "monolith", "ink", "neon", "orbit"].filter((l) => LOOKS.includes(l))) lookJobs.push(() => shot(`look-${id}-ainotes`, (p) => withLook(p, id, "/arise-notes")));
for (const id of ["spinner", "bubbles", "lava", "marbles", "synth", "jelly", "orrery", "dial", "ferro", "slots"].filter((l) => LOOKS.includes(l))) lookJobs.push(() => shot(`look-${id}-ainotes`, (p) => withLook(p, id, "/arise-notes")));
// Arise Notes in the newest looks, from its real components (script/notesLooksPreview.tsx).
for (const id of LOOKS) for (const [name, qs] of [["notes-home", "view=home"], ["notes-rec", "view=rec"], ["notes-night", "view=home&night=1"]])
  lookJobs.push(() => shot(`look-${id}-${name}`, async (p) => { await p.goto(`${A}/notes-looks/?look=${id}&${qs}`); await wait(p, 1500); }));
// Arise Notes' Notes tab: folders and notes in its professional look, light and dark, under any look.
for (const [name, qs] of [["folders", "pane=folders"], ["list", "pane=list"], ["grid", "pane=list&view=grid"], ["folders-dark", "pane=folders&dark=1&look=neon"], ["list-dark", "pane=list&dark=1&look=neon"], ["folders-bubbles", "pane=folders&look=bubbles"]])
  lookJobs.push(() => shot(`notes-pages-${name}`, async (p) => { await p.goto(`${A}/notes-pages/?${qs}`); await wait(p, 1800); }));
lookJobs.push(() => shot("notes-pages-new-folder", async (p) => { await p.goto(`${A}/notes-pages/?pane=folders`); await wait(p, 1500); await p.getByTestId("pages-new-folder").click(); await wait(p, 600); }));
// The interactive looks, mid-play: a flick, a pop, a turn, a key, a pull.
const playWith = (id, name, act) => LOOKS.includes(id) && lookJobs.push(() => shot(`look-${id}-${name}`, async (p) => { await withLook(p, id, "/lifehub?pane=home"); const f = p.frameLocator("#f"); await act(p, f); }));
const drag = async (p, f, sel, path) => { const b = await f.locator(sel).first().boundingBox(); if (!b) return; const cx = b.x + b.width / 2, cy = b.y + b.height / 2; await p.mouse.move(cx + path[0][0] * b.width / 2, cy + path[0][1] * b.height / 2); await p.mouse.down(); for (const [x, y] of path.slice(1)) await p.mouse.move(cx + x * b.width / 2, cy + y * b.height / 2, { steps: 4 }); await p.mouse.up(); };
const arc = Array.from({ length: 9 }, (_, i) => [Math.cos(-Math.PI / 2 + i * .35) * .8, Math.sin(-Math.PI / 2 + i * .35) * .8]);
playWith("spinner", "spin", async (p, f) => { await drag(p, f, ".ty-spinner", arc); await wait(p, 300); });
playWith("bubbles", "pop", async (p, f) => { for (const i of [13, 14, 15]) await f.locator(".ty-bubble").nth(i).dispatchEvent("pointerdown"); await wait(p, 500); });
playWith("dial", "turn", async (p, f) => { await drag(p, f, ".ty-dialwrap", arc.slice(0, 5)); await wait(p, 400); });
playWith("synth", "key", async (p, f) => { await f.locator(".ty-keys button").nth(3).dispatchEvent("pointerdown"); await wait(p, 120); });
playWith("slots", "pull", async (p, f) => { await f.getByTestId("ty-lever").click(); await wait(p, 1800); });
playWith("orrery", "day", async (p, f) => { await f.locator(".ty-orrery-days button").nth(2).click(); await wait(p, 500); });
playWith("marbles", "shake", async (p, f) => { await drag(p, f, ".ty-jar", [[-.6, 0], [.6, -.2], [-.6, .2], [.6, 0]]); await wait(p, 200); });
for (const id of ["bubbles", "jelly", "dial", "hush", "atelier", "typewriter", "zen", "pocket", "desktop", "millennium", "workstation", "retro", "ink"].filter((l) => LOOKS.includes(l))) {
  for (const [name, hash] of [["home", "/lifehub?pane=home"], ["tasks", "/lifehub?pane=tasks"], ["calendar", "/lifehub?go=calendar"], ["app", "/lifehub?go=notifications"], ["work", "/hub"]])
    lookJobs.push(() => shot(`night-${id}-${name}`, (p) => nightOf(p, id, hash)));
  lookJobs.push(() => shot(`night-${id}-bell`, async (p) => { await nightOf(p, id, "/lifehub?pane=home"); await p.frameLocator("#f").getByTestId("notification-bell").click(); await wait(p, 900); }));
  lookJobs.push(() => shot(`night-${id}-you`, async (p) => { await nightOf(p, id, "/lifehub?pane=home"); await p.frameLocator("#f").locator('[data-nav="you"]').click(); await wait(p, 800); }));
}
for (const mode of ["light", "dark"]) lookJobs.push(() => shot(`fit-tide-${mode}`, async (p) => { await p.addInitScript((m) => { try { sessionStorage.setItem("arise-sample:arise-fit-palette", "tide"); sessionStorage.setItem("arise-sample:arise-fit-theme", m); } catch { /* none */ } }, mode); await sample(p, "/fit"); }));
// The Minutes page's classes, with students in two classes.
const withClasses = async (p, look) => {
  await p.addInitScript((id) => { try {
    const plan = (pid, student, block) => ({ id: pid, student, kind: "Push-in", minutesPerWeek: 60, days: { Mon: 30, Wed: 30 }, block, teacher: "Ms. Lee", subject: "Reading", since: "2026-09-01" });
    sessionStorage.setItem("arise-sample:workspace:work", JSON.stringify({ updatedAt: new Date().toISOString(), workspace: { version: 1, students: [{ id: "s1", name: "Amy Fox" }, { id: "s2", name: "Ben Ray" }, { id: "s3", name: "Cal Moss" }], minuteBlocks: [{ id: "b1", name: "Block 1" }, { id: "b2", name: "Block 2" }], services: [plan("a", "Amy Fox", "b1"), plan("c", "Cal Moss", "b2")], layout: { theme: id } } }));
    sessionStorage.setItem("arise-sample:arise-hub-minutes-look", "class"); sessionStorage.setItem("workhub_last_tab_-4242", "minutes"); sessionStorage.setItem("arise-sample:workhub_last_tab_-4242", "minutes");
    sessionStorage.setItem("arise-sample:arise-shared-look", JSON.stringify({ theme: id }));
  } catch { /* none */ } }, look);
  await sample(p, "/hub");
};
for (const look of ["classic", "studio", "punch", "tide", "hush", "gazette"]) {
  lookJobs.push(() => shot(`classes-${look}`, (p) => withClasses(p, look)));
  lookJobs.push(() => shot(`classes-add-${look}`, async (p) => { await withClasses(p, look); await p.frameLocator("#f").getByTestId("class-add").first().click(); await wait(p, 700); }));
  lookJobs.push(() => shot(`classes-delete-${look}`, async (p) => { await withClasses(p, look); await p.frameLocator("#f").getByTestId("class-delete").first().click(); await wait(p, 700); }));
}
await inBatches(lookJobs);

await browser.close();
console.log(results.join("\n"));
await writeFile(`${out}/results.txt`, results.join("\n") + "\n");
process.exit(0);
