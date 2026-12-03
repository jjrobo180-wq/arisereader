// Locked documents in Arise Docs (Dec 2, 2026, from Arise Notes): a locked document is encrypted on this device
// before it's saved, so nobody else can read it, not even Arise. It's the same password as locked notes in
// Arise Notes (one password for both), the same encryption (pagesLock.ts: AES-GCM 256, PBKDF2) and, on the
// iPhone, Face ID. Unlocking one opens them all for 10 minutes away, or until Lock now.
//
// The editor works on the plain document in memory; every change is sealed again before it's saved, so the
// server, the offline backup and version history only ever hold the sealed copy.
import { useCallback, useEffect, useRef, useState } from "react";
import { Fingerprint, KeyRound, Lock } from "lucide-react";
import { cleanDoc, type DocContent } from "@shared/office/docModel";
import type { Vault } from "@shared/arisePages";
import { pagesSyncFor } from "@/components/arise-notes/pages/pagesSync";
import { currentKey, faceIdAvailable, faceIdForget, faceIdLoad, faceIdSave, lockNow, makeVault, onLockChange, openText, rememberKey, sealText, unlockVault } from "@/components/arise-notes/pages/pagesLock";
import { Dialog, btnGhost, btnPrimary, field } from "./officeUi";

type Raw = { content: DocContent | null; setContent: (u: DocContent | ((p: DocContent) => DocContent)) => void; flush: () => Promise<unknown> | unknown };

/** The notes password (it lives in Arise Notes' settings). Only looked up once a lock is wanted. */
export function useVault(userId: number | undefined, wanted: boolean) {
  // undefined: not known yet. "No password yet" is only believed once the server has answered, so a phone
  // that's offline never makes a second password that would clash with the real one.
  const [vault, setVault] = useState<Vault | null | undefined>(undefined);
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    if (!wanted || !userId) return;
    const sync = pagesSyncFor(userId);
    return sync.subscribe((s) => { setVault(s.settings.vault ?? (s.state === "synced" ? null : undefined)); setOffline(!s.settings.vault && (s.state === "offline" || s.state === "error")); });
  }, [userId, wanted]);
  const save = (v: Vault) => { if (!userId) return; const sync = pagesSyncFor(userId); sync.saveSettings({ ...sync.getSettings(), vault: v }); };
  return { vault, save, offline };
}

export const isLockedDoc = (c: DocContent | null | undefined) => !!c?.locked;

/** The document, opened when it's locked: reads and writes the plain copy, saves the sealed one. */
export function useDocLock<R extends Raw>(raw: R, vault: Vault | null | undefined) {
  const sealed = raw.content?.locked;
  const [plain, setPlain] = useState<DocContent | null>(null);
  const plainRef = useRef<DocContent | null>(null);
  const keyRef = useRef<CryptoKey | null>(null);
  const wrote = useRef<unknown>(null);
  const openVault = useRef<Vault | null>(null);
  const closing = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [, tick] = useState(0);
  useEffect(() => onLockChange(() => tick((n) => n + 1)), []);
  const key = vault ? currentKey(vault) : null;

  const put = (c: DocContent | null) => { plainRef.current = c; setPlain(c); };
  // Open it when the key is here (or again, when another device saved a newer sealed copy).
  useEffect(() => {
    if (!sealed || !key || sealed === wrote.current) return;
    let alive = true;
    openText(key, sealed).then((t) => { if (alive) { keyRef.current = key; openVault.current = vault!; put(cleanDoc(JSON.parse(t))); } }).catch(() => {});
    return () => { alive = false; };
  }, [sealed, key]);

  const sealNow = useCallback(async () => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    const k = keyRef.current, c = plainRef.current;
    if (!k || !c) return;
    const { locked: _l, ...rest } = c;
    const cipher = await sealText(k, JSON.stringify(rest));
    const next = cleanDoc({ locked: cipher });
    wrote.current = next.locked;
    raw.setContent(next);
  }, [raw]);
  // The key went away (Lock now, or 10 minutes away): seal what's here, then close it.
  const stillOpen = !!openVault.current && !!currentKey(openVault.current);
  useEffect(() => {
    if (sealed && plain && !stillOpen && !closing.current) { closing.current = true; void sealNow().then(() => { keyRef.current = null; put(null); closing.current = false; }); }
  }, [sealed, plain, stillOpen, sealNow]);

  /** Lock this document (the key comes from PasswordDialog). */
  const lock = async (k: CryptoKey, v: Vault, c: DocContent) => { keyRef.current = k; openVault.current = v; put(c); await sealNow(); await raw.flush(); };
  /** Take the lock off: it's saved plain again. */
  const unlockForGood = async () => { const c = plainRef.current; if (!c) return; const { locked: _l, ...rest } = c; if (timer.current) clearTimeout(timer.current); wrote.current = null; put(null); raw.setContent(rest); await raw.flush(); };
  if (!sealed) return { doc: raw, shut: false as const, sealNow: async () => {}, lock, unlockForGood };
  const setContent = (u: DocContent | ((p: DocContent) => DocContent)) => {
    const prev = plainRef.current;
    if (!prev) return;
    const next = typeof u === "function" ? u(prev) : u;
    if (next.locked) { put(null); wrote.current = null; raw.setContent(next); return; } // an older sealed version put back
    put(next);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void sealNow(), 500);
  };
  const doc = { ...raw, content: plain, setContent, flush: async () => { await sealNow(); return raw.flush(); } } as R;
  return { doc, shut: !plain, sealNow, lock, unlockForGood };
}

/** Make the notes password (it's the first lock), or type it. Calls back with the key. */
export function PasswordDialog({ vault, userId, making, onKey, onClose }: { vault: Vault | null; userId: number; making: boolean; onKey: (k: CryptoKey, v: Vault) => void; onClose: () => void }) {
  const [pw, setPw] = useState(""), [again, setAgain] = useState(""), [hint, setHint] = useState("");
  const [face, setFace] = useState(faceIdAvailable());
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [tries, setTries] = useState(0);
  const tryFace = async () => {
    if (!vault) return;
    const k = await faceIdLoad(userId);
    if (!k) return;
    try { if ((await openText(k, vault.check)) === "arise-notes-vault-v1") { rememberKey(k, vault); onKey(k, vault); return; } } catch { /* fall through */ }
    await faceIdForget(userId);
    setError("Face ID needs the password once more. Type it to turn Face ID back on.");
  };
  useEffect(() => { if (!making && faceIdAvailable()) void tryFace(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const go = async () => {
    setError("");
    if (making) {
      if (pw.length < 6) return setError("Use at least 6 characters.");
      if (pw !== again) return setError("The two passwords don't match.");
      if (hint && pw.toLowerCase().includes(hint.toLowerCase())) return setError("The hint can't contain the password.");
      setBusy(true);
      try { const r = await makeVault(pw, hint); rememberKey(r.key, r.vault); if (face) await faceIdSave(userId, r.key); onKey(r.key, r.vault); }
      catch { setError("Something went wrong. Try again."); } finally { setBusy(false); }
      return;
    }
    if (!vault) return;
    setBusy(true);
    const k = await unlockVault(vault, pw);
    setBusy(false);
    if (!k) { setTries((n) => n + 1); return setError(tries >= 1 && vault.hint ? `That's not it. Hint: ${vault.hint}` : "That's not the password."); }
    rememberKey(k, vault);
    if (faceIdAvailable()) await faceIdSave(userId, k);
    onKey(k, vault);
  };
  return <Dialog title={making ? "Make a password for locked documents" : "Locked document"} onClose={onClose} testId="docs-lock-password"
    footer={<><button type="button" className={btnGhost} onClick={onClose}>Cancel</button><button type="submit" form="docs-lock-form" className={btnPrimary} disabled={busy || !pw}>{busy ? "One moment…" : making ? "Make password and lock" : "Unlock"}</button></>}>
    <form id="docs-lock-form" className="space-y-3" onSubmit={(e) => { e.preventDefault(); void go(); }}>
      {making ? <>
        <p className="text-sm leading-relaxed text-slate-600">One password locks your documents and your locked notes in Arise Notes. They're encrypted on this device before they're saved, so nobody else can read them, not even Arise.</p>
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900"><b>If you forget it, locked documents can't be opened.</b> Arise can't reset it, so add a hint.</p>
        <input className={field} type="password" autoComplete="new-password" autoFocus placeholder="Password" value={pw} onChange={(e) => setPw(e.target.value)} data-testid="docs-lock-pw" />
        <input className={field} type="password" autoComplete="new-password" placeholder="Type it again" value={again} onChange={(e) => setAgain(e.target.value)} />
        <input className={field} placeholder="Hint (optional)" value={hint} onChange={(e) => setHint(e.target.value)} maxLength={80} />
        {faceIdAvailable() && <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={face} onChange={(e) => setFace(e.target.checked)} />Unlock with Face ID on this iPhone</label>}
      </> : <>
        <p className="text-sm text-slate-600">Type the password for your locked documents and notes.</p>
        <input className={field} type="password" autoComplete="current-password" autoFocus placeholder="Password" value={pw} onChange={(e) => setPw(e.target.value)} data-testid="docs-unlock-pw" />
        {faceIdAvailable() && <button type="button" className={`${btnGhost} w-full`} onClick={() => void tryFace()}><Fingerprint size={16} className="mr-1.5 inline" />Use Face ID</button>}
      </>}
      {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700" role="alert">{error}</p>}
    </form>
  </Dialog>;
}

/** What a locked, closed document shows: its name and one Unlock button. */
export function LockedScreen({ name, onUnlock, onBack, waiting }: { name: string; onUnlock: () => void; onBack: () => void; waiting: boolean }) {
  return <div className="flex h-full min-h-[60vh] flex-col items-center justify-center gap-4 bg-[#f1f3f4] px-6 text-center text-slate-700" data-testid="docs-locked">
    <span className="inline-flex h-16 w-16 items-center justify-center rounded-2xl bg-white shadow-sm ring-1 ring-slate-200"><Lock size={28} className="text-slate-600" /></span>
    <div><p className="text-lg font-extrabold text-slate-900">{name}</p><p className="text-sm">This document is locked.</p></div>
    <button type="button" onClick={onUnlock} disabled={waiting} className="inline-flex h-11 items-center gap-2 rounded-xl bg-slate-900 px-5 text-sm font-bold text-white disabled:opacity-60" data-testid="docs-unlock"><KeyRound size={16} />{waiting ? "One moment…" : "Unlock"}</button>
    <button type="button" onClick={onBack} className="text-sm font-semibold text-slate-500 underline">Back to files</button>
  </div>;
}

export { lockNow };
