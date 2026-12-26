// Arise Intelligence making a new Doc, Sheet or Slides file (the Office plugins): the content is built here in the
// exact format each editor opens (office/docModel.ts, office/workbook.ts, office/slidesModel.ts), and the screen
// saves it with docsApi().create, the same call the "New" buttons use.
import { blankDoc, sanitizeHtml, type DocContent } from "./office/docModel";
import { blankSheet, key, type Workbook } from "./office/workbook";
import { makeSlide, themeOf, type Deck } from "./office/slidesModel";

export type FileKind = "doc" | "sheet" | "slides";
/** Opens one of their Docs, Sheets or Slides files by name (the screen finds it and opens it). */
export type OpenFile = { type: "open_file"; name: string; kind?: FileKind };
export function cleanOpenFile(x: any): OpenFile | null {
  const name = s(x?.name, 120).replace(/\s+/g, " ").trim();
  const kind = x?.kind === "sheet" || x?.kind === "slides" || x?.kind === "doc" ? x.kind : undefined;
  return name ? { type: "open_file", name, ...(kind ? { kind } : {}) } : null;
}
/** The file they mean: the same name, then one that starts with or contains it (newest first). */
export function findFile<T extends { name: string; kind: string; updatedAt?: string }>(files: T[], name: string, kind?: string): T | null {
  const n = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const want = n(name);
  const pool = [...files].filter((f) => !kind || f.kind === kind).sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")));
  return pool.find((f) => n(f.name) === want) ?? pool.find((f) => n(f.name).startsWith(want) || want.startsWith(n(f.name))) ?? pool.find((f) => n(f.name).includes(want) || (want.length > 6 && want.includes(n(f.name)))) ?? null;
}

export type MakeFile = { type: "make_file"; kind: FileKind; name: string; text?: string; rows?: string[][]; slides?: { title: string; bullets?: string[] }[] };

const s = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\r/g, "").slice(0, max) : "");
const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function cleanMakeFile(x: any): MakeFile | null {
  const kind = x?.kind === "sheet" || x?.kind === "slides" || x?.kind === "doc" ? x.kind : null;
  if (!kind) return null;
  const name = s(x.name, 80).replace(/\s+/g, " ").trim() || (kind === "sheet" ? "Untitled sheet" : kind === "slides" ? "Untitled presentation" : "Untitled document");
  if (kind === "doc") { const text = s(x.text, 40000); return text.trim() ? { type: "make_file", kind, name, text } : null; }
  if (kind === "sheet") {
    const rows = Array.isArray(x.rows) ? x.rows.slice(0, 500).filter(Array.isArray).map((r: unknown[]) => r.slice(0, 50).map((c) => (typeof c === "number" ? String(c) : s(c, 500)))) : [];
    return rows.length ? { type: "make_file", kind, name, rows } : null;
  }
  const slides = Array.isArray(x.slides) ? x.slides.slice(0, 60).map((sl: any) => ({ title: s(sl?.title, 200).trim(), bullets: Array.isArray(sl?.bullets) ? sl.bullets.slice(0, 12).map((b: unknown) => s(b, 300).trim()).filter(Boolean) : [] })).filter((sl: any) => sl.title || sl.bullets.length) : [];
  return slides.length ? { type: "make_file", kind, name, slides } : null;
}

/** Plain text (with "# heading" and "- bullet" lines) or simple HTML → the document's HTML. */
export function docHtml(text: string): string {
  if (/<(p|h[1-6]|ul|ol|li|table|div|br)\b/i.test(text)) return sanitizeHtml(text);
  const out: string[] = [];
  let list: string[] = [];
  const flush = () => { if (list.length) out.push(`<ul>${list.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>`); list = []; };
  for (const line of text.split("\n")) {
    const t = line.trim();
    const h = /^(#{1,3})\s+(.*)$/.exec(t), b = /^[-*•]\s+(.*)$/.exec(t);
    if (b) { list.push(b[1]); continue; }
    flush();
    if (h) out.push(`<h${h[1].length}>${esc(h[2])}</h${h[1].length}>`);
    else if (t) out.push(`<p>${esc(t)}</p>`);
  }
  flush();
  return out.join("") || "<p><br></p>";
}

/** The file's content, ready for docsApi().create(kind, name, content). */
export function fileContent(f: MakeFile): DocContent | Workbook | Deck {
  if (f.kind === "doc") return blankDoc(docHtml(f.text || ""));
  if (f.kind === "sheet") {
    const sh = blankSheet();
    (f.rows || []).forEach((row, r) => row.forEach((v, c) => { if (v !== "") sh.cells[key(r, c)] = { v, ...(r === 0 ? { s: { b: true } } : {}) }; }));
    return { v: 1, sheets: [sh], active: 0 };
  }
  const t = themeOf("");
  const slides = (f.slides || []).map((sl, i) => (i === 0 && !sl.bullets?.length ? makeSlide("title", t, { title: sl.title, sub: " " }) : makeSlide("content", t, { title: sl.title, bullets: sl.bullets })));
  return { v: 1, theme: t.id, slides };
}

export const fileLabel = (f: MakeFile) => `Made ${f.kind === "doc" ? "a Doc" : f.kind === "sheet" ? "a Sheet" : "a Slides deck"}: ${f.name} (it's in AI Files)`;

export const MAKE_FILE_HELP = `Docs, Sheets and Slides (the Office plugins): make a new file when they ask you to write, draft or make a document, spreadsheet, table or presentation:
{"type":"make_file","kind":"doc","name":"Field trip letter","text":"# Heading\\nA paragraph.\\n- a bullet"}
{"type":"make_file","kind":"sheet","name":"Budget","rows":[["Item","Cost"],["Rent","1200"]]}  (first row is the header; formulas like "=SUM(B2:B9)" work)
{"type":"make_file","kind":"slides","name":"Science fair","slides":[{"title":"Volcanoes"},{"title":"How they form","bullets":["Magma rises","Pressure builds"]}]}
A tracker, log or list they'll fill in ("a missing assignments tracker") is a Sheet: make_file with the header row and any rows you know. Never put it in another list.
Open one of their files (one you just made, or one they name): {"type":"open_file","name":"Missing Assignments Tracker","kind":"sheet"}. When you say you're opening a file, send open_file in the same reply.
Every file you make is also listed in the AI Files plugin (all you made, newest first): tell them it's there when they ask where to find it.`;
