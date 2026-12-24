// Arise Scan (client/src/components/scan/ScanApp.tsx): reading the words on a scanned page. The phone sends one page
// as a JPEG (already cropped, flattened and shrunk); the AI reads it and sends back the text, which Scan copies, shares
// and writes invisibly into the PDF so it can be searched. Nothing is kept here.
//
//   POST /api/scan/read   { image: "data:image/jpeg;base64,…" }   → { text, title }
import type { Express, RequestHandler } from "express";
import { createAttemptLimiter, waitWords } from "./attemptLimiter";

export type ScanSee = (prompt: string, dataUrl: string) => Promise<string>;

const PROMPT = "This is a photo of a document page. Write out all of its text exactly as printed, keeping paragraphs and line breaks, lists and table rows (use tabs between table cells). Don't add, fix or explain anything. If there's handwriting, write it too. Also give the document a short title (3–7 words) from its content. Answer with JSON: {\"text\": string, \"title\": string}.";

const seeOpenAI: ScanSee = async (prompt, dataUrl) => {
  const r = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST", headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: "gpt-4.1-mini", temperature: 0, max_tokens: 4000, response_format: { type: "json_object" }, messages: [{ role: "user", content: [{ type: "text", text: prompt }, { type: "image_url", image_url: { url: dataUrl, detail: "high" } }] }] }),
    signal: AbortSignal.timeout(60_000),
  });
  if (!r.ok) throw Object.assign(new Error(`vision ${r.status}`), { status: r.status });
  const j: any = await r.json().catch(() => null);
  return String(j?.choices?.[0]?.message?.content || "");
};

export function registerAriseScanRoutes(app: Express, authMiddleware: RequestHandler, aiMeter: RequestHandler, see: ScanSee = seeOpenAI, configured = () => !!process.env.OPENAI_API_KEY) {
  const limits = createAttemptLimiter({ max: 120, windowMs: 3600_000 });
  app.post("/api/scan/read", authMiddleware, aiMeter, async (req: any, res) => {
    if (!req.user?.id) return res.status(401).json({ message: "Sign in first." });
    if (!configured()) return res.status(503).json({ message: "Reading text isn't set up on this site yet." });
    const image = String(req.body?.image ?? "");
    if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(image) || image.length > 6_000_000) return res.status(400).json({ message: "That page couldn't be read. Try scanning it again." });
    const who = `u${req.user.id}`;
    const wait = limits.retryAfter(who);
    if (wait > 0) return res.status(429).json({ message: `That's a lot of pages. Try again in ${waitWords(wait)}.` });
    limits.fail(who);
    try {
      const raw = await see(PROMPT, image);
      let out: any = null; try { out = JSON.parse(raw); } catch { out = { text: raw }; }
      res.json({ text: String(out?.text ?? "").slice(0, 60_000), title: String(out?.title ?? "").replace(/\s+/g, " ").trim().slice(0, 80) });
    } catch (e: any) {
      console.error("[scan] read failed:", e?.message);
      res.status(502).json({ message: e?.status === 429 ? "The AI is busy right now. Try again in a minute." : "The words couldn't be read right now. Try again." });
    }
  });
}
