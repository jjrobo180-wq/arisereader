// Arise PDF (Dec 20, 2026): everything people pay Adobe Acrobat for, in the browser. A premium plugin in every hub
// (#/pro?app=pdf, opened inside the hub by pages/ProApps.tsx). Open, combine, split, reorder, rotate and delete pages;
// add text, highlights, drawings, white-out, pictures, checkmarks, dates and signatures; fill in a PDF's form; number
// the pages or stamp a watermark; turn pictures into a PDF or a PDF into pictures; make a PDF smaller; and ask the AI
// about it. Saved PDFs go to the person's account (server/cloudFiles.ts) so they're on every device, with a copy on
// this one for offline; the AI only ever gets the PDF's words. pdf.js draws and pdf-lib writes (lib/pdfKit.ts).
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft, ArrowRight, Calendar, Check, CheckSquare, ChevronLeft, ChevronRight, Cloud, CloudOff, Combine, Copy, Download, Eraser, FileDown, FilePlus2, FileStack, FileText, Highlighter, ImageDown, ImagePlus,
  Images, Loader2, MessageSquareText, Minimize2, MousePointer2, PenLine, PenTool, Plus, RotateCcw, RotateCw, Signature, Sparkles, Square, Stamp, Trash2, Type, Undo2, Upload, X,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { askAppAi } from "@/lib/cloudDocs";
import { canvasJpeg, drawPage, imageForPdf, loadPdfLib, openPdf, pageText, pdfSafeText, type PdfjsDoc } from "@/lib/pdfKit";
import SignatureMaker, { savedSignature } from "@/components/sign/SignatureMaker";
import { AppHead, Empty, Seg, Sheet, ago, cloudFiles, deviceStore, fmtBytes, newId, safeName, saveOrShare, useToast, type CloudFile } from "@/components/premium-kit/kit";

const recent = deviceStore("pdf");
type Source = { id: string; name: string } & ({ kind: "pdf"; bytes: Uint8Array; doc: PdfjsDoc; locked: boolean } | { kind: "image"; bytes: Uint8Array; type: "jpg" | "png"; width: number; height: number; url: string } | { kind: "blank"; width: number; height: number });
type PageRef = { key: string; src: string; index: number; rotate: number };
type AnnKind = "text" | "highlight" | "rect" | "whiteout" | "ink" | "image" | "check";
/** Where things sit is a fraction of the page as it shows (after turning), from its top left. */
type Ann = { id: string; page: string; kind: AnnKind; x: number; y: number; w: number; h: number; color: string; text?: string; size?: number; points?: [number, number][]; src?: string; width?: number };
type Work = { name: string; pages: PageRef[]; anns: Ann[]; numbers: boolean; watermark: string; fields: Record<string, string | boolean> };
type Tool = "select" | "text" | "highlight" | "draw" | "rect" | "whiteout" | "check" | "date" | "sign" | "image";
type Recent = { id: string; name: string; at: string; size: number; bytes: Uint8Array };
/** A PDF in the list: on this device, in the account, or both. */
type RecentRow = Omit<Recent, "bytes"> & { where: "device" | "cloud" | "both" };
const COLORS = ["#111827", "#dc2626", "#2563eb", "#16a34a", "#9333ea", "#f59e0b"];
const HL = ["#fde047", "#86efac", "#93c5fd", "#f9a8d4"];
const thumbs = new Map<string, string>();

async function readFile(f: File): Promise<Uint8Array> { return new Uint8Array(await f.arrayBuffer()); }

export default function PdfApp() {
  const { token } = useAuth();
  const [sources, setSources] = useState<Source[]>([]);
  const [work, setWork] = useState<Work | null>(null);
  const [history, setHistory] = useState<Work[]>([]);
  const [view, setView] = useState<"home" | "pages" | "edit" | "ask" | "compress" | "images">("home");
  const [pageAt, setPageAt] = useState(0);
  const [busy, setBusy] = useState("");
  const [recents, setRecents] = useState<RecentRow[]>([]);
  const [pw, setPw] = useState<{ wrong: boolean; resolve: (p: string | null) => void } | null>(null);
  const [fields, setFields] = useState<{ name: string; kind: "text" | "check" | "choice"; options?: string[] }[]>([]);
  const { say, node: toast } = useToast();
  const fileIn = useRef<HTMLInputElement>(null);
  const pickFor = useRef<"open" | "organize" | "combine" | "images" | "add" | "compress" | "toimages" | "ask">("open");

  // Your PDFs: saved to your account (server/cloudFiles.ts) so they're on every device, with a copy on this one for
  // offline. On this device, the 20 newest are kept; in the account, every one until you remove it.
  const cloud = useMemo(() => cloudFiles("pdf", token), [token]);
  const loadRecents = useCallback(async () => {
    let local: Recent[] = [];
    try { const keys = await recent.keys(); local = (await Promise.all(keys.map((k) => recent.get<Recent>(k)))).filter(Boolean) as Recent[]; } catch { /* no storage */ }
    const show = (cloudList: CloudFile[] | null) => {
      const m = new Map<string, RecentRow>();
      for (const c of cloudList ?? []) { const id = c.name.replace(/\.pdf$/, ""); m.set(id, { id, name: String(c.meta?.name || "Document.pdf"), at: c.at, size: c.size, where: "cloud" }); }
      for (const r of local) m.set(r.id, { id: r.id, name: r.name, at: r.at, size: r.size, where: cloudList?.some((c) => c.name === `${r.id}.pdf`) ? "both" : cloudList ? "device" : "both" });
      setRecents([...m.values()].sort((a, b) => b.at.localeCompare(a.at)));
    };
    show(null);
    if (!token) return;
    try {
      const list = (await cloud.list()).files.filter((f) => f.name.endsWith(".pdf"));
      show(list);
      // Saved while offline: send them up now.
      for (const r of local) if (!list.some((c) => c.name === `${r.id}.pdf`)) await cloud.put(`${r.id}.pdf`, new Blob([r.bytes], { type: "application/pdf" }), { name: r.name }).catch(() => {});
      if (local.some((r) => !list.some((c) => c.name === `${r.id}.pdf`))) show((await cloud.list()).files.filter((f) => f.name.endsWith(".pdf")));
    } catch { /* offline: this device's copies still show */ }
  }, [token, cloud]);
  useEffect(() => { void loadRecents(); }, [loadRecents]);
  const remember = async (name: string, bytes: Uint8Array) => {
    const id = newId();
    try {
      await recent.set(id, { id, name, at: new Date().toISOString(), size: bytes.length, bytes });
      const keys = await recent.keys(); if (keys.length > 20) { const all = (await Promise.all(keys.map((k) => recent.get<Recent>(k)))).filter(Boolean) as Recent[]; for (const r of all.sort((a, b) => a.at.localeCompare(b.at)).slice(0, keys.length - 20)) await recent.del(r.id); }
    } catch { /* this device can't keep it */ }
    try { await cloud.put(`${id}.pdf`, new Blob([bytes], { type: "application/pdf" }), { name }); }
    catch (e: any) { if (e?.status === 507) say(e.message); }
    void loadRecents();
  };
  const openRecent = async (id: string) => {
    setBusy("Opening…");
    try {
      let r = await recent.get<Recent>(id).catch(() => undefined);
      if (!r) {
        const row = recents.find((x) => x.id === id);
        const bytes = new Uint8Array(await (await cloud.get(`${id}.pdf`)).arrayBuffer());
        r = { id, name: row?.name || "Document.pdf", at: row?.at || new Date().toISOString(), size: bytes.length, bytes };
        await recent.set(id, r).catch(() => {});
      }
      const f = new File([r.bytes], r.name, { type: "application/pdf" }); pickFor.current = "open";
      const { pages } = await addFiles([f], true);
      if (pages.length) { setPageAt(0); setView("edit"); }
    } catch (e: any) { say(e?.message || "That file couldn't be opened."); } finally { setBusy(""); void loadRecents(); }
  };
  const removeRecent = async (id: string) => {
    const row = recents.find((x) => x.id === id);
    if (!window.confirm(`Remove ${row?.name || "this PDF"} from your PDFs on every device?`)) return;
    await recent.del(id).catch(() => {});
    await cloud.del([`${id}.pdf`]).catch(() => {});
    void loadRecents();
  };

  const change = (fn: (w: Work) => Work) => setWork((w) => { if (!w) return w; setHistory((h) => [...h.slice(-40), w]); return fn(w); });
  const undo = () => setHistory((h) => { if (!h.length) return h; setWork(h[h.length - 1]); return h.slice(0, -1); });

  /** Files in: PDFs become their pages, pictures become a page each. */
  const addFiles = async (files: File[], start: boolean): Promise<{ srcs: Source[]; pages: PageRef[] }> => {
    const srcs: Source[] = []; const pages: PageRef[] = [];
    for (const f of files) {
      if (f.type === "application/pdf" || /\.pdf$/i.test(f.name)) {
        const bytes = await readFile(f);
        const doc = await openPdf(bytes, (wrong) => new Promise((resolve) => setPw({ wrong, resolve })));
        let locked = false;
        try { const { PDFDocument } = await loadPdfLib(); await PDFDocument.load(bytes); } catch { locked = true; }
        const s: Source = { id: newId(), name: f.name, kind: "pdf", bytes, doc, locked };
        srcs.push(s);
        for (let i = 0; i < doc.numPages; i++) pages.push({ key: newId(), src: s.id, index: i, rotate: 0 });
      } else if (f.type.startsWith("image/") || /\.(jpe?g|png|heic|webp|gif)$/i.test(f.name)) {
        const im = await imageForPdf(f);
        const s: Source = { id: newId(), name: f.name, kind: "image", bytes: im.bytes, type: im.type, width: im.width, height: im.height, url: URL.createObjectURL(new Blob([im.bytes], { type: im.type === "png" ? "image/png" : "image/jpeg" })) };
        srcs.push(s); pages.push({ key: newId(), src: s.id, index: 0, rotate: 0 });
      } else say(`${f.name} isn't a PDF or a picture.`);
    }
    if (start) {
      setSources(srcs);
      const first = files[0]?.name.replace(/\.[^.]+$/, "") || "Document";
      setWork({ name: files.length > 1 ? `${first} and ${files.length - 1} more` : first, pages, anns: [], numbers: false, watermark: "", fields: {} }); setHistory([]);
      // A PDF's own form, to fill in.
      const firstPdf = srcs.find((s) => s.kind === "pdf" && !s.locked) as Extract<Source, { kind: "pdf" }> | undefined;
      setFields([]);
      if (firstPdf && srcs.length === 1) {
        try {
          const { PDFDocument, PDFTextField, PDFCheckBox, PDFDropdown, PDFRadioGroup } = await loadPdfLib();
          const d = await PDFDocument.load(firstPdf.bytes); const form = d.getForm();
          setFields(form.getFields().map((x) => x instanceof PDFTextField ? { name: x.getName(), kind: "text" as const } : x instanceof PDFCheckBox ? { name: x.getName(), kind: "check" as const } : x instanceof PDFDropdown ? { name: x.getName(), kind: "choice" as const, options: x.getOptions() } : x instanceof PDFRadioGroup ? { name: x.getName(), kind: "choice" as const, options: x.getOptions() } : null).filter(Boolean) as any);
        } catch { /* no form */ }
      }
    } else setSources((s) => [...s, ...srcs]);
    return { srcs, pages };
  };

  const onPicked = async (list: FileList | null) => {
    const files = Array.from(list ?? []); if (fileIn.current) fileIn.current.value = "";
    if (!files.length) return;
    const why = pickFor.current;
    setBusy("Opening…");
    try {
      if (why === "add") { const { pages } = await addFiles(files, false); change((w) => ({ ...w, pages: [...w.pages, ...pages] })); say(`Added ${pages.length} page${pages.length === 1 ? "" : "s"}.`); }
      else {
        const { pages } = await addFiles(files, true);
        if (!pages.length) return;
        setPageAt(0);
        setView(why === "compress" ? "compress" : why === "toimages" ? "images" : why === "ask" ? "ask" : why === "combine" || why === "images" || why === "organize" || files.length > 1 ? "pages" : "edit");
      }
    } catch (e: any) { say(e?.name === "PasswordException" || /password/i.test(e?.message || "") ? "That PDF needs its password to open." : e?.message || "That file couldn't be opened."); }
    finally { setBusy(""); setPw(null); }
  };
  const pick = (why: typeof pickFor.current, accept = "application/pdf,.pdf") => { pickFor.current = why; if (fileIn.current) { fileIn.current.accept = accept; fileIn.current.multiple = why === "combine" || why === "images" || why === "add"; fileIn.current.click(); } };

  const src = (id: string) => sources.find((s) => s.id === id)!;
  const exportPdf = async (opts: { only?: string[] } = {}): Promise<Uint8Array> => {
    if (!work) throw new Error("Nothing open.");
    const { PDFDocument, StandardFonts, rgb, degrees } = await loadPdfLib();
    const out = await PDFDocument.create();
    out.setTitle(work.name); out.setProducer("Arise PDF"); out.setCreator("Arise PDF · Todo Super App");
    const font = await out.embedFont(StandardFonts.Helvetica);
    const loaded = new Map<string, any>();
    const pages = work.pages.filter((p) => !opts.only || opts.only.includes(p.key));
    for (const [n, p] of pages.entries()) {
      const s = src(p.src);
      let page: any;
      if (s.kind === "pdf") {
        if (s.locked) {
          // A locked PDF can't be copied page by page: its page goes in as a picture.
          const c = await drawPage(s.doc, p.index + 1, 1700);
          const img = await out.embedJpg(await canvasJpeg(c, 0.9)); const vp = (await s.doc.getPage(p.index + 1)).getViewport({ scale: 1 });
          page = out.addPage([vp.width, vp.height]); page.drawImage(img, { x: 0, y: 0, width: vp.width, height: vp.height });
        } else {
          if (!loaded.has(s.id)) {
            const d = await PDFDocument.load(s.bytes);
            if (Object.keys(work.fields).length && sources.filter((x) => x.kind === "pdf").length === 1) {
              const form = d.getForm();
              for (const [name, v] of Object.entries(work.fields)) {
                try { const f: any = form.getField(name); if (typeof v === "boolean") (v ? f.check() : f.uncheck()); else if (f.select) f.select(v); else f.setText(pdfSafeText(v)); } catch { /* a field that changed */ }
              }
              try { form.flatten(); } catch { /* keep it fillable */ }
            }
            loaded.set(s.id, d);
          }
          const [copied] = await out.copyPages(loaded.get(s.id), [p.index]);
          page = out.addPage(copied);
        }
      } else if (s.kind === "image") {
        const img = s.type === "png" ? await out.embedPng(s.bytes) : await out.embedJpg(s.bytes);
        // A picture fills a page its own shape, about letter-sized.
        const scale = 792 / Math.max(s.width, s.height);
        page = out.addPage([s.width * scale, s.height * scale]); page.drawImage(img, { x: 0, y: 0, width: s.width * scale, height: s.height * scale });
      } else page = out.addPage([s.width, s.height]);
      const own = page.getRotation().angle || 0;
      const R = (((own + p.rotate) % 360) + 360) % 360;
      page.setRotation(degrees(R));
      const box = page.getCropBox(); const W = box.width, H = box.height, ox = box.x, oy = box.y;
      /** A point on the page as it shows → the page's own points. */
      const pt = (dx: number, dy: number): [number, number] => R === 90 ? [ox + dy * W, oy + dx * H] : R === 180 ? [ox + W - dx * W, oy + dy * H] : R === 270 ? [ox + W - dy * W, oy + H - dx * H] : [ox + dx * W, oy + H - dy * H];
      const dispW = R % 180 ? H : W, dispH = R % 180 ? W : H;
      const col = (hex: string) => rgb(parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255);
      /** A rectangle as it shows → its corner and size on the page. */
      const box4 = (a: Ann) => { const [x1, y1] = pt(a.x, a.y), [x2, y2] = pt(a.x + a.w, a.y + a.h); return { x: Math.min(x1, x2), y: Math.min(y1, y2), width: Math.abs(x2 - x1), height: Math.abs(y2 - y1) }; };
      for (const a of work.anns.filter((x) => x.page === p.key)) {
        if (a.kind === "highlight") page.drawRectangle({ ...box4(a), color: col(a.color), opacity: 0.38 });
        else if (a.kind === "whiteout") page.drawRectangle({ ...box4(a), color: rgb(1, 1, 1) });
        else if (a.kind === "rect") page.drawRectangle({ ...box4(a), borderColor: col(a.color), borderWidth: Math.max(1, (a.width ?? 2)) });
        else if (a.kind === "ink" || a.kind === "check") {
          const pts = a.kind === "check" ? [[a.x, a.y + a.h * 0.55], [a.x + a.w * 0.38, a.y + a.h], [a.x + a.w, a.y]] as [number, number][] : (a.points ?? []);
          for (let i = 1; i < pts.length; i++) { const [x1, y1] = pt(pts[i - 1][0], pts[i - 1][1]), [x2, y2] = pt(pts[i][0], pts[i][1]); page.drawLine({ start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness: a.kind === "check" ? Math.max(1.5, a.h * dispH * 0.14) : (a.width ?? 2), color: col(a.color), lineCap: 1 }); }
        } else if (a.kind === "image" && a.src) {
          const bytes = Uint8Array.from(atob(a.src.split(",")[1]), (c) => c.charCodeAt(0));
          const img = a.src.startsWith("data:image/png") ? await out.embedPng(bytes) : await out.embedJpg(bytes);
          const w = a.w * dispW, h = a.h * dispH;
          const [x, y] = pt(a.x, a.y + a.h);
          page.drawImage(img, { x, y, width: w, height: h, rotate: degrees(R) });
        } else if (a.kind === "text" && a.text) {
          const size = (a.size ?? 0.02) * dispH;
          a.text.split("\n").forEach((ln, i) => { const [x, y] = pt(a.x, a.y + ((i + 1) * size * 1.2 - size * 0.25) / dispH); page.drawText(pdfSafeText(ln), { x, y, size, font, color: col(a.color), rotate: degrees(R) }); });
        }
      }
      if (work.watermark.trim()) {
        const t = pdfSafeText(work.watermark.trim()).slice(0, 60), size = Math.min(dispW, dispH) / Math.max(6, t.length * 0.55);
        const [x, y] = pt(0.5 - (font.widthOfTextAtSize(t, size) / dispW) * 0.35, 0.5 + (font.widthOfTextAtSize(t, size) / dispH) * 0.35);
        page.drawText(t, { x, y, size, font, color: rgb(0.6, 0.6, 0.6), opacity: 0.25, rotate: degrees(R + 45) });
      }
      if (work.numbers) {
        const t = `${n + 1} of ${pages.length}`, size = Math.max(8, dispH * 0.013);
        const [x, y] = pt(0.5 - font.widthOfTextAtSize(t, size) / dispW / 2, 1 - 0.025);
        page.drawText(t, { x, y, size, font, color: rgb(0.35, 0.35, 0.35), rotate: degrees(R) });
      }
    }
    return out.save();
  };

  const saveAs = async (opts: { only?: string[]; name?: string } = {}) => {
    setBusy("Making your PDF…");
    try {
      const bytes = await exportPdf(opts);
      const name = safeName(opts.name || work!.name, "pdf");
      const r = await saveOrShare(new Blob([bytes], { type: "application/pdf" }), name);
      if (r !== "cancelled") { say(`Saved ${name} (${fmtBytes(bytes.length)}).`); void remember(name, bytes); }
    } catch (e: any) { console.error(e); say(e?.message || "That PDF couldn't be made."); }
    finally { setBusy(""); }
  };
  const close = () => { if (work && history.length && !window.confirm("Close without saving your changes?")) return; setWork(null); setSources([]); setView("home"); setHistory([]); };

  return <div className="pk-root mx-auto max-w-5xl space-y-4 px-1 py-2 sm:px-2 sm:py-4" style={{ ["--pk-accent" as any]: "#dc2626" }} data-testid="pdf-app">
    <input ref={fileIn} type="file" className="hidden" onChange={(e) => void onPicked(e.target.files)} data-testid="pdf-file" />
    {!work || view === "home" ? <Home pick={pick} recents={recents} openRecent={(id) => void openRecent(id)} removeRecent={(id) => void removeRecent(id)} />
      : <>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="pk-icon-btn" onClick={close} aria-label="Close this PDF" data-testid="pdf-close"><ArrowLeft className="h-5 w-5" /></button>
          <input className="pk-input min-w-0 flex-1 font-black" value={work.name} onChange={(e) => setWork({ ...work, name: e.target.value })} aria-label="File name" />
          <button type="button" className="pk-icon-btn" aria-label="Undo" disabled={!history.length} onClick={undo} data-testid="pdf-undo"><Undo2 className="h-5 w-5" /></button>
          <button type="button" className="pk-btn pk-primary" onClick={() => void saveAs()} disabled={!!busy} data-testid="pdf-save"><Download className="h-4 w-4" />Save PDF</button>
        </div>
        <Seg label="PDF tools" value={view} onChange={setView} options={[{ id: "edit", label: "Edit & sign" }, { id: "pages", label: `Pages (${work.pages.length})` }, { id: "ask", label: "Ask AI" }, { id: "compress", label: "Make smaller" }, { id: "images", label: "To pictures" }]} />
        {view === "pages" && <Pages work={work} change={change} sources={sources} addSource={(x) => setSources((all) => (all.some((y) => y.id === x.id) ? all : [...all, x]))} onOpenPage={(i) => { setPageAt(i); setView("edit"); }} onAdd={() => pick("add", "application/pdf,.pdf,image/*")} onExtract={(keys, part) => saveAs({ only: keys, name: `${work.name} (${part ?? "pages"})` })} say={say} />}
        {view === "edit" && <Editor work={work} change={change} sources={sources} at={Math.min(pageAt, work.pages.length - 1)} setAt={setPageAt} fields={fields} say={say} />}
        {view === "ask" && <Ask sources={sources} work={work} token={token} say={say} />}
        {view === "compress" && <Compress work={work} sources={sources} setBusy={setBusy} say={say} onSaved={(name, bytes) => void remember(name, bytes)} exportPdf={exportPdf} />}
        {view === "images" && <ToImages work={work} sources={sources} say={say} />}
      </>}
    {busy && <div className="fixed inset-0 z-[95] grid place-items-center bg-black/30" role="status"><div className="pk-card flex items-center gap-3 px-5 py-4 font-bold"><Loader2 className="h-5 w-5 animate-spin" />{busy}</div></div>}
    {pw && <PasswordSheet wrong={pw.wrong} onDone={(p) => { pw.resolve(p); setPw(null); }} />}
    {toast}
  </div>;
}

function Home({ pick, recents, openRecent, removeRecent }: { pick: (why: any, accept?: string) => void; recents: RecentRow[]; openRecent: (id: string) => void; removeRecent: (id: string) => void }) {
  const tools: { why: string; accept?: string; icon: React.ReactNode; title: string; text: string; testId: string }[] = [
    { why: "open", icon: <PenTool className="h-5 w-5" />, title: "Edit & sign", text: "Add text, highlights, drawings, white-out, a signature. Fill in forms.", testId: "pdf-tool-edit" },
    { why: "combine", icon: <Combine className="h-5 w-5" />, title: "Combine files", text: "Put PDFs and pictures together into one PDF.", accept: "application/pdf,.pdf,image/*", testId: "pdf-tool-combine" },
    { why: "organize", icon: <FileStack className="h-5 w-5" />, title: "Organize pages", text: "Reorder, turn, delete, copy or pull out pages.", testId: "pdf-tool-organize" },
    { why: "images", icon: <Images className="h-5 w-5" />, title: "Pictures to PDF", text: "Turn photos and screenshots into one PDF.", accept: "image/*", testId: "pdf-tool-images" },
    { why: "compress", icon: <Minimize2 className="h-5 w-5" />, title: "Make smaller", text: "Shrink a big PDF so it emails and uploads.", testId: "pdf-tool-compress" },
    { why: "toimages", icon: <ImageDown className="h-5 w-5" />, title: "PDF to pictures", text: "Save each page as a picture.", testId: "pdf-tool-toimages" },
    { why: "ask", icon: <Sparkles className="h-5 w-5" />, title: "Ask AI", text: "Get a summary, or ask anything about a PDF.", testId: "pdf-tool-ask" },
  ];
  return <div className="space-y-4">
    <AppHead icon={<FileText className="h-6 w-6" />} title="PDF" sub="Edit, sign, combine and shrink PDFs. Saved to your account, on every device." right={<button type="button" className="pk-btn pk-primary" onClick={() => pick("open")} data-testid="pdf-open"><Upload className="h-4 w-4" />Open a PDF</button>} />
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{tools.map((t) => <button key={t.title} type="button" className="pk-card flex items-start gap-3 p-4 text-left transition hover:shadow-md" onClick={() => pick(t.why, t.accept)} data-testid={t.testId}>
      <span className="pk-icon h-11 w-11">{t.icon}</span><span><span className="block font-black">{t.title}</span><span className="pk-sub block text-sm">{t.text}</span></span></button>)}</div>
    {recents.length > 0 && <div className="pk-card p-2"><p className="px-3 pt-2 font-black">Your PDFs</p><p className="pk-faint px-3 text-xs">Saved to your account, on all your devices.</p>
      <ul>{recents.map((r) => <li key={r.id} className="flex items-center"><button type="button" className="pk-row" onClick={() => openRecent(r.id)}><FileText className="pk-faint h-5 w-5 shrink-0" /><span className="min-w-0 flex-1"><span className="block truncate font-bold">{r.name}</span><span className="pk-faint flex items-center gap-1 text-xs">{r.where === "device" ? <CloudOff className="h-3.5 w-3.5" /> : <Cloud className="h-3.5 w-3.5" />}{fmtBytes(r.size)} · {ago(r.at)}{r.where === "device" ? " · this device only, saving to your account…" : ""}</span></span></button>
        <button type="button" className="pk-icon-btn mr-2" aria-label={`Remove ${r.name}`} onClick={() => removeRecent(r.id)}><X className="h-4 w-4" /></button></li>)}</ul></div>}
  </div>;
}

function PasswordSheet({ wrong, onDone }: { wrong: boolean; onDone: (p: string | null) => void }) {
  const [p, setP] = useState("");
  return <Sheet title="This PDF is locked" onClose={() => onDone(null)}>
    <form onSubmit={(e) => { e.preventDefault(); onDone(p); }}>
      <p className="pk-sub text-sm">{wrong ? "That password didn't work. Try again." : "Type its password to open it. The password stays on this device."}</p>
      <input autoFocus type="password" className="pk-input mt-3" value={p} onChange={(e) => setP(e.target.value)} aria-label="Password" autoComplete="off" />
      <div className="mt-4 flex justify-end gap-2"><button type="button" className="pk-btn pk-second" onClick={() => onDone(null)}>Cancel</button><button type="submit" className="pk-btn pk-primary">Open</button></div>
    </form>
  </Sheet>;
}

/** A small picture of a page, drawn once and kept. */
function useThumb(s: Source | undefined, p: PageRef, width = 220) {
  const key = `${p.src}:${p.index}:${p.rotate}:${width}`;
  const [url, setUrl] = useState(thumbs.get(key) || "");
  useEffect(() => {
    if (!s || thumbs.has(key)) { setUrl(thumbs.get(key) || ""); return; }
    let alive = true;
    (async () => {
      let c: HTMLCanvasElement;
      if (s.kind === "pdf") c = await drawPage(s.doc, p.index + 1, width, p.rotate);
      else {
        const w = s.width, h = s.height; const turned = p.rotate % 180 !== 0; c = document.createElement("canvas");
        const sc = width / (turned ? h : w); c.width = Math.round((turned ? h : w) * sc); c.height = Math.round((turned ? w : h) * sc);
        const ctx = c.getContext("2d")!; ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
        if (s.kind === "image") { const img = new Image(); img.src = s.url; await img.decode().catch(() => {}); ctx.translate(c.width / 2, c.height / 2); ctx.rotate((p.rotate * Math.PI) / 180); ctx.drawImage(img, (-w * sc) / 2, (-h * sc) / 2, w * sc, h * sc); }
      }
      const u = c.toDataURL("image/jpeg", 0.8); thumbs.set(key, u); if (alive) setUrl(u);
    })().catch(() => {});
    return () => { alive = false; };
  }, [key, s]); // eslint-disable-line react-hooks/exhaustive-deps
  return url;
}

function Thumb({ s, p, n, selected, onSelect, onOpen }: { s?: Source; p: PageRef; n: number; selected: boolean; onSelect: () => void; onOpen: () => void }) {
  const url = useThumb(s, p);
  return <div className="relative" data-testid="pdf-thumb">
    <button type="button" className="block w-full overflow-hidden rounded-xl bg-white shadow-sm" style={{ outline: selected ? "3px solid var(--pk-accent)" : "1px solid var(--pk-line)", outlineOffset: selected ? 1 : 0 }} onClick={onSelect} onDoubleClick={onOpen} aria-pressed={selected} aria-label={`Page ${n}`}>
      {url ? <img src={url} alt="" className="block h-auto w-full" draggable={false} /> : <div className="grid aspect-[3/4] place-items-center"><Loader2 className="h-5 w-5 animate-spin text-slate-400" /></div>}
    </button>
    <span className="pointer-events-none absolute bottom-1.5 left-1/2 -translate-x-1/2 rounded-full bg-black/70 px-2 py-0.5 text-[11px] font-bold text-white">{n}</span>
    {selected && <span className="pointer-events-none absolute right-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-full text-white" style={{ background: "var(--pk-accent)" }}><Check className="h-4 w-4" /></span>}
  </div>;
}

function Pages({ work, change, sources, addSource, onOpenPage, onAdd, onExtract, say }: { work: Work; change: (fn: (w: Work) => Work) => void; sources: Source[]; addSource: (s: Source) => void; onOpenPage: (i: number) => void; onAdd: () => void; onExtract: (keys: string[], part?: string) => Promise<void>; say: (m: string) => void }) {
  const [sel, setSel] = useState<string[]>([]);
  const [splitN, setSplitN] = useState(1);
  const blankSrc = useRef<string>("");
  const pick = (k: string) => setSel((s) => (s.includes(k) ? s.filter((x) => x !== k) : [...s, k]));
  const on = sel.length > 0;
  const turn = (by: number) => change((w) => ({ ...w, pages: w.pages.map((p) => (sel.includes(p.key) ? { ...p, rotate: (((p.rotate + by) % 360) + 360) % 360 } : p)) }));
  const move = (by: number) => change((w) => {
    const pages = [...w.pages]; const idx = pages.map((p, i) => (sel.includes(p.key) ? i : -1)).filter((i) => i >= 0);
    const order = by < 0 ? idx : [...idx].reverse();
    for (const i of order) { const j = i + by; if (j < 0 || j >= pages.length || sel.includes(pages[j].key)) continue; [pages[i], pages[j]] = [pages[j], pages[i]]; }
    return { ...w, pages };
  });
  return <div className="space-y-3">
    <div className="pk-card sticky top-0 z-20 flex flex-wrap items-center gap-1 p-2">
      <span className="pk-sub px-2 text-sm font-bold">{on ? `${sel.length} selected` : "Tap pages to pick them"}</span>
      <span className="flex-1" />
      {on ? <>
        <button type="button" className="pk-icon-btn" aria-label="Move earlier" onClick={() => move(-1)}><ArrowLeft className="h-5 w-5" /></button>
        <button type="button" className="pk-icon-btn" aria-label="Move later" onClick={() => move(1)}><ArrowRight className="h-5 w-5" /></button>
        <button type="button" className="pk-icon-btn" aria-label="Turn left" onClick={() => turn(-90)}><RotateCcw className="h-5 w-5" /></button>
        <button type="button" className="pk-icon-btn" aria-label="Turn right" onClick={() => turn(90)} data-testid="pdf-rotate"><RotateCw className="h-5 w-5" /></button>
        <button type="button" className="pk-icon-btn" aria-label="Copy pages" onClick={() => change((w) => ({ ...w, pages: w.pages.flatMap((p) => (sel.includes(p.key) ? [p, { ...p, key: newId() }] : [p])) }))}><Copy className="h-5 w-5" /></button>
        <button type="button" className="pk-icon-btn" aria-label="Save these pages as a new PDF" onClick={() => void onExtract(work.pages.filter((p) => sel.includes(p.key)).map((p) => p.key))} data-testid="pdf-extract"><FileDown className="h-5 w-5" /></button>
        <button type="button" className="pk-icon-btn" aria-label="Delete pages" onClick={() => { if (sel.length >= work.pages.length) { say("A PDF needs at least one page."); return; } change((w) => ({ ...w, pages: w.pages.filter((p) => !sel.includes(p.key)), anns: w.anns.filter((a) => !sel.includes(a.page)) })); setSel([]); }} data-testid="pdf-delete-pages"><Trash2 className="h-5 w-5" /></button>
        <button type="button" className="pk-btn pk-second min-h-9" onClick={() => setSel([])}>Done</button>
      </> : <>
        <button type="button" className="pk-btn pk-second min-h-9" onClick={() => setSel(work.pages.map((p) => p.key))}>Select all</button>
        <button type="button" className="pk-btn pk-second min-h-9" onClick={() => { const id = blankSrc.current || newId(); blankSrc.current = id; addSource({ id, name: "Blank", kind: "blank", width: 612, height: 792 }); change((w) => ({ ...w, pages: [...w.pages, { key: newId(), src: id, index: 0, rotate: 0 }] })); }}><FilePlus2 className="h-4 w-4" />Blank page</button>
        <button type="button" className="pk-btn pk-primary min-h-9" onClick={onAdd} data-testid="pdf-add-files"><Plus className="h-4 w-4" />Add files</button>
      </>}
    </div>
    <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">{work.pages.map((p, i) => <Thumb key={p.key} s={sources.find((s) => s.id === p.src)} p={p} n={i + 1} selected={sel.includes(p.key)} onSelect={() => pick(p.key)} onOpen={() => onOpenPage(i)} />)}</div>
    <div className="pk-card flex flex-wrap items-center gap-2 p-4"><span className="font-black">Split into files of</span>
      <select className="pk-input min-h-9 w-auto py-1" value={splitN} onChange={(e) => setSplitN(Number(e.target.value))}>{[1, 2, 3, 4, 5, 10].map((n) => <option key={n} value={n}>{n} page{n === 1 ? "" : "s"}</option>)}</select>
      <button type="button" className="pk-btn pk-second" onClick={async () => { for (let i = 0, n = 1; i < work.pages.length; i += splitN, n++) { await onExtract(work.pages.slice(i, i + splitN).map((p) => p.key), `part ${n}`); await new Promise((r) => setTimeout(r, 500)); } }} data-testid="pdf-split">Split</button>
      <span className="pk-faint text-xs">Each part saves as its own PDF.</span></div>
    <p className="pk-faint text-center text-xs">Double-click (or open Edit & sign) to add text and signatures to a page.</p>
  </div>;
}

function Editor({ work, change, sources, at, setAt, fields, say }: { work: Work; change: (fn: (w: Work) => Work) => void; sources: Source[]; at: number; setAt: (n: number) => void; fields: { name: string; kind: "text" | "check" | "choice"; options?: string[] }[]; say: (m: string) => void }) {
  const p = work.pages[at];
  const s = sources.find((x) => x.id === p?.src);
  const [tool, setTool] = useState<Tool>("select");
  const [color, setColor] = useState(COLORS[0]);
  const [hl, setHl] = useState(HL[0]);
  const [img, setImg] = useState("");
  const [ratio, setRatio] = useState(1.294);
  const [sel, setSel] = useState<string | null>(null);
  const [signing, setSigning] = useState<"signature" | "initials" | null>(null);
  const [editText, setEditText] = useState<Ann | null>(null);
  const [showFields, setShowFields] = useState(false);
  const [stamp, setStamp] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ mode: "new" | "move" | "resize"; id: string; x0: number; y0: number; a0: Ann } | null>(null);
  const picIn = useRef<HTMLInputElement>(null);

  // The page, drawn sharp for this screen.
  useEffect(() => {
    if (!s || !p) return; let alive = true;
    const width = Math.min(1600, Math.round((box.current?.clientWidth || 800) * Math.min(2, window.devicePixelRatio || 1)));
    (async () => {
      let c: HTMLCanvasElement;
      if (s.kind === "pdf") c = await drawPage(s.doc, p.index + 1, width, p.rotate);
      else { const turned = p.rotate % 180 !== 0; const w = s.width, h = s.height; c = document.createElement("canvas"); const sc = width / (turned ? h : w); c.width = Math.round((turned ? h : w) * sc); c.height = Math.round((turned ? w : h) * sc); const ctx = c.getContext("2d")!; ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height); if (s.kind === "image") { const im = new Image(); im.src = s.url; await im.decode().catch(() => {}); ctx.translate(c.width / 2, c.height / 2); ctx.rotate((p.rotate * Math.PI) / 180); ctx.drawImage(im, (-w * sc) / 2, (-h * sc) / 2, w * sc, h * sc); } }
      if (alive) { setImg(c.toDataURL("image/jpeg", 0.92)); setRatio(c.height / c.width); }
    })().catch(() => say("This page couldn't be drawn."));
    return () => { alive = false; };
  }, [s, p?.key, p?.rotate]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setSel(null); }, [at]);

  if (!p || !s) return null;
  const anns = work.anns.filter((a) => a.page === p.key);
  const put = (a: Ann) => change((w) => ({ ...w, anns: w.anns.some((x) => x.id === a.id) ? w.anns.map((x) => (x.id === a.id ? a : x)) : [...w.anns, a] }));
  const del = (id: string) => { change((w) => ({ ...w, anns: w.anns.filter((x) => x.id !== id) })); setSel(null); };
  const at01 = (e: React.PointerEvent) => { const r = box.current!.getBoundingClientRect(); return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))] as [number, number]; };
  const placeImage = (src: string, w = 0.3) => { const im = new Image(); im.onload = () => { const h = (w * (im.naturalHeight / im.naturalWidth)) / ratio; const a: Ann = { id: newId(), page: p.key, kind: "image", x: 0.5 - w / 2, y: 0.5 - h / 2, w, h, color: "", src }; put(a); setSel(a.id); setTool("select"); say("Drag it into place. Pull the corner to resize."); }; im.src = src; };

  const down = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest("[data-ann]") && tool === "select") return;
    const [x, y] = at01(e);
    if (tool === "select") { setSel(null); return; }
    if (tool === "text" || tool === "date") { const a: Ann = { id: newId(), page: p.key, kind: "text", x, y: Math.max(0, y - 0.012), w: 0.3, h: 0.03, color, size: 0.022, text: tool === "date" ? new Date().toLocaleDateString("en-US") : "" }; if (tool === "date") { put(a); setSel(a.id); } else setEditText(a); return; }
    if (tool === "check") { const h = 0.03 / ratio; const a: Ann = { id: newId(), page: p.key, kind: "check", x: x - 0.015, y: y - h / 2, w: 0.03, h, color }; put(a); return; }
    if (tool === "sign" || tool === "image") return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const a: Ann = { id: newId(), page: p.key, kind: tool === "draw" ? "ink" : tool, x, y, w: 0, h: 0, color: tool === "highlight" ? hl : color, ...(tool === "draw" ? { points: [[x, y]], width: 2.2 } : {}), ...(tool === "rect" ? { width: 2 } : {}) } as Ann;
    drag.current = { mode: "new", id: a.id, x0: x, y0: y, a0: a };
    setHistoryLess(a);
  };
  // While drawing, the shape shows without filling undo with every move; it goes in once, on release.
  const [live, setLive] = useState<Ann | null>(null);
  const setHistoryLess = (a: Ann | null) => setLive(a);
  const move = (e: React.PointerEvent) => {
    const d = drag.current; if (!d) return;
    const [x, y] = at01(e);
    if (d.mode === "new") {
      const a = live ?? d.a0;
      if (a.kind === "ink") setLive({ ...a, points: [...(a.points ?? []), [x, y]] });
      else setLive({ ...a, x: Math.min(d.x0, x), y: Math.min(d.y0, y), w: Math.abs(x - d.x0), h: Math.abs(y - d.y0) });
    } else if (d.mode === "move") setLive({ ...d.a0, x: Math.min(1 - d.a0.w, Math.max(0, d.a0.x + x - d.x0)), y: Math.min(1 - d.a0.h, Math.max(0, d.a0.y + y - d.y0)), ...(d.a0.points ? { points: d.a0.points.map(([px, py]) => [px + x - d.x0, py + y - d.y0] as [number, number]) } : {}) });
    else { const w = Math.max(0.02, d.a0.w + x - d.x0); setLive({ ...d.a0, w, h: d.a0.kind === "image" ? d.a0.h * (w / d.a0.w) : Math.max(0.01, d.a0.h + y - d.y0) }); }
  };
  const up = () => {
    const d = drag.current; drag.current = null;
    if (d && live) {
      const a = live;
      const tiny = a.kind !== "ink" && (a.w < 0.01 || a.h < 0.005);
      if (!(d.mode === "new" && (tiny || (a.kind === "ink" && (a.points?.length ?? 0) < 2)))) {
        if (a.kind === "ink" && d.mode === "new") { const xs = a.points!.map((q) => q[0]), ys = a.points!.map((q) => q[1]); put({ ...a, x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs) || 0.01, h: Math.max(...ys) - Math.min(...ys) || 0.01 }); }
        else put(a);
      }
    }
    setLive(null);
  };
  const startMove = (e: React.PointerEvent, a: Ann, mode: "move" | "resize") => {
    if (tool !== "select") return;
    e.stopPropagation(); (box.current as HTMLElement).setPointerCapture(e.pointerId);
    const [x, y] = at01(e); setSel(a.id); drag.current = { mode, id: a.id, x0: x, y0: y, a0: a }; setLive(a);
  };
  const shown = live ? [...anns.filter((a) => a.id !== live.id), live] : anns;
  const selected = anns.find((a) => a.id === sel);

  const tools: { id: Tool; label: string; icon: React.ReactNode }[] = [
    { id: "select", label: "Move", icon: <MousePointer2 className="h-5 w-5" /> }, { id: "text", label: "Text", icon: <Type className="h-5 w-5" /> }, { id: "sign", label: "Sign", icon: <Signature className="h-5 w-5" /> },
    { id: "highlight", label: "Highlight", icon: <Highlighter className="h-5 w-5" /> }, { id: "draw", label: "Draw", icon: <PenLine className="h-5 w-5" /> }, { id: "whiteout", label: "White-out", icon: <Eraser className="h-5 w-5" /> },
    { id: "rect", label: "Box", icon: <Square className="h-5 w-5" /> }, { id: "check", label: "Check", icon: <CheckSquare className="h-5 w-5" /> }, { id: "date", label: "Date", icon: <Calendar className="h-5 w-5" /> }, { id: "image", label: "Picture", icon: <ImagePlus className="h-5 w-5" /> },
  ];
  return <div className="space-y-3">
    <input ref={picIn} type="file" accept="image/*" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; const im = await imageForPdf(f, 1400); placeImage(`data:image/${im.type === "png" ? "png" : "jpeg"};base64,${btoa(Array.from(im.bytes, (b) => String.fromCharCode(b)).join(""))}`); }} />
    <div className="pk-card sticky top-0 z-20 flex flex-wrap items-center gap-1 p-1.5" role="toolbar" aria-label="Tools">
      {tools.map((t) => <button key={t.id} type="button" className="pk-icon-btn" aria-pressed={tool === t.id} aria-label={t.label} title={t.label} onClick={() => { if (t.id === "sign") { setSigning(savedSignature("signature") ? null : "signature"); if (savedSignature("signature")) placeImage(savedSignature("signature"), 0.28); return; } if (t.id === "image") { picIn.current?.click(); return; } setTool(t.id); }} data-testid={`pdf-tool-${t.id}`}>{t.icon}</button>)}
      <span className="mx-1 h-6 w-px" style={{ background: "var(--pk-line)" }} />
      {(tool === "highlight" ? HL : COLORS).map((c) => <button key={c} type="button" aria-label={`Colour ${c}`} aria-pressed={(tool === "highlight" ? hl : color) === c} className="h-6 w-6 rounded-full" style={{ background: c, outline: (tool === "highlight" ? hl : color) === c ? "2px solid var(--pk-text)" : "none", outlineOffset: 2 }} onClick={() => { if (tool === "highlight") setHl(c); else setColor(c); if (selected && selected.kind !== "image" && selected.kind !== "whiteout") put({ ...selected, color: c }); }} />)}
      <span className="flex-1" />
      {fields.length > 0 && <button type="button" className="pk-btn pk-second min-h-9 px-3" onClick={() => setShowFields(true)} data-testid="pdf-fields"><FileText className="h-4 w-4" />Fill form ({fields.length})</button>}
      <button type="button" className="pk-icon-btn" aria-label="Page numbers and watermark" title="Page numbers and watermark" onClick={() => setStamp(true)}><Stamp className="h-5 w-5" /></button>
    </div>
    {tool !== "select" && <p className="pk-sub text-center text-xs">{tool === "text" ? "Tap where the text goes." : tool === "draw" ? "Draw with your finger, mouse or pen." : tool === "check" ? "Tap to add a checkmark." : tool === "date" ? "Tap to add today's date." : "Drag to make a box."}</p>}
    <div className="mx-auto max-w-3xl">
      <div ref={box} className="relative w-full touch-none select-none overflow-hidden rounded-lg bg-white shadow-lg" style={{ aspectRatio: `1 / ${ratio}`, cursor: tool === "select" ? "default" : "crosshair" }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} data-testid="pdf-page">
        {img ? <img src={img} alt={`Page ${at + 1}`} className="pointer-events-none absolute inset-0 h-full w-full" draggable={false} /> : <div className="absolute inset-0 grid place-items-center"><Loader2 className="h-6 w-6 animate-spin text-slate-400" /></div>}
        <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 1000 1000" preserveAspectRatio="none">{shown.filter((a) => a.kind === "ink" || a.kind === "check").map((a) => {
          const pts = a.kind === "check" ? [[a.x, a.y + a.h * 0.55], [a.x + a.w * 0.38, a.y + a.h], [a.x + a.w, a.y]] : a.points ?? [];
          return <polyline key={a.id} points={pts.map(([x, y]) => `${x * 1000},${y * 1000}`).join(" ")} fill="none" stroke={a.color} strokeWidth={a.kind === "check" ? 3 : 2.2} vectorEffect="non-scaling-stroke" strokeLinecap="round" strokeLinejoin="round" />;
        })}</svg>
        {shown.map((a) => {
          const pos: React.CSSProperties = { left: `${a.x * 100}%`, top: `${a.y * 100}%`, width: `${a.w * 100}%`, height: `${a.h * 100}%` };
          const ring = sel === a.id ? { outline: "2px dashed var(--pk-accent)", outlineOffset: 2 } : {};
          const common = { "data-ann": a.id, onPointerDown: (e: React.PointerEvent) => startMove(e, a, "move"), onDoubleClick: () => a.kind === "text" && setEditText(a), style: { ...pos, ...ring, pointerEvents: tool === "select" ? "auto" : "none" } as React.CSSProperties } as any;
          const handle = sel === a.id && tool === "select" && (a.kind === "image" || a.kind === "rect" || a.kind === "highlight" || a.kind === "whiteout") ? <span className="absolute -bottom-2 -right-2 h-4 w-4 cursor-nwse-resize rounded-full border-2 border-white" style={{ background: "var(--pk-accent)", pointerEvents: "auto" }} onPointerDown={(e) => startMove(e, a, "resize")} /> : null;
          if (a.kind === "highlight") return <div key={a.id} className="absolute" {...common} style={{ ...common.style, background: a.color, opacity: 0.4 }}>{handle}</div>;
          if (a.kind === "whiteout") return <div key={a.id} className="absolute bg-white" {...common} style={{ ...common.style, boxShadow: "inset 0 0 0 1px #e5e7eb" }}>{handle}</div>;
          if (a.kind === "rect") return <div key={a.id} className="absolute" {...common} style={{ ...common.style, border: `2px solid ${a.color}` }}>{handle}</div>;
          if (a.kind === "image") return <div key={a.id} className="absolute" {...common}><img src={a.src} alt="" className="pointer-events-none h-full w-full" draggable={false} />{handle}</div>;
          if (a.kind === "text") return <div key={a.id} className="absolute whitespace-pre font-[Helvetica,Arial,sans-serif] leading-[1.2]" {...common} style={{ ...common.style, width: "auto", height: "auto", color: a.color, fontSize: `${(a.size ?? 0.022) * 100}cqh` }}>{a.text}</div>;
          return <div key={a.id} className="absolute" {...common} />;
        })}
      </div>
      <style>{`[data-testid="pdf-page"]{container-type:size}`}</style>
    </div>
    {selected && tool === "select" && <div className="pk-card flex flex-wrap items-center justify-center gap-2 p-2">
      {selected.kind === "text" && <><button type="button" className="pk-btn pk-second min-h-9" onClick={() => setEditText(selected)}><Type className="h-4 w-4" />Edit text</button>
        <button type="button" className="pk-btn pk-second min-h-9 w-10 px-0" aria-label="Smaller" onClick={() => put({ ...selected, size: Math.max(0.008, (selected.size ?? 0.022) - 0.003) })}>A−</button>
        <button type="button" className="pk-btn pk-second min-h-9 w-10 px-0" aria-label="Bigger" onClick={() => put({ ...selected, size: Math.min(0.1, (selected.size ?? 0.022) + 0.003) })}>A+</button></>}
      <button type="button" className="pk-btn pk-danger min-h-9" onClick={() => del(selected.id)} data-testid="pdf-delete-ann"><Trash2 className="h-4 w-4" />Delete</button>
    </div>}
    <div className="flex items-center justify-center gap-3">
      <button type="button" className="pk-icon-btn" aria-label="Last page" disabled={at <= 0} onClick={() => setAt(at - 1)}><ChevronLeft className="h-5 w-5" /></button>
      <span className="text-sm font-bold">Page {at + 1} of {work.pages.length}</span>
      <button type="button" className="pk-icon-btn" aria-label="Next page" disabled={at >= work.pages.length - 1} onClick={() => setAt(at + 1)} data-testid="pdf-next-page"><ChevronRight className="h-5 w-5" /></button>
    </div>
    {signing && <SignatureMaker kind={signing} name="" onCancel={() => setSigning(null)} onDone={(png) => { setSigning(null); placeImage(png, 0.28); }} />}
    {savedSignature("signature") && <p className="pk-faint text-center text-xs">Using your saved signature. <button type="button" className="underline" onClick={() => setSigning("signature")}>Make a new one</button> · <button type="button" className="underline" onClick={() => setSigning("initials")}>Initials</button></p>}
    {editText && <TextSheet a={editText} onClose={() => setEditText(null)} onSave={(t) => { if (!t.trim()) { if (anns.some((x) => x.id === editText.id)) del(editText.id); } else { put({ ...editText, text: t }); setSel(editText.id); setTool("select"); } setEditText(null); }} />}
    {showFields && <FieldsSheet fields={fields} values={work.fields} onClose={() => setShowFields(false)} onChange={(v) => change((w) => ({ ...w, fields: v }))} />}
    {stamp && <Sheet title="Page numbers and watermark" onClose={() => setStamp(false)}>
      <label className="flex items-center gap-3 font-semibold"><input type="checkbox" className="pk-check" checked={work.numbers} onChange={(e) => change((w) => ({ ...w, numbers: e.target.checked }))} />Number the pages (“3 of 12” at the bottom)</label>
      <label className="mt-4 block"><span className="pk-label">Watermark across every page</span><input className="pk-input" value={work.watermark} onChange={(e) => change((w) => ({ ...w, watermark: e.target.value }))} placeholder="DRAFT, CONFIDENTIAL, COPY…" maxLength={60} /></label>
      <p className="pk-faint mt-3 text-xs">They're added when you save the PDF.</p>
    </Sheet>}
  </div>;
}

function TextSheet({ a, onSave, onClose }: { a: Ann; onSave: (t: string) => void; onClose: () => void }) {
  const [t, setT] = useState(a.text ?? "");
  return <Sheet title="Text" onClose={onClose}>
    <textarea autoFocus className="pk-input min-h-[6rem]" value={t} onChange={(e) => setT(e.target.value)} placeholder="Type here" data-testid="pdf-text-input" />
    {/[^\x20-\x7e\xa0-\xff\n]/.test(t) && <p className="pk-faint mt-2 text-xs">Emoji and some letters can't go in a PDF's standard font: they show as “?”.</p>}
    <div className="mt-4 flex justify-end gap-2"><button type="button" className="pk-btn pk-second" onClick={onClose}>Cancel</button><button type="button" className="pk-btn pk-primary" onClick={() => onSave(t)} data-testid="pdf-text-done">Done</button></div>
  </Sheet>;
}

function FieldsSheet({ fields, values, onChange, onClose }: { fields: { name: string; kind: "text" | "check" | "choice"; options?: string[] }[]; values: Record<string, string | boolean>; onChange: (v: Record<string, string | boolean>) => void; onClose: () => void }) {
  const [v, setV] = useState(values);
  const pretty = (n: string) => n.replace(/[._\[\]]+/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2").trim();
  return <Sheet title="Fill in the form" onClose={() => { onChange(v); onClose(); }} wide>
    <p className="pk-sub mb-3 text-sm">This PDF has fill-in boxes. What you type here goes into them when you save.</p>
    <div className="space-y-3">{fields.map((f) => <label key={f.name} className={f.kind === "check" ? "flex items-center gap-3 font-semibold" : "block"}>
      {f.kind === "check" ? <><input type="checkbox" className="pk-check" checked={!!v[f.name]} onChange={(e) => setV({ ...v, [f.name]: e.target.checked })} />{pretty(f.name)}</>
        : <><span className="pk-label">{pretty(f.name)}</span>{f.kind === "choice" ? <select className="pk-input" value={String(v[f.name] ?? "")} onChange={(e) => setV({ ...v, [f.name]: e.target.value })}><option value="">—</option>{f.options?.map((o) => <option key={o}>{o}</option>)}</select>
          : <input className="pk-input" value={String(v[f.name] ?? "")} onChange={(e) => setV({ ...v, [f.name]: e.target.value })} />}</>}
    </label>)}</div>
    <div className="mt-5 flex justify-end"><button type="button" className="pk-btn pk-primary" onClick={() => { onChange(v); onClose(); }}>Done</button></div>
  </Sheet>;
}

function Ask({ sources, work, token, say }: { sources: Source[]; work: Work; token: string | null; say: (m: string) => void }) {
  const [text, setText] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [chat, setChat] = useState<{ q: string; a: string; quotes?: string[] }[]>([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let alive = true;
    (async () => {
      const parts: string[] = [];
      for (const [i, p] of work.pages.entries()) { const s = sources.find((x) => x.id === p.src); if (s?.kind === "pdf") { const t = await pageText(s.doc, p.index + 1); if (t) parts.push(`[Page ${i + 1}]\n${t}`); } if (parts.join("").length > 14000) break; }
      if (alive) setText(parts.join("\n\n"));
    })().catch(() => alive && setText(""));
    return () => { alive = false; };
  }, [sources, work.pages]);
  const ask = async (question: string) => {
    if (!text || busy) return;
    setBusy(true);
    try { const r = await askAppAi<{ answer: string; quotes?: string[] }>(token, "pdf-ask", { text: text.slice(0, 12000), question }); setChat((c) => [...c, { q: question, a: String(r.answer || ""), quotes: Array.isArray(r.quotes) ? r.quotes.slice(0, 3).map(String) : [] }]); setQ(""); }
    catch (e: any) { say(e?.message || "The AI couldn't answer right now."); } finally { setBusy(false); }
  };
  if (text === null) return <div className="grid place-items-center py-16 pk-faint"><Loader2 className="h-6 w-6 animate-spin" /></div>;
  if (!text.trim()) return <Empty icon={<MessageSquareText className="h-6 w-6" />} title="This PDF has no words to read" text="It's probably a scan or photos of pages. Open it in Arise Scan and tap Read text, then ask about it." />;
  return <div className="space-y-3">
    {text.length > 12000 && <p className="pk-warn p-3 text-sm">This PDF is long: the AI reads about the first {Math.round(12000 / 1800)} pages' worth of words.</p>}
    <div className="flex flex-wrap gap-2">{["Summarize this in 5 bullet points", "What are the key dates and deadlines?", "What do I need to do?", "Explain this in plain words"].map((x) => <button key={x} type="button" className="pk-chip" disabled={busy} onClick={() => void ask(x)}>{x}</button>)}</div>
    {chat.map((c, i) => <div key={i} className="space-y-2"><p className="ml-auto w-fit max-w-[85%] rounded-2xl px-4 py-2 text-sm font-semibold" style={{ background: "var(--pk-accent)", color: "var(--pk-on-accent)" }}>{c.q}</p>
      <div className="pk-card max-w-[92%] whitespace-pre-wrap p-4 text-sm">{c.a}{c.quotes && c.quotes.length > 0 && <div className="mt-3 space-y-1">{c.quotes.map((x, k) => <p key={k} className="pk-sub border-l-4 pl-2 italic" style={{ borderColor: "var(--pk-line)" }}>“{x}”</p>)}</div>}</div></div>)}
    {busy && <p className="pk-faint flex items-center gap-2 text-sm"><Loader2 className="h-4 w-4 animate-spin" />Reading…</p>}
    <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (q.trim()) void ask(q.trim()); }}><input className="pk-input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask anything about this PDF" maxLength={500} data-testid="pdf-ask-input" /><button type="submit" className="pk-btn pk-primary" disabled={busy || !q.trim()}>Ask</button></form>
    <p className="pk-faint text-xs">Only the PDF's words go to the AI, not the file. AI can be wrong: check what matters.</p>
  </div>;
}

function Compress({ work, sources, setBusy, say, onSaved, exportPdf }: { work: Work; sources: Source[]; setBusy: (s: string) => void; say: (m: string) => void; onSaved: (name: string, bytes: Uint8Array) => void; exportPdf: () => Promise<Uint8Array> }) {
  const [level, setLevel] = useState<"light" | "medium" | "strong">("medium");
  const [result, setResult] = useState<{ before: number; after: number; bytes: Uint8Array } | null>(null);
  const before = useMemo(() => sources.reduce((t, s) => t + ("bytes" in s ? s.bytes.length : 0), 0), [sources]);
  const run = async () => {
    setBusy("Making it smaller…");
    try {
      const { PDFDocument } = await loadPdfLib();
      const cfg = { light: { w: 1600, q: 0.75 }, medium: { w: 1200, q: 0.6 }, strong: { w: 900, q: 0.45 } }[level];
      const out = await PDFDocument.create(); out.setTitle(work.name); out.setProducer("Arise PDF");
      const original = await exportPdf(); const doc = await openPdf(original);
      for (let n = 1; n <= doc.numPages; n++) {
        const c = await drawPage(doc, n, cfg.w); const vp = (await doc.getPage(n)).getViewport({ scale: 1 });
        const img = await out.embedJpg(await canvasJpeg(c, cfg.q)); const page = out.addPage([vp.width, vp.height]); page.drawImage(img, { x: 0, y: 0, width: vp.width, height: vp.height });
      }
      const bytes = await out.save();
      setResult({ before: original.length || before, after: bytes.length, bytes });
    } catch (e: any) { say(e?.message || "That didn't work."); } finally { setBusy(""); }
  };
  return <div className="pk-card space-y-4 p-5">
    <p className="font-black">Make this PDF smaller</p>
    <p className="pk-sub text-sm">Each page becomes a picture at the quality you pick. Text can't be selected or searched afterwards, so keep the original too.</p>
    <Seg label="How much" value={level} onChange={(l) => { setLevel(l); setResult(null); }} options={[{ id: "light", label: "A little (best quality)" }, { id: "medium", label: "Medium" }, { id: "strong", label: "A lot (smallest)" }]} />
    {result ? <div className="pk-raised space-y-3 p-4" data-testid="pdf-compressed"><p className="text-lg font-black">{fmtBytes(result.before)} → {fmtBytes(result.after)}</p>
      <p className="pk-sub text-sm">{result.after < result.before ? `${Math.round((1 - result.after / result.before) * 100)}% smaller.` : "This one was already small: the original is the better file."}</p>
      <button type="button" className="pk-btn pk-primary" onClick={async () => { const name = safeName(`${work.name} (smaller)`, "pdf"); const r = await saveOrShare(new Blob([result.bytes], { type: "application/pdf" }), name); if (r !== "cancelled") { say("Saved."); onSaved(name, result.bytes); } }}><Download className="h-4 w-4" />Save the smaller PDF</button></div>
      : <button type="button" className="pk-btn pk-primary" onClick={() => void run()} data-testid="pdf-compress-run"><Minimize2 className="h-4 w-4" />Make it smaller</button>}
  </div>;
}

function ToImages({ work, sources, say }: { work: Work; sources: Source[]; say: (m: string) => void }) {
  const [busy, setBusy] = useState(false);
  const make = async (keys: string[]): Promise<File[]> => {
    const out: File[] = [];
    for (const k of keys) {
      const i = work.pages.findIndex((p) => p.key === k); const p = work.pages[i]; const s = sources.find((x) => x.id === p.src);
      if (!s) continue;
      let c: HTMLCanvasElement;
      if (s.kind === "pdf") c = await drawPage(s.doc, p.index + 1, 2000, p.rotate);
      else if (s.kind === "image") { out.push(new File([s.bytes], safeName(`${work.name} page ${i + 1}`, s.type === "png" ? "png" : "jpg"), { type: s.type === "png" ? "image/png" : "image/jpeg" })); continue; }
      else continue;
      out.push(new File([await canvasJpeg(c, 0.9)], safeName(`${work.name} page ${i + 1}`, "jpg"), { type: "image/jpeg" }));
    }
    return out;
  };
  const saveAll = async () => {
    setBusy(true);
    try {
      const files = await make(work.pages.map((p) => p.key));
      if ((navigator.maxTouchPoints || 0) > 0 && navigator.canShare?.({ files })) { await navigator.share({ files }).catch(() => {}); }
      else for (const f of files) { await saveOrShare(f, f.name); await new Promise((r) => setTimeout(r, 400)); }
      say(`${files.length} picture${files.length === 1 ? "" : "s"} saved.`);
    } catch (e: any) { say(e?.message || "That didn't work."); } finally { setBusy(false); }
  };
  return <div className="space-y-3">
    <div className="pk-card flex flex-wrap items-center gap-3 p-4"><p className="min-w-0 flex-1 font-bold">Save every page as a picture (JPEG), or tap one page to save just that one.</p>
      <button type="button" className="pk-btn pk-primary" disabled={busy} onClick={() => void saveAll()} data-testid="pdf-save-images">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImageDown className="h-4 w-4" />}Save all {work.pages.length}</button></div>
    <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">{work.pages.map((p, i) => <Thumb key={p.key} s={sources.find((s) => s.id === p.src)} p={p} n={i + 1} selected={false} onSelect={async () => { const [f] = await make([p.key]); if (f) await saveOrShare(f, f.name); }} onOpen={() => {}} />)}</div>
  </div>;
}
