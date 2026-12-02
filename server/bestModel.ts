// Every worksheet maker in Arise uses OpenAI's most capable model (the owner, Dec 1, 2026: "use the best AI for all
// the worksheet makers on all worksheet makers on Arise To Do"). That's GPT-6.2 Astra ("gpt-6.2-astra", released
// Nov 17, 2026, on Chat Completions). When it can't be used (not on this account yet, refused, too busy), the next one
// is tried, down to gpt-4.1, which every account has. OPENAI_WORKSHEET_MODEL puts another first for all of them.
//   The worksheet makers: WorkHub's Worksheet maker, scaffolds, Modify for students and Modified tests
//   (server/lessonPlanner.ts), the Exemplar Maker and the ELA comic worksheets (server/spedExemplar.ts, khaEla.ts),
//   Math Prep (server/ariseMathPrep.ts), Accountability's worksheets and quizzes (server/accountability.ts), and
//   "@arise make a worksheet" (server/todoAsks.ts).
// The GPT-6 models think before answering: they take max_completion_tokens (room to think too) and no temperature.

export const BEST_WORKSHEET_MODELS = ["gpt-6.2-astra", "gpt-6-astra", "gpt-6.2-sol", "gpt-4.1"] as const;

/** The models to try, best first: a model a maker's own setting names, then OPENAI_WORKSHEET_MODEL, then the list. */
export function bestModels(env: Record<string, string | undefined> = process.env, own?: string): string[] {
  return [...new Set([own?.trim(), env.OPENAI_WORKSHEET_MODEL?.trim(), ...BEST_WORKSHEET_MODELS].filter(Boolean) as string[])];
}

export const thinks = (model: string) => /^(gpt-[5-9]|o\d)/.test(model);

/** The request fields that differ between a thinking model and an older one. */
export function modelParams(model: string, maxTokens: number, temperature: number, effort: "low" | "medium" = "medium"): Record<string, unknown> {
  // "low": a quick job (an online quiz) where waiting minutes is worse than a little less thinking (Dec 1, 2026).
  return thinks(model) ? { model, max_completion_tokens: maxTokens + (effort === "low" ? 4_000 : 12_000), reasoning_effort: effort } : { model, temperature, max_tokens: maxTokens };
}
/** How long to wait: thinking models take longer. */
export const modelTimeout = (model: string, plain: number) => (thinks(model) ? Math.max(plain, 240_000) : plain);

/** A reply that says this model can't be used here, so the next one should be tried (not a problem with the ask). */
export const tryNext = (status: number) => status === 400 || status === 403 || status === 404 || status === 429 || status >= 500;

export class BestAiError extends Error { constructor(message: string, public status = 0) { super(message); } }

/**
 * Asks the best model that answers, for JSON. `content` is the user message (text, or text with pictures/PDFs).
 * Tests and makers can pass `fetchImpl`.
 */
export async function askBestJson(o: { system: string; content: string | unknown[]; maxTokens: number; temperature?: number; timeoutMs?: number; label: string; own?: string; fetchImpl?: typeof fetch; effort?: "low" | "medium" }): Promise<string> {
  const doFetch = o.fetchImpl ?? fetch;
  let last: BestAiError | null = null;
  for (const model of bestModels(process.env, o.own)) {
    let res: Response;
    try {
      res = await doFetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({ ...modelParams(model, o.maxTokens, o.temperature ?? 0.4, o.effort), response_format: { type: "json_object" }, messages: [{ role: "system", content: o.system }, { role: "user", content: o.content }] }),
        signal: AbortSignal.timeout(o.effort === "low" ? (o.timeoutMs ?? 120_000) : modelTimeout(model, o.timeoutMs ?? 120_000)),
      });
    } catch (e: any) {
      console.error(`[${o.label}] ${model} unreachable:`, e?.name || e?.message);
      last = new BestAiError(e?.name === "TimeoutError" ? "That took too long. Try asking for a bit less." : "The AI could not be reached. Try again in a moment.");
      continue;
    }
    if (!res.ok) {
      console.error(`[${o.label}] ${model} answered ${res.status}:`, (await res.text().catch(() => "")).slice(0, 240));
      last = new BestAiError(res.status === 429 ? "The AI is busy right now. Try again in a minute." : `The AI could not help with that right now (it answered ${res.status}). Try again in a minute.`, res.status);
      if (!tryNext(res.status)) break;
      continue;
    }
    const payload: any = await res.json().catch(() => null);
    const text = String(payload?.choices?.[0]?.message?.content || "").trim();
    if (text && payload?.choices?.[0]?.finish_reason !== "length") return text;
    last = new BestAiError("That was too much to make at once. Ask for a bit less.");
  }
  throw last ?? new BestAiError("The AI could not be reached. Try again in a moment.");
}
