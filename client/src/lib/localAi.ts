// Arise AI on the iPhone itself (native/arise-local-ai): Apple's on-device model, free, private and offline.
// Only in the iPhone app, on iPhones with Apple Intelligence turned on; everywhere else these say "not here"
// and the cloud AI answers.
import { hasNativePlugin, nativeCall } from "@/lib/nativeApp";

const PLUGIN = /AriseLocalAI/;
export type LocalStatus = { available: boolean; reason: "" | "device" | "off" | "downloading" | "os" | "unavailable" | "none" };

let cached: { at: number; s: LocalStatus } | null = null;

/** Can this phone answer on its own right now? (Asked again after a minute: Apple's model may finish downloading.) */
export async function localAiStatus(): Promise<LocalStatus> {
  if (!hasNativePlugin(PLUGIN)) return { available: false, reason: "none" };
  if (cached && Date.now() - cached.at < 60_000) return cached.s;
  try {
    const r = await nativeCall(PLUGIN, "AriseLocalAI", "status");
    const s: LocalStatus = { available: !!r?.available, reason: (r?.reason ?? "") as LocalStatus["reason"] };
    cached = { at: Date.now(), s };
    return s;
  } catch { return { available: false, reason: "none" }; }
}

/** One answer from the on-device model, or null when it can't (the caller asks the cloud AI instead). */
export async function localAsk(instructions: string, prompt: string, maxTokens = 450, timeoutMs = 25_000): Promise<string | null> {
  if (!hasNativePlugin(PLUGIN)) return null;
  try {
    const r = await Promise.race([
      nativeCall(PLUGIN, "AriseLocalAI", "respond", { instructions, prompt, maxTokens }),
      new Promise((_, no) => setTimeout(() => no(new Error("timeout")), timeoutMs)),
    ]) as { text?: string };
    return typeof r?.text === "string" && r.text.trim() ? r.text : null;
  } catch { return null; }
}

/** Plain words for why it isn't on, for the Arise AI settings. */
export const localWhy = (s: LocalStatus) =>
  s.reason === "device" ? "This iPhone can't run Apple's built-in AI (iPhone 15 Pro or newer)."
  : s.reason === "off" ? "Turn on Apple Intelligence in Settings > Apple Intelligence & Siri to use it."
  : s.reason === "downloading" ? "Apple's built-in AI is still downloading. It'll be ready soon."
  : s.reason === "os" ? "Needs iOS 26 or later."
  : s.reason === "none" ? "Only in the iPhone app."
  : "Not available right now.";
