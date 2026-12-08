// A preview of Arise Mail, Arise Bank and Messenger for the App Store screenshots (duo-store-shots workflow):
// the real plugins, with the server answered here in the browser by a made-up person, so no account is used.
// Not part of any app.   ?screen=mail|bank|chat   &look=dark
import { createRoot } from "react-dom/client";
import { Suspense, lazy } from "react";
import { AuthProvider } from "@/context/AuthContext";
import { openTeamChat } from "@/lib/teamChatLink";
import { DEFAULT_SETTINGS } from "@shared/ariseMail";

const MailApp = lazy(() => import("@/components/mail/MailApp"));
const BankApp = lazy(() => import("@/components/bank/BankApp"));
const TeamChat = lazy(() => import("@/components/TeamChat"));

const q = new URLSearchParams(location.search);
const screen = q.get("screen") || "mail";
const ME = { id: 4242, username: "sample-duo", displayName: "Jordan Rivera", role: "todo", email: "jordan@example.com", accountApproved: true, approvedByTeacher: true };
const now = Date.now(), H = 36e5, D = 864e5;
const iso = (ms: number) => new Date(ms).toISOString();
const day = (ago: number) => new Date(now - ago * D).toISOString().slice(0, 10);

// ——— Arise Mail ————————————————————————————————————————————————————————————————————————————————
let mid = 0;
const mail = (ago: number, name: string, email: string, subject: string, snippet: string, extra: Record<string, unknown> = {}) => ({
  id: `m${++mid}`, thread: `t${mid}`, folder: "inbox", from: { name, email }, to: ["jordan@arisetodo.com"], cc: [], subject, snippet, at: iso(now - ago),
  read: mid > 3, starred: false, labels: [], files: 0, category: "primary", size: 4200, ...extra,
});
const MAIL = [
  mail(0.3 * H, "Maya Chen", "maya@brightside.co", "Signed contract for the Elm Street job", "Here's the signed copy. Can we start Monday at 8? I'll bring the permits.", { files: 1, starred: true }),
  mail(1.2 * H, "Coach Daniel", "daniel@riverfit.com", "Your plan for this week", "Three short sessions and one long run. I moved leg day to Thursday so…"),
  mail(2.5 * H, "Lincoln Elementary", "office@lincoln.k12.us", "Field trip permission: Friday", "Please sign and return by Wednesday. The bus leaves at 9:15 sharp."),
  mail(5 * H, "Sam Rivera", "sam.rivera@gmail.com", "Dinner Saturday?", "Mom says 6:30 works. I'll bring dessert if you do the salad 🙂", { account: "jordan.rivera@gmail.com" }),
  mail(9 * H, "Priya Patel", "priya@northwind.io", "Q1 numbers, the short version", "Revenue is up 18%. The deck is attached, slides 4–6 are the ones to read.", { files: 2 }),
  mail(26 * H, "Dr. Alvarez's office", "frontdesk@alvarezdental.com", "Reminder: cleaning on Tuesday", "Your appointment is Tuesday at 10:00 AM. Reply C to confirm."),
  mail(30 * H, "Northside Realty", "listings@northside.com", "3 new homes match your search", "A 3-bed near Maple Park just listed, open house Sunday 1–3."),
  mail(50 * H, "Alex Kim", "alex@kimdesign.studio", "Logo round two", "I took your notes. The blue one is my favorite but tell me what you think."),
];
const MAIL_HOME = { ready: true, domain: "arisetodo.com", address: "jordan@arisetodo.com", settings: { ...DEFAULT_SETTINGS, name: "Jordan Rivera" }, list: MAIL, accountEmail: "jordan@example.com", admin: false };

// ——— Arise Bank ————————————————————————————————————————————————————————————————————————————————
const acct = (id: string, name: string, mask: string, type: string, subtype: string, current: number, available: number | null, limit: number | null = null) =>
  ({ id, itemId: id.startsWith("c") ? "i2" : "i1", name, mask, type, subtype, current, available, limit, currency: "USD" });
let tid = 0;
const tx = (ago: number, name: string, amount: number, category: string, accountId = "a1", pending = false) =>
  ({ id: `x${++tid}`, accountId, amount, date: day(ago), name, merchant: name, category, detailed: category, pending, currency: "USD" });
const BANK_HOME = {
  ready: true, sandbox: false, admin: false, waiting: false, syncing: false, feedHubs: ["life"],
  items: [
    { id: "i1", institution: "Chase", added: iso(now - 40 * D), lastSync: iso(now - 0.2 * H), accounts: [acct("a1", "Total Checking", "4821", "depository", "checking", 4218.5, 4180.12), acct("a2", "Savings", "9930", "depository", "savings", 12650, 12650)] },
    { id: "i2", institution: "American Express", added: iso(now - 40 * D), lastSync: iso(now - 0.2 * H), accounts: [acct("c1", "Blue Cash Everyday", "1007", "credit", "credit card", 642.31, null, 8000)] },
  ],
  tx: [
    tx(0, "Whole Foods Market", 86.42, "FOOD_AND_DRINK", "a1", true), tx(0, "Shell", 48.1, "TRANSPORTATION", "c1"), tx(1, "Blue Bottle Coffee", 6.75, "FOOD_AND_DRINK", "c1"),
    tx(1, "Payroll · Brightside Co", -2840, "INCOME"), tx(2, "Target", 54.99, "GENERAL_MERCHANDISE", "c1"), tx(3, "Netflix", 15.49, "ENTERTAINMENT", "c1"),
    tx(3, "Spotify", 11.99, "ENTERTAINMENT", "c1"), tx(4, "Chipotle", 14.85, "FOOD_AND_DRINK"), tx(5, "Uber", 22.4, "TRANSPORTATION", "c1"),
    tx(6, "CVS Pharmacy", 18.2, "MEDICAL"), tx(7, "Trader Joe's", 71.06, "FOOD_AND_DRINK"), tx(9, "Planet Fitness", 24.99, "PERSONAL_CARE", "c1"),
    tx(12, "Amazon", 39.98, "GENERAL_MERCHANDISE", "c1"), tx(15, "Payroll · Brightside Co", -2840, "INCOME"), tx(18, "Costco", 182.4, "FOOD_AND_DRINK"),
  ],
  subscriptions: [
    { key: "netflix", name: "Netflix", amount: 15.49, frequency: "monthly", last: day(3), next: day(-27), count: 6, dueDay: 4, category: "ENTERTAINMENT", accountId: "c1" },
    { key: "spotify", name: "Spotify", amount: 11.99, frequency: "monthly", last: day(3), next: day(-27), count: 6, dueDay: 4, category: "ENTERTAINMENT", accountId: "c1" },
    { key: "planet-fitness", name: "Planet Fitness", amount: 24.99, frequency: "monthly", last: day(9), next: day(-21), count: 5, dueDay: 28, category: "PERSONAL_CARE", accountId: "c1" },
  ],
};

// ——— Messenger —————————————————————————————————————————————————————————————————————————————————
const people = [{ id: 4242, name: "Jordan Rivera" }, { id: 11, name: "Maya Chen" }, { id: 12, name: "Sam Rivera" }, { id: 13, name: "Priya Patel" }, { id: 14, name: "Alex Kim" }, { id: 15, name: "Coach Daniel" }];
const mem = (...ids: number[]) => ids.map((id) => ({ id, name: people.find((p) => p.id === id)!.name, role: id === 4242 ? "owner" : "member" }));
const CHATS = [
  { id: "dm-l-11-4242", kind: "chat", hub: "life", name: "", members: mem(4242, 11), ownerId: 4242, createdAt: iso(now - 30 * D), title: "Maya Chen" },
  { id: "family-group", kind: "chat", hub: "life", name: "Rivera family", members: mem(4242, 12, 13), ownerId: 4242, createdAt: iso(now - 60 * D), title: "Rivera family" },
  { id: "dm-l-14-4242", kind: "chat", hub: "life", name: "", members: mem(4242, 14), ownerId: 4242, createdAt: iso(now - 20 * D), title: "Alex Kim" },
  { id: "dm-l-15-4242", kind: "chat", hub: "life", name: "", members: mem(4242, 15), ownerId: 4242, createdAt: iso(now - 10 * D), title: "Coach Daniel" },
];
const sum = (name: string, text: string, ago: number, unread = 0) => ({ last: { name, text, at: iso(now - ago) }, seq: 9, unread });
const CHAT_STATE = {
  me: { id: 4242, name: "Jordan Rivera", status: "", presence: "auto" }, teams: [], chats: CHATS,
  summaries: { "dm-l-11-4242": sum("Maya Chen", "Perfect, see you Monday at 8!", 0.1 * H, 2), "family-group": sum("Sam Rivera", "I'll bring dessert 🍰", 1.5 * H, 3), "dm-l-14-4242": sum("Alex Kim", "Sent you the new logo", 6 * H), "dm-l-15-4242": sum("Coach Daniel", "Great run today 💪", 28 * H) },
  muted: [], saved: [], activityUnread: 2, presence: { "11": "available", "12": "away", "13": "available", "14": "busy", "15": "offline" }, people: people.slice(1),
};
let n = 0;
const msg = (by: number, ago: number, text: string, extra: Record<string, unknown> = {}) =>
  ({ id: `g${++n}`, n, by, name: people.find((p) => p.id === by)!.name, at: iso(now - ago), text, files: [], reactions: {}, mentions: [], ...extra });
const MSGS = [
  msg(12, 3 * H, "Who's in for dinner at Mom's on Saturday?"),
  msg(13, 2.9 * H, "Me! 6:30 still?", { reactions: { like: [12] } }),
  msg(4242, 2.6 * H, "Yes, 6:30. I'll make the salad 🥗"),
  msg(12, 2.4 * H, "I made a list so nobody forgets anything", { poll: { question: "What should we bring?", options: ["Dessert", "Drinks", "Bread"], votes: [[12], [13, 4242], []], multi: true } }),
  msg(13, 1.8 * H, "Added it to the family calendar too", { reactions: { heart: [4242, 12] } }),
  msg(12, 1.5 * H, "I'll bring dessert 🍰"),
];
const LOADED = { msgs: MSGS, seq: n, older: false, typing: ["Priya Patel"], seenBy: { "12": n, "13": n }, presence: CHAT_STATE.presence, status: {}, pinned: [], at: iso(now), call: null };

const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json" } });
const real = window.fetch.bind(window);
window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = new URL(String(typeof input === "string" || input instanceof URL ? input : input.url), location.href);
  if (!url.pathname.startsWith("/api/")) return real(input as any, init);
  const p = url.pathname;
  if (p === "/api/me") return json(ME);
  if (p === "/api/mail") return json(MAIL_HOME);
  if (p === "/api/mail/accounts") return json({ accounts: [{ id: "g1", email: "jordan.rivera@gmail.com", provider: "gmail", lastSync: iso(now - 0.1 * H) }], microsoft: true });
  if (p.startsWith("/api/mail/m/")) { const m = MAIL.find((x) => p.endsWith(x.id)) || MAIL[0]; return json({ message: { ...m, html: `<p>${m.snippet}</p>`, text: m.snippet, bcc: [], replyTo: [], messageId: m.id, inReplyTo: "", references: [], fileList: [] } }); }
  if (p === "/api/bank") return json(BANK_HOME);
  if (p === "/api/team-chat/state") return json(CHAT_STATE);
  if (/\/api\/team-chat\/c\/[^/]+\/messages$/.test(p)) return json(LOADED);
  if (/\/api\/team-chat\/c\/[^/]+\/(scheduled|files|tasks|notes)$/.test(p)) return json({ scheduled: [], files: [], tasks: [], notes: { html: "" } });
  if (p === "/api/team-chat/activity") return json({ activity: [] });
  return json({});
};

const dark = q.get("look") === "dark";
if (screen === "chat" && q.get("open") !== "0") openTeamChat("family-group");
const body = screen === "bank" ? <BankApp /> : screen === "chat" ? <TeamChat token="sample" hub="life" /> : <MailApp />;
createRoot(document.getElementById("root")!).render(<AuthProvider>
  <div className={`min-h-screen ${dark ? "bg-[#0f0f13]" : "bg-white"}`}>
    <Suspense fallback={null}>{body}</Suspense>
  </div>
</AuthProvider>);
