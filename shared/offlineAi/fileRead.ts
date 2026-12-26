// Arise Offline AI reads uploads on the device (Dec 24, 2026): text, CSV, web pages, JSON, Word (.docx), Excel (.xlsx),
// PowerPoint (.pptx) and PDFs, with no internet and no outside service. Word, Excel and PowerPoint files are zip
// files of XML: they're unpacked here with the browser's own DecompressionStream. PDFs are read the simple way
// (their text drawing commands, with the fonts' own Unicode maps), which works for most PDFs made from documents but
// not for scans, which are pictures. Nothing here runs anything from the file: it's read as text and numbers only.
export type Sheet = { name: string; rows: string[][] };
export type FileDoc = { name: string; kind: "text" | "table" | "doc" | "slides" | "pdf" | "sheet" | "web" | "photo"; text: string; sheets?: Sheet[]; parts?: number };
/** Reading words in pictures, when the device can (the iPhone app: Apple's text recognition, on the phone). */
export type ReadHelp = { ocrImage?: () => Promise<string | null>; ocrPdf?: () => Promise<{ text: string; pages: number } | null> };
export type FileRead = FileDoc | { error: string };

const MAX_TEXT = 400_000, MAX_ROWS = 5000, MAX_COLS = 60;
const ext = (name: string) => (/\.([a-z0-9]+)$/i.exec(name)?.[1] ?? "").toLowerCase();
const utf8 = (b: Uint8Array) => new TextDecoder("utf-8", { fatal: false }).decode(b);
const latin1 = (b: Uint8Array) => { let s = ""; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return s; };
const tidy = (s: string) => s.replace(/\r\n?/g, "\n").replace(/[ \t\u00a0]+/g, " ").replace(/ *\n */g, "\n").replace(/\n{3,}/g, "\n\n").trim().slice(0, MAX_TEXT);
const ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", mdash: "—", ndash: "–", hellip: "…", copy: "©", reg: "®", trade: "™", deg: "°" };
export const unescapeXml = (s: string) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
  if (e[0] === "#") { const n = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ""; }
  return ENT[e.toLowerCase()] ?? m;
});

async function inflate(data: Uint8Array, format: "deflate-raw" | "deflate"): Promise<Uint8Array> {
  const DS = (globalThis as any).DecompressionStream;
  if (!DS) throw new Error("no-decompress");
  const stream = new Blob([data as any]).stream().pipeThrough(new DS(format));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** The files inside a zip, read only when asked for. */
export function unzip(b: Uint8Array): Map<string, () => Promise<Uint8Array>> {
  const out = new Map<string, () => Promise<Uint8Array>>();
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let end = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 66_000); i--) if (v.getUint32(i, true) === 0x06054b50) { end = i; break; }
  if (end < 0) return out;
  const count = v.getUint16(end + 10, true);
  let p = v.getUint32(end + 16, true);
  for (let n = 0; n < count && p + 46 <= b.length; n++) {
    if (v.getUint32(p, true) !== 0x02014b50) break;
    const method = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true);
    const nameLen = v.getUint16(p + 28, true), extraLen = v.getUint16(p + 30, true), commentLen = v.getUint16(p + 32, true);
    const local = v.getUint32(p + 42, true);
    const name = utf8(b.subarray(p + 46, p + 46 + nameLen));
    p += 46 + nameLen + extraLen + commentLen;
    if (local + 30 > b.length || v.getUint32(local, true) !== 0x04034b50) continue;
    const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
    const data = b.subarray(start, start + size);
    out.set(name, () => (method === 0 ? Promise.resolve(data) : method === 8 ? inflate(data, "deflate-raw") : Promise.reject(new Error("method"))));
  }
  return out;
}
const zipText = async (z: Map<string, () => Promise<Uint8Array>>, name: string) => { const f = z.get(name); return f ? utf8(await f()) : ""; };
const numbered = (z: Map<string, unknown>, re: RegExp) => [...z.keys()].filter((k) => re.test(k)).sort((a, b) => Number(re.exec(a)![1]) - Number(re.exec(b)![1]));

async function readDocx(z: Map<string, () => Promise<Uint8Array>>): Promise<string> {
  const xml = await zipText(z, "word/document.xml");
  const paras = xml.split(/<\/w:p>/).map((p) => unescapeXml([...p.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:(tab)\/>|<w:(br|cr)\b[^>]*\/>/g)].map((m) => (m[2] ? "\t" : m[3] ? "\n" : m[1])).join("")));
  return paras.join("\n");
}
async function readPptx(z: Map<string, () => Promise<Uint8Array>>): Promise<{ text: string; parts: number }> {
  const slides = numbered(z, /^ppt\/slides\/slide(\d+)\.xml$/);
  const out: string[] = [];
  for (const [i, s] of slides.entries()) {
    const xml = await zipText(z, s);
    const lines = xml.split(/<\/a:p>/).map((p) => unescapeXml([...p.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((m) => m[1]).join(""))).filter((l) => l.trim());
    out.push(`Slide ${i + 1}:\n${lines.join("\n")}`);
  }
  return { text: out.join("\n\n"), parts: slides.length };
}
const colIndex = (ref: string) => { const m = /^([A-Z]+)/.exec(ref); if (!m) return -1; let n = 0; for (const c of m[1]) n = n * 26 + (c.charCodeAt(0) - 64); return n - 1; };
async function readXlsx(z: Map<string, () => Promise<Uint8Array>>): Promise<Sheet[]> {
  const shared = [...(await zipText(z, "xl/sharedStrings.xml")).matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => unescapeXml([...m[1].matchAll(/<t(?:\s[^>]*)?>([^<]*)<\/t>/g)].map((t) => t[1]).join("")));
  const names = [...(await zipText(z, "xl/workbook.xml")).matchAll(/<sheet\s[^>]*name="([^"]*)"/g)].map((m) => unescapeXml(m[1]));
  const sheets: Sheet[] = [];
  for (const [i, f] of numbered(z, /^xl\/worksheets\/sheet(\d+)\.xml$/).entries()) {
    const xml = await zipText(z, f);
    const rows: string[][] = [];
    for (const r of xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
      if (rows.length >= MAX_ROWS) break;
      const row: string[] = [];
      for (const c of r[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const attrs = c[1], body = c[2] ?? "";
        const at = colIndex(/\br="([A-Z]+\d+)"/.exec(attrs)?.[1] ?? "");
        const t = /\bt="(\w+)"/.exec(attrs)?.[1];
        const raw = /<v>([^<]*)<\/v>/.exec(body)?.[1];
        let val = t === "s" ? shared[Number(raw)] ?? "" : t === "inlineStr" ? unescapeXml([...body.matchAll(/<t(?:\s[^>]*)?>([^<]*)<\/t>/g)].map((m) => m[1]).join("")) : t === "b" ? (raw === "1" ? "TRUE" : "FALSE") : unescapeXml(raw ?? "");
        if (/^-?\d+\.\d{9,}$/.test(val)) val = String(Math.round(Number(val) * 1e6) / 1e6);
        const k = at >= 0 ? at : row.length;
        if (k < MAX_COLS) { while (row.length < k) row.push(""); row[k] = val; }
      }
      if (row.some((x) => x.trim())) rows.push(row);
    }
    sheets.push({ name: names[i] ?? `Sheet ${i + 1}`, rows });
  }
  return sheets;
}

/** CSV (or tab-separated) text as rows, with quotes handled. */
export function parseCsv(text: string): string[][] {
  const sep = (text.split("\n", 1)[0].match(/\t/g)?.length ?? 0) > (text.split("\n", 1)[0].match(/,/g)?.length ?? 0) ? "\t" : (text.split("\n", 1)[0].match(/;/g)?.length ?? 0) > (text.split("\n", 1)[0].match(/,/g)?.length ?? 0) ? ";" : ",";
  const rows: string[][] = []; let row: string[] = [], cell = "", q = false;
  for (let i = 0; i < text.length && rows.length < MAX_ROWS; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
    else if (ch === '"' && !cell) q = true;
    else if (ch === sep) { row.push(cell.trim()); cell = ""; }
    else if (ch === "\n" || ch === "\r") { if (ch === "\r" && text[i + 1] === "\n") i++; row.push(cell.trim()); cell = ""; if (row.some((x) => x)) rows.push(row.slice(0, MAX_COLS)); row = []; }
    else cell += ch;
  }
  row.push(cell.trim()); if (row.some((x) => x)) rows.push(row.slice(0, MAX_COLS));
  return rows;
}
const sheetText = (sheets: Sheet[]) => sheets.map((s) => `${s.name}:\n${s.rows.slice(0, 400).map((r) => r.join(" | ")).join("\n")}`).join("\n\n");

export function htmlText(html: string): string {
  const body = html.replace(/<(script|style|noscript|svg|head)\b[\s\S]*?<\/\1>/gi, " ").replace(/<!--[\s\S]*?-->/g, " ");
  return unescapeXml(body.replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|div|li|h[1-6]|tr|section|article|header|footer|blockquote|pre)>/gi, "\n").replace(/<li\b[^>]*>/gi, "- ").replace(/<\/t[dh]>/gi, " | ").replace(/<[^>]+>/g, " "));
}
function jsonText(v: unknown, path = "", out: string[] = []): string[] {
  if (out.length > 4000) return out;
  if (v && typeof v === "object") { for (const [k, x] of Object.entries(v as Record<string, unknown>)) jsonText(x, Array.isArray(v) ? `${path}[${Number(k) + 1}]` : path ? `${path}.${k}` : k, out); }
  else out.push(`${path || "value"}: ${String(v)}`);
  return out;
}
const rtfText = (s: string) => s.replace(/\\par[d]?\b/g, "\n").replace(/\\'([0-9a-f]{2})/gi, (_m, h) => String.fromCharCode(parseInt(h, 16))).replace(/\\[a-z]+-?\d* ?/gi, "").replace(/[{}]/g, "");

// ---- PDF ----
type PdfObj = { body: string; stream?: Uint8Array };
function pdfObjects(raw: string, b: Uint8Array): Map<number, PdfObj> {
  const objs = new Map<number, PdfObj>();
  const re = /(\d+)\s+\d+\s+obj\b/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw))) {
    const start = m.index + m[0].length;
    const endObj = raw.indexOf("endobj", start);
    if (endObj < 0) break;
    let body = raw.slice(start, endObj);
    let stream: Uint8Array | undefined;
    const s = body.indexOf("stream");
    if (s >= 0 && /<<[\s\S]*>>\s*$/.test(body.slice(0, s))) {
      let ds = start + s + 6;
      if (raw[ds] === "\r") ds++;
      if (raw[ds] === "\n") ds++;
      const len = /\/Length\s+(\d+)(?!\s+\d+\s+R)/.exec(body.slice(0, s));
      const es = raw.indexOf("endstream", ds);
      const n = len && ds + Number(len[1]) <= es + 2 ? Number(len[1]) : Math.max(0, es - ds);
      stream = b.subarray(ds, ds + n);
      body = body.slice(0, s);
    }
    objs.set(Number(m[1]), { body, stream });
    re.lastIndex = endObj;
  }
  return objs;
}
async function streamBytes(o: PdfObj): Promise<Uint8Array | null> {
  if (!o.stream) return null;
  const f = /\/Filter\s*(\[[^\]]*\]|\/\w+)/.exec(o.body)?.[1] ?? "";
  if (!f) return o.stream;
  if (/^\/FlateDecode$|^\[\s*\/FlateDecode\s*\]$/.test(f)) { try { return await inflate(o.stream, "deflate"); } catch { try { return await inflate(o.stream.subarray(2), "deflate-raw"); } catch { return null; } } }
  return null; // pictures and other encodings carry no text we can read
}
type CMap = { bytes: number; map: Map<number, string> };
function parseCMap(s: string): CMap {
  const map = new Map<number, string>();
  const hexStr = (h: string) => { let out = ""; for (let i = 0; i + 4 <= h.length; i += 4) out += String.fromCharCode(parseInt(h.slice(i, i + 4), 16)); return out; };
  let bytes = 1;
  const cs = /begincodespacerange\s*<([0-9a-f]+)>/i.exec(s); if (cs) bytes = Math.max(1, cs[1].length / 2);
  for (const blk of s.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) for (const m of blk[1].matchAll(/<([0-9a-f]+)>\s*<([0-9a-f]*)>/gi)) map.set(parseInt(m[1], 16), hexStr(m[2]));
  for (const blk of s.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
    for (const m of blk[1].matchAll(/<([0-9a-f]+)>\s*<([0-9a-f]+)>\s*(<([0-9a-f]*)>|\[([^\]]*)\])/gi)) {
      const lo = parseInt(m[1], 16), hi = Math.min(parseInt(m[2], 16), lo + 65535);
      if (m[4] !== undefined) { const base = hexStr(m[4]); const last = base.charCodeAt(base.length - 1); for (let c = lo; c <= hi; c++) map.set(c, base.slice(0, -1) + String.fromCharCode(last + (c - lo))); }
      else { const list = [...(m[5] ?? "").matchAll(/<([0-9a-f]*)>/gi)].map((x) => hexStr(x[1])); for (let c = lo; c <= hi && c - lo < list.length; c++) map.set(c, list[c - lo]); }
    }
  }
  return { bytes, map };
}
function pdfString(s: string, i: number): [string, number] {
  let out = "", depth = 1; i++;
  while (i < s.length && depth > 0) {
    const ch = s[i];
    if (ch === "\\") { const n = s[i + 1]; const esc: Record<string, string> = { n: "\n", r: "\r", t: "\t", b: "\b", f: "\f", "(": "(", ")": ")", "\\": "\\" };
      if (n in esc) { out += esc[n]; i += 2; } else if (/[0-7]/.test(n)) { const o = /^[0-7]{1,3}/.exec(s.slice(i + 1))![0]; out += String.fromCharCode(parseInt(o, 8)); i += 1 + o.length; } else { i += 2; } continue; }
    if (ch === "(") depth++; else if (ch === ")" && --depth === 0) { i++; break; }
    out += ch; i++;
  }
  return [out, i];
}
function decodeWith(bytes: string, cmap: CMap | undefined): string {
  if (!cmap) return bytes;
  let out = "";
  for (let i = 0; i + cmap.bytes <= bytes.length; i += cmap.bytes) { let code = 0; for (let k = 0; k < cmap.bytes; k++) code = code * 256 + bytes.charCodeAt(i + k); out += cmap.map.get(code) ?? (cmap.bytes === 1 ? String.fromCharCode(code) : ""); }
  return out;
}
function contentText(s: string, fonts: Map<string, CMap | undefined>): string {
  let out = "", font: CMap | undefined, i = 0;
  const ops: string[] = [];
  const push = (t: string) => { out += t; };
  while (i < s.length) {
    const ch = s[i];
    if (ch === "(") { const [str, j] = pdfString(s, i); ops.push("\u0000" + str); i = j; continue; }
    if (ch === "<" && s[i + 1] !== "<") { const j = s.indexOf(">", i); const h = s.slice(i + 1, j).replace(/\s/g, ""); let str = ""; for (let k = 0; k + 2 <= h.length; k += 2) str += String.fromCharCode(parseInt(h.slice(k, k + 2), 16)); ops.push("\u0000" + str); i = j + 1; continue; }
    if (ch === "[" || ch === "]") { ops.push(ch); i++; continue; }
    if (/\s/.test(ch)) { i++; continue; }
    const m = /^(\/[^\s/\[\]()<>]+|-?\d*\.?\d+|[A-Za-z'"*]+|<<|>>|\S)/.exec(s.slice(i, i + 64));
    const tok = m ? m[0] : ch; i += tok.length;
    if (/^[A-Za-z'"*]+$/.test(tok)) {
      if (tok === "Tf") { const name = ops[ops.length - 2]; font = name ? fonts.get(name.slice(1)) : undefined; }
      else if (tok === "Tj" || tok === "'" || tok === '"') { const t = ops.at(-1); if (tok !== "Tj") push("\n"); if (t?.[0] === "\u0000") push(decodeWith(t.slice(1), font)); }
      else if (tok === "TJ") { const start = ops.lastIndexOf("["); for (const t of ops.slice(start + 1)) { if (t[0] === "\u0000") push(decodeWith(t.slice(1), font)); else if (Number(t) < -180) push(" "); } }
      else if (tok === "T*" || tok === "ET") push("\n");
      else if (tok === "Td" || tok === "TD") push(Math.abs(Number(ops.at(-1))) > 0.5 ? "\n" : " ");
      else if (tok === "Tm") push("\n");
      ops.length = 0;
      continue;
    }
    ops.push(tok);
    if (ops.length > 2000) ops.splice(0, 1000);
  }
  return out;
}
export async function readPdf(b: Uint8Array): Promise<{ text: string; parts: number }> {
  const raw = latin1(b);
  const objs = pdfObjects(raw, b);
  // Objects packed inside object streams (most PDFs from Word and newer apps keep their fonts there).
  for (const o of [...objs.values()]) {
    if (!/\/Type\s*\/ObjStm/.test(o.body)) continue;
    const data = await streamBytes(o); if (!data) continue;
    const s = latin1(data), first = Number(/\/First\s+(\d+)/.exec(o.body)?.[1] ?? 0);
    const nums = s.slice(0, first).trim().split(/\s+/).map(Number);
    for (let k = 0; k + 1 < nums.length; k += 2) { const from = first + nums[k + 1], to = k + 3 < nums.length ? first + nums[k + 3] : s.length; if (!objs.has(nums[k])) objs.set(nums[k], { body: s.slice(from, to) }); }
  }
  const resolve = (ref: string) => { const m = /(\d+)\s+\d+\s+R/.exec(ref); return m ? objs.get(Number(m[1])) : undefined; };
  // Font names (/F1) to their Unicode maps, from every font list in the file.
  const fonts = new Map<string, CMap | undefined>();
  const cmaps = new Map<number, CMap | undefined>();
  const fontMap = async (font: PdfObj | undefined) => {
    const ref = font && /\/ToUnicode\s+(\d+)\s+\d+\s+R/.exec(font.body);
    if (!ref) return undefined;
    const id = Number(ref[1]);
    if (!cmaps.has(id)) { const o = objs.get(id); const d = o && await streamBytes(o); cmaps.set(id, d ? parseCMap(latin1(d)) : undefined); }
    return cmaps.get(id);
  };
  const fontLists: string[] = [];
  for (const o of objs.values()) {
    const inline = /\/Font\s*<<([\s\S]*?)>>/.exec(o.body); if (inline) fontLists.push(inline[1]);
    const byRef = /\/Font\s+(\d+\s+\d+\s+R)/.exec(o.body); if (byRef) { const l = resolve(byRef[1]); if (l) fontLists.push(l.body); }
  }
  for (const list of fontLists) for (const m of list.matchAll(/\/([^\s/<>\[\]()]+)\s+(\d+\s+\d+\s+R)/g)) if (!fonts.has(m[1])) fonts.set(m[1], await fontMap(resolve(m[2])));
  // Pages in order, each with its content streams.
  const pages = [...objs.values()].filter((o) => /\/Type\s*\/Page(?!s)\b/.test(o.body));
  const texts: string[] = [];
  const seen = new Set<PdfObj>();
  for (const p of pages) {
    const c = /\/Contents\s*(\[[^\]]*\]|\d+\s+\d+\s+R)/.exec(p.body)?.[1] ?? "";
    const parts = [...c.matchAll(/(\d+)\s+\d+\s+R/g)].map((m) => objs.get(Number(m[1]))).filter((o): o is PdfObj => !!o);
    let page = "";
    for (const o of parts) { seen.add(o); const d = await streamBytes(o); if (d) page += contentText(latin1(d), fonts) + "\n"; }
    texts.push(page);
  }
  if (!pages.length) for (const o of objs.values()) { if (seen.has(o) || !o.stream || /\/(Subtype\s*\/Image|Type\s*\/(XObject|ObjStm|XRef)|FontFile|Length1)/.test(o.body)) continue; const d = await streamBytes(o); if (d) { const t = latin1(d); if (/\bBT\b/.test(t)) texts.push(contentText(t, fonts)); } }
  return { text: texts.join("\n\n"), parts: pages.length };
}
/** Most of it is letters, numbers and spaces: real words, not a font's private codes. */
export const looksReadable = (t: string) => { const s = t.slice(0, 20000); if (s.replace(/\s/g, "").length < 20) return false; const good = (s.match(/[\p{L}\p{N}\s.,;:!?'"()$%&@#\-–—/]/gu) ?? []).length; return good / s.length > 0.85 && /[a-z]{3,}/i.test(s); };

/** Reads an upload on the device. */
export async function readFileBytes(name: string, type: string, b: Uint8Array, help: ReadHelp = {}): Promise<FileRead> {
  const e = ext(name);
  const doc = (kind: FileDoc["kind"], text: string, more: Partial<FileDoc> = {}): FileDoc => ({ name, kind, text: tidy(text), ...more });
  try {
    if (type.startsWith("image/") || /^(jpe?g|png|gif|heic|heif|webp|bmp|tiff?)$/.test(e)) {
      if (!help.ocrImage) return { error: `${name} is a picture. Reading words in pictures offline works in the Arise iPhone app; go online and I can read it here.` };
      const text = (await help.ocrImage().catch(() => null))?.trim() ?? "";
      return text.length >= 3 ? doc("photo", text) : { error: `I didn't find any words in ${name}.` };
    }
    if (/^(docx|xlsx|pptx|docm|xlsm|pptm)$/.test(e) || /officedocument/.test(type)) {
      if (!(globalThis as any).DecompressionStream) return { error: `This phone can't unpack ${name} offline (it needs iOS 16.4 or newer).` };
      const z = unzip(b);
      if (z.has("word/document.xml")) return doc("doc", await readDocx(z));
      if (z.has("xl/workbook.xml")) { const sheets = await readXlsx(z); return doc("sheet", sheetText(sheets), { sheets, parts: sheets.length }); }
      if ([...z.keys()].some((k) => k.startsWith("ppt/slides/"))) { const r = await readPptx(z); return doc("slides", r.text, { parts: r.parts }); }
      return { error: `I couldn't find the words inside ${name}.` };
    }
    if (e === "pdf" || type === "application/pdf") {
      const r = await readPdf(b);
      if (looksReadable(r.text)) return doc("pdf", r.text, { parts: r.parts });
      // A scan (pictures of pages) or a font with no text map: read the pages as pictures, when the device can.
      const seen = help.ocrPdf ? await help.ocrPdf().catch(() => null) : null;
      if (seen && seen.text.replace(/\s/g, "").length >= 20) return doc("pdf", seen.text, { parts: seen.pages || r.parts });
      return { error: help.ocrPdf ? `I couldn't find words in ${name}, even reading its pages as pictures.` : `I couldn't read the words in ${name} offline. It may be a scan (a picture of pages); the Arise iPhone app can read those offline, or go online and I can read it.` };
    }
    const text = utf8(b);
    if (e === "csv" || e === "tsv" || type === "text/csv") { const rows = parseCsv(text); const sheets = [{ name: name.replace(/\.[^.]+$/, ""), rows }]; return doc("table", sheetText(sheets), { sheets, parts: 1 }); }
    if (/^(html?|xhtml|xml)$/.test(e) || /html|xml/.test(type)) return doc("web", htmlText(text));
    if (e === "json" || type === "application/json") { try { return doc("text", jsonText(JSON.parse(text)).join("\n")); } catch { return doc("text", text); } }
    if (e === "rtf") return doc("doc", rtfText(text));
    if (looksReadable(text)) return doc("text", text);
    return { error: `I can't read ${name} offline. I can read text, CSV, web pages, Word, Excel, PowerPoint and most PDFs.` };
  } catch { return { error: `Something in ${name} stopped me from reading it offline.` }; }
}
