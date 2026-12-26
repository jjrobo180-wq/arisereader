// Text fixes (Dec 22, 2026, the owner: "adjust, fix ... without using you"). The admin taps any words in the app
// (website or iPhone) and types a correction: a typo, a label, a price, a line of help. A fix is data, an exact phrase
// and what to show instead, kept on the server (server/textFixes.ts) and applied by every copy of the app
// (client/src/components/TextFixes.tsx), so it reaches the iPhone app with no build. Plain text only.

export const TEXT_FIXES_KEY = "text_fixes";
export const TEXT_FIX_LIMITS = { fixes: 1000, from: 300, to: 600 } as const;
export type TextFix = { from: string; to: string; at?: string };

const tidy = (v: unknown, max: number) => String(v ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").replace(/\s+/g, " ").trim().slice(0, max);

/** One fix, checked: the words to find (as they show, spaces tidied) and what to show instead. */
export function cleanTextFix(raw: any): TextFix | null {
  const from = tidy(raw?.from, TEXT_FIX_LIMITS.from), to = tidy(raw?.to, TEXT_FIX_LIMITS.to);
  if (!from || !to || from === to) return null;
  return { from, to, ...(typeof raw?.at === "string" ? { at: raw.at.slice(0, 40) } : {}) };
}
/** The list, checked: one fix per phrase (the last one wins), at most 1,000. */
export function cleanTextFixes(raw: unknown): TextFix[] {
  let list: unknown = raw;
  if (typeof raw === "string") { try { list = JSON.parse(raw); } catch { return []; } }
  const byFrom = new Map<string, TextFix>();
  for (const x of Array.isArray(list) ? list : []) { const f = cleanTextFix(x); if (f) { byFrom.delete(f.from); byFrom.set(f.from, f); } }
  return [...byFrom.values()].slice(-TEXT_FIX_LIMITS.fixes);
}
/** Adds or changes one fix (an empty `to` takes it out). */
export function withTextFix(list: TextFix[], from: string, to: string, at?: string): TextFix[] {
  const f = tidy(from, TEXT_FIX_LIMITS.from);
  const rest = list.filter((x) => x.from !== f);
  const fix = cleanTextFix({ from: f, to, at });
  return fix ? [...rest, fix].slice(-TEXT_FIX_LIMITS.fixes) : rest;
}

/** What a piece of text shows with the fixes: an exact match of its words (spaces around them kept), else unchanged. */
export function fixText(value: string, fixes: ReadonlyMap<string, string>): string {
  const t = value.replace(/\s+/g, " ").trim();
  if (!t) return value;
  const to = fixes.get(t);
  if (to === undefined) return value;
  const lead = /^\s*/.exec(value)![0], trail = /\s*$/.exec(value)![0];
  return lead + to + trail;
}
export const fixMap = (list: TextFix[]) => new Map(list.map((f) => [f.from, f.to]));
