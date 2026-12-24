// Arise Scan (Dec 20, 2026): a document scanner like Adobe Scan. A premium plugin in every hub (#/pro?app=scan,
// opened inside the hub by pages/ProApps.tsx). Take photos of pages (or pick them), and Scan finds each page's edges,
// flattens it, and cleans it up (colour, grey or black and white). Multi-page documents, reorder, re-crop, rotate,
// read the words with AI (server/ariseScan.ts) to copy them or make the PDF searchable, and save or share as a PDF or
// pictures. Scans are kept on this device and in the person's account, so they're on every device (shared/scanSync.ts). The picture work is shared/scanImage.ts; the PDF is pdf-lib (lib/pdfKit.ts).
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Camera, Check, Copy, Crop, Download, ImageDown, ImagePlus, Loader2, Maximize, Pencil, Plus, RotateCcw, RotateCw, ScanLine, ScanText, Share2, Sparkles, Trash2, Wand2 } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { canvasJpeg, loadPdfLib, PAGE_SIZES, pdfSafeText } from "@/lib/pdfKit";
import { applyLook, findPageCorners, flatSize, flatten, turn, type Img, type Pt, type ScanLook } from "@shared/scanImage";
import { AppHead, Empty, Seg, Sheet, ago, cloudFiles, copyText, deviceStore, kitApi, newId, safeName, saveOrShare, useToast, type CloudFile } from "@/components/premium-kit/kit";
import { orphanScanFiles, planScanSync, readScanMeta, scanDocFile, scanImageFile, scanMeta, scanPhotoFile, scanPictureFiles } from "@shared/scanSync";

const store = deviceStore("scan");
type ScanPage = { id: string; photo: Blob; corners: Pt[]; look: ScanLook; bright: number; rotate: number; image: Blob; w: number; h: number; text?: string; rev?: string };
/** `sent` and `cloudAt` track what's already in the account (shared/scanSync.ts). */
type ScanDoc = { id: string; name: string; at: string; pages: ScanPage[]; size: "fit" | "letter" | "a4"; sent?: string[]; cloudAt?: string };
const jpeg = (b: Blob) => (b.type === "image/jpeg" ? b : new Blob([b], { type: "image/jpeg" }));
const LOOKS: { id: ScanLook; label: string }[] = [{ id: "auto", label: "Clean" }, { id: "gray", label: "Grey" }, { id: "bw", label: "Black & white" }, { id: "photo", label: "Photo" }];

/** A photo as pixels, at most `max` on its long side, turned upright (browsers apply the camera's EXIF turn). */
async function photoPixels(blob: Blob, max = 2400): Promise<{ img: Img; jpeg: Blob }> {
  const bmp = await createImageBitmap(blob, { imageOrientation: "from-image" } as any).catch(async () => {
    const url = URL.createObjectURL(blob); try { const i = new Image(); i.src = url; await i.decode(); return i as any; } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
  });
  const w0 = bmp.width || bmp.naturalWidth, h0 = bmp.height || bmp.naturalHeight;
  const s = Math.min(1, max / Math.max(w0, h0));
  const c = document.createElement("canvas"); c.width = Math.round(w0 * s); c.height = Math.round(h0 * s);
  const ctx = c.getContext("2d", { willReadFrequently: true })!; ctx.drawImage(bmp, 0, 0, c.width, c.height);
  const data = ctx.getImageData(0, 0, c.width, c.height);
  return { img: { data: data.data, width: c.width, height: c.height }, jpeg: new Blob([await canvasJpeg(c, 0.9)], { type: "image/jpeg" }) };
}
function imgToCanvas(img: Img): HTMLCanvasElement {
  const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
  c.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(img.data), img.width, img.height), 0, 0); return c;
}
/** The finished page: flattened, its look, turned. */
async function render(photo: Img, p: Pick<ScanPage, "corners" | "look" | "bright" | "rotate">): Promise<{ image: Blob; w: number; h: number }> {
  const flat = turn(applyLook(flatten(photo, p.corners), p.look, p.bright), p.rotate);
  const c = imgToCanvas(flat);
  return { image: new Blob([await canvasJpeg(c, p.look === "bw" ? 0.8 : 0.86)], { type: "image/jpeg" }), w: flat.width, h: flat.height };
}
const blobUrl = (() => { const m = new WeakMap<Blob, string>(); return (b: Blob) => { if (!m.has(b)) m.set(b, URL.createObjectURL(b)); return m.get(b)!; }; })();
const dataUrl = (b: Blob) => new Promise<string>((ok) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.readAsDataURL(b); });

export default function ScanApp() {
  const { token } = useAuth();
  const [docs, setDocs] = useState<ScanDoc[] | null>(null);
  const [doc, setDoc] = useState<ScanDoc | null>(null);
  const [crop, setCrop] = useState<{ page: ScanPage; photo: Img; isNew: boolean } | null>(null);
  const [queue, setQueue] = useState<Blob[]>([]);
  const [busy, setBusy] = useState("");
  const { say, node: toast } = useToast();
  const cam = useRef<HTMLInputElement>(null), lib = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    try { const keys = await store.keys(); const all = (await Promise.all(keys.map((k) => store.get<ScanDoc>(k)))).filter(Boolean) as ScanDoc[]; setDocs(all.sort((a, b) => b.at.localeCompare(a.at))); return all; }
    catch { setDocs([]); return []; }
  }, []);

  // Your scans in your account, so they're on every device (shared/scanSync.ts, server/cloudFiles.ts).
  const cloud = useMemo(() => cloudFiles("scan", token), [token]);
  const syncing = useRef<Promise<void> | null>(null);
  const push = async (d: ScanDoc, listed: CloudFile[]) => {
    const have = new Set([...(d.sent ?? []), ...listed.map((f) => f.name)]);
    for (const p of d.pages) {
      if (!have.has(scanPhotoFile(d.id, p.id))) await cloud.put(scanPhotoFile(d.id, p.id), jpeg(p.photo));
      if (!have.has(scanImageFile(d.id, p))) await cloud.put(scanImageFile(d.id, p), jpeg(p.image));
    }
    await cloud.put(scanDocFile(d.id), new Blob([JSON.stringify(scanMeta(d as any))], { type: "application/json" }), { at: d.at });
    const cur = await store.get<ScanDoc>(d.id).catch(() => undefined);
    if (cur && cur.at === d.at) await store.set(d.id, { ...cur, sent: scanPictureFiles(scanMeta(d as any)), cloudAt: d.at }).catch(() => {});
  };
  const pull = async (id: string) => {
    const meta = readScanMeta(JSON.parse(await (await cloud.get(scanDocFile(id))).text()));
    if (!meta) return;
    const old = await store.get<ScanDoc>(id).catch(() => undefined);
    const pages: ScanPage[] = [];
    for (const m of meta.pages) {
      const was = old?.pages.find((p) => p.id === m.id);
      const photo = was?.photo ?? await cloud.get(scanPhotoFile(id, m.id));
      const image = was && (was.rev || "0") === (m.rev || "0") ? was.image : await cloud.get(scanImageFile(id, m));
      pages.push({ ...m, look: m.look as ScanLook, corners: m.corners as Pt[], photo, image });
    }
    await store.set(id, { ...meta, size: meta.size as ScanDoc["size"], pages, sent: scanPictureFiles(meta), cloudAt: meta.at });
  };
  const sync = useCallback(() => {
    if (!token) return Promise.resolve();
    if (syncing.current) return syncing.current;
    syncing.current = (async () => {
      try {
        const listed = (await cloud.list()).files;
        const local = (await Promise.all((await store.keys()).map((k) => store.get<ScanDoc>(k)))).filter(Boolean) as ScanDoc[];
        const plan = planScanSync(local, listed);
        for (const id of plan.dropLocal) await store.del(id).catch(() => {});
        for (const id of plan.pull) await pull(id).catch(() => {});
        for (const id of plan.push) { const d = local.find((x) => x.id === id); if (d) await push(d, listed).catch((e: any) => { if (e?.status === 507) say(e.message); }); }
        const now = (await Promise.all((await store.keys()).map((k) => store.get<ScanDoc>(k)))).filter(Boolean) as ScanDoc[];
        // Only scans now the same here and in the account, so nothing another device just sent is touched.
        const same = now.filter((d) => d.cloudAt === d.at && listed.some((f) => f.name === scanDocFile(d.id) && String(f.meta?.at || "") === d.at));
        const extra = orphanScanFiles(same.map((d) => scanMeta(d as any)), listed);
        if (extra.length) await cloud.del(extra).catch(() => {});
        if (plan.pull.length || plan.dropLocal.length) {
          const all = await load();
          setDoc((open) => (open ? all.find((d) => d.id === open.id) ?? null : open));
        }
      } catch { /* offline: try again next time */ } finally { syncing.current = null; }
    })();
    return syncing.current;
  }, [token, cloud, load]);
  useEffect(() => { void load().then(() => sync()); }, [load, sync]);
  useEffect(() => { const back = () => { if (document.visibilityState === "visible") void sync(); }; document.addEventListener("visibilitychange", back); return () => document.removeEventListener("visibilitychange", back); }, [sync]);
  const persist = async (changed: ScanDoc) => {
    const d = { ...changed, at: new Date().toISOString() };
    setDoc(d);
    try { await store.set(d.id, d); } catch { say("This device is out of room: the scan couldn't be kept. Save it as a PDF now."); }
    void load(); void sync();
  };
  const remove = async (d: ScanDoc) => {
    await store.del(d.id).catch(() => {});
    await cloud.del([scanDocFile(d.id), ...scanPictureFiles(scanMeta(d as any)), ...(d.sent ?? [])]).catch(() => {});
    setDoc(null); void load(); say("Scan deleted.");
  };

  // Photos in → one crop screen at a time.
  const nextPhoto = async (list: Blob[]) => {
    const [first, ...rest] = list; setQueue(rest);
    if (!first) return;
    setBusy("Finding the page…");
    try {
      const { img, jpeg } = await photoPixels(first);
      const { corners, found } = findPageCorners(img);
      setCrop({ page: { id: newId(), photo: jpeg, corners, look: "auto", bright: 0, rotate: 0, image: jpeg, w: img.width, h: img.height }, photo: img, isNew: true });
      if (!found) say("Drag the corners to the page's edges.");
    } catch { say("That photo couldn't be opened."); void nextPhoto(rest); }
    finally { setBusy(""); }
  };
  const take = (files: FileList | null, from: HTMLInputElement | null) => { const list = Array.from(files ?? []); if (from) from.value = ""; if (list.length) void nextPhoto(list); };
  const startDoc = () => { if (!doc) setDoc({ id: newId(), name: `Scan ${new Date().toLocaleDateString(undefined, { month: "short", day: "numeric" })} ${new Date().toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}`, at: new Date().toISOString(), pages: [], size: "fit" }); };

  const keepPage = async (p: ScanPage, photo: Img, isNew: boolean) => {
    setBusy("Cleaning it up…");
    try {
      const r = await render(photo, p);
      const page = { ...p, ...r, text: isNew ? undefined : p.text, rev: newId() };
      const base = doc ?? { id: newId(), name: `Scan ${new Date().toLocaleDateString(undefined, { month: "short", day: "numeric" })}`, at: new Date().toISOString(), pages: [], size: "fit" as const };
      const pages = isNew ? [...base.pages, page] : base.pages.map((x) => (x.id === p.id ? page : x));
      await persist({ ...base, at: new Date().toISOString(), pages });
      setCrop(null);
      if (queue.length) void nextPhoto(queue);
    } catch { say("That page couldn't be made. Try again."); } finally { setBusy(""); }
  };

  const recrop = async (p: ScanPage) => { setBusy("Opening…"); try { const { img } = await photoPixels(p.photo); setCrop({ page: p, photo: img, isNew: false }); } finally { setBusy(""); } };

  return <div className="pk-root mx-auto max-w-4xl space-y-4 px-1 py-2 sm:px-2 sm:py-4" style={{ ["--pk-accent" as any]: "#0d9488" }} data-testid="scan-app">
    <input ref={cam} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { startDoc(); take(e.target.files, e.target); }} data-testid="scan-camera" />
    <input ref={lib} type="file" accept="image/*" multiple className="hidden" onChange={(e) => { startDoc(); take(e.target.files, e.target); }} data-testid="scan-import" />
    {crop ? <CropView photo={crop.photo} page={crop.page} isNew={crop.isNew} left={queue.length} onCancel={() => { setCrop(null); setQueue([]); }} onKeep={(p) => void keepPage(p, crop.photo, crop.isNew)} />
      : doc ? <DocView doc={doc} token={token} persist={persist} onBack={() => { setDoc(null); void load(); }} onAdd={() => cam.current?.click()} onImport={() => lib.current?.click()} onRecrop={(p) => void recrop(p)} onDelete={() => void remove(doc)} say={say} setBusy={setBusy} />
      : <>
        <AppHead icon={<ScanLine className="h-6 w-6" />} title="Scan" sub="Turn paper into clean PDFs. Saved to your account, on every device." />
        <div className="grid gap-3 sm:grid-cols-2">
          <button type="button" className="pk-hero flex items-center gap-4 p-5 text-left" onClick={() => cam.current?.click()} data-testid="scan-new"><span className="grid h-14 w-14 place-items-center rounded-2xl text-white" style={{ background: "var(--pk-accent)" }}><Camera className="h-7 w-7" /></span><span><span className="block text-lg font-black">Scan a document</span><span className="pk-sub block text-sm">Take a photo of each page</span></span></button>
          <button type="button" className="pk-card flex items-center gap-4 p-5 text-left" onClick={() => lib.current?.click()} data-testid="scan-pick"><span className="pk-icon h-14 w-14"><ImagePlus className="h-7 w-7" /></span><span><span className="block text-lg font-black">From your photos</span><span className="pk-sub block text-sm">Pick pictures you already took</span></span></button>
        </div>
        {!docs ? <div className="grid place-items-center py-10 pk-faint"><Loader2 className="h-6 w-6 animate-spin" /></div>
          : !docs.length ? <Empty icon={<ScanLine className="h-6 w-6" />} title="No scans yet" text="Scan receipts, permission slips, homework, contracts and whiteboards. Arise finds the page, straightens it and makes it crisp. Tips: lay the page on a dark surface, in good light." />
          : <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">{docs.map((d) => <li key={d.id}><button type="button" className="pk-card w-full overflow-hidden text-left" onClick={() => setDoc(d)} data-testid="scan-doc">
            {d.pages[0] ? <img src={blobUrl(d.pages[0].image)} alt="" className="aspect-[3/4] w-full bg-white object-cover object-top" /> : <div className="aspect-[3/4]" />}
            <span className="block p-3"><span className="block truncate text-sm font-black">{d.name}</span><span className="pk-faint text-xs">{d.pages.length} page{d.pages.length === 1 ? "" : "s"} · {ago(d.at)}</span></span></button></li>)}</ul>}
      </>}
    {busy && <div className="fixed inset-0 z-[95] grid place-items-center bg-black/30" role="status"><div className="pk-card flex items-center gap-3 px-5 py-4 font-bold"><Loader2 className="h-5 w-5 animate-spin" />{busy}</div></div>}
    {toast}
  </div>;
}

function CropView({ photo, page, isNew, left, onCancel, onKeep }: { photo: Img; page: ScanPage; isNew: boolean; left: number; onCancel: () => void; onKeep: (p: ScanPage) => void }) {
  const [step, setStep] = useState<"crop" | "look">("crop");
  const [corners, setCorners] = useState<Pt[]>(page.corners);
  const [look, setLook] = useState<ScanLook>(page.look);
  const [bright, setBright] = useState(page.bright);
  const [rotate, setRotate] = useState(page.rotate);
  const [preview, setPreview] = useState("");
  const [drag, setDrag] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const src = useRef(imgToCanvas(photo).toDataURL("image/jpeg", 0.85));
  // The look, drawn small and quickly while choosing.
  useEffect(() => {
    if (step !== "look") return; let alive = true;
    const t = window.setTimeout(() => {
      const small = flatten(photo, corners, flatSize(corners, 900));
      const out = turn(applyLook(small, look, bright), rotate);
      if (alive) setPreview(imgToCanvas(out).toDataURL("image/jpeg", 0.85));
    }, 60);
    return () => { alive = false; window.clearTimeout(t); };
  }, [step, look, bright, rotate, corners, photo]);

  const move = (e: React.PointerEvent) => {
    if (drag === null || !box.current) return;
    const r = box.current.getBoundingClientRect();
    const x = Math.min(photo.width, Math.max(0, ((e.clientX - r.left) / r.width) * photo.width)), y = Math.min(photo.height, Math.max(0, ((e.clientY - r.top) / r.height) * photo.height));
    setCorners((c) => c.map((p, i) => (i === drag ? [x, y] : p)) as Pt[]);
  };
  const auto = () => setCorners(findPageCorners(photo).corners);
  const full = () => setCorners([[0, 0], [photo.width, 0], [photo.width, photo.height], [0, photo.height]]);
  const pct = (p: Pt) => ({ left: `${(p[0] / photo.width) * 100}%`, top: `${(p[1] / photo.height) * 100}%` });

  return <div className="space-y-3" data-testid="scan-crop">
    <div className="flex items-center gap-2"><button type="button" className="pk-icon-btn" aria-label="Cancel" onClick={onCancel}><ArrowLeft className="h-5 w-5" /></button>
      <p className="flex-1 font-black">{step === "crop" ? "Fit the corners to the page" : "Pick a look"}{left > 0 ? <span className="pk-faint text-sm font-semibold"> · {left} more photo{left === 1 ? "" : "s"}</span> : null}</p>
      {step === "crop" ? <button type="button" className="pk-btn pk-primary" onClick={() => setStep("look")} data-testid="scan-crop-next">Next<ArrowRight className="h-4 w-4" /></button>
        : <button type="button" className="pk-btn pk-primary" onClick={() => onKeep({ ...page, corners, look, bright, rotate })} data-testid="scan-keep"><Check className="h-4 w-4" />{isNew ? "Keep page" : "Save page"}</button>}</div>
    {step === "crop" ? <>
      <div className="mx-auto max-w-xl">
        <div ref={box} className="relative w-full touch-none select-none" style={{ aspectRatio: `${photo.width} / ${photo.height}` }} onPointerMove={move} onPointerUp={() => setDrag(null)} onPointerCancel={() => setDrag(null)}>
          <img src={src.current} alt="Your photo" className="pointer-events-none absolute inset-0 h-full w-full rounded-lg" draggable={false} />
          <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox={`0 0 ${photo.width} ${photo.height}`} preserveAspectRatio="none">
            <path d={`M0 0H${photo.width}V${photo.height}H0Z M${corners.map((p) => p.join(" ")).join(" L")} Z`} fill="rgb(0 0 0 / .45)" fillRule="evenodd" />
            <polygon points={corners.map((p) => p.join(",")).join(" ")} fill="none" stroke="#2dd4bf" strokeWidth={Math.max(photo.width, photo.height) / 220} />
          </svg>
          {corners.map((p, i) => <button key={i} type="button" aria-label={["Top left corner", "Top right corner", "Bottom right corner", "Bottom left corner"][i]} className="absolute h-9 w-9 -translate-x-1/2 -translate-y-1/2 touch-none rounded-full border-[3px] border-white shadow-lg" style={{ ...pct(p), background: "#14b8a6" }}
            onPointerDown={(e) => { (e.currentTarget.parentElement as HTMLElement).setPointerCapture(e.pointerId); setDrag(i); }} data-testid={`scan-corner-${i}`} />)}
        </div>
      </div>
      <div className="flex flex-wrap justify-center gap-2"><button type="button" className="pk-btn pk-second" onClick={auto}><Wand2 className="h-4 w-4" />Find the page</button><button type="button" className="pk-btn pk-second" onClick={full}><Maximize className="h-4 w-4" />Whole photo</button></div>
    </> : <>
      <div className="mx-auto max-w-md">{preview ? <img src={preview} alt="Your scan" className="w-full rounded-lg bg-white shadow-lg" data-testid="scan-preview" /> : <div className="grid aspect-[3/4] place-items-center"><Loader2 className="h-6 w-6 animate-spin" /></div>}</div>
      <div className="flex flex-wrap items-center justify-center gap-2"><Seg label="Look" value={look} onChange={setLook} options={LOOKS} /></div>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <button type="button" className="pk-icon-btn" aria-label="Turn left" onClick={() => setRotate((r) => (r + 270) % 360)}><RotateCcw className="h-5 w-5" /></button>
        <button type="button" className="pk-icon-btn" aria-label="Turn right" onClick={() => setRotate((r) => (r + 90) % 360)} data-testid="scan-rotate"><RotateCw className="h-5 w-5" /></button>
        <label className="flex items-center gap-2 text-sm font-semibold"><span className="pk-sub">Lighter</span><input type="range" min={-1} max={1} step={0.1} value={bright} onChange={(e) => setBright(Number(e.target.value))} style={{ accentColor: "var(--pk-accent)" }} aria-label="Brightness" /></label>
        <button type="button" className="pk-btn pk-second min-h-9" onClick={() => setStep("crop")}><Crop className="h-4 w-4" />Crop again</button>
      </div>
    </>}
  </div>;
}

function DocView({ doc, token, persist, onBack, onAdd, onImport, onRecrop, onDelete, say, setBusy }: { doc: ScanDoc; token: string | null; persist: (d: ScanDoc) => Promise<void>; onBack: () => void; onAdd: () => void; onImport: () => void; onRecrop: (p: ScanPage) => void; onDelete: () => void; say: (m: string) => void; setBusy: (s: string) => void }) {
  const [textOf, setTextOf] = useState<ScanPage | null>(null);
  const [name, setName] = useState(doc.name);
  useEffect(() => setName(doc.name), [doc.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const move = (i: number, by: number) => { const pages = [...doc.pages]; const [p] = pages.splice(i, 1); pages.splice(i + by, 0, p); void persist({ ...doc, pages }); };

  const readAll = async (only?: ScanPage) => {
    const todo = only ? [only] : doc.pages.filter((p) => p.text === undefined);
    if (!todo.length) return doc;
    let next = doc;
    for (const [i, p] of todo.entries()) {
      setBusy(todo.length > 1 ? `Reading page ${i + 1} of ${todo.length}…` : "Reading the words…");
      const r = await kitApi<{ text: string; title: string }>(token, "/api/scan/read", { method: "POST", body: JSON.stringify({ image: await dataUrl(p.image) }) });
      next = { ...next, pages: next.pages.map((x) => (x.id === p.id ? { ...x, text: r.text } : x)), ...(/^Scan /.test(next.name) && r.title && next.pages[0].id === p.id ? { name: r.title } : {}) };
    }
    await persist(next); setName(next.name);
    return next;
  };

  const makePdf = async (d: ScanDoc, searchable: boolean) => {
    const { PDFDocument, StandardFonts, rgb } = await loadPdfLib();
    const pdf = await PDFDocument.create(); pdf.setTitle(d.name); pdf.setProducer("Arise Scan"); pdf.setCreator("Arise Scan · Todo Super App");
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    for (const p of d.pages) {
      const img = await pdf.embedJpg(new Uint8Array(await p.image.arrayBuffer()));
      const [pw, ph] = d.size === "fit" ? (() => { const s = 792 / Math.max(p.w, p.h); return [p.w * s, p.h * s]; })() : (p.w > p.h ? [...PAGE_SIZES[d.size]].reverse() : PAGE_SIZES[d.size]);
      const page = pdf.addPage([pw, ph]);
      const s = Math.min(pw / p.w, ph / p.h), w = p.w * s, h = p.h * s;
      page.drawImage(img, { x: (pw - w) / 2, y: (ph - h) / 2, width: w, height: h });
      // The words, invisible, so the PDF can be searched and its text selected.
      if (searchable && p.text) {
        const lines = pdfSafeText(p.text).split("\n").slice(0, 300); const size = Math.max(4, Math.min(11, (ph - 20) / Math.max(1, lines.length) / 1.2));
        lines.forEach((ln, i) => { if (ln.trim()) page.drawText(ln.slice(0, 400), { x: 10, y: ph - 10 - (i + 1) * size * 1.2, size, font, color: rgb(0, 0, 0), opacity: 0 }); });
      }
    }
    return pdf.save();
  };

  const savePdf = async (share = false) => {
    try {
      setBusy("Making your PDF…");
      const bytes = await makePdf(doc, doc.pages.some((p) => p.text));
      const r = await saveOrShare(new Blob([bytes], { type: "application/pdf" }), safeName(name || doc.name, "pdf"));
      if (r !== "cancelled") say(share ? "Shared." : "Saved.");
    } catch (e: any) { say(e?.message || "That didn't work."); } finally { setBusy(""); }
  };
  const searchable = async () => {
    try { const d = await readAll(); setBusy("Making your PDF…"); const bytes = await makePdf(d, true); const r = await saveOrShare(new Blob([bytes], { type: "application/pdf" }), safeName(d.name, "pdf")); if (r !== "cancelled") say("Saved a searchable PDF."); }
    catch (e: any) { say(e?.message || "That didn't work."); } finally { setBusy(""); }
  };
  const saveImages = async () => {
    const files = doc.pages.map((p, i) => new File([p.image], safeName(`${doc.name} ${i + 1}`, "jpg"), { type: "image/jpeg" }));
    if ((navigator.maxTouchPoints || 0) > 0 && navigator.canShare?.({ files })) { await navigator.share({ files }).catch(() => {}); return; }
    for (const f of files) { await saveOrShare(f, f.name); await new Promise((r) => setTimeout(r, 400)); }
  };

  return <div className="space-y-4" data-testid="scan-docview">
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" className="pk-icon-btn" onClick={onBack} aria-label="All scans" data-testid="scan-back"><ArrowLeft className="h-5 w-5" /></button>
      <input className="pk-input min-w-0 flex-1 font-black" value={name} onChange={(e) => setName(e.target.value)} onBlur={() => { if (name.trim() && name !== doc.name) void persist({ ...doc, name: name.trim() }); }} aria-label="Scan name" />
      <button type="button" className="pk-btn pk-primary" disabled={!doc.pages.length} onClick={() => void savePdf()} data-testid="scan-save-pdf"><Download className="h-4 w-4" />Save PDF</button>
    </div>
    {!doc.pages.length ? <Empty icon={<Camera className="h-6 w-6" />} title="Add your first page" text="Take a photo of the page." action={<button type="button" className="pk-btn pk-primary" onClick={onAdd}><Camera className="h-4 w-4" />Scan a page</button>} />
      : <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{doc.pages.map((p, i) => <div key={p.id} className="pk-card overflow-hidden" data-testid="scan-page">
        <img src={blobUrl(p.image)} alt={`Page ${i + 1}`} className="aspect-[3/4] w-full bg-white object-contain" />
        <div className="flex items-center gap-0.5 p-1">
          <span className="pk-sub px-1.5 text-xs font-black">{i + 1}</span><span className="flex-1" />
          <button type="button" className="pk-icon-btn h-8 w-8" aria-label="Move earlier" disabled={i === 0} onClick={() => move(i, -1)}><ArrowLeft className="h-4 w-4" /></button>
          <button type="button" className="pk-icon-btn h-8 w-8" aria-label="Move later" disabled={i === doc.pages.length - 1} onClick={() => move(i, 1)}><ArrowRight className="h-4 w-4" /></button>
          <button type="button" className="pk-icon-btn h-8 w-8" aria-label="Edit this page" onClick={() => onRecrop(p)}><Pencil className="h-4 w-4" /></button>
          <button type="button" className="pk-icon-btn h-8 w-8" aria-label="Read this page's words" onClick={async () => { try { const d = p.text === undefined ? await readAll(p) : doc; setTextOf(d.pages.find((x) => x.id === p.id) ?? null); } catch (e: any) { say(e.message); } finally { setBusy(""); } }}><ScanText className="h-4 w-4" /></button>
          <button type="button" className="pk-icon-btn h-8 w-8" aria-label="Delete this page" onClick={() => { if (window.confirm("Delete this page?")) void persist({ ...doc, pages: doc.pages.filter((x) => x.id !== p.id) }); }}><Trash2 className="h-4 w-4" /></button>
        </div></div>)}
        <button type="button" className="pk-card grid aspect-[3/4] place-items-center text-center" onClick={onAdd} data-testid="scan-add-page"><span><Plus className="mx-auto h-8 w-8" style={{ color: "var(--pk-accent)" }} /><span className="mt-1 block text-sm font-bold">Add a page</span></span></button>
      </div>}
    {doc.pages.length > 0 && <div className="pk-card space-y-3 p-4">
      <div className="flex flex-wrap items-center gap-2"><span className="pk-label m-0">Page size</span><Seg label="Page size" value={doc.size} onChange={(size) => void persist({ ...doc, size })} options={[{ id: "fit", label: "Fit the page" }, { id: "letter", label: "Letter" }, { id: "a4", label: "A4" }]} /></div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="pk-btn pk-second" onClick={() => void searchable()} data-testid="scan-searchable"><Sparkles className="h-4 w-4" />Searchable PDF</button>
        <button type="button" className="pk-btn pk-second" onClick={async () => { try { const d = await readAll(); setBusy(""); const all = d.pages.map((p) => p.text || "").join("\n\n").trim(); say(all ? ((await copyText(all)) ? "All the words are copied." : "Couldn't copy.") : "No words found."); } catch (e: any) { say(e.message); } finally { setBusy(""); } }} data-testid="scan-copy-text"><Copy className="h-4 w-4" />Copy all text</button>
        <button type="button" className="pk-btn pk-second" onClick={() => void savePdf(true)}><Share2 className="h-4 w-4" />Share</button>
        <button type="button" className="pk-btn pk-second" onClick={() => void saveImages()}><ImageDown className="h-4 w-4" />Save as pictures</button>
        <button type="button" className="pk-btn pk-second" onClick={onImport}><ImagePlus className="h-4 w-4" />Add from photos</button>
        <button type="button" className="pk-btn pk-danger" onClick={() => { if (window.confirm(`Delete “${doc.name}” on all your devices?`)) onDelete(); }}><Trash2 className="h-4 w-4" />Delete scan</button>
      </div>
      <p className="pk-faint text-xs">Reading words sends the page's picture to Arise's AI, which reads it and keeps nothing. Your scans are saved to your account, where only you can see them.</p>
    </div>}
    {textOf && <Sheet title="The words on this page" onClose={() => setTextOf(null)} wide>
      {textOf.text ? <><pre className="pk-raised max-h-[55vh] overflow-y-auto whitespace-pre-wrap p-4 font-sans text-sm">{textOf.text}</pre>
        <div className="mt-4 flex justify-end"><button type="button" className="pk-btn pk-primary" onClick={async () => say((await copyText(textOf.text || "")) ? "Copied." : "Couldn't copy.")}><Copy className="h-4 w-4" />Copy</button></div></>
        : <p className="pk-sub">No words were found on this page.</p>}
    </Sheet>}
  </div>;
}

