// Arise WorkHub: one parent email, summarized and made to sound like a person wrote it (the owner, Dec 5, 2026). The
// weekly parent update (written from logged minutes and class notes) and the missing work & retakes update are each
// written from templates; this asks the AI to shorten and humanize one of them, or to merge both into ONE email so the
// family gets a single message with both sets of details. Only facts in the drafts are used; nothing is invented.
import type { Express, RequestHandler } from "express";
import { plainError } from "./plainError";

export type DraftIn = { label: string; subject: string; body: string };
const clip = (v: unknown, n: number) => String(v ?? "").replace(/\r/g, "").trim().slice(0, n);

export const PARENT_EMAIL_AI_PROMPT = `You are a caring, experienced teacher writing to a student's family.
You get one or more draft messages about the same student. Write ONE message to the family that:
- summarizes: keep what a parent needs to know (how the student is doing, what was done, what is still missing or coming up, dates, times, grades, minutes, any ask of the family) and drop repetition and filler;
- sounds human: warm, plain, specific, short sentences, no jargon, no bullet-point dump unless a short list of missing work truly reads better;
- when there is more than one draft, merges them into a single message with one greeting and one sign-off, in a natural order;
- uses ONLY facts, names, numbers and dates that are in the drafts; never invent anything; keep the sign-off name and the parent's name the drafts use;
- for "text" format: 2–5 short sentences, no subject; for "email": a clear subject line and a few short paragraphs.
Reply with JSON only: {"subject": "...", "body": "..."}`;

/** The drafts as sent, made safe and bounded. */
export function cleanDrafts(raw: unknown): DraftIn[] {
  return (Array.isArray(raw) ? raw : []).slice(0, 10).map((d: any) => ({ label: clip(d?.label, 60) || "Draft", subject: clip(d?.subject, 200), body: clip(d?.body, 8000) })).filter((d) => d.body).slice(0, 3);
}

/** What the AI sent back, made safe: plain text, bounded; null when it isn't usable. */
export function cleanAiEmail(raw: unknown, format: "email" | "text"): { subject: string; body: string } | null {
  const body = clip((raw as any)?.body, 8000);
  if (!body) return null;
  return { subject: format === "text" ? "" : clip((raw as any)?.subject, 200).replace(/\n/g, " "), body };
}

async function askOpenAI(system: string, user: string): Promise<string> {
  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: "gpt-4.1", temperature: 0.4, max_tokens: 2500, response_format: { type: "json_object" }, messages: [{ role: "system", content: system }, { role: "user", content: user }] }),
    signal: AbortSignal.timeout(60_000),
  });
  if (!response.ok) throw new Error(response.status === 429 ? "The AI is busy right now. Try again in a minute." : "The AI couldn't write the email. Try again.");
  const payload: any = await response.json().catch(() => null);
  return String(payload?.choices?.[0]?.message?.content || "");
}

export function registerParentEmailAiRoutes(app: Express, authMiddleware: RequestHandler, deps: { askAI?: (system: string, user: string) => Promise<string> } = {}): void {
  const askAI = deps.askAI ?? askOpenAI;
  app.post("/api/teacher-hub/parent-email/ai", authMiddleware, async (req: any, res) => {
    res.set("Cache-Control", "no-store");
    if (!(req.user && (req.user.role === "teacher" || req.user.isAdmin) && !req.adminPreview)) return res.status(403).json({ message: "Only teachers can use this." });
    const drafts = cleanDrafts(req.body?.drafts);
    if (!drafts.length) return res.status(400).json({ message: "There's no message to work from yet." });
    const format = req.body?.format === "text" ? "text" : "email";
    if (!process.env.OPENAI_API_KEY && !deps.askAI) return res.status(503).json({ message: "AI is not set up on this site yet." });
    const student = clip(req.body?.student, 80);
    const user = [`Student: ${student || "(not named)"}`, `Format: ${format}`, ...drafts.map((d, i) => `### Draft ${i + 1}: ${d.label}\nSubject: ${d.subject || "(none)"}\n${d.body}`)].join("\n\n");
    try {
      const out = cleanAiEmail(JSON.parse(await askAI(PARENT_EMAIL_AI_PROMPT, user)), format);
      if (!out) return res.status(502).json({ message: "The AI's email didn't come out right. Try again." });
      return res.json(out);
    } catch (e: any) {
      console.error("[parent-email-ai] failed:", e?.message || e);
      return res.status(502).json({ message: plainError(e, "The AI couldn't write the email. Try again.") });
    }
  });
}
