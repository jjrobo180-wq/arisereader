// Offline Ari's helper for what it can't look up (the owner, Dec 25, 2026): with no internet, a question offline Ari
// doesn't know, or a request to write, reword, summarize, plan or explain, goes to the phone's own AI model (Apple's
// on-device model, client/src/lib/localAi.ts), which runs with no internet. Ari hands it the facts it knows that are
// closest to the question (shared/offlineAi relatedFacts), so the small model answers from them instead of guessing.
// It never changes anything in the app (offline Ari does that itself), and never claims live news, weather or scores.

/** What the phone's model is told. */
export const PHONE_AI_SYSTEM = `You are Ari, a friendly assistant running on the person's iPhone with no internet connection.
Write a helpful, natural answer in plain text (no JSON, no markdown headings).
Facts: when "Notes" are given, use them for facts and don't contradict them. If you aren't sure of a fact, say so plainly; never make one up.
You can't get live information: if asked about today's news, current weather, live scores, prices or anything recent, say you can't check that without internet.
You can't change anything in their app here (to-dos, calendar, reminders): never say you added, set or saved something.
Keep answers short (2 to 5 sentences) unless they ask you to write something longer, like a story, letter or list.`;

/** Requests to make something (writing, rewording, summarizing, ideas, plans), which a stored answer can't do, so they
 *  go to the model even when offline Ari matched a fact. ("Explain photosynthesis" isn't one: Ari's own answer is
 *  checked and accurate, so the model answers those only when Ari doesn't know.) */
const DO_IT = /^(?:(?:can|could|would|will) you\s+|please\s+|pls\s+|hey ari,?\s+|ari,?\s+)*(write|draft|compose|create|make up|rewrite|re-?word|rephrase|paraphrase|shorten|summari[sz]e|sum up|simplify|proofread|edit|polish|improve|fix (?:my|the|this) (?:grammar|spelling|wording|writing)|translate this|brainstorm|come up with|think of|suggest|give me (?:\d+|some|a few|a couple of|a list of|ideas|tips|ways|names|examples)|list (?:\d+|some|a few)|help me (?:write|plan|think|decide|figure|word|come up|brainstorm|choose|pick|understand|prepare|study|practice|organize|with)|plan (?:my|a|an|out)|pretend|role ?play|tell me a story|make (?:this|it) (?:shorter|longer|nicer|better|clearer|simpler|funnier|more))\b/i;

/** Things nothing can know with no internet: the model would only guess. */
const LIVE = /\b(news|headlines?|weather|forecast|temperature (?:today|now|outside)|(?:game|final|live) scores?|score of|who won\b.{0,40}\b(?:last night|today|yesterday|this week(?:end)?)|stock price|price of|latest|breaking|(?:today|tonight|this week)'?s (?:games?|matches|scores?|results?|weather|news)|current (?:price|events?))\b/i;

/** Is this worth asking the phone's model? `known` is whether offline Ari already answered it confidently. */
export function wantsPhoneAi(q: string, known: boolean, didSomething: boolean): boolean {
  const t = q.trim();
  if (!t || t.length > 4000 || didSomething) return false;
  if (LIVE.test(t)) return false;
  if (DO_IT.test(t)) return true;
  // A question offline Ari couldn't answer.
  return !known && /[a-z]{3}/i.test(t) && t.split(/\s+/).length >= 3;
}

/** What the phone's model is asked: the facts Ari knows that are closest, the last turns, and the request. */
export function phoneAiPrompt(q: string, facts: string[], turns: { role: "user" | "assistant"; content: string }[] = []): string {
  const notes = facts.filter(Boolean).slice(0, 5).map((f) => `- ${f.slice(0, 600)}`).join("\n");
  const before = turns.slice(-4).map((t) => `${t.role === "user" ? "They said" : "You said"}: ${t.content.slice(0, 400)}`).join("\n");
  return `${notes ? `Notes (facts you can rely on):\n${notes}\n\n` : ""}${before ? `Earlier in this chat:\n${before}\n\n` : ""}They say: ${q.slice(0, 3500)}`;
}

/** The model's answer, cleaned, or null when it isn't fit to show (offline Ari's own answer is shown instead). */
export function phoneAiReply(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let t = raw.trim();
  // It answered in the JSON shape it uses elsewhere: take the reply out.
  const j = t.match(/^\s*\{[\s\S]*"reply"\s*:\s*"((?:[^"\\]|\\.)*)"/);
  if (j) { try { t = JSON.parse(`"${j[1]}"`); } catch { t = j[1]; } }
  t = t.replace(/^(?:ari|assistant)\s*:\s*/i, "").replace(/^#+\s+/gm, "").trim();
  if (t.length < 2 || /^\s*[{[]/.test(t)) return null;
  // Claims it changed something in the app, which it can't do here.
  if (/\b(i'?ve|i have)\s+(added|set|saved|scheduled|created|logged|reminded|booked|checked off)\b/i.test(t)) return null;
  return t.length > 6000 ? `${t.slice(0, 6000).replace(/\s+\S*$/, "")}…` : t;
}
