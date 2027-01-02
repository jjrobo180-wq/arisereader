// Siri and the Shortcuts app for the Kindle Fridge Screen (native/arise-intents/AriseKindleIntents.swift):
//   "Leave a note on the Kindle"      arisetodo://kindle?do=note&text=…      a note on the fridge screen (plugin data)
//   "Add milk to the Kindle list"     arisetodo://kindle?do=add&text=milk    the grocery list the Kindle shows
//   "Announce on the Kindle"          arisetodo://kindle?do=announce&text=…  huge on the Kindle until OK
// The intent opens the app with the link; the app does it and says so in a toast.
import { nativeCall, nativeListen } from "@/lib/nativeApp";
import { API_BASE } from "@/lib/queryClient";
import { toast } from "@/hooks/use-toast";
import { addNote, cleanKindle } from "@shared/kindleSettings";
import { readKindleLink, type KindleLink } from "@shared/kindleConnect";

const auth = (): { token: string; name: string } | null => {
  try { const a = (window as any).__ariseAuth; return a?.token ? { token: a.token, name: String(a.user?.displayName || a.user?.username || "").split(" ")[0] } : null; } catch { return null; }
};

async function perform(link: KindleLink): Promise<string> {
  const who = auth();
  if (!who) throw new Error("Sign in to Todo Super App first.");
  const headers = { Authorization: `Bearer ${who.token}`, "Content-Type": "application/json" };
  if (link.do === "note") {
    const r = await fetch(`${API_BASE}/api/app-data/kindle`, { headers });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.message || "Couldn't reach your Kindle's notes.");
    const next = addNote(cleanKindle(j.data), { text: link.text, by: who.name, pinned: false, until: "", hub: "all" });
    const w = await fetch(`${API_BASE}/api/app-data/kindle`, { method: "PUT", headers, body: JSON.stringify({ data: next }) });
    if (!w.ok) throw new Error("Couldn't save the note.");
    return "Note left on the Kindle.";
  }
  const r = await fetch(`${API_BASE}/api/kindle-link/siri`, { method: "POST", headers, body: JSON.stringify({ do: link.do, text: link.text }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.message || "That didn't work.");
  return j.message || "Done.";
}

export function listenForKindleLinks(): void {
  let last = "";
  const run = (url?: string) => {
    const link = url ? readKindleLink(url) : null;
    if (!link) return;
    const key = `${url}@${Math.floor(Date.now() / 3000)}`;
    if (key === last) return;
    last = key;
    // Signed in takes a moment after a cold start.
    const go = (tries: number) => {
      if (!auth() && tries > 0) { window.setTimeout(() => go(tries - 1), 700); return; }
      perform(link).then((m) => toast({ title: m })).catch((e) => toast({ title: e?.message || "That didn't work." }));
    };
    go(10);
  };
  nativeCall(/^App$/, "App", "getLaunchUrl").then((r: any) => run(r?.url)).catch(() => {});
  void nativeListen("App", "appUrlOpen", (e: any) => run(e?.url));
}
