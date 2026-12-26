// The Road trip games' voice (the owner, Dec 22, 2026: "make sure the ai voice works for all the road trip apps").
// Every line is said in the app's AI voice (lib/aiVoice.ts), on iPhone too, in the host voice picked at the start;
// years are said as years ("nineteen eighty-three", shared/spokenYears.ts). Only when the AI voice can't be reached
// (a dead zone on the highway) does the iPhone's own voice say it, so a game in the car never goes silent.
import { AI_VOICES, preloadAiVoice, sayAI, sayPieces, stopAiVoice, type AiVoiceName } from "@/lib/aiVoice";
import { speakOnDevice, speakable, stopSpeaking as stopDevice } from "@/lib/voice";
import { sayYears } from "@shared/spokenYears";

const KEY = "arise-road-voice";
/** The host voices to pick from. */
export const HOST_VOICES: { id: AiVoiceName; label: string }[] = AI_VOICES.filter((v) => v.id !== "autumn").map((v) => ({ id: v.id, label: v.label.replace(/ \(.*\)$/, "") }));
export function readHostVoice(): AiVoiceName {
  try { const v = localStorage.getItem(KEY); if (HOST_VOICES.some((h) => h.id === v)) return v as AiVoiceName; } catch { /* default */ }
  return "hannah";
}
export function saveHostVoice(v: AiVoiceName) { try { localStorage.setItem(KEY, v); } catch { /* fine */ } }

/** The words as the voice gets them: no markdown or links, years in words. */
export const roadWords = (text: string) => sayYears(speakable(text));

let stopped = 0;
/** Says it, and resolves when it's done (or stopped). */
export async function roadSay(text: string, voice: AiVoiceName = readHostVoice()): Promise<void> {
  const words = roadWords(text);
  if (!words) return;
  const id = ++stopped;
  let failed = false;
  await sayAI(words, { voice, fastStart: true, onError: () => { failed = true; } });
  if (failed && id === stopped) await speakOnDevice(words);
}
/** Starts making a line ahead of time, so it plays at once when it's said. */
export function roadPreload(text: string, voice: AiVoiceName = readHostVoice()) {
  const words = roadWords(text);
  if (!words) return;
  for (const piece of sayPieces(words, { fastStart: true }).slice(0, 2)) void preloadAiVoice(piece, voice).catch(() => {});
}
export function roadHush() { stopped++; stopAiVoice(); stopDevice(); }
