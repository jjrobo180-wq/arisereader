// Arise Offline AI on an upload (Dec 24, 2026): a summary, answers to questions about it, spreadsheet math, and
// to-dos, events, a grocery list or a note made from it. All on the device, from the file's own words (fileRead.ts):
// the summary is its most important sentences, an answer is the part of it that matches the question.
import type { Action } from "../lifeAssistant";
import type { FileDoc, Sheet } from "./fileRead";
import { parseWhen } from "./dates";
import type { Visual } from "./visual";

export type DocReply = { reply: string; actions: Action[]; confident: boolean; kind: "file"; visual?: Visual };

const STOP = new Set("a an the and or but if then of to in on at by for with from as is are was were be been being it its this that these those there here i you he she we they me my your our their his her them us do does did done have has had not no yes so than too very can could will would should may might must just about into over under up down out off what which who whom whose when where why how all any each some such more most other own same only also both few many much one two three per via etc please tell me show give find say says said".split(" "));
const stem = (w: string) => w.length > 4 ? w.replace(/(ings?|edly|ed|es|s|ly|ment)$/, "") : w;
const words = (s: string) => (s.toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? []).map((w) => w.replace(/['’]s$/, ""));
const keyWords = (s: string) => words(s).filter((w) => !STOP.has(w) && w.length > 1).map(stem);
const clip = (s: string, n = 260) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const plural = (n: number, w: string) => `${n.toLocaleString()} ${w}${n === 1 ? "" : "s"}`;
const KIND: Record<FileDoc["kind"], string> = { text: "text file", table: "table", doc: "document", slides: "slide deck", pdf: "PDF", sheet: "spreadsheet", web: "web page", photo: "picture" };

/** The file's sentences and list lines, in order. */
export function sentences(text: string): string[] {
  const out: string[] = [];
  for (const line of text.split("\n")) {
    const l = line.trim();
    if (!l) continue;
    if (/^([-*•▪◦]|\d+[.)])\s/.test(l)) { out.push(l); continue; }
    for (const s of l.split(/(?<!\b(?:Mr|Mrs|Ms|Dr|St|Jr|Sr|Prof|vs|etc|No|Inc|Co|Mt|Ave|Fig|e\.g|i\.e|a\.m|p\.m|U\.S))(?<=[.!?])\s+(?=["“(]?[A-Z0-9])/)) if (s.trim()) out.push(s.trim());
    if (out.length > 6000) break;
  }
  return out;
}

// ---- What's in it: dates, money, contacts ----
const MONTH = "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?";
const DATE_RE = new RegExp(`\\b(?:${MONTH}\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s+\\d{4})?|\\d{1,2}(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH}(?:,?\\s+\\d{4})?|\\d{1,2}/\\d{1,2}(?:/\\d{2,4})?|\\d{4}-\\d{2}-\\d{2}|(?:mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?|sun)(?:day)?\\b)`, "i");
const MONEY_RE = /(?:[$€£¥]\s?\d[\d,]*(?:\.\d{1,2})?|\b\d[\d,]*(?:\.\d{1,2})?\s?(?:dollars|usd|eur|euros|pounds)\b)/i;
const EMAIL_RE = /[\w.+-]+@[\w-]+\.[\w.]+/;
const PHONE_RE = /(?:\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}\b/;
const DEADLINE_RE = new RegExp(`\\b(due|deadline|no later than|(?:by|before) (?:${MONTH}|mon|tue|wed|thu|fri|sat|sun|the \\d|the end of|end of|\\d{1,2}/\\d)|must be (?:turned in|submitted|returned|paid)|expires?|last day)`, "i");
const facts = (ss: string[], re: RegExp, n = 5) => ss.filter((s) => re.test(s)).slice(0, n);

/** The most important sentences: the ones made of the words the file uses most, a little ahead for coming first. */
export function topSentences(text: string, n = 4): string[] {
  const ss = sentences(text).filter((s) => s.length > 25 && /[a-z]/.test(s) && !/^(slide \d+:|page \d+)$/i.test(s));
  if (ss.length <= n) return ss;
  const tf = new Map<string, number>();
  for (const s of ss) for (const w of new Set(keyWords(s))) tf.set(w, (tf.get(w) ?? 0) + 1);
  const scored = ss.map((s, i) => {
    const ws = keyWords(s);
    const score = ws.reduce((a, w) => a + Math.log(1 + (tf.get(w) ?? 0)), 0) / Math.sqrt(Math.max(6, ws.length)) * (i < 3 ? 1.25 : i < 10 ? 1.1 : 1) * (DEADLINE_RE.test(s) || MONEY_RE.test(s) ? 1.15 : 1);
    return { s, i, score };
  });
  const pick: typeof scored = [];
  for (const c of [...scored].sort((a, b) => b.score - a.score)) {
    if (pick.length >= n) break;
    const cw = new Set(keyWords(c.s));
    if (pick.some((p) => { const pw = keyWords(p.s); return pw.filter((w) => cw.has(w)).length / Math.max(1, Math.min(pw.length, cw.size)) > 0.6; })) continue;
    pick.push(c);
  }
  return pick.sort((a, b) => a.i - b.i).map((p) => p.s);
}

// ---- Spreadsheets ----
const num = (v: string) => { const t = v.replace(/[$€£,%\s]/g, "").replace(/^\((.*)\)$/, "-$1"); return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : NaN; };
const fmt = (n: number) => (Math.abs(n) >= 1000 || Number.isInteger(n) ? n.toLocaleString(undefined, { maximumFractionDigits: 2 }) : String(Math.round(n * 100) / 100));
type Col = { name: string; i: number; nums: number[]; numeric: boolean };
function columns(s: Sheet): { head: string[]; body: string[][]; cols: Col[]; label: number } {
  const head = (s.rows[0] ?? []).map((h, i) => h.trim() || `Column ${i + 1}`);
  const body = s.rows.slice(1).filter((r) => r.some((x) => x.trim()));
  const cols = head.map((name, i) => { const vals = body.map((r) => r[i] ?? "").filter((x) => x.trim()); const nums = vals.map(num).filter((x) => !Number.isNaN(x)); return { name, i, nums, numeric: nums.length > 0 && nums.length >= vals.length * 0.7 }; });
  const label = Math.max(0, cols.findIndex((c) => !c.numeric));
  return { head, body, cols, label };
}
function sheetSummary(s: Sheet): string[] {
  const { head, body, cols } = columns(s);
  if (!body.length) return [`**${s.name}**: ${head.length ? `just a header row (${head.join(", ")})` : "empty"}`];
  const out = [`**${s.name}**: ${plural(body.length, "row")}, columns ${head.slice(0, 12).join(", ")}${head.length > 12 ? "…" : ""}`];
  for (const c of cols.filter((c) => c.numeric).slice(0, 4)) {
    const sum = c.nums.reduce((a, b) => a + b, 0);
    out.push(`- ${c.name}: total ${fmt(sum)}, average ${fmt(sum / c.nums.length)}, from ${fmt(Math.min(...c.nums))} to ${fmt(Math.max(...c.nums))}`);
  }
  return out;
}
const OPS: [RegExp, "sum" | "avg" | "max" | "min" | "count"][] = [[/\b(total|sum|add(?:ed)? up|altogether|combined)\b/i, "sum"], [/\b(average|mean|typical)\b/i, "avg"], [/\b(highest|most|max(?:imum)?|biggest|largest|top|best|greatest)\b/i, "max"], [/\b(lowest|least|min(?:imum)?|smallest|fewest|worst|bottom)\b/i, "min"], [/\b(how many|count|number of)\b/i, "count"]];
function sheetAnswer(s: Sheet, q: string, pointed: boolean): string | null {
  const op = OPS.find(([re]) => re.test(q))?.[1];
  if (!op) return null;
  const { body, cols, label } = columns(s);
  if (!body.length) return null;
  const qw = new Set(keyWords(q));
  const named = cols.map((c) => ({ c, hit: keyWords(c.name).filter((w) => qw.has(w)).length })).filter((x) => x.hit > 0).sort((a, b) => b.hit - a.hit);
  // A column the question names; with no name, the only number column, but only when it's plainly about the sheet.
  const col = named.find((x) => x.c.numeric)?.c ?? (named.length || !pointed ? null : cols.filter((c) => c.numeric).length === 1 ? cols.find((c) => c.numeric)! : null);
  if (op === "count" && (/\b(rows?|entries|records|lines)\b/i.test(q) || (pointed && !col))) {
    // "how many rows say paid": rows that contain a word from the question.
    const want = [...qw].filter((w) => !/^(row|entri|item|record|line|many|count|number|sheet|spreadsheet|file)/.test(w));
    const match = want.length ? body.filter((r) => want.some((w) => r.some((x) => keyWords(x).includes(w)))) : body;
    return want.length && match.length !== body.length ? `${plural(match.length, "row")} in ${s.name} ${match.length === 1 ? "mentions" : "mention"} ${want.join(" ")} (out of ${body.length}).` : `${s.name} has ${plural(body.length, "row")}.`;
  }
  if (!col) return null;
  const vals = body.map((r) => ({ r, v: num(r[col.i] ?? "") })).filter((x) => !Number.isNaN(x.v));
  if (!vals.length) return null;
  const sum = vals.reduce((a, x) => a + x.v, 0);
  if (op === "sum") return `The total of ${col.name} is **${fmt(sum)}** (${plural(vals.length, "row")}).`;
  if (op === "avg") return `The average ${col.name} is **${fmt(sum / vals.length)}** (${plural(vals.length, "row")}).`;
  if (op === "count") return `${plural(vals.length, "row")} have a ${col.name}.`;
  const best = vals.reduce((a, x) => (op === "max" ? (x.v > a.v ? x : a) : x.v < a.v ? x : a));
  const who = label !== col.i ? best.r[label] : "";
  return `The ${op === "max" ? "highest" : "lowest"} ${col.name} is **${fmt(best.v)}**${who ? `, for ${who}` : ""}.`;
}

// ---- Finding the part that answers ----
function bestMatches(doc: FileDoc, q: string, n = 2): { s: string; score: number }[] {
  const qw = [...new Set(keyWords(q))];
  if (!qw.length) return [];
  const ss = sentences(doc.text);
  const df = new Map<string, number>();
  for (const s of ss) for (const w of new Set(keyWords(s))) df.set(w, (df.get(w) ?? 0) + 1);
  const N = ss.length;
  return ss.map((s) => {
    const ws = keyWords(s), set = new Set(ws);
    let score = 0;
    for (const w of qw) if (set.has(w)) score += Math.log(1 + N / (df.get(w) ?? 1));
    return { s, score: score / Math.pow(Math.max(8, ws.length), 0.25) };
  }).filter((x) => x.score > 0).sort((a, b) => b.score - a.score).slice(0, n);
}
// The question points at the upload ("this file", "in it", "the recipe"); a bare "it" or "this" isn't enough
// ("what time is it", "this weekend").
const FILE_NOUN = "file|doc|document|pdf|sheet|spreadsheet|table|slides?|deck|presentation|page|pages|letter|report|paper|essay|article|form|notice|receipt|recipe|syllabus|worksheet|contract|invoice|flyer|attachment|upload|chapter|handout|packet|menu|resume|transcript|statement|bill";
const POINTER = new RegExp(`\\b(this|that|the|these|those|my|your) (${FILE_NOUN})\\b|\\b(in|from|of|inside|about|on|with) (this|it|that|them|these|here)\\b(?!\\s+(week|weekend|month|year|morning|afternoon|evening|night|time|day|summer|winter|spring|fall|sunday|monday|tuesday|wednesday|thursday|friday|saturday|one|case|point|topic)\\b)|\\b(attached|uploaded|in here|the one i sent)\\b|\\b(does|did|do) (it|this|they) (say|mention|talk|have|list|include|cover)\\b|\\bwhat does (it|this) (say|mean)\\b|\\b(make|save|turn|put|copy|keep|summarize|read) (this|it|them|these)\\b`, "i");
const intro = (docs: FileDoc[], d: FileDoc) => (docs.length > 1 ? `From ${d.name}: ` : "");

/** What the upload is, and what matters in it. */
export function describeDocs(docs: FileDoc[]): string {
  return docs.map((d) => {
    const ss = sentences(d.text);
    const wc = words(d.text).length;
    const size = d.kind === "slides" ? plural(d.parts ?? 0, "slide") : d.sheets ? `${plural(d.sheets.length, "sheet")}` : d.kind === "pdf" && d.parts ? `${plural(d.parts, "page")}, about ${plural(wc, "word")}` : `about ${plural(wc, "word")}`;
    const lines = [`**${d.name}**: a ${KIND[d.kind]}, ${size}.`];
    if (d.sheets) for (const s of d.sheets.slice(0, 3)) lines.push(...sheetSummary(s));
    else {
      const top = topSentences(d.text, 4);
      if (top.length) lines.push("", "**What it says**", ...top.map((s) => `- ${clip(s)}`));
      const due = facts(ss, DEADLINE_RE, 3).filter((s) => !top.includes(s)), money = facts(ss, MONEY_RE, 3).filter((s) => !due.includes(s) && !top.includes(s));
      const contact = [...new Set([...(d.text.match(new RegExp(EMAIL_RE, "g")) ?? []), ...(d.text.match(new RegExp(PHONE_RE, "g")) ?? [])])].slice(0, 3);
      if (due.length || money.length || contact.length) lines.push("", "**Worth knowing**", ...due.map((s) => `- ${clip(s, 180)}`), ...money.map((s) => `- ${clip(s, 180)}`), ...(contact.length ? [`- Contact: ${contact.join(", ")}`] : []));
    }
    return lines.join("\n");
  }).join("\n\n") + `\n\nAsk me anything about ${docs.length > 1 ? "them" : "it"}, or say "make to-dos from this", "add the dates to my calendar", "make a grocery list from this" or "save it as a note".`;
}

/** Answers a question about the uploads, or null when it isn't about them. `loose`: try a plain match too. */
export function docAnswer(docs: FileDoc[], q: string, now: Date, loose = false): DocReply | null {
  if (!docs.length) return null;
  const t = q.trim();
  const pointed = POINTER.test(t) || docs.some((d) => t.toLowerCase().includes(d.name.toLowerCase().replace(/\.[^.]+$/, "")));
  const ok = (reply: string, actions: Action[] = []): DocReply => ({ reply, actions, confident: true, kind: "file" });
  const d0 = docs[0];
  const all = docs.map((d) => d.text).join("\n");
  const ss = sentences(all);

  if (/\b(summar|tl;?dr|main (points?|ideas?)|key points|gist|overview|break (it|this) down|recap)|what('?s| is| are) (this|it|these|the (file|doc|document|pdf|letter|email|article|report)) (about|saying|say)|what does (it|this) say\b|read (it|this)( to me)?$/i.test(t)) return ok(describeDocs(docs));
  // "How many pages is it?", "how many rows are there": the size, when nothing more is asked ("how many rows say paid" is math).
  const len = /^(?:so |and |ok |okay )?how (many|long)\s+(words?|pages?|rows?|slides?|lines?|sheets?|columns?)\b(?:\s+(?:is|are|does|do|has|have|in|of)\b.{0,30})?[?.!]*$/i.exec(t)
    ?.filter(Boolean).length && !/\b(say|says|mention|with|where|that|which|have a|contain)\b/i.test(t.replace(/^.*?\b(words?|pages?|rows?|slides?|lines?|sheets?|columns?)\b/i, "")) ? /\b(words?|pages?|rows?|slides?|lines?|sheets?|columns?)\b/i.exec(t) : /^how long is (it|this|the \w+)[?.!]*$/i.test(t) ? ["", "", "words"] : null;
  if (len) {
    const u = (len[1] ?? len[2] ?? "words").toLowerCase().replace(/s$/, "");
    return ok(docs.map((d) => {
      const n = u === "page" ? d.parts ?? Math.max(1, Math.round(words(d.text).length / 450)) : u === "slide" ? d.parts ?? 0 : u === "row" ? (d.sheets?.reduce((a, s) => a + Math.max(0, s.rows.length - 1), 0) ?? d.text.split("\n").length) : u === "sheet" ? d.sheets?.length ?? 0 : u === "column" ? d.sheets?.[0]?.rows[0]?.length ?? 0 : u === "line" ? d.text.split("\n").length : words(d.text).length;
      return `${intro(docs, d)}${u === "page" && !d.parts ? "about " : ""}${plural(n, u)}${u === "word" ? ` (about a ${Math.max(1, Math.round(n / 230))} minute read)` : ""}.`;
    }).join("\n"));
  }
  // A bar chart of a column ("chart the scores").
  if (/\b(chart|graph|plot|visuali[sz]e|bar chart|draw)\b/i.test(t)) {
    for (const d of docs) for (const sh of d.sheets ?? []) {
      const { body, cols, label } = columns(sh);
      const qw = new Set(keyWords(t));
      const col = cols.find((c) => c.numeric && keyWords(c.name).some((w) => qw.has(w))) ?? ((pointed || loose || docs.length === 1) ? cols.find((c) => c.numeric) : undefined);
      if (!col || !body.length) continue;
      const items = body.map((r) => ({ label: (label !== col.i ? r[label] : "") || `Row ${body.indexOf(r) + 2}`, value: num(r[col.i] ?? "") })).filter((x) => !Number.isNaN(x.value)).slice(0, 24);
      if (!items.length) continue;
      const rest = body.length > 24 ? ` (the first 24 of ${body.length} rows)` : "";
      return { reply: `Here's ${col.name} by ${label !== col.i ? cols[label].name : "row"}${rest}.`, actions: [], confident: true, kind: "file", visual: { type: "bars", title: `${col.name}${label !== col.i ? ` by ${cols[label].name}` : ""}`, items } };
    }
  }
  // Spreadsheet math.
  for (const d of docs) for (const s of d.sheets ?? []) { const a = sheetAnswer(s, t, pointed || loose); if (a) return ok(`${intro(docs, d)}${a}`); }

  const make = /\b(make|add|create|turn|put|pull|get|build|set up|give me|save|copy)\b/i.test(t);
  // To-dos from the file.
  if (make && /\b(to-?dos?|tasks?|action items?|checklist|reminders?)\b/i.test(t) && (pointed || /\bfrom\b/i.test(t))) {
    const items = ss.filter((s) => /^([-*•▪◦☐□]|\[ ?\]|\d+[.)])\s/.test(s) || DEADLINE_RE.test(s) || /^(please |remember to |don'?t forget to |be sure to |make sure to |you (must|need to|should|will need to) |students (must|should|need to) |(bring|turn in|submit|return|sign|pay|call|email|read|complete|finish|review|send|schedule|buy|pack|wear|print|practice|study|prepare|label|fill out|register|rsvp|reply|update|clean|check|order|book|renew|cancel|confirm|upload|write|watch|practice) )/i.test(s))
      .map((s) => s.replace(/^([-*•▪◦☐□]|\[ ?\]|\d+[.)])\s*/, "").replace(/^(please|remember to|don'?t forget to|be sure to|make sure to|you (must|need to|should|will need to)|students (must|should|need to))\s+/i, "").trim()).filter((s) => s.length > 3 && s.length < 200).slice(0, 15);
    if (!items.length) return ok("I didn't find anything in it that reads like a to-do (no checklist lines, deadlines or \"please…\" lines). Tell me which ones and I'll add them.");
    const actions: Action[] = items.map((s) => { const w = parseWhen(s, now); const title = clip(s.replace(/[\s.,;:-]+$/, ""), 90); return { type: "add_task", title: title[0].toUpperCase() + title.slice(1), ...(w.date ? { due: w.date } : {}), ...(w.time ? { time: w.time } : {}) } as Action; });
    return ok(`Added ${plural(actions.length, "to-do")} from ${docs.length > 1 ? "your files" : d0.name}.`, actions);
  }
  // Dates to the calendar.
  if (make && /\b(calendar|events?|schedule|dates?)\b/i.test(t) && (pointed || /\bfrom\b/i.test(t))) {
    const seen = new Set<string>();
    const actions: Action[] = [];
    for (const [i, s] of ss.entries()) {
      if (actions.length >= 12 || !DATE_RE.test(s)) continue;
      const w = parseWhen(s, now);
      if (!w.date) continue;
      // The time can be in the next sentence ("…on January 15. The bus leaves at 8:30 am.").
      if (!w.time && ss[i + 1] && !DATE_RE.test(ss[i + 1])) { const t2 = parseWhen(ss[i + 1], now).time; if (t2) w.time = t2; }
      const title = clip(s.replace(new RegExp(DATE_RE.source, "gi"), "").replace(/\s+(on|by|before|until|at|from|starting|for)\s*(?=[.,;!?]|$)/gi, "").replace(/^[-*•\d.)\s:,–—]+|[\s.:,;–—-]+$/g, "").trim() || s, 80);
      const k = `${w.date}|${title}`; if (seen.has(k)) continue; seen.add(k);
      actions.push({ type: "add_event", title: title[0].toUpperCase() + title.slice(1), date: w.date, ...(w.time ? { time: w.time } : {}) });
    }
    if (!actions.length) return ok("I didn't find any dates in it to put on your calendar.");
    return ok(`Put ${plural(actions.length, "date")} on your calendar from ${docs.length > 1 ? "your files" : d0.name}.`, actions);
  }
  // A grocery list from a recipe.
  if (/\b(grocery|shopping) list|\bingredients\b|\bwhat (do i|should i) (need to )?buy\b/i.test(t) && (pointed || /\bfrom\b/i.test(t) || /\bingredients\b/i.test(t))) {
    const lines = all.split("\n").map((l) => l.trim());
    const start = lines.findIndex((l) => /^(ingredients|you'?ll need|what you need|shopping list)\b/i.test(l));
    let pick: string[] = [];
    if (start >= 0) { for (const l of lines.slice(start + 1)) { if (/^(directions|instructions|method|steps|preparation|how to make|notes?)\b/i.test(l)) break; if (l) pick.push(l); } }
    else pick = lines.filter((l) => /^([-*•]\s*)?(\d+[\d/.\s]*|½|¼|¾|⅓|⅔|a |an |one |two |three |half )\s*(cups?|c\.|tbsp|tablespoons?|tsp|teaspoons?|oz|ounces?|lbs?|pounds?|g|grams?|kg|ml|l|cans?|cloves?|pinch|dash|slices?|sticks?|large|medium|small|whole|packages?|bunch)?\b.{2,60}$/i.test(l));
    const items = pick.map((l) => l.replace(/^([-*•▪◦]|\d+[.)])\s+/, "").trim()).filter((l) => l.length > 1 && l.length < 90).slice(0, 40);
    if (!items.length) return ok("I couldn't find an ingredients list in it.");
    return ok(`Added ${plural(items.length, "item")} to your grocery list.`, [{ type: "add_groceries", items }]);
  }
  // Saved as a note.
  if (make && /\bnotes?\b/i.test(t) && (pointed || /\bfrom\b/i.test(t))) {
    return ok(`Saved ${docs.length > 1 ? "them" : d0.name} as a note.`, docs.map((d) => ({ type: "add_note", title: clip(d.name.replace(/\.[^.]+$/, ""), 80), body: clip(`${topSentences(d.text, 5).map((s) => `- ${s}`).join("\n")}\n\n${d.text}`, 20000) } as Action)));
  }
  // "Does it mention…", "find…"
  const find = /\b(?:find|search(?: for)?|look for|does (?:it|this|the \w+) (?:mention|say anything about|talk about|say|have)|is there anything (?:about|on)|where does it (?:say|mention|talk about)|anything about)\s+(.+?)[?.!]*$/i.exec(t);
  if (find) {
    const term = find[1].replace(/^(the word|the words|anything about|about)\s+/i, "").replace(/["“”']/g, "").trim();
    const tw = keyWords(term);
    const hits = ss.filter((s) => s.toLowerCase().includes(term.toLowerCase()) || (tw.length > 0 && tw.every((w) => keyWords(s).includes(w)))).slice(0, 4);
    return ok(hits.length ? `Yes, it mentions ${term}${hits.length > 1 ? ` in ${hits.length}${hits.length === 4 ? "+" : ""} places` : ""}:\n${hits.map((s) => `- ${clip(s)}`).join("\n")}` : `I didn't find ${term} in it.`);
  }
  // Dates, money, contacts.
  const about = pointed || loose;
  const ranked = (re: RegExp) => { const pool = ss.filter((s) => re.test(s)); if (!pool.length) return []; const qw = new Set(keyWords(t)); return pool.map((s, i) => ({ s, i, hit: keyWords(s).filter((w) => qw.has(w)).length })).sort((a, b) => b.hit - a.hit || a.i - b.i).slice(0, 3).map((x) => x.s); };
  if (about && /\b(when|what (date|day|time)|deadline|due|how long do i have|by what)\b/i.test(t)) { const r = ranked(new RegExp(`${DATE_RE.source}|${DEADLINE_RE.source}`, "i")); if (r.length) return ok(r.map((s) => `- ${clip(s)}`).join("\n")); }
  if (about && /\b(how much|cost|price|amount|owe|fee|pay|total|balance|charge)\b/i.test(t)) { const r = ranked(MONEY_RE); if (r.length) return ok(r.map((s) => `- ${clip(s)}`).join("\n")); }
  if (about && /\b(who|contact|email|phone|call|reach|signed|from whom|sender|author)\b/i.test(t)) { const r = ranked(new RegExp(`${EMAIL_RE.source}|${PHONE_RE.source}|^(from|to|dear|sincerely|regards|signed|by|author|teacher|contact)\\b`, "im")); if (r.length) return ok(r.map((s) => `- ${clip(s)}`).join("\n")); }
  // Any other question about it: the best-matching part.
  if (about) {
    const hits = docs.flatMap((d) => bestMatches(d, t, 2).map((h) => ({ ...h, d }))).sort((a, b) => b.score - a.score).slice(0, 2);
    if (hits.length && hits[0].score > (pointed ? 0.6 : 1.6)) return ok(`Here's what ${docs.length > 1 ? `${hits[0].d.name}` : "it"} says:\n${hits.map((h) => `- ${clip(h.s, 320)}`).join("\n")}`);
    if (pointed) return ok("I couldn't find that in it. Try other words, or ask me to summarize it or find a word.");
  }
  return null;
}
