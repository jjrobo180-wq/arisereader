// Arise Offline AI: facts the admin teaches (server/offlineAi.ts), as they're stored. Its own small file, so the
// server doesn't load the whole offline AI to keep them.
/** Facts the admin adds (server/offlineAi.ts), as they're stored: words to look for, and the answer. */
export type TaughtFact = { id: string; k: string; a: string; at: string };
export function cleanTaughtFacts(raw: unknown): TaughtFact[] {
  const out: TaughtFact[] = [];
  for (const x of Array.isArray(raw) ? raw.slice(0, 2000) : []) {
    if (!x || typeof x !== "object") continue;
    const k = typeof (x as any).k === "string" ? (x as any).k.toLowerCase().replace(/[^a-z0-9|' -]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 200) : "";
    const a = typeof (x as any).a === "string" ? (x as any).a.replace(/\s+/g, " ").trim().slice(0, 1200) : "";
    if (!k || !a || k.replace(/[| ]/g, "").length < 3) continue;
    const id = typeof (x as any).id === "string" && /^[a-z0-9-]{1,40}$/.test((x as any).id) ? (x as any).id : `f${out.length}-${k.replace(/[^a-z0-9]+/g, "-").slice(0, 24)}`;
    out.push({ id, k, a, at: typeof (x as any).at === "string" ? (x as any).at.slice(0, 30) : "" });
  }
  return out;
}
/** "When does the pool open, pool hours" → "pool open|pool hours": the words people would use, each line one way to ask. */
export function factWords(ask: string): string {
  return ask.split(/[,\n]+/).map((x) => x.toLowerCase().replace(/[^a-z0-9' ]+/g, " ").split(/\s+/).filter((w) => w.length > 2 && !/^(what|when|where|who|how|does|the|and|for|are|was|you|can|is|do|why|which)$/.test(w)).join(" ")).filter(Boolean).join("|");
}
