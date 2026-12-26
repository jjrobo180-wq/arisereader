// Arise Notetaker (Dec 11, 2026): a premium plugin in LifeHub, FamilyHub and WorkHub (#/pro?app=notetaker) that
// records calls, meetings and in-person conversations, writes the transcript and a summary with decisions and action
// items, sends the action items to Tasks and saves the notes as an Arise Docs document.
//
// It is built on Arise Notes' server (server/ariseNotes.ts: recording in pieces, speech to text, the summary, the
// planner hand-off and the minutes each plan includes). Notetaker keeps its recordings in the "Notetaker" folder and
// marks each with what it was (a call, a meeting or a conversation). Messenger calls record from the call screen
// (components/TeamCall.tsx), with everyone in the call told that notes are being taken.
// The app is client/src/components/notetaker/.
import type { NoteSummary, Segment } from "./ariseNotes";

export const NOTETAKER_APP = "notetaker";
export const NOTETAKER_NAME = "Arise Notetaker";
/** The Arise Notes folder Notetaker's recordings are kept in. */
export const NOTETAKER_FOLDER = "Notetaker";

export type MeetingKind = "call" | "meeting" | "in-person";
export const MEETING_KINDS: readonly { id: MeetingKind; label: string; blurb: string }[] = [
  { id: "meeting", label: "Meeting", blurb: "A meeting in the room, or on Zoom, Teams or Meet on this device's speaker." },
  { id: "in-person", label: "Conversation", blurb: "A talk with someone, a visit or an interview." },
  { id: "call", label: "Messenger call", blurb: "Recorded from a call in Arise Messenger." },
];
export const isMeetingKind = (v: unknown): v is MeetingKind => v === "call" || v === "meeting" || v === "in-person";
/** A note's kind, from its tags (the first one that is a kind). Notes made elsewhere count as meetings. */
export const kindOf = (tags: readonly string[] | undefined): MeetingKind => (tags ?? []).find(isMeetingKind) ?? "meeting";
export const kindLabel = (k: MeetingKind) => MEETING_KINDS.find((x) => x.id === k)!.label;
/** Tags for a new recording of this kind (kept alongside any tags it already has). */
export const tagsFor = (kind: MeetingKind, had: readonly string[] = []) => [kind, ...had.filter((t) => !isMeetingKind(t))].slice(0, 10);

/** Is this a Notetaker recording (or an Arise Notes recording that Notetaker shows too)? Voice memos are not. */
export const isNotetakerNote = (n: { source: string; folder?: string }) => n.source !== "memo";

/** The default title for a recording: "Call with Dana · Dec 11" or "Meeting · Dec 11, 3:05 PM". */
export function defaultTitle(kind: MeetingKind, when: Date, who = ""): string {
  const date = when.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const time = when.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  const name = who.replace(/\s+/g, " ").trim().slice(0, 60);
  if (kind === "call") return name ? `Call with ${name} · ${date}` : `Call · ${date}, ${time}`;
  if (kind === "in-person") return name ? `Talk with ${name} · ${date}` : `Conversation · ${date}, ${time}`;
  return name ? `${name} · ${date}` : `Meeting · ${date}, ${time}`;
}

const esc = (s: string) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const clock = (secs: number) => {
  const s = Math.max(0, Math.floor(secs || 0)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  const p = (n: number) => String(n).padStart(2, "0");
  return h ? `${h}:${p(m)}:${p(r)}` : `${m}:${p(r)}`;
};
const list = (items: string[]) => (items.length ? `<ul>${items.map((x) => `<li>${x}</li>`).join("")}</ul>` : "");

export type DocSource = {
  title: string; createdAt: string; durationSecs: number; tags?: string[];
  summary: NoteSummary | null; segments: Segment[]; speakers: Record<string, string>;
};

/**
 * The meeting notes as an Arise Docs page (HTML the Docs editor keeps: headings, paragraphs and lists only). Every
 * word that came from the recording is escaped. With `transcript`, the full transcript follows the notes.
 */
export function notesDocHtml(n: DocSource, o: { transcript?: boolean } = {}): string {
  const s = n.summary;
  const when = new Date(n.createdAt);
  const dateLine = Number.isNaN(when.getTime()) ? "" : when.toLocaleString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
  const meta = [kindLabel(kindOf(n.tags)), dateLine, n.durationSecs ? `${Math.max(1, Math.round(n.durationSecs / 60))} min` : ""].filter(Boolean).join(" · ");
  const parts: string[] = [`<h1>${esc(n.title)}</h1>`, meta ? `<p><em>${esc(meta)}</em></p>` : ""];
  if (s?.summary) parts.push("<h2>Summary</h2>", ...s.summary.split(/\n{2,}/).map((p) => `<p>${esc(p.trim())}</p>`));
  if (s?.decisions.length) parts.push("<h2>Decisions</h2>", list(s.decisions.map((d) => esc(d.text))));
  // A checklist, so the action items can be ticked off right in the document (Docs' own check list).
  if (s?.actions.length) parts.push("<h2>Action items</h2>", `<ul data-check="">${s.actions.map((a) => `<li data-checked="false">${esc(a.what)}${a.who ? ` <strong>(${esc(a.who)})</strong>` : ""}${a.due ? ` · due ${esc(a.due)}` : ""}</li>`).join("")}</ul>`);
  if (s?.keyPoints.length) parts.push("<h2>Key points</h2>", list(s.keyPoints.map((k) => esc(k.text))));
  for (const sec of s?.sections ?? []) if (sec.items.length) parts.push(`<h2>${esc(sec.heading)}</h2>`, list(sec.items.map((i) => esc(i.text))));
  if (s?.questions.length) parts.push("<h2>Open questions</h2>", list(s.questions.map((q) => esc(q.text))));
  if (s?.dates.length) parts.push("<h2>Dates set</h2>", list(s.dates.map((d) => `${esc(d.title)} · ${esc(d.date)}${d.time ? ` ${esc(d.time)}` : ""}`)));
  if (!s) parts.push("<p>The summary isn't ready yet. Open the recording in Arise Notetaker to make it.</p>");
  if (o.transcript && n.segments.length) {
    parts.push("<h2>Transcript</h2>");
    for (const seg of n.segments) {
      const who = seg.speaker ? (n.speakers[seg.speaker]?.trim() || `Speaker ${seg.speaker}`) : "";
      parts.push(`<p><strong>[${clock(seg.start)}]${who ? ` ${esc(who)}:` : ""}</strong> ${esc(seg.text)}</p>`);
    }
  }
  parts.push(`<p><em>Made with ${NOTETAKER_NAME}.</em></p>`);
  return parts.filter(Boolean).join("");
}

export type TaskDraft = { title: string; who: string; due: string; time: string };
/** The summary's action items as to-dos for Tasks (each once, in order, with nothing empty). */
export function actionTasks(s: NoteSummary | null): TaskDraft[] {
  const seen = new Set<string>();
  const out: TaskDraft[] = [];
  for (const a of s?.actions ?? []) {
    const title = String(a.what || "").replace(/\s+/g, " ").trim().slice(0, 200);
    const key = title.toLowerCase();
    if (!title || seen.has(key)) continue;
    seen.add(key);
    out.push({ title, who: String(a.who || "").trim().slice(0, 60), due: /^\d{4}-\d{2}-\d{2}$/.test(a.due) ? a.due : "", time: "" });
  }
  return out;
}

/** What everyone in a Messenger call sees while someone records it for notes. */
export const recordingLine = (names: string[]) => names.length === 0 ? "" : `${names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`} ${names.length === 1 && names[0] !== "You" ? "is" : "are"} recording this call for notes`;
