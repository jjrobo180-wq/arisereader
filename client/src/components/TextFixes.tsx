// Text fixes in the app (shared/textFixes.ts): every copy of the app, the website and the iPhone apps, shows the
// admin's corrections in place of the words they replace. For an admin: Fix words in the admin console's Releases
// starts it (startFixWords), then tap any words, type what they should say, Save; Done or × ends it. It's text only:
// nothing here can add code or change what the app does. No button floats on the pages any more (the owner, Jan 1,
// 2027: "I want this removed").
import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { API_BASE } from "@/lib/queryClient";
import { fixMap, fixText, type TextFix } from "@shared/textFixes";

const CACHE = "arise-text-fixes-v1";
const START = "arise:fix-words";
/** Start fixing words on the pages (the admin console's Fix words button). */
export function startFixWords() { window.dispatchEvent(new Event(START)); }
let fixes = new Map<string, string>();
/** Each changed piece of text keeps what it said before, so it can be fixed again or put back. */
const original = new WeakMap<Node, string>();
let observer: MutationObserver | null = null;

const ours = (n: Node | null) => !!(n && (n as Element).closest ? (n as Element).closest("[data-tf-ui]") : n?.parentElement?.closest("[data-tf-ui]"));
function fixNode(n: Node) {
  if (n.nodeType === 3) {
    const v = n.nodeValue || "";
    const was = original.get(n);
    // React (or anything) set new words: forget the old ones.
    const base = was !== undefined && fixText(was, fixes) === v ? was : v;
    const next = fixText(base, fixes);
    if (next !== v && !ours(n.parentElement)) { original.set(n, base); n.nodeValue = next; }
    else if (was !== undefined && base === v) original.delete(n);
  } else if (n.nodeType === 1) {
    const el = n as HTMLElement;
    if (el.hasAttribute("data-tf-ui")) return;
    for (const attr of ["placeholder", "title", "aria-label"]) {
      const v = el.getAttribute(attr);
      if (v) { const next = fixText(v, fixes); if (next !== v) el.setAttribute(attr, next); }
    }
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    let c: Node | null;
    while ((c = w.nextNode())) {
      if (c.nodeType === 1) { if ((c as Element).hasAttribute("data-tf-ui")) continue; const e = c as HTMLElement; for (const attr of ["placeholder", "title", "aria-label"]) { const v = e.getAttribute(attr); if (v) { const next = fixText(v, fixes); if (next !== v) e.setAttribute(attr, next); } } }
      else fixNode(c);
    }
  }
}
function applyAll() {
  if (typeof document === "undefined" || !document.body) return;
  if (!fixes.size) return;
  fixNode(document.body);
  if (!observer) {
    observer = new MutationObserver((list) => {
      for (const m of list) {
        if (m.type === "characterData") fixNode(m.target);
        else m.addedNodes.forEach((n) => fixNode(n));
      }
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  }
}
function applyFixes(list: TextFix[]) { fixes = fixMap(list); try { localStorage.setItem(CACHE, JSON.stringify(list)); } catch { /* private mode */ } applyAll(); }

/** The words at a point on the screen, and the text they belong to. */
function wordsAt(x: number, y: number): Node | null {
  const d: any = document;
  let n: Node | null = null;
  if (d.caretRangeFromPoint) n = d.caretRangeFromPoint(x, y)?.startContainer ?? null;
  else if (d.caretPositionFromPoint) n = d.caretPositionFromPoint(x, y)?.offsetNode ?? null;
  if (n && n.nodeType === 3 && (n.nodeValue || "").trim() && !ours(n.parentElement)) return n;
  return null;
}

export default function TextFixes() {
  const { user, token } = useAuth();
  const [on, setOn] = useState(false);
  // Hidden until the admin starts it from the admin console.
  const [hidden, setHidden] = useState(true);
  const [pick, setPick] = useState<{ node: Node; from: string; to: string } | null>(null);
  const [list, setList] = useState<TextFix[]>([]);
  const [showList, setShowList] = useState(false);
  const [note, setNote] = useState("");
  const onRef = useRef(on); onRef.current = on;

  // Everyone: the saved fixes right away (from this device), then the newest from the server.
  useEffect(() => {
    try { const c = JSON.parse(localStorage.getItem(CACHE) || "[]"); if (Array.isArray(c) && c.length) { setList(c); applyFixes(c); } } catch { /* none yet */ }
    fetch(`${API_BASE}/api/text-fixes`).then((r) => (r.ok ? r.json() : null)).then((d) => { if (d && Array.isArray(d.fixes)) { setList(d.fixes); applyFixes(d.fixes); } }).catch(() => {});
  }, []);

  useEffect(() => { const go = () => { setHidden(false); setOn(true); setPick(null); setNote("Tap any words to fix them."); }; window.addEventListener(START, go); return () => window.removeEventListener(START, go); }, []);
  const stop = () => { setOn(false); setPick(null); setShowList(false); setNote(""); setHidden(true); };

  // The admin's picking: a tap on words opens the fix box instead of doing what the tap would do.
  useEffect(() => {
    if (!on) return;
    const click = (e: MouseEvent) => {
      if (ours(e.target as Node)) return;
      const n = wordsAt(e.clientX, e.clientY);
      e.preventDefault(); e.stopPropagation();
      if (!n) { setNote("Tap right on the words you want to change."); return; }
      const from = (original.get(n) ?? n.nodeValue ?? "").replace(/\s+/g, " ").trim();
      setPick({ node: n, from, to: fixes.get(from) ?? from });
    };
    document.addEventListener("click", click, true);
    document.body.classList.add("tf-picking");
    return () => { document.removeEventListener("click", click, true); document.body.classList.remove("tf-picking"); };
  }, [on]);

  if (!user?.isAdmin || hidden) return null;
  const send = async (method: "POST" | "DELETE", body: object) => {
    const r = await fetch(`${API_BASE}/api/admin/text-fixes`, { method, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { setNote(d.message || "That didn't save."); return null; }
    setList(d.fixes); applyFixes(d.fixes); return d.fixes as TextFix[];
  };
  const saveFix = async () => {
    if (!pick) return;
    const done = await send("POST", { from: pick.from, to: pick.to });
    if (done) {
      // Put back the words here first, so the new fix (or none) shows at once.
      const v = original.get(pick.node); if (v !== undefined) { pick.node.nodeValue = v; original.delete(pick.node); }
      fixNode(pick.node);
      setNote(pick.to.trim() && pick.to.trim() !== pick.from ? "Fixed for everyone." : "Put back as it was."); setPick(null);
    }
  };
  const remove = async (from: string) => {
    if (await send("DELETE", { from })) {
      // Pieces showing that fix go back to their own words.
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n: Node | null;
      while ((n = w.nextNode())) { const v = original.get(n); if (v !== undefined && v.replace(/\s+/g, " ").trim() === from) { n.nodeValue = v; original.delete(n); } }
      setNote("Taken out.");
    }
  };

  const btn = "min-h-10 rounded-xl px-3 text-[13px] font-bold";
  return (
    <div data-tf-ui="" className="fixed bottom-3 left-3 z-[2147483000] flex max-w-[calc(100vw-1.5rem)] flex-col items-start gap-2 font-sans" style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}>
      <style>{`body.tf-picking *:not([data-tf-ui] *){cursor:text!important} body.tf-picking :not([data-tf-ui] *):hover{outline:1px dashed #7c3aed}`}</style>
      {pick && (
        <div className="w-[min(380px,calc(100vw-1.5rem))] rounded-2xl bg-white p-4 text-slate-900 shadow-2xl ring-1 ring-black/10" role="dialog" aria-label="Fix these words" data-testid="text-fix-box">
          <p className="text-[12px] font-bold uppercase tracking-wide text-slate-500">These words, everywhere in the app</p>
          <p className="mt-1 rounded-lg bg-slate-100 px-2.5 py-1.5 text-[14px] [overflow-wrap:anywhere]">{pick.from}</p>
          <label className="mt-3 block text-[13px] font-bold" htmlFor="tf-to">Show instead</label>
          <textarea id="tf-to" rows={2} maxLength={600} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-[15px]" value={pick.to} onChange={(e) => setPick({ ...pick, to: e.target.value })} autoFocus />
          <p className="mt-1 text-[12px] text-slate-500">Leave it as it was to take the fix out.</p>
          <div className="mt-3 flex justify-end gap-2">
            <button type="button" className={`${btn} text-slate-600 hover:bg-slate-100`} onClick={() => setPick(null)}>Cancel</button>
            <button type="button" className={`${btn} bg-violet-600 text-white hover:bg-violet-700`} onClick={() => void saveFix()} data-testid="text-fix-save">Save</button>
          </div>
        </div>
      )}
      {showList && (
        <div className="max-h-[50vh] w-[min(380px,calc(100vw-1.5rem))] overflow-y-auto rounded-2xl bg-white p-3 text-slate-900 shadow-2xl ring-1 ring-black/10" data-testid="text-fix-list">
          <p className="px-1 pb-2 text-[13px] font-bold">Words you've fixed ({list.length})</p>
          {!list.length ? <p className="px-1 pb-1 text-[13px] text-slate-500">None yet.</p> : (
            <ul className="space-y-1.5">{[...list].reverse().map((f) => (
              <li key={f.from} className="flex items-start gap-2 rounded-xl bg-slate-50 px-2.5 py-2 text-[13px]">
                <span className="min-w-0 flex-1 [overflow-wrap:anywhere]"><s className="text-slate-500">{f.from}</s><br />{f.to}</span>
                <button type="button" className="shrink-0 rounded-lg px-2 py-1 text-[12px] font-bold text-red-600 hover:bg-red-50" onClick={() => void remove(f.from)}>Take out</button>
              </li>
            ))}</ul>
          )}
        </div>
      )}
      {note && <p className="rounded-xl bg-slate-900 px-3 py-2 text-[13px] text-white shadow-lg" role="status">{note}</p>}
      <div className="flex flex-wrap gap-1.5 rounded-2xl bg-slate-900/95 p-1.5 shadow-xl">
        <button type="button" className={`${btn} bg-violet-500 text-white`} onClick={stop} data-testid="text-fix-toggle">Done fixing</button>
        {on && <button type="button" className={`${btn} bg-white/10 text-white hover:bg-white/20`} onClick={() => setShowList(!showList)}>{showList ? "Hide list" : `All fixes (${list.length})`}</button>}
        <button type="button" aria-label="Stop fixing words" className={`${btn} bg-white/10 px-2.5 text-white/70 hover:bg-white/20`} onClick={stop} data-testid="text-fix-close">×</button>
      </div>
    </div>
  );
}
