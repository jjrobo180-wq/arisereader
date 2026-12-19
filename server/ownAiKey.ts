// "Use your own OpenAI key" (Dec 18, 2026): a person pastes an API key from their own OpenAI account, and Arise
// Intelligence (Ari) answers with it, on OpenAI's best everyday model, instead of the site's AI. Their messages then
// don't count toward Arise's AI uses or Ari's daily limit: OpenAI bills them. The key is kept locked (AES-256-GCM, the
// same lock as mailbox tokens), is only ever sent to OpenAI, and is never sent back to the app (only its last 4).
// "Sign in with ChatGPT" (using a ChatGPT Plus plan) needs OpenAI to approve Arise as a partner first.
import type { Express, RequestHandler } from "express";
import { decryptSecret, encryptSecret, secretKey } from "./teacherMailbox";
import { directFetch } from "./aiProvider";
import type { AssistantAsk } from "./lifeAssistant";

export const OWN_KEY_MODEL = "gpt-4.1";
const OPENAI = "https://api.openai.com/v1";
const settingKey = (userId: number) => `own_ai_key_u${userId}`;

export type OwnKeyDeps = {
  getSetting: (key: string) => Promise<string>;
  setSetting: (key: string, value: string) => Promise<void>;
  /** Asks OpenAI whether a key works (GET /v1/models). Tests pass their own. */
  check?: (key: string) => Promise<"ok" | "bad" | "no-credit" | "down">;
  env?: Record<string, string | undefined>;
};

/** Looks like an OpenAI API key (sk-…, sk-proj-…), not a ChatGPT password or something pasted by mistake. */
export const looksLikeKey = (v: unknown): v is string => typeof v === "string" && /^sk-[A-Za-z0-9_-]{20,300}$/.test(v.trim());
export const keyHint = (key: string) => `sk-…${key.slice(-4)}`;

async function checkWithOpenAi(key: string): Promise<"ok" | "bad" | "no-credit" | "down"> {
  try {
    const r = await directFetch(`${OPENAI}/models`, { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(15_000) });
    if (r.ok) return "ok";
    if (r.status === 401 || r.status === 403) return "bad";
    if (r.status === 429) return "no-credit";
    return "down";
  } catch { return "down"; }
}

/** The person's own key, or null. */
export async function ownKeyOf(deps: OwnKeyDeps, userId: number): Promise<string | null> {
  try {
    const raw = await deps.getSetting(settingKey(userId));
    if (!raw) return null;
    const key = decryptSecret(raw, secretKey(deps.env));
    return looksLikeKey(key) ? key : null;
  } catch { return null; }
}

/** Ari's questions, sent with the person's own key, straight to OpenAI (not through the site's AI router). */
export function ownAsk(key: string): AssistantAsk {
  return async (messages, json, opts) => {
    const res = await directFetch(`${OPENAI}/chat/completions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: OWN_KEY_MODEL, temperature: 0.2, max_tokens: opts?.careful ? 4000 : 1600, messages, ...(json ? { response_format: { type: "json_object" } } : {}) }),
      signal: AbortSignal.timeout(opts?.careful ? 90_000 : 60_000),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      if (json && res.status === 400 && /response_format|json/i.test(body)) throw new Error("no-json");
      if (res.status === 401) throw new Error("own-key-bad");
      if (res.status === 429 && /quota|billing|credit/i.test(body)) throw new Error("own-key-credit");
      throw new Error(res.status === 429 ? "busy" : "failed");
    }
    const payload: any = await res.json().catch(() => null);
    return String(payload?.choices?.[0]?.message?.content || "").trim();
  };
}

/** What Ari says when the person's own key stopped working. */
export function ownKeyTrouble(e: unknown): string | null {
  const m = (e as any)?.message;
  if (m === "own-key-bad") return "Your OpenAI key stopped working (it may have been deleted). Add a new one in Ari's settings, or remove it to use Arise's AI.";
  if (m === "own-key-credit") return "Your OpenAI account is out of credit. Add credit at platform.openai.com, or remove your key in Ari's settings to use Arise's AI.";
  return null;
}

export function registerOwnKeyRoutes(app: Express, auth: RequestHandler, deps: OwnKeyDeps) {
  const check = deps.check ?? checkWithOpenAi;
  app.get("/api/assistant/own-key", auth, async (req: any, res) => {
    res.set("Cache-Control", "no-store");
    const key = await ownKeyOf(deps, Number(req.user.id));
    res.json(key ? { connected: true, hint: keyHint(key), model: OWN_KEY_MODEL } : { connected: false });
  });
  app.put("/api/assistant/own-key", auth, async (req: any, res) => {
    if (req.viewAsTeacher || req.adminPreview) return res.status(403).json({ message: "Not while previewing another account." });
    const key = typeof req.body?.key === "string" ? req.body.key.trim() : "";
    if (!looksLikeKey(key)) return res.status(400).json({ message: "That isn't an OpenAI API key. It starts with sk- and comes from platform.openai.com/api-keys (not your ChatGPT password)." });
    const ok = await check(key);
    if (ok === "bad") return res.status(400).json({ message: "OpenAI says that key doesn't work. Check you copied all of it, or make a new one." });
    if (ok === "no-credit") return res.status(400).json({ message: "That key works, but the OpenAI account has no credit. Add some at platform.openai.com/settings/organization/billing." });
    if (ok === "down") return res.status(503).json({ message: "Couldn't reach OpenAI to check the key. Try again in a moment." });
    try { await deps.setSetting(settingKey(Number(req.user.id)), encryptSecret(key, secretKey(deps.env))); }
    catch { return res.status(503).json({ message: "Couldn't save the key just now. Try again." }); }
    res.json({ connected: true, hint: keyHint(key), model: OWN_KEY_MODEL });
  });
  app.delete("/api/assistant/own-key", auth, async (req: any, res) => {
    if (req.viewAsTeacher || req.adminPreview) return res.status(403).json({ message: "Not while previewing another account." });
    try { await deps.setSetting(settingKey(Number(req.user.id)), ""); } catch { return res.status(503).json({ message: "Couldn't remove it just now. Try again." }); }
    res.json({ connected: false });
  });
}
