// Talking to Arise Intelligence: what you say becomes text, and answers are read aloud.
//   - the iPhone app: Apple's speech recognizer and voices (native/arise-local-ai: listen, speak);
//   - a browser: the Web Speech API where it has one (Chrome, Edge, Safari), and the browser's voices.
// Everywhere else there's no mic button.
import { hasNativePlugin } from "@/lib/nativeApp";
import { sayAI, stopAiVoice } from "./aiVoice";

const PLUGIN = /AriseLocalAI/;
const plugin = (): any => { try { const cap = (window as any).Capacitor; return cap?.Plugins?.AriseLocalAI ?? cap?.registerPlugin?.("AriseLocalAI") ?? null; } catch { return null; } };
const webRecognizer = (): any => { try { return (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition ?? null; } catch { return null; } };

/** Where talking works here: "iphone", "web", or "" (no mic button). */
export function voiceSupport(): "iphone" | "web" | "" {
  if (typeof window === "undefined") return "";
  if (hasNativePlugin(PLUGIN)) return "iphone";
  return webRecognizer() ? "web" : "";
}

/** The words of an answer to read aloud: no **bold**, list marks or links. */
export function speakable(text: string): string {
  return text
    .replace(/\[[^\]]*\]\((https?:[^)]+)\)/g, "")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/\*\*|__|`|#{1,6}\s*/g, "")
    .replace(/^\s*(?:[-*•]|\d+[.)])\s+/gm, "")
    .replace(/\n{2,}/g, ". ")
    .replace(/\s+/g, " ")
    .replace(/([.!?])\s*\.(?=\s|$)/g, "$1")
    .trim();
}

export type Listening = { stop: () => void; cancel: () => void };

/** Listens once: `onText` gets the words as they come (final: true at the end), `onEnd` when it's over (with why, if it
 *  failed: "denied" when the mic or speech isn't allowed). It stops on its own after a pause in talking. */
export async function listen(onText: (text: string, final: boolean) => void, onEnd: (why?: string) => void, quietMs = 1400): Promise<Listening | null> {
  let ended = false, last = "", quiet: number | undefined;
  const end = (why?: string) => { if (ended) return; ended = true; window.clearTimeout(quiet); onEnd(why); };
  const support = voiceSupport();
  if (support === "iphone") {
    const p = plugin();
    if (!p?.listen) return null;
    const subs: any[] = [];
    const cleanup = () => { for (const s of subs) { try { s?.remove?.(); } catch { /* gone */ } } };
    const stop = () => { window.clearTimeout(quiet); p.stopListening?.().catch(() => {}); };
    try {
      subs.push(await p.addListener("speech", (e: any) => {
        const text = String(e?.text ?? "");
        last = text; onText(text, !!e?.final);
        window.clearTimeout(quiet);
        if (e?.final) { cleanup(); end(); } else if (text.trim()) quiet = window.setTimeout(stop, quietMs);
      }));
      subs.push(await p.addListener("speechEnd", (e: any) => { cleanup(); if (!last.trim()) onText("", true); end(e?.error && !last.trim() ? "error" : undefined); }));
      await p.listen();
      quiet = window.setTimeout(() => { if (!last.trim()) stop(); }, 8000); // nothing said: stop listening
    } catch (e: any) {
      cleanup();
      end(/denied/.test(String(e?.message ?? e)) ? "denied" : "error");
      return null;
    }
    return { stop, cancel: () => { cleanup(); stop(); end("cancelled"); } };
  }
  if (support === "web") {
    const R = webRecognizer();
    const r = new R();
    r.lang = navigator.language || "en-US";
    r.interimResults = true;
    r.continuous = false;
    r.onresult = (e: any) => {
      let text = "", final = false;
      for (let i = 0; i < e.results.length; i++) { text += e.results[i][0].transcript; if (e.results[i].isFinal) final = true; }
      last = text; onText(text, final);
      window.clearTimeout(quiet);
      if (!final && text.trim()) quiet = window.setTimeout(() => { try { r.stop(); } catch { /* done */ } }, quietMs);
    };
    r.onerror = (e: any) => end(/not-allowed|service-not-allowed/.test(String(e?.error)) ? "denied" : e?.error === "no-speech" ? undefined : "error");
    r.onend = () => { if (!last.trim()) onText("", true); end(); };
    try { r.start(); } catch { end("error"); return null; }
    return { stop: () => { try { r.stop(); } catch { /* done */ } }, cancel: () => { try { r.abort(); } catch { /* done */ } end("cancelled"); } };
  }
  return null;
}

/** Reads text aloud; resolves when it's done (or stopped). On the website it's the app's AI voice (lib/aiVoice.ts),
 *  never the browser's built-in robot voice. */
export async function speak(text: string): Promise<void> {
  const words = speakable(text);
  if (!words) return;
  if (voiceSupport() === "iphone") { try { await plugin()?.speak?.({ text: words }); } catch { /* no voice */ } return; }
  await sayAI(words, { fastStart: true });
}

/** The iPhone's own voice, for when the AI voice can't be reached (the Road trip games in a dead zone, so a game in
 *  the car never goes silent). False where there's no such voice (the website keeps to the AI voice). */
export async function speakOnDevice(text: string): Promise<boolean> {
  const words = speakable(text);
  if (!words || voiceSupport() !== "iphone") return false;
  try { await plugin()?.speak?.({ text: words }); return true; } catch { return false; }
}

export function stopSpeaking(): void {
  if (voiceSupport() === "iphone") { plugin()?.stopSpeaking?.().catch(() => {}); return; }
  stopAiVoice();
}
