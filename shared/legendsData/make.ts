// Helpers for the people files here (shared/legends.ts reads them).
import type { LegendMoment, LegendTopic, QuoteIn } from "../legends";
export const m = (id: string, year: string, title: string, what: string, lesson: string): LegendMoment => ({ id, year, title, what, lesson });
/** A quote: its words, where it was said, the year, its topic and the lesson in it. */
export const q = (text: string, source: string, year: number, topic: LegendTopic, lesson: string): QuoteIn => ({ text, source, year, topic, lesson });
