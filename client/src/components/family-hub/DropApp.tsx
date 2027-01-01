// The Drop app (App Store add-on, shared/dropApp.ts): an AirDrop-style file hand-off. Send a
// file from this device and get a code, a QR code, and a link; on the receiving device, type the
// code, scan the QR, or open the link to pull it straight back down. Also lists this account's
// own drops from the last hour ("Waiting for you") as a tap-to-grab shortcut between two of your
// own devices, without retyping a code. A drop lasts an hour and downloading leaves it in place.
import { useEffect, useRef, useState } from "react";
import { Check, Download, Film, Plus, Send } from "lucide-react";
import { IosButton, IosCard, IosCheck, IosEmpty, IosGroup, IosHeader, IosNav, IosPage, IosPill, IosRow, IosSeg, IosTabs } from "@/components/ios/IosKit";

const DROP_ACCENT = { day: "#0E7490", night: "#64D2FF", onNight: "#000000" };
import { DROP_KEEP, DROP_MAX_BYTES, isDropCode } from "@shared/dropApp";
import { useSavedChoice } from "@/lib/useSavedChoice";
import { API_BASE } from "@/lib/queryClient";
import { webOrigin } from "@/lib/nativeApp";

type Props = {
  say: (msg: string) => void;
  /** This account's own A.R.I.S.E. session token (see AuthContext) — the server checks for it as
   *  a Bearer header, not a cookie, so sending a drop and listing "mine" both need it attached.
   *  Receiving (lookup + claim) is deliberately open, no account needed on that side. */
  token: string | null;
};

type SentDrop = { code: string; name: string; size: number; createdAt: string; expiresAt: string };
type ReceivedInfo = { code: string; name: string; size: number; contentType: string; expiresAt: string; claimed?: boolean };

const fmtBytes = (n: number) => n >= 1024 * 1024 ? `${(n / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
const fmtLeft = (iso: string) => {
  const ms = Date.parse(iso) - Date.now();
  if (ms <= 0) return "expired";
  const d = Math.floor(ms / 86_400_000), h = Math.floor(ms / 3_600_000), m = Math.floor((ms % 3_600_000) / 60_000);
  if (d >= 1) return `${d}d ${h - d * 24}h left`;
  return h > 0 ? `${h}h ${m}m left` : `${m}m left`;
};

export default function DropApp({ say, token }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<{ code: string; name: string; size: number; expiresAt: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [mine, setMine] = useState<SentDrop[]>([]);
  // A send that fails shows nothing at all otherwise — no code, no QR, no link — which reads as
  // the app being broken rather than as one upload going wrong. The reason stays on the screen.
  const [sendError, setSendError] = useState("");

  const [codeInput, setCodeInput] = useState("");
  const [lookupBusy, setLookupBusy] = useState(false);
  const [received, setReceived] = useState<ReceivedInfo | null>(null);
  const [receivedError, setReceivedError] = useState("");
  /** The code currently being pulled down ("" when none), so the row that was tapped is the one
   *  that shows "Opening…" rather than every row at once. */
  const [claiming, setClaiming] = useState("");
  const [tab, setTab] = useState<"send" | "received" | "devices">(() => (/\/drop\/|[?&]drop=/.test(window.location.href) ? "received" : "send"));
  const [seg, setSeg] = useState<"photos" | "files" | "recent">("photos");
  const [picked, setPicked] = useState<{ file: File; url: string }[]>([]);
  const [chosen, setChosen] = useState<Set<number>>(new Set());

  // How long a new drop stays up (1 hour, 1 day or 7 days), remembered for next time.
  const [keep, setKeep] = useSavedChoice<string>("drop-keep", "1h", Object.keys(DROP_KEEP));
  const [notifyPick, setNotifyPick] = useSavedChoice<string>("drop-notify", "on", ["on", "off"]);
  const tellDevices = notifyPick === "on";
  // The link opens a plain page the server makes (server/dropApp.ts): no account, no app to load,
  // and pictures, PDFs and Office files show right there.
  const link = (code: string) => `${webOrigin()}/drop/${code}`;

  const loadMine = () => {
    if (!token) return;
    fetch(`${API_BASE}/api/lifehub/drop/mine/list`, { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => r.json()).then((j) => setMine(Array.isArray(j?.drops) ? j.drops : [])).catch(() => {});
  };
  // Kept fresh while the screen is open, so a file sent from a phone turns up on the laptop by
  // itself — without that, this list was whatever existed the moment the screen was opened, and
  // the only way to fetch a just-sent file was to type its code.
  useEffect(() => {
    loadMine();
    if (!token) return;
    const t = setInterval(() => { if (document.visibilityState === "visible") loadMine(); }, 10_000);
    const wake = () => { if (document.visibilityState === "visible") loadMine(); };
    document.addEventListener("visibilitychange", wake);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", wake); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  // A link like /drop/ABC123 (or ?drop=ABC123) opens Drop already looking that code up.
  useEffect(() => {
    const m = window.location.pathname.match(/\/drop\/([A-Za-z2-9]{6})/) || [null, new URLSearchParams(window.location.search).get("drop") || ""];
    const code = String(m[1] || "").toUpperCase();
    if (isDropCode(code)) { setCodeInput(code); lookup(code); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pick = () => inputRef.current?.click();

  // Several at once (Dec 31, 2026): each file is its own drop, one after another; the last one shows its code, and
  // all of them wait under "Yours" on your other devices.
  const upload = async (fileList: FileList | File[] | null) => {
    const list = [...(fileList ?? [])];
    if (list.length > 1) { for (const f of list.slice(0, 10)) await uploadOne(f); if (list.length > 10) say("Sent the first 10. Send the rest in another go."); else say(`${list.length} files sent.`); return; }
    if (list[0]) await uploadOne(list[0]);
  };
  const uploadOne = async (file: File) => {
    const fail = (msg: string) => { setSendError(msg); say(msg); };
    if (!token) { fail("Sign in again to send with Drop."); return; }
    if (file.size > DROP_MAX_BYTES) { fail("Keep a Drop file under 200 MB."); return; }
    setBusy(true);
    setSendError("");
    try {
      const body = await file.arrayBuffer();
      const res = await fetch(`${API_BASE}/api/lifehub/drop/upload`, {
        method: "POST",
        headers: { "Content-Type": file.type || "application/octet-stream", "x-drop-name": encodeURIComponent(file.name), "x-drop-keep": keep, "x-drop-notify": tellDevices ? "on" : "off", Authorization: `Bearer ${token}` },
        body,
      });
      const j = await res.json().catch(() => null);
      if (!res.ok) { fail(j?.message || "Couldn't create that drop."); return; }
      setSent(j); setCopied(false); loadMine();
    } catch {
      fail("Couldn't upload. Check your connection and try again.");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const copyLink = async (code: string) => {
    try { await navigator.clipboard.writeText(link(code)); setCopied(true); say("Link copied."); setTimeout(() => setCopied(false), 2000); }
    catch { say("Couldn't copy — select and copy the link manually."); }
  };

  const lookup = async (codeRaw: string) => {
    const code = codeRaw.toUpperCase().trim();
    setReceivedError("");
    if (!isDropCode(code)) { setReceivedError("Enter the 6-character code."); return; }
    setLookupBusy(true);
    try {
      const res = await fetch(`${API_BASE}/api/lifehub/drop/${code}`);
      const j = await res.json().catch(() => null);
      if (!res.ok) { setReceivedError(j?.message || "That drop couldn't be found."); setReceived(null); return; }
      setReceived(j);
    } catch {
      setReceivedError("Couldn't reach A.R.I.S.E. Check your connection.");
    } finally {
      setLookupBusy(false);
    }
  };

  /** Pull one drop down by its code, whatever found it: a typed code, a scanned QR, a link, or a
   *  tap on this account's own "Sent from this account" list. */
  const grab = async (code: string, fallbackName: string) => {
    setClaiming(code);
    try {
      const res = await fetch(`${API_BASE}/api/lifehub/drop/${code}/claim`, { method: "POST" });
      const j = await res.json().catch(() => null);
      if (!res.ok || !j?.url) { say(j?.message || "Couldn't open that drop."); return; }
      const a = document.createElement("a");
      a.href = j.url; a.download = j.name || fallbackName; a.rel = "noopener";
      document.body.appendChild(a); a.click(); a.remove();
      say("Download started.");
      setReceived((r) => (r && r.code === code ? { ...r, claimed: true } : r));
      // The drop is left on screen rather than cleared: it stays alive for the rest of its hour,
      // so being able to tap Download again (a save that went wrong, a second device) matters.
      loadMine();
    } catch {
      say("Couldn't open that drop. Try again.");
    } finally {
      setClaiming("");
    }
  };

  // Layout C (the owner's pick, Dec 31, 2026): pick several photos or files, they show edge to edge, tick the ones to
  // send, and Send from the floating button. Received has a code to type and what's waiting from your own devices;
  // Devices has how long a file stays and whether your other devices are told.
  const selected = picked.filter((_, i) => chosen.has(i));
  const sendSelected = async () => { if (!selected.length) return; await upload(selected.map((p) => p.file)); setPicked((all) => { all.filter((_, i) => chosen.has(i)).forEach((p) => p.url && URL.revokeObjectURL(p.url)); return all.filter((_, i) => !chosen.has(i)); }); setChosen(new Set()); };
  const addPicked = (list: FileList | null) => { const files = [...(list ?? [])]; if (!files.length) return; const start = picked.length;
    setPicked((all) => [...all, ...files.map((file) => ({ file, url: file.type.startsWith("image/") ? URL.createObjectURL(file) : "" }))]);
    setChosen((c) => new Set([...c, ...files.map((_, i) => start + i)])); };
  const toggle = (i: number) => setChosen((c) => { const n = new Set(c); if (n.has(i)) n.delete(i); else n.add(i); return n; });
  const shownPicked = picked.map((p, i) => ({ p, i })).filter(({ p }) => (seg === "photos" ? /^(image|video)\//.test(p.file.type) : !/^(image|video)\//.test(p.file.type)));

  return <IosPage accent={DROP_ACCENT} testId="drop-app">
    <IosNav title={<h2 style={{ fontSize: 17, fontWeight: 600 }}>Send Files to Your Devices</h2>}
      left={picked.length ? "Cancel" : undefined} onLeft={() => { picked.forEach((p) => p.url && URL.revokeObjectURL(p.url)); setPicked([]); setChosen(new Set()); }}
      right={picked.length ? <button type="button" onClick={() => setChosen(chosen.size === picked.length ? new Set() : new Set(picked.map((_, i) => i)))} style={{ color: "var(--a)", fontWeight: 600 }}>{chosen.size === picked.length ? "None" : "All"}</button> : undefined} />
    <IosTabs value={tab} onChange={setTab} label="Send Files pages" tabs={[{ id: "send", label: "Send", testId: "drop-tab-send" }, { id: "received", label: "Received", testId: "drop-tab-received" }, { id: "devices", label: "Devices", testId: "drop-tab-devices" }]} />
    <input ref={inputRef} type="file" multiple className="hidden" accept={seg === "photos" ? "image/*,video/*" : undefined} onChange={(e) => { addPicked(e.target.files); e.target.value = ""; }} />

    {tab === "send" && <div data-testid="drop-send">
      <div style={{ padding: "12px 16px" }}><IosSeg value={seg} onChange={setSeg} label="What to send" options={[["photos", "Photos"], ["files", "Files"], ["recent", "Recent"]]} /></div>
      {sent && <div className="ios-stack" style={{ paddingBottom: 12 }}><IosCard testId="drop-sent">
        <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
          <img src={`https://api.qrserver.com/v1/create-qr-code/?size=176x176&data=${encodeURIComponent(link(sent.code))}`} alt="QR code for this file" width={96} height={96} style={{ borderRadius: 12, background: "#fff" }} />
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ fontSize: 13, color: "var(--sec)" }}>Code</div>
            <div style={{ fontSize: 30, fontWeight: 700, letterSpacing: ".18em", color: "var(--a)" }} data-testid="drop-code">{sent.code}</div>
            <div style={{ fontSize: 13, color: "var(--sec)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{sent.name} · {fmtBytes(sent.size)} · {fmtLeft(sent.expiresAt)}</div>
          </div>
        </div>
        <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
          <IosPill kind="tint" onClick={() => void copyLink(sent.code)}>{copied ? "Copied" : "Copy Link"}</IosPill>
          <a href={link(sent.code)} target="_blank" rel="noopener" className="ios-pill">Open Page</a>
          <IosPill onClick={() => setSent(null)}>Done</IosPill>
        </div>
      </IosCard></div>}
      {sendError && <p style={{ padding: "0 16px 10px", fontSize: 15, color: "var(--red)" }} data-testid="drop-send-error">{sendError}</p>}
      {seg === "recent" ? (mine.length ? <IosGroup>{mine.map((d) => <IosRow key={d.code} chev={false} title={d.name} sub={`${fmtBytes(d.size)} · ${fmtLeft(d.expiresAt)}`} end={<button type="button" className="ios-pill" onClick={() => void copyLink(d.code)}>{d.code}</button>} />)}</IosGroup>
        : <IosEmpty title="Nothing sent lately">Files you send stay here until they expire.</IosEmpty>)
      : seg === "photos" ? <div className="drop-grid" data-testid="drop-grid">
          <button type="button" className="drop-add" onClick={pick} disabled={busy} data-testid="drop-upload"><Plus size={28} /><span>{busy ? "Sending…" : "Choose Photos"}</span></button>
          {shownPicked.map(({ p, i }) => <button key={i} type="button" className="drop-cell" onClick={() => toggle(i)} aria-pressed={chosen.has(i)} aria-label={p.file.name} data-testid="drop-picked">
            {p.url ? <img src={p.url} alt="" /> : <span className="drop-vid"><Film size={26} /></span>}
            {chosen.has(i) && <span className="drop-tick"><Check size={14} strokeWidth={3} /></span>}
          </button>)}
        </div>
      : <IosGroup>
          <IosRow onClick={pick} chev={false} testId="drop-upload-files" title={<span style={{ color: "var(--a)", display: "inline-flex", alignItems: "center", gap: 10 }}><Plus size={20} />{busy ? "Sending…" : "Choose Files"}</span>} />
          {shownPicked.map(({ p, i }) => <IosRow key={i} onClick={() => toggle(i)} chev={false} lead={<IosCheck on={chosen.has(i)} label={p.file.name} />} title={p.file.name} sub={fmtBytes(p.file.size)} />)}
        </IosGroup>}
      {!picked.length && seg !== "recent" && <p style={{ padding: "12px 32px 0", fontSize: 13, color: "var(--sec)" }}>Send to anyone with a code, a QR code or a link. They don't need an Arise account: the link opens the picture or document in their browser, ready to view or download until it expires.</p>}
      {selected.length > 0 && <div className="ios-float"><button type="button" onClick={() => void sendSelected()} disabled={busy} data-testid="drop-send-float"><Send size={18} />{busy ? "Sending…" : `Send ${selected.length}`}</button></div>}
    </div>}

    {tab === "received" && <div data-testid="drop-received">
      <IosHeader>Enter a code</IosHeader>
      <div style={{ display: "flex", gap: 8, padding: "0 16px" }}>
        <input value={codeInput} onChange={(e) => setCodeInput(e.target.value.toUpperCase().slice(0, 6))} placeholder="ABC123" maxLength={6} aria-label="Code"
          style={{ flex: 1, minWidth: 0, height: 48, borderRadius: 12, background: "var(--card)", border: 0, padding: "0 14px", fontSize: 22, fontWeight: 700, letterSpacing: ".18em", color: "var(--label)" }} data-testid="drop-code-input" />
        <IosButton onClick={() => lookup(codeInput)} disabled={lookupBusy} style={{ width: 96, height: 48 }}>{lookupBusy ? "…" : "Find"}</IosButton>
      </div>
      {receivedError && <p style={{ padding: "8px 16px 0", fontSize: 15, color: "var(--red)" }}>{receivedError}</p>}
      {received && <IosGroup style={{ marginTop: 12 }}><IosRow title={received.name} sub={`${fmtBytes(received.size)} · ${fmtLeft(received.expiresAt)}${received.claimed ? " · picked up once, still here" : ""}`}
        end={<button type="button" className="ios-pill is-fill" onClick={() => grab(received.code, received.name)} disabled={!!claiming} data-testid="drop-download">{claiming === received.code ? "Opening…" : "Download"}</button>} /></IosGroup>}
      <IosHeader>Waiting for you</IosHeader>
      {mine.length ? <IosGroup>{mine.map((d) => <button key={d.code} type="button" className="ios-row has-sub" onClick={() => grab(d.code, d.name)} disabled={!!claiming} data-testid={`drop-mine-${d.code}`}>
        <span className="ios-row-body"><span className="ios-row-text"><span className="ios-row-title" style={{ display: "block" }}>{d.name}</span><span className="ios-row-sub" style={{ display: "block" }}>{fmtBytes(d.size)} · {fmtLeft(d.expiresAt)} · {d.code}</span></span>
          <span className="ios-row-end" style={{ color: "var(--a)" }}>{claiming === d.code ? "Opening…" : <Download size={18} />}</span></span></button>)}</IosGroup>
        : <IosEmpty title="Nothing waiting">Files sent from your other devices show up here by themselves. Tap one to download it, no code needed.</IosEmpty>}
    </div>}

    {tab === "devices" && <div data-testid="drop-devices">
      <IosHeader>Keep each file for</IosHeader>
      <div style={{ padding: "0 16px" }}><IosSeg value={keep} onChange={setKeep} label="Keep it for" options={Object.entries(DROP_KEEP).map(([k, v]) => [k, v.label] as [string, string])} /></div>
      <IosGroup style={{ marginTop: 16 }}>
        <label className="ios-row has-sub"><span className="ios-row-body"><span className="ios-row-text"><span className="ios-row-title" style={{ display: "block" }}>Tell my other devices</span><span className="ios-row-sub" style={{ display: "block", whiteSpace: "normal" }}>A notification on your other phones and computers when a file is waiting</span></span>
          <input type="checkbox" checked={tellDevices} onChange={(e) => setNotifyPick(e.target.checked ? "on" : "off")} className="drop-switch" data-testid="drop-notify" aria-label="Tell my other devices it's waiting" /></span></label>
      </IosGroup>
      <p style={{ padding: "8px 32px 0", fontSize: 13, color: "var(--sec)" }}>Sign in to Arise on your other devices with the same account and files you send show up under Received there. Up to 200 MB a file.</p>
    </div>}
    <style>{`.ios .drop-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:2px}.ios .drop-cell,.ios .drop-add{position:relative;aspect-ratio:1;overflow:hidden;background:var(--card)}.ios .drop-cell img{width:100%;height:100%;object-fit:cover;display:block}.ios .drop-add{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;color:var(--a);font-size:13px;font-weight:600}.ios .drop-vid{display:grid;place-items:center;width:100%;height:100%;color:var(--sec)}.ios .drop-tick{position:absolute;right:6px;bottom:6px;width:24px;height:24px;border-radius:50%;background:var(--a);color:var(--ona);display:grid;place-items:center;box-shadow:0 0 0 2px #fff}.ios .drop-cell[aria-pressed=false]{opacity:.92}.ios .drop-switch{appearance:none;-webkit-appearance:none;width:51px;height:31px;border-radius:16px;background:var(--fill);position:relative;flex:none;transition:background .2s;cursor:pointer}.ios .drop-switch::after{content:"";position:absolute;top:2px;left:2px;width:27px;height:27px;border-radius:50%;background:#fff;box-shadow:0 3px 8px rgba(0,0,0,.15);transition:left .2s}.ios .drop-switch:checked{background:#34c759}.ios .drop-switch:checked::after{left:22px}`}</style>
  </IosPage>;
}
