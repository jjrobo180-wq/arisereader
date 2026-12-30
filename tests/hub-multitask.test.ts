// Now Playing and the plugin switcher (Dec 30, 2026; the owner: "anything that plays music when a user goes out of the
// plugin to another plugin that audio should still play with a playing now tab that stays open everywhere in arise
// todo until user closes it … also a multitasking plugin switcher like iPhone up to standard").
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { AUDIO_SECTIONS, cardShotKey, cleanRecents, dropRecent, isListening, playClock, playsAudio, pushRecent, switcherCards } from "../shared/hubMultitask";

const read = (f: string) => readFileSync(f, "utf8");

test("which plugins keep playing, and what counts as listening", () => {
  for (const s of ["podster", "music", "radio", "audiobooks", "meditate", "sleep", "bible"]) assert.ok(playsAudio(s), s);
  for (const s of ["tasks", "home", "weather", "", null]) assert.equal(playsAudio(s as string), false, String(s));
  assert.ok(AUDIO_SECTIONS.includes("podster"));
  assert.equal(isListening(Infinity), true, "a live stream");
  assert.equal(isListening(NaN), true, "not known yet");
  assert.equal(isListening(1800), true);
  assert.equal(isListening(3), false, "a tap sound");
  assert.equal(playClock(65), "1:05");
  assert.equal(playClock(3725), "1:02:05");
});

test("recent plugins: newest first, no Home, no repeats, at most 12", () => {
  let r: string[] = [];
  for (const id of ["weather", "money", "home", "weather", "podster"]) r = pushRecent(r, id);
  assert.deepEqual(r, ["podster", "weather", "money"]);
  assert.deepEqual(dropRecent(r, "weather"), ["podster", "money"]);
  assert.equal(Array.from({ length: 20 }, (_, i) => `p${i}`).reduce((l, id) => pushRecent(l, id), [] as string[]).length, 12);
  assert.deepEqual(cleanRecents(["a", "a", 3, "home", "", "b"]), ["a", "b"]);
  assert.deepEqual(cleanRecents("x"), []);
  const items = [{ id: "money" }, { id: "weather" }];
  assert.deepEqual(switcherCards(["gone", "weather", "money"], items).map((i) => i.id), ["weather", "money"]);
  assert.equal(cardShotKey("weather", "life"), "life-weather");
  assert.equal(cardShotKey("office-app-life-docs", "life"), "life-docs");
  assert.equal(cardShotKey("work-weather", "work"), "work-weather");
});

test("the Now Playing store picks up long, audible audio in a plugin that plays audio, and follows it", async () => {
  // A stand-in for the browser's audio element and lock-screen info.
  class Media {
    duration = NaN; currentTime = 0; paused = true; ended = false; muted = false; volume = 1; readyState = 0;
    private on = new Map<string, Set<() => void>>();
    addEventListener(e: string, f: () => void) { if (!this.on.has(e)) this.on.set(e, new Set()); this.on.get(e)!.add(f); }
    removeEventListener(e: string, f: () => void) { this.on.get(e)?.delete(f); }
    fire(e: string) { for (const f of [...(this.on.get(e) ?? [])]) f(); }
    play() { this.paused = false; return Promise.resolve(); }
    pause() { this.paused = true; this.fire("pause"); }
  }
  (globalThis as any).HTMLMediaElement = Media;
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: { mediaSession: { metadata: { title: "Episode 12", artist: "The Show", artwork: [{ src: "art.jpg" }] } } } });
  const np = await import("../client/src/lib/nowPlaying");
  np.installNowPlaying();
  // A tap sound in Tasks: nothing.
  np.setNowPlayingPlace("tasks", "Tasks");
  const beep = new Media(); beep.duration = 2; beep.readyState = 1; beep.play();
  assert.equal(np.nowPlaying(), null);
  // An episode in Podcasts: it's what's playing, with the lock screen's words.
  np.setNowPlayingPlace("podster", "Podcasts");
  const ep = new Media(); ep.play(); ep.duration = 1800; ep.readyState = 3; ep.fire("playing");
  assert.equal(np.nowPlaying()?.section, "podster");
  assert.equal(np.nowPlaying()?.title, "Episode 12");
  assert.equal(np.nowPlaying()?.sub, "The Show");
  assert.equal(np.nowPlaying()?.playing, true);
  // Off to Tasks: still playing, still Podcasts'; the next episode starts on its own and is followed.
  np.setNowPlayingPlace("tasks", "Tasks");
  ep.currentTime = 100; ep.fire("timeupdate");
  np.nowPlayingSkip(30);
  assert.equal(ep.currentTime, 130);
  const next = new Media(); next.duration = 2400; next.readyState = 3; next.play();
  assert.equal(np.nowPlaying()?.section, "podster");
  next.fire("timeupdate");
  np.nowPlayingToggle();
  assert.equal(next.paused, true, "the bar controls the episode playing now");
  // A muted warm-up isn't taken for it.
  np.setNowPlayingPlace("podster", "Podcasts");
  const warm = new Media(); warm.muted = true; warm.duration = 3000; warm.readyState = 3; warm.play();
  next.play(); next.fire("play");
  assert.equal(np.nowPlaying()?.playing, true);
  // Close: the sound stops and the bar goes.
  np.closeNowPlaying();
  assert.equal(next.paused, true);
  assert.equal(np.nowPlaying(), null);
});

test("LifeHub and FamilyHub keep the playing plugin open, hidden, and draw the bar and the switcher", () => {
  const app = read("client/src/pages/AriseTodo.tsx");
  assert.match(app, /const audioSection: FamilySection \| null = playsAudio\(shown\) \? shown : nowPlayingState && playsAudio\(nowPlayingState\.section\)/);
  assert.match(app, /const pageContent: ReactNode = audioSection && audioSection === shown \? null : familyContent;/);
  assert.match(app, /data-testid="audio-plugin-spot"/);
  assert.match(app, /hidden=\{!on\}/);
  assert.match(app, /<NowPlayingBar shown=/);
  assert.match(app, /<PluginSwitcherHost hub="life"/);
  assert.match(app, /<PhoneTabBar onSwitcher=\{/);
  // The new hooks come before the early returns (React error 310 otherwise).
  assert.ok(app.indexOf("useEffect(() => { setNowPlayingPlace(shown, npName); }") < app.indexOf('  if (!user) return <Redirect to="/signin" replace />;'));
});

test("WorkHub has the switcher too, with its state above the early returns", () => {
  const hub = read("client/src/pages/TeacherHub.tsx");
  assert.match(hub, /<PluginSwitcherHost hub="work"/);
  assert.match(hub, /<PhoneTabBar hub="work" onSwitcher=\{/);
  assert.ok(hub.indexOf("const [switcherOpen, setSwitcherOpen] = useState(false);") < hub.indexOf('  if (!user) return <Redirect to="/signin" replace />;'));
});

test("the bottom bar opens the switcher on a swipe up or a hold on Plugins, in every look", () => {
  const bar = read("client/src/components/family-hub/PhoneTabBar.tsx");
  assert.match(bar, /<div style=\{\{ display: "contents" \}\} \{\.\.\.switchGesture\}/);
  assert.match(bar, /setTimeout\(fire, 480\)/);
  assert.match(bar, /if \(dy < -42 && Math\.abs\(dy\) > Math\.abs\(dx\) \* 1\.3\) fire\(\);/);
  const sw = read("client/src/components/hub-pieces/PluginSwitcher.tsx");
  for (const id of ["plugin-switcher", "switcher-done"]) assert.match(sw, new RegExp(`data-testid="${id}"`));
  assert.match(sw, /dy < -110/);
  const npb = read("client/src/components/hub-pieces/NowPlayingBar.tsx");
  for (const id of ["now-playing-bar", "now-playing-open", "now-playing-toggle", "now-playing-back", "now-playing-ahead", "now-playing-close"]) assert.match(npb, new RegExp(`data-testid="${id}"`), id);
});

test("the iPhone app keeps playing with the phone locked (background audio), once", () => {
  const dir = mkdtempSync(join(tmpdir(), "mt-plist-"));
  const plist = join(dir, "Info.plist");
  writeFileSync(plist, `<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd"><plist version="1.0"><dict><key>UIBackgroundModes</key><array><string>location</string><string>remote-notification</string></array></dict></plist>`);
  execFileSync("python3", [new URL("../arisetodo/ios-app/configure-ios.py", import.meta.url).pathname, plist]);
  execFileSync("python3", [new URL("../arisetodo/ios-app/configure-ios.py", import.meta.url).pathname, plist]);
  const out = readFileSync(plist, "utf8");
  assert.equal(out.match(/<string>audio<\/string>/g)?.length, 1);
  assert.match(out, /<string>remote-notification<\/string>/);
  assert.doesNotMatch(out, /<string>location<\/string>/);
});
