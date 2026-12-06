// Arise Sign: making a signature or initials. Draw it with a finger, mouse or pen; type it and pick a handwriting
// style; or upload a picture of it. Out comes a transparent PNG (a data URL), kept on this device to use again.
import { useEffect, useRef, useState } from "react";
import { Eraser, PenLine, Type, Upload } from "lucide-react";

const FONTS = [
  { id: "dancing", label: "Flowing", css: "'Dancing Script', 'Brush Script MT', cursive" },
  { id: "vibes", label: "Formal", css: "'Great Vibes', 'Snell Roundhand', cursive" },
  { id: "caveat", label: "Casual", css: "'Caveat', 'Bradley Hand', cursive" },
  { id: "plain", label: "Print", css: "'Segoe Script', 'Lucida Handwriting', cursive" },
];
const FONT_LINK = "https://fonts.googleapis.com/css2?family=Caveat:wght@600&family=Dancing+Script:wght@600&family=Great+Vibes&display=swap";
const KEY = (kind: string) => `arise.sign.${kind}`;
export const savedSignature = (kind: "signature" | "initials") => { try { return localStorage.getItem(KEY(kind)) || ""; } catch { return ""; } };

/** The drawn or typed mark cropped to its ink and made a transparent PNG at most 600 px wide. */
function trimmed(src: HTMLCanvasElement): string {
  const ctx = src.getContext("2d")!;
  const { width: W, height: H } = src;
  const d = ctx.getImageData(0, 0, W, H).data;
  let x0 = W, y0 = H, x1 = 0, y1 = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3] > 10) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 <= x0 || y1 <= y0) return "";
  const pad = 8, w = x1 - x0 + pad * 2, h = y1 - y0 + pad * 2;
  const scale = Math.min(1, 600 / w);
  const out = document.createElement("canvas");
  out.width = Math.round(w * scale); out.height = Math.round(h * scale);
  out.getContext("2d")!.drawImage(src, x0 - pad, y0 - pad, w, h, 0, 0, out.width, out.height);
  return out.toDataURL("image/png");
}

export default function SignatureMaker({ kind, name, onDone, onCancel }: { kind: "signature" | "initials"; name: string; onDone: (png: string) => void; onCancel: () => void }) {
  const [tab, setTab] = useState<"type" | "draw" | "upload">("type");
  const initials = name.split(/\s+/).filter(Boolean).map((w) => w[0]?.toUpperCase()).join("").slice(0, 4);
  const [text, setText] = useState(kind === "initials" ? initials : name);
  const [font, setFont] = useState(FONTS[0].id);
  const [ink, setInk] = useState("#1e3a8a");
  const [err, setErr] = useState("");
  const [keep, setKeep] = useState(true);
  const draw = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [drew, setDrew] = useState(false);
  const [upload, setUpload] = useState("");

  useEffect(() => {
    if (document.getElementById("arise-sign-fonts")) return;
    const l = document.createElement("link"); l.id = "arise-sign-fonts"; l.rel = "stylesheet"; l.href = FONT_LINK; document.head.appendChild(l);
  }, []);
  useEffect(() => {
    const c = draw.current; if (!c || tab !== "draw") return;
    const ratio = window.devicePixelRatio || 1;
    const r = c.getBoundingClientRect();
    c.width = Math.round(r.width * ratio); c.height = Math.round(r.height * ratio);
    const ctx = c.getContext("2d")!; ctx.scale(ratio, ratio); ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.lineWidth = kind === "initials" ? 3 : 2.6; ctx.strokeStyle = ink;
    setDrew(false);
  }, [tab, kind]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const c = draw.current; if (c) c.getContext("2d")!.strokeStyle = ink; }, [ink]);

  const pos = (e: React.PointerEvent<HTMLCanvasElement>) => { const r = e.currentTarget.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] as const; };
  const down = (e: React.PointerEvent<HTMLCanvasElement>) => { e.currentTarget.setPointerCapture(e.pointerId); drawing.current = true; const ctx = e.currentTarget.getContext("2d")!; const [x, y] = pos(e); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 0.1, y + 0.1); ctx.stroke(); setDrew(true); };
  const move = (e: React.PointerEvent<HTMLCanvasElement>) => { if (!drawing.current) return; const ctx = e.currentTarget.getContext("2d")!; const [x, y] = pos(e); ctx.lineTo(x, y); ctx.stroke(); };
  const up = () => { drawing.current = false; };
  const clear = () => { const c = draw.current; if (!c) return; c.getContext("2d")!.clearRect(0, 0, c.width, c.height); setDrew(false); };

  const typed = async () => {
    const f = FONTS.find((x) => x.id === font)!;
    await document.fonts?.load?.(`64px ${f.css}`).catch(() => {});
    const c = document.createElement("canvas"); c.width = 1400; c.height = 300;
    const ctx = c.getContext("2d")!; ctx.fillStyle = ink; ctx.font = `${kind === "initials" ? 150 : 120}px ${f.css}`; ctx.textBaseline = "middle"; ctx.fillText(text.trim(), 20, 160);
    return trimmed(c);
  };
  const fromUpload = (file: File) => {
    setErr("");
    if (!/^image\//.test(file.type) || file.size > 6_000_000) { setErr("Pick a photo of your signature (a picture under 6 MB)."); return; }
    const img = new Image();
    img.onload = () => {
      // White paper becomes see-through, so it sits on the line like ink.
      const scale = Math.min(1, 1200 / img.width);
      const c = document.createElement("canvas"); c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
      const ctx = c.getContext("2d")!; ctx.drawImage(img, 0, 0, c.width, c.height);
      const d = ctx.getImageData(0, 0, c.width, c.height);
      for (let i = 0; i < d.data.length; i += 4) { const lum = (d.data[i] + d.data[i + 1] + d.data[i + 2]) / 3; if (lum > 170) d.data[i + 3] = 0; else d.data[i + 3] = Math.min(255, Math.round((170 - lum) * 2)); }
      ctx.putImageData(d, 0, 0);
      setUpload(trimmed(c));
      URL.revokeObjectURL(img.src);
    };
    img.src = URL.createObjectURL(file);
  };

  const done = async () => {
    setErr("");
    const png = tab === "type" ? (text.trim() ? await typed() : "") : tab === "draw" ? (draw.current && drew ? trimmed(draw.current) : "") : upload;
    if (!png) { setErr(tab === "type" ? "Type your name first." : tab === "draw" ? "Draw it in the box first." : "Upload a photo of it first."); return; }
    if (png.length > 170_000) { setErr("That picture is too detailed. Try drawing or typing it."); return; }
    try { if (keep) localStorage.setItem(KEY(kind), png); else localStorage.removeItem(KEY(kind)); } catch { /* private window */ }
    onDone(png);
  };

  const tabBtn = (id: typeof tab, label: string, Icon: typeof Type) => <button type="button" onClick={() => setTab(id)} aria-pressed={tab === id}
    className={`inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-lg text-sm font-semibold ${tab === id ? "bg-white text-slate-900 shadow-sm" : "text-slate-600"}`}><Icon size={15} />{label}</button>;

  return <div className="fixed inset-0 kb-sheet z-[80] flex items-end justify-center bg-slate-950/50 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={kind === "initials" ? "Your initials" : "Your signature"}>
    <div className="w-full max-w-xl rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl">
      <h2 className="text-lg font-bold text-slate-900">{kind === "initials" ? "Your initials" : "Your signature"}</h2>
      <div className="mt-3 flex gap-1 rounded-xl bg-slate-100 p-1">{tabBtn("type", "Type", Type)}{tabBtn("draw", "Draw", PenLine)}{tabBtn("upload", "Upload", Upload)}</div>
      {tab === "type" && <div className="mt-4 space-y-3">
        <input value={text} onChange={(e) => setText(e.target.value.slice(0, kind === "initials" ? 5 : 60))} aria-label={kind === "initials" ? "Initials" : "Full name"} className="h-11 w-full rounded-xl border border-slate-300 px-3 text-base" />
        <div className="grid grid-cols-2 gap-2">{FONTS.map((f) => <button key={f.id} type="button" onClick={() => setFont(f.id)} aria-pressed={font === f.id} aria-label={f.label}
          className={`h-16 truncate rounded-xl border px-3 text-left text-[26px] ${font === f.id ? "border-indigo-500 ring-2 ring-indigo-100" : "border-slate-200"}`} style={{ fontFamily: f.css, color: ink }}>{text || (kind === "initials" ? "AB" : "Your Name")}</button>)}</div>
      </div>}
      {tab === "draw" && <div className="mt-4">
        <div className="relative">
          <canvas ref={draw} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} className="h-44 w-full touch-none rounded-xl border-2 border-dashed border-slate-300 bg-slate-50" aria-label="Draw here" data-testid="sign-draw" />
          <span className="pointer-events-none absolute bottom-8 left-6 right-6 border-b border-slate-300" aria-hidden />
          {!drew && <span className="pointer-events-none absolute inset-0 grid place-items-center text-sm text-slate-400">Draw with your finger, mouse or pen</span>}
        </div>
        <button type="button" onClick={clear} className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-slate-600"><Eraser size={15} />Clear</button>
      </div>}
      {tab === "upload" && <div className="mt-4">
        <label className="flex h-36 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 text-sm font-semibold text-slate-600">
          {upload ? <img src={upload} alt="Your uploaded signature" className="max-h-24" /> : <><Upload size={20} />Choose a photo of your signature on white paper</>}
          <input type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) fromUpload(f); e.target.value = ""; }} />
        </label>
      </div>}
      <div className="mt-4 flex flex-wrap items-center gap-3 text-sm">
        <span className="font-semibold text-slate-600">Ink</span>
        {["#1e3a8a", "#111827", "#1d4ed8"].map((c) => <button key={c} type="button" onClick={() => setInk(c)} aria-label={`Ink ${c}`} aria-pressed={ink === c} className={`h-7 w-7 rounded-full ring-offset-2 ${ink === c ? "ring-2 ring-indigo-500" : ""}`} style={{ background: c }} />)}
        <label className="ml-auto flex items-center gap-2 text-slate-600"><input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} className="h-4 w-4" />Remember on this device</label>
      </div>
      {err && <p role="alert" className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700">{err}</p>}
      <p className="mt-3 text-xs leading-5 text-slate-500">By selecting Adopt and sign, I agree this is the electronic representation of my {kind === "initials" ? "initials" : "signature"}, the same as a pen-and-ink signature.</p>
      <div className="mt-4 flex gap-2">
        <button type="button" onClick={onCancel} className="h-12 flex-1 rounded-xl border border-slate-300 font-semibold text-slate-700">Cancel</button>
        <button type="button" onClick={() => void done()} className="h-12 flex-1 rounded-xl bg-indigo-700 font-bold text-white" data-testid="sign-adopt">Adopt and sign</button>
      </div>
    </div>
  </div>;
}
