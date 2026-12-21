// A PDF made of page pictures (Arise Sign's signed copy, Dec 3, 2026): each page is one JPEG filling a page of the
// same shape, 8.5 inches wide. Small and dependable: no PDF library, just the file format (ISO 32000), which any PDF
// reader opens. The pictures are drawn in the browser (the document with its signatures, and the certificate page).

export type PdfPage = { jpeg: Uint8Array; width: number; height: number };

const enc = new TextEncoder();
/** Text for a PDF string: backslashes and brackets escaped, plain ASCII only. */
const pdfText = (s: string) => s.replace(/[^\x20-\x7e]/g, "?").replace(/[\\()]/g, (c) => `\\${c}`);

export function imagesToPdf(pages: PdfPage[], info: { title?: string; author?: string; subject?: string } = {}, pageWidthPt = 612): Uint8Array {
  if (!pages.length) throw new Error("No pages");
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let length = 0;
  const push = (b: Uint8Array | string) => { const u = typeof b === "string" ? enc.encode(b) : b; chunks.push(u); length += u.length; };
  // Objects: 1 catalog, 2 pages, 3 info, then for each page: page, image, contents.
  const pageIds = pages.map((_, i) => 4 + i * 3);
  const total = 3 + pages.length * 3;
  const obj = (id: number, body: () => void) => { offsets[id] = length; push(`${id} 0 obj\n`); body(); push("\nendobj\n"); };
  push("%PDF-1.4\n%\xe2\xe3\xcf\xd3\n");
  obj(1, () => push("<< /Type /Catalog /Pages 2 0 R >>"));
  obj(2, () => push(`<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pages.length} >>`));
  const now = new Date();
  const d = `D:${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, "0")}${String(now.getUTCDate()).padStart(2, "0")}${String(now.getUTCHours()).padStart(2, "0")}${String(now.getUTCMinutes()).padStart(2, "0")}${String(now.getUTCSeconds()).padStart(2, "0")}Z`;
  obj(3, () => push(`<< /Producer (Arise Document Sign) /CreationDate (${d})${info.title ? ` /Title (${pdfText(info.title)})` : ""}${info.author ? ` /Author (${pdfText(info.author)})` : ""}${info.subject ? ` /Subject (${pdfText(info.subject)})` : ""} >>`));
  pages.forEach((p, i) => {
    const id = pageIds[i];
    const w = pageWidthPt, h = Math.round((pageWidthPt * p.height) / p.width * 100) / 100;
    obj(id, () => push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /XObject << /Im${i} ${id + 1} 0 R >> >> /Contents ${id + 2} 0 R >>`));
    obj(id + 1, () => { push(`<< /Type /XObject /Subtype /Image /Width ${p.width} /Height ${p.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>\nstream\n`); push(p.jpeg); push("\nendstream"); });
    const draw = `q ${w} 0 0 ${h} 0 0 cm /Im${i} Do Q`;
    obj(id + 2, () => push(`<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`));
  });
  const xref = length;
  push(`xref\n0 ${total + 1}\n0000000000 65535 f \n`);
  for (let id = 1; id <= total; id++) push(`${String(offsets[id]).padStart(10, "0")} 00000 n \n`);
  push(`trailer\n<< /Size ${total + 1} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  const out = new Uint8Array(length);
  let at = 0;
  for (const c of chunks) { out.set(c, at); at += c.length; }
  return out;
}
