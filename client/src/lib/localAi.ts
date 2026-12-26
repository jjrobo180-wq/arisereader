// Arise Intelligence on the device itself, free, private and offline, when the device has a built-in AI:
//   - the iPhone app: Apple's on-device model (native/arise-local-ai), iPhones with Apple Intelligence on;
//   - a computer's Chrome: Chrome's built-in model (Gemini Nano, the Prompt API, Chrome 148+ on Windows, Mac,
//     Linux and Chromebook Plus with a capable GPU).
// Everywhere else these say "not here" and the cloud AI answers.
import { hasNativePlugin, nativeCall } from "@/lib/nativeApp";

const PLUGIN = /AriseLocalAI/;
export type LocalStatus = { available: boolean; reason: "" | "device" | "off" | "downloading" | "downloadable" | "os" | "unavailable" | "none"; where?: "iphone" | "computer" };

/** Chrome's built-in AI (the Prompt API), when this browser has it. */
const chromeAi = (): any => { try { return (globalThis as any).LanguageModel ?? null; } catch { return null; } };
const CHROME_OPTS = { expectedInputs: [{ type: "text", languages: ["en"] }], expectedOutputs: [{ type: "text", languages: ["en"] }] };

/** The shape Arise Intelligence answers in: what to say, and the changes to make (shared/lifeAssistant.ts reads it). */
const ACTION_TYPES = ["add_task", "complete_task", "update_task", "add_event", "add_groceries", "check_grocery", "log_food", "log_water", "log_workout", "log_weight", "habit_done", "add_note", "remember"];
export const ANSWER_SHAPE = {
  type: "object",
  properties: {
    reply: { type: "string" },
    actions: { type: "array", maxItems: 8, items: { type: "object", properties: {
      type: { type: "string", enum: ACTION_TYPES },
      ref: { type: "string" }, title: { type: "string" }, due: { type: "string" }, time: { type: "string" }, date: { type: "string" },
      items: { type: "array", items: { anyOf: [{ type: "string" }, { type: "object", properties: { name: { type: "string" }, kcal: { type: "number" }, p: { type: "number" }, c: { type: "number" }, f: { type: "number" } }, required: ["name", "kcal"] }] } },
      meal: { type: "string", enum: ["breakfast", "lunch", "dinner", "snack"] },
      ml: { type: "number" }, name: { type: "string" }, minutes: { type: "number" }, value: { type: "number" }, body: { type: "string" }, text: { type: "string" },
    }, required: ["type"] } },
  },
  required: ["reply", "actions"],
};

let cached: { at: number; s: LocalStatus } | null = null;

/** Can this phone answer on its own right now? (Asked again after a minute: Apple's model may finish downloading.) */
export async function localAiStatus(): Promise<LocalStatus> {
  if (cached && Date.now() - cached.at < 60_000) return cached.s;
  if (!hasNativePlugin(PLUGIN)) {
    const LM = chromeAi();
    if (!LM?.availability) return { available: false, reason: "none" };
    try {
      const a = String(await LM.availability(CHROME_OPTS));
      const s: LocalStatus = { available: a === "available", reason: a === "available" ? "" : a === "downloadable" ? "downloadable" : a === "downloading" ? "downloading" : "device", where: "computer" };
      cached = { at: Date.now(), s };
      return s;
    } catch { return { available: false, reason: "none" }; }
  }
  try {
    const r = await nativeCall(PLUGIN, "AriseLocalAI", "status");
    const s: LocalStatus = { available: !!r?.available, reason: (r?.reason ?? "") as LocalStatus["reason"], where: "iphone" };
    cached = { at: Date.now(), s };
    return s;
  } catch { return { available: false, reason: "none" }; }
}

/** One answer from the on-device model, or null when it can't (the caller asks the cloud AI instead). */
export async function localAsk(instructions: string, prompt: string, maxTokens = 450, timeoutMs = 25_000): Promise<string | null> {
  if (!hasNativePlugin(PLUGIN)) {
    const LM = chromeAi();
    if (!LM?.create) return null;
    let session: any = null;
    try {
      session = await LM.create({ ...CHROME_OPTS, initialPrompts: [{ role: "system", content: instructions }] });
      // Chrome makes its answer fit this shape (a reply and a list of changes), so it can always be read.
      const ask = () => session.prompt(prompt, { responseConstraint: ANSWER_SHAPE }).catch(() => session.prompt(prompt));
      const text = await Promise.race([ask(), new Promise((_, no) => setTimeout(() => no(new Error("timeout")), timeoutMs))]) as string;
      return typeof text === "string" && text.trim() ? text : null;
    } catch { return null; } finally { try { session?.destroy?.(); } catch { /* gone */ } }
  }
  try {
    const r = await Promise.race([
      nativeCall(PLUGIN, "AriseLocalAI", "respond", { instructions, prompt, maxTokens }),
      new Promise((_, no) => setTimeout(() => no(new Error("timeout")), timeoutMs)),
    ]) as { text?: string };
    return typeof r?.text === "string" && r.text.trim() ? r.text : null;
  } catch { return null; }
}

/** Starts downloading Chrome's built-in AI (a few GB, once). Must be called from a tap. */
export async function downloadComputerAi(onProgress: (pct: number) => void): Promise<boolean> {
  const LM = chromeAi();
  if (!LM?.create) return false;
  try {
    const s = await LM.create({ ...CHROME_OPTS, monitor(m: any) { m.addEventListener("downloadprogress", (e: any) => onProgress(Math.round((e.loaded ?? 0) * 100))); } });
    s.destroy?.();
    cached = null;
    return true;
  } catch { return false; }
}

/** Plain words for why it isn't on, for the Arise Intelligence settings. */
export const localWhy = (s: LocalStatus) =>
  s.where === "computer" ? (s.reason === "downloadable" ? "Chrome can run a built-in AI on this computer. Download it once (a few GB) to use it."
    : s.reason === "downloading" ? "Chrome's built-in AI is downloading. It'll be ready soon."
    : "This computer can't run Chrome's built-in AI (it needs a strong graphics card and 22 GB free).")
  : s.reason === "device" ? "This iPhone can't run Apple's built-in AI (iPhone 15 Pro or newer)."
  : s.reason === "off" ? "Turn on Apple Intelligence in Settings > Apple Intelligence & Siri to use it."
  : s.reason === "downloading" ? "Apple's built-in AI is still downloading. It'll be ready soon."
  : s.reason === "os" ? "Needs iOS 26 or later."
  : s.reason === "none" ? "Works in the iPhone app (iPhone 15 Pro or newer) and in Chrome on a computer."
  : "Not available right now.";
