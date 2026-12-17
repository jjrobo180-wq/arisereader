// News, Today in history, What's trending and Dictionary in WorkHub (the owner, Dec 16, 2026: every hub gets them).
// WorkHub keeps its own: topics, town and followed words, what's saved to read later and My words, in
// workspace.reads. Its News alerts are in WorkHub's Notifications (workspace.notify.news, shared/hubNotify.ts).
import { cleanFamily, type Family } from "./familyHub";

export const WORK_READS = ["news", "history", "trending", "dictionary"] as const;
export type WorkRead = (typeof WORK_READS)[number];
export const isWorkRead = (id: string): id is WorkRead => (WORK_READS as readonly string[]).includes(id);

export type WorkReads = Pick<Family, "news" | "reads" | "savedWords">;

/** workspace.reads, made safe (the same cleaning as LifeHub's). */
export function cleanWorkReads(raw: unknown): WorkReads {
  const r: any = raw && typeof raw === "object" ? raw : {};
  const f = cleanFamily({ news: r.news, reads: r.reads, savedWords: r.savedWords });
  return { news: f.news, reads: f.reads, savedWords: f.savedWords };
}
