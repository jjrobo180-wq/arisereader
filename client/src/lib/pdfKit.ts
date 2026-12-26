// PDF tools in the browser, for Arise PDF and Arise Scan (Dec 20, 2026): pdf.js draws pages and reads their words;
// pdf-lib writes new PDFs (merge, split, rotate, stamp, fill, sign). Both are part of the app itself, loaded only when
// a PDF tool opens, so nothing is downloaded from anywhere else and it works offline.
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

// pdf.js 4 uses Promise.withResolvers, which iPhones get in iOS 17.4.
if (typeof (Promise as any).withResolvers !== "function") (Promise as any).withResolvers = function () { let resolve: any, reject: any; const promise = new Promise((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };

let lib: Promise<typeof import("pdfjs-dist")> | null = null;
export const loadPdfjs = () => (lib ??= import("pdfjs-dist").then((m) => { m.GlobalWorkerOptions.workerSrc = workerUrl; return m; }).catch((e) => { lib = null; throw e; }));
export const loadPdfLib = () => import("pdf-lib");

export type PdfjsDoc = Awaited<ReturnType<Awaited<ReturnType<typeof loadPdfjs>>["getDocument"]>["promise"]>;

/** Opens a PDF for drawing. Asks for a password with `askPassword` when it's locked; null if they cancel. */
export async function openPdf(bytes: ArrayBuffer | Uint8Array, askPassword?: (wrong: boolean) => Promise<string | null>): Promise<PdfjsDoc> {
  const pdfjs = await loadPdfjs();
  const task = pdfjs.getDocument({ data: new Uint8Array(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)).slice(), isEvalSupported: false });
  if (askPassword) task.onPassword = (give: (p: string) => void, reason: number) => { void askPassword(reason === 2).then((p) => { if (p === null) task.destroy(); else give(p); }); };
  return task.promise;
}

/** One page drawn to a canvas `width` pixels wide (at most 3× its size), turned by `rotate` degrees on top of its own. */
export async function drawPage(doc: PdfjsDoc, n: number, width: number, rotate = 0): Promise<HTMLCanvasElement> {
  const page = await doc.getPage(n);
  const base = page.getViewport({ scale: 1, rotation: (page.rotate + rotate) % 360 });
  const viewport = page.getViewport({ scale: Math.min(3, width / base.width), rotation: (page.rotate + rotate) % 360 });
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport }).promise;
  page.cleanup?.();
  return canvas;
}

/** The words on each page (little or nothing for a scan). */
export async function pdfText(doc: PdfjsDoc, maxPages = 200): Promise<string[]> {
  const out: string[] = [];
  for (let n = 1; n <= Math.min(doc.numPages, maxPages); n++) out.push(await pageText(doc, n));
  return out;
}

/** The words on one page (1 is the first). */
export async function pageText(doc: PdfjsDoc, n: number): Promise<string> {
  {
    const page = await doc.getPage(n);
    const c = await page.getTextContent();
    let text = "", lastY: number | null = null;
    for (const it of c.items as any[]) {
      if (typeof it?.str !== "string") continue;
      const y = it.transform?.[5];
      if (lastY !== null && y !== undefined && Math.abs(y - lastY) > 2) text += "\n";
      text += it.str + (it.hasEOL ? "\n" : "");
      if (y !== undefined) lastY = y;
    }
    page.cleanup?.();
    return text.replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  }
}

export const canvasJpeg = (c: HTMLCanvasElement, q = 0.85) => new Promise<Uint8Array>((ok, bad) => c.toBlob(async (b) => { if (!b) return bad(new Error("That page couldn't be drawn.")); ok(new Uint8Array(await b.arrayBuffer())); }, "image/jpeg", q));

/** A picture file (any type the browser can show) as a JPEG or PNG pdf-lib can embed, at most `max` pixels on its long side. */
export async function imageForPdf(file: Blob, max = 2400): Promise<{ bytes: Uint8Array; type: "jpg" | "png"; width: number; height: number }> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error(`${(file as File).name || "That picture"} couldn't be opened.`)); i.src = url; });
    const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas"); c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
    const ctx = c.getContext("2d")!; ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(img, 0, 0, c.width, c.height);
    if (file.type === "image/png" && s === 1) return { bytes: new Uint8Array(await file.arrayBuffer()), type: "png", width: c.width, height: c.height };
    return { bytes: await canvasJpeg(c, 0.88), type: "jpg", width: c.width, height: c.height };
  } finally { URL.revokeObjectURL(url); }
}

/** Page sizes in PDF points (1/72 inch). */
export const PAGE_SIZES = { letter: [612, 792], a4: [595.28, 841.89], legal: [612, 1008] } as const;

/** Text the PDF's built-in fonts can write: anything else becomes "?" (they don't have emoji or other alphabets). */
export const pdfSafeText = (s: string) => s.replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2013\u2014]/g, "-").replace(/\u2026/g, "...").replace(/[^\x20-\x7e\xa0-\xff\n]/g, "?");
