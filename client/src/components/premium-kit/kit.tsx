// Small pieces shared by the Dec 20, 2026 premium plugins (Arise Forms, PDF, Scan, Read Later, Bookings and Quit
// Coach): a toast, a bottom sheet, a switch, a segmented control, saving a file, and a tiny IndexedDB store for what
// stays on this device (PDFs and scans can be far bigger than an account's app data). Colours: pk.css.
import "./pk.css";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { X } from "lucide-react";

export function useToast() {
  const [text, setText] = useState("");
  const t = useRef<ReturnType<typeof setTimeout> | null>(null);
  const say = useCallback((m: string) => { setText(m); if (t.current) clearTimeout(t.current); t.current = setTimeout(() => setText(""), 4200); }, []);
  useEffect(() => () => { if (t.current) clearTimeout(t.current); }, []);
  const node = text ? <div role="status" aria-live="polite" className="pk-toast fixed inset-x-0 bottom-24 z-[90] mx-auto w-fit max-w-[92%] rounded-2xl px-4 py-3 text-sm font-semibold shadow-lg sm:bottom-8" data-testid="pk-toast">{text}</div> : null;
  return { say, node };
}

/** A sheet over the app: from the bottom on a phone, centred on a computer. Escape or the backdrop closes it. */
export function Sheet({ title, onClose, children, wide, testId }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean; testId?: string }) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);
  return <div className="kb-sheet fixed inset-0 z-[85] flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label={title} data-testid={testId}>
    <div className="pk-sheet-back absolute inset-0" onClick={onClose} />
    <div className={`pk-sheet relative max-h-[88vh] w-full overflow-y-auto rounded-t-3xl p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl sm:rounded-3xl ${wide ? "sm:max-w-2xl" : "sm:max-w-lg"}`}>
      <div className="mb-4 flex items-center gap-3">
        <h2 className="min-w-0 flex-1 truncate text-lg font-black">{title}</h2>
        <button type="button" className="pk-icon-btn" onClick={onClose} aria-label="Close"><X className="h-5 w-5" /></button>
      </div>
      {children}
    </div>
  </div>;
}

export function Toggle({ on, onChange, label, testId }: { on: boolean; onChange: (v: boolean) => void; label: string; testId?: string }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} className="pk-toggle" onClick={() => onChange(!on)} data-testid={testId} />;
}

export function Seg<T extends string>({ value, options, onChange, label }: { value: T; options: readonly { id: T; label: ReactNode }[]; onChange: (v: T) => void; label: string }) {
  return <div className="pk-seg" role="group" aria-label={label}>
    {options.map((o) => <button key={o.id} type="button" aria-pressed={value === o.id} onClick={() => onChange(o.id)} data-testid={`seg-${o.id}`}>{o.label}</button>)}
  </div>;
}

/** The app's own header: its icon, name and a line under it, with buttons on the right. */
export function AppHead({ icon, title, sub, right }: { icon: ReactNode; title: string; sub?: ReactNode; right?: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-3">
    <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-white shadow-sm" style={{ background: "linear-gradient(135deg, var(--pk-accent), color-mix(in srgb, var(--pk-accent) 70%, #000))" }}>{icon}</span>
    <div className="min-w-[10rem] flex-1"><h1 className="truncate text-2xl font-black tracking-tight">{title}</h1>{sub && <p className="pk-sub line-clamp-2 text-sm">{sub}</p>}</div>
    {right && <div className="flex shrink-0 flex-wrap items-center gap-2">{right}</div>}
  </div>;
}

export function Empty({ icon, title, text, action }: { icon: ReactNode; title: string; text: string; action?: ReactNode }) {
  return <div className="pk-card flex flex-col items-center px-6 py-10 text-center">
    <span className="pk-icon mb-3 h-14 w-14">{icon}</span>
    <p className="text-lg font-black">{title}</p>
    <p className="pk-sub mt-1 max-w-sm text-sm">{text}</p>
    {action && <div className="mt-5 flex flex-wrap justify-center gap-2">{action}</div>}
  </div>;
}

/** Saves a file: the share sheet on a phone that can share files (so it can go to Files, Mail or another app),
 *  otherwise a download. */
export async function saveOrShare(blob: Blob, name: string): Promise<"shared" | "saved" | "cancelled"> {
  const file = typeof File !== "undefined" ? new File([blob], name, { type: blob.type }) : null;
  const touch = typeof navigator !== "undefined" && (navigator.maxTouchPoints || 0) > 0;
  if (touch && file && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return "shared"; }
    catch (e: any) { if (e?.name === "AbortError") return "cancelled"; }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
  return "saved";
}

export async function copyText(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch {
    try {
      const t = document.createElement("textarea"); t.value = text; t.style.position = "fixed"; t.style.opacity = "0"; document.body.appendChild(t); t.select();
      const ok = document.execCommand("copy"); t.remove(); return ok;
    } catch { return false; }
  }
}

/** A file name that's safe on every system: letters, digits, spaces, dots, dashes and underscores. */
export const safeName = (name: string, ext: string) => `${(name.replace(/\.[a-z0-9]{2,4}$/i, "").replace(/[^\p{L}\p{N} ._-]+/gu, " ").replace(/\s+/g, " ").trim() || "Document").slice(0, 80)}.${ext}`;

export const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

/** The hub this is open in. */
export const hereHub = (): "life" | "work" => (/^#\/(workhub|teacher-hub)/.test(window.location.hash) || /[?&]hub=work\b/.test(window.location.hash) ? "work" : "life");

// ─── On this device: a small IndexedDB store, one per app ────────────────────
const dbs = new Map<string, Promise<IDBDatabase>>();
function db(name: string): Promise<IDBDatabase> {
  if (!dbs.has(name)) dbs.set(name, new Promise((ok, bad) => {
    if (typeof indexedDB === "undefined") return bad(new Error("This browser can't keep files."));
    const r = indexedDB.open(`arise-${name}`, 1);
    r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains("kv")) r.result.createObjectStore("kv"); };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => { dbs.delete(name); bad(r.error || new Error("This browser can't keep files.")); };
  }));
  return dbs.get(name)!;
}
const run = async <T,>(name: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
  const d = await db(name);
  return new Promise((ok, bad) => {
    const tx = d.transaction("kv", mode); const req = fn(tx.objectStore("kv"));
    req.onsuccess = () => ok(req.result); req.onerror = () => bad(req.error);
    tx.onabort = () => bad(tx.error || new Error("That didn't save. Your device may be out of space."));
  });
};
/** Values kept on this device under one app's name, by key. */
export const deviceStore = (app: string) => ({
  get: <T,>(key: string) => run<T | undefined>(app, "readonly", (s) => s.get(key)),
  set: (key: string, value: unknown) => run(app, "readwrite", (s) => s.put(value, key)).then(() => undefined),
  del: (key: string) => run(app, "readwrite", (s) => s.delete(key)).then(() => undefined),
  keys: () => run<IDBValidKey[]>(app, "readonly", (s) => s.getAllKeys()).then((k) => k.map(String)),
});

export const fmtBytes = (n: number) => (n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${Math.round(n / 1024)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);
export const ago = (iso: string) => {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return "just now"; if (s < 3600) return `${Math.floor(s / 60)} min ago`; if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)} d ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric", year: new Date(iso).getFullYear() === new Date().getFullYear() ? undefined : "numeric" });
};

/** Calls this site's server, signed in when there's a token. Throws the server's own words on failure. */
export async function kitApi<T>(token: string | null, path: string, init: RequestInit = {}): Promise<T> {
  const { API_BASE } = await import("@/lib/queryClient");
  let r: Response;
  try { r = await fetch(`${API_BASE}${path}`, { ...init, headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(init.headers || {}) } }); }
  catch { throw new Error("You're offline. Check your connection and try again."); }
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(body?.message || "That didn't work. Try again."), { status: r.status });
  return body as T;
}

/** A QR code for a link, drawn as SVG. */
export function QrCode({ text, size = 168 }: { text: string; size?: number }) {
  const [svg, setSvg] = useState("");
  useEffect(() => { let alive = true; import("@shared/pro/qr").then((m) => { if (alive) setSvg(m.qrSvg(text, "M", { margin: 2 })); }).catch(() => {}); return () => { alive = false; }; }, [text]);
  return <div className="rounded-2xl bg-white p-2" style={{ width: size, height: size }} aria-label="QR code" role="img" dangerouslySetInnerHTML={{ __html: svg.replace(/width="\d+" height="\d+"/, `width="${size - 16}" height="${size - 16}"`) }} />;
}

/** Arise PDF's and Scan's files in the person's account (server/cloudFiles.ts), so they're on every device. */
export type CloudFile = { name: string; size: number; at: string; type: string; meta: any };
export function cloudFiles(app: "pdf" | "scan", token: string | null) {
  const base = `/api/cloud-files/${app}`;
  const url = async (p = "") => `${(await import("@/lib/queryClient")).API_BASE}${base}${p}`;
  const auth: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
  return {
    list: () => kitApi<{ files: CloudFile[]; usedBytes: number; limitBytes: number }>(token, base),
    async put(name: string, blob: Blob, meta: unknown = null) {
      const r = await fetch(await url(`/${name}`), { method: "PUT", headers: { ...auth, "Content-Type": blob.type || "application/octet-stream", "X-File-Meta": encodeURIComponent(JSON.stringify(meta)) }, body: blob });
      if (!r.ok) throw Object.assign(new Error((await r.json().catch(() => ({})))?.message || "That didn't save to your account."), { status: r.status });
    },
    async get(name: string): Promise<Blob> {
      const r = await fetch(await url(`/${name}`), { headers: auth });
      if (!r.ok) throw new Error("That file couldn't be downloaded.");
      return r.blob();
    },
    del: (names: string[]) => (names.length ? kitApi(token, `${base}/delete`, { method: "POST", body: JSON.stringify({ names }) }) : Promise.resolve(null)),
  };
}
