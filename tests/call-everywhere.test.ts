// A call keeps going when you leave Messages, with a "Call in progress" bar on every page that takes you straight back
// to it (the owner, Dec 12, 2026), and Messages on a phone is one color in the Lilac look too.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { activeCall, endCall, showCall, shrinkCall, startCall } from "../client/src/lib/activeCall";

const read = (f: string) => readFileSync(f, "utf8");
const me = { id: 1, name: "Jermaine" };
const start = (conv: string, onEnded?: (why?: string) => void) => startCall({ conv, title: "Sam", token: "t", me, video: true, isDm: true, onEnded });

test("one call for the whole app: open, step away, come back, hang up", () => {
  const ended: (string | undefined)[] = [];
  assert.equal(start("dm-a", (w) => ended.push(w)), true);
  assert.equal(activeCall()?.small, false, "opens full screen");
  shrinkCall();
  assert.equal(activeCall()?.small, true, "steps away with the call going");
  assert.equal(start("dm-b"), false, "a second chat can't start another call");
  assert.equal(activeCall()?.conv, "dm-a");
  assert.equal(activeCall()?.small, false, "and the call you're in comes back instead");
  shrinkCall(); showCall();
  assert.equal(activeCall()?.small, false, "Return: straight back to the call");
  assert.equal(start("dm-a"), true, "the same chat's call button opens the same call");
  endCall("Call ended.");
  assert.equal(activeCall(), null);
  assert.deepEqual(ended, ["Call ended."], "the chat hears how it ended");
});

test("the call lives in the app, not in the chat, so leaving Messages doesn't hang up", () => {
  const app = read("client/src/App.tsx"), host = read("client/src/components/CallHost.tsx"), chat = read("client/src/components/TeamChat.tsx"), call = read("client/src/components/TeamCall.tsx");
  assert.match(app, /<AppInner \/>\s*\{\/\*[^*]*\*\/\}\s*<CallHost \/>/, "mounted once, beside every page");
  assert.ok(!/<TeamCall\b/.test(chat), "the chat no longer draws the call itself");
  assert.match(chat, /startCall\(\{ token, conv,/);
  assert.match(host, /<TeamCall key=\{call\.conv\}[^>]*onClose=\{\(why\) => endCall\(why\)\} onMinimize=\{shrinkCall\}/);
  assert.match(host, /window\.addEventListener\("hashchange", go\)/, "going elsewhere in the app keeps the call behind the bar");
  assert.match(host, /data-testid="call-pill"/);
  assert.match(host, /data-testid="call-pill-return"[\s\S]*Return/);
  assert.match(host, /aria-label="Hang up"[^>]*data-testid="call-pill-hangup"/);
  assert.match(call, /data-testid="call-minimize"/);
  assert.match(call, /onMinimize\?: \(\) => void/);
});

test("Messages on a phone in the Lilac look: one color, edge to edge", () => {
  const css = read("client/src/messengerLooks.css");
  assert.match(css, /html\[data-msg-full\]:has\(\[data-phone-look="lilac"\]\), html\[data-msg-full\]:has\(\[data-phone-look="lilac"\]\) body, html\[data-msg-full\] \[data-phone-look="lilac"\] \{ background: var\(--amsg-bg, #ffffff\) !important; \}/);
  assert.match(css, /html\[data-msg-full\] \[data-phone-look="lilac"\] main\[data-tour\] \{ margin: 0 !important; border-radius: 0 !important; box-shadow: none !important; background: var\(--amsg-bg, #ffffff\) !important; \}/);
});
