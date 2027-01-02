// Kindle Fridge Screen › Connect (the owner, Jan 2, 2027): the phone side of server/kindleLink.ts.
//   Sign-in & people: this account's Kindles, who's on each, a PIN for me, "Show me" settings, rename, remove.
//   Announce: a message that shows huge on the Kindle (also from Siri: "Announce on the Kindle").
//   Photos: pick one; it shows full screen on the Kindle, then as a card.
//   Camera: a snapshot address (Home Assistant Cloud, a cloud camera link); the Kindle shows the latest still.
//   Home buttons: up to 8 buttons that call a web address (Home Assistant, IFTTT), pressed on the Kindle.
// Addresses are sent once and kept encrypted on the server; they come back masked. LifeHub and FamilyHub only for
// Photos, Camera and Home buttons (WorkHub's Kindle hangs where anyone reads it).
import { useEffect, useRef, useState } from "react";
import { Camera, Image as ImageIcon, Megaphone, Plus, Trash2, Users, Zap } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { API_BASE } from "@/lib/queryClient";
import { IosButton, IosCard, IosChips, IosGroup, IosHeader, IosRow, IosSeg, IosSwitch } from "@/components/ios/IosKit";
import { HOME_ICONS, HOME_ICON_NAMES, SHOW_MINUTES, type ConnectShow, type HomeIcon } from "@shared/kindleConnect";

type Kindle = { id: string; name: string; owner: boolean; pin: boolean; people?: { i: number; name: string; me: boolean; pin: boolean }[]; showing: string; announcement: string; photo: boolean };
type Conf = { show: ConnectShow; canSave: boolean; camera: { name: string; where: string } | null; buttons: { id: string; name: string; icon: HomeIcon; method: "GET" | "POST"; where: string; body: boolean }[] };
type Part = "people" | "announce" | "photos" | "camera" | "home";

/** A photo from the phone, made small enough for the Kindle: at most 1200 pixels, JPEG. */
async function kindleJpeg(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error("That isn't a photo.")); i.src = url; });
    const k = Math.min(1, 1200 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
    const g = c.getContext("2d")!;
    g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
    g.drawImage(img, 0, 0, c.width, c.height);
    for (const q of [0.82, 0.7, 0.55]) { const d = c.toDataURL("image/jpeg", q); if (d.length < 2_000_000) return d; }
    throw new Error("That photo is too big.");
  } finally { URL.revokeObjectURL(url); }
}

export default function KindleConnect({ teacher, onChanged }: { teacher: boolean; onChanged: () => void }) {
  const { token } = useAuth() as { token: string | null };
  const [part, setPart] = useState<Part>("people");
  const [kindles, setKindles] = useState<Kindle[] | null>(null);
  const [conf, setConf] = useState<Conf | null>(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [text, setText] = useState("");
  const [minutes, setMinutes] = useState<"10" | "60" | "0">("10");
  const [pinFor, setPinFor] = useState("");
  const [pin, setPin] = useState("");
  const [cam, setCam] = useState({ name: "", url: "" });
  const [btn, setBtn] = useState<{ id: string; name: string; icon: HomeIcon; method: "GET" | "POST"; url: string; body: string } | null>(null);
  const file = useRef<HTMLInputElement>(null);

  const api = async (path: string, method = "GET", body?: unknown) => {
    const r = await fetch(`${API_BASE}/api/kindle-link/${path}`, { method, headers: { Authorization: `Bearer ${token}`, ...(body !== undefined ? { "Content-Type": "application/json" } : {}) }, body: body !== undefined ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.message || "That didn't work. Try again.");
    return j;
  };
  const load = () => {
    if (!token) return;
    api("mine").then((j) => setKindles(j.kindles)).catch(() => setKindles([]));
    api("conf").then(setConf).catch(() => {});
  };
  useEffect(load, [token]); // eslint-disable-line react-hooks/exhaustive-deps
  const run = async (f: () => Promise<any>, ok?: string) => {
    setBusy(true); setMsg("");
    try { const j = await f(); if (j && j.show) setConf(j); if (ok || j?.message) setMsg(ok || j.message); onChanged(); load(); }
    catch (e: any) { setMsg(e.message); } finally { setBusy(false); }
  };
  const setShow = (patch: Partial<ConnectShow>) => run(() => api("show", "PUT", { show: patch }));

  const parts: [Part, string][] = teacher ? [["people", "People"], ["announce", "Announce"]] : [["people", "People"], ["announce", "Announce"], ["photos", "Photos"], ["camera", "Camera"], ["home", "Home"]];
  const none = kindles && !kindles.length;

  return <div data-testid="kindle-connect">
    <div style={{ padding: "4px 16px 0" }}><IosChips value={part} onChange={(v) => { setPart(v); setMsg(""); }} label="Connect" options={parts} /></div>
    {msg && <p className="kd-foot" role="status" style={{ color: "var(--label)", fontWeight: 600 }}>{msg}</p>}

    {part === "people" && <>
      <IosHeader>Ways to sign in a Kindle</IosHeader>
      <IosGroup>
        <IosRow wrap lead={<span className="kd-step">1</span>} title="Scan the QR code" sub="On the Kindle, tap Sign in with your phone. Point your phone's camera at the code and tap Sign in the device." />
        <IosRow wrap lead={<span className="kd-step">2</span>} title="Type the code" sub="Or go to arisetodo.com/tv on your phone and type the 6 letters the Kindle shows." />
        <IosRow wrap lead={<span className="kd-step">3</span>} title="Email and password" sub="Or type them on the Kindle itself." />
      </IosGroup>
      <IosHeader>Your Kindles</IosHeader>
      {none ? <p className="kd-foot">No Kindle yet. Sign one in, or scan the code on a Kindle's fridge screen to add yourself to it.</p> : null}
      {(kindles || []).map((k) => <div key={k.id} style={{ marginBottom: 10 }}>
        <IosGroup>
          <IosRow lead={<Users size={20} />} title={k.name} sub={[k.owner ? "Yours" : "You're on it", k.showing ? `Showing ${k.showing}'s day` : "", k.announcement ? "Announcement showing" : ""].filter(Boolean).join(" · ")} testId={`kindle-dev-${k.id}`}
            end={k.owner ? <button type="button" className="kd-move" aria-label="Rename" onClick={() => { const n = window.prompt("Name this Kindle", k.name); if (n) run(() => api("rename", "POST", { id: k.id, name: n }), "Renamed."); }}>Aa</button> : null} />
          {k.people?.map((p) => <IosRow key={p.i} title={p.me ? `${p.name} (you)` : p.name} sub={p.pin ? "Has a PIN" : "No PIN"}
            end={!p.me ? <button type="button" className="kd-move" aria-label={`Remove ${p.name}`} onClick={() => run(() => api("leave", "POST", { id: k.id, person: p.i }), `${p.name} is off this Kindle.`)}><Trash2 size={17} /></button> : null} />)}
          <IosRow wrap title="My PIN on this Kindle" sub={k.pin ? "Set. Tapping your face asks for it." : "None. Anyone can tap your face to see your day."}
            end={<button type="button" className="kd-move" style={{ width: "auto", padding: "0 10px", color: "var(--a)", fontWeight: 600 }} onClick={() => { setPinFor(pinFor === k.id ? "" : k.id); setPin(""); }}>{k.pin ? "Change" : "Set"}</button>} />
          {pinFor === k.id && <div style={{ padding: "8px 16px 12px", display: "flex", gap: 8 }}>
            <input value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))} inputMode="numeric" placeholder="4 digits" aria-label="PIN" className="kd-text" style={{ flex: 1, letterSpacing: 6, textAlign: "center" }} />
            <IosButton disabled={busy || pin.length !== 4} onClick={() => run(() => api("pin", "POST", { id: k.id, pin }), "PIN saved.").then(() => setPinFor(""))}>Save</IosButton>
            {k.pin && <IosButton kind="gray" disabled={busy} onClick={() => run(() => api("pin", "POST", { id: k.id, pin: "" }), "PIN taken off.").then(() => setPinFor(""))}>Remove</IosButton>}
          </div>}
          {!k.owner && <IosRow title={<span style={{ color: "#d70015" }}>Take me off this Kindle</span>} onClick={() => run(() => api("leave", "POST", { id: k.id }), "You're off that Kindle.")} chev={false} />}
        </IosGroup>
      </div>)}
      {conf && <>
        <IosHeader>Show me (like HomePod)</IosHeader>
        <IosGroup>
          <IosRow wrap title="Faces on the fridge screen" sub="Everyone added to the Kindle. Tap your face to see your own day." end={<IosSwitch on={conf.show.faces} onChange={(v) => setShow({ faces: v })} label="Faces" testId="kindle-faces" />} />
          <IosRow wrap title="QR code on the fridge screen" sub="Scan it with your phone's camera to show your day, or to add yourself." end={<IosSwitch on={conf.show.qr} onChange={(v) => setShow({ qr: v })} label="QR code" testId="kindle-qr" />} />
        </IosGroup>
        <div className="kd-label" style={{ padding: "0 20px" }}>Back to the family screen after</div>
        <div style={{ padding: "0 16px" }}><IosSeg value={String(conf.show.minutes)} onChange={(v) => setShow({ minutes: Number(v) as ConnectShow["minutes"] })} label="Back after" options={SHOW_MINUTES.map((m) => [String(m), `${m} min`] as [string, string])} /></div>
        <p className="kd-foot">A Kindle can't tell who's in front of it (no camera, no microphone, no location), so it's a tap or a scan, like choosing your profile. A PIN keeps others from opening your day.</p>
      </>}
    </>}

    {part === "announce" && <>
      <IosHeader>Announce</IosHeader>
      <div style={{ padding: "0 16px" }}><IosCard>
        <textarea value={text} onChange={(e) => setText(e.target.value.slice(0, 200))} rows={3} placeholder="Dinner's ready!" aria-label="Announcement" className="kd-text" data-testid="kindle-announce-text" />
        <IosButton onClick={() => run(() => api("announce", "POST", { text }), "Sent. It shows on your Kindles within a minute.").then(() => setText(""))} disabled={busy || !text.trim() || none === true} style={{ marginTop: 12, width: "100%" }} testId="kindle-announce-send"><Megaphone size={17} style={{ marginRight: 6, verticalAlign: -3 }} />Announce on the Kindle</IosButton>
        <IosButton kind="gray" onClick={() => run(() => api("announce/clear", "POST", {}), "Taken down.")} disabled={busy} style={{ marginTop: 8, width: "100%" }}>Take it down</IosButton>
      </IosCard></div>
      {conf && <IosGroup style={{ marginTop: 12 }}><IosRow title="Show announcements" end={<IosSwitch on={conf.show.announce} onChange={(v) => setShow({ announce: v })} label="Show announcements" />} /></IosGroup>}
      <p className="kd-foot">It shows huge, with your name and the time, until someone taps OK or 30 minutes pass. With Siri: "Announce on the Kindle in Todo Super App", "Add milk to the Kindle list in Todo Super App", or "Leave a note on the Kindle in Todo Super App".</p>
    </>}

    {part === "photos" && !teacher && <>
      <IosHeader>Show a photo</IosHeader>
      <div style={{ padding: "0 16px" }}><IosCard>
        <div className="kd-label">For</div>
        <IosChips value={minutes} onChange={setMinutes} label="For how long" options={[["10", "10 minutes"], ["60", "An hour"], ["0", "Until removed"]]} />
        <input ref={file} type="file" accept="image/*" style={{ display: "none" }} onChange={async (e) => {
          const f = e.target.files?.[0]; e.target.value = "";
          if (f) run(async () => api("photo", "POST", { jpeg: await kindleJpeg(f), minutes: Number(minutes) }), "Sent. It shows on your Kindles within a minute.");
        }} />
        <IosButton onClick={() => file.current?.click()} disabled={busy || none === true} style={{ marginTop: 12, width: "100%" }} testId="kindle-photo-pick"><ImageIcon size={17} style={{ marginRight: 6, verticalAlign: -3 }} />Pick a photo</IosButton>
        <IosButton kind="gray" onClick={() => run(() => api("photo/off", "POST", {}), "Taken down.")} disabled={busy} style={{ marginTop: 8, width: "100%" }}>Take the photo down</IosButton>
      </IosCard></div>
      {conf && <IosGroup style={{ marginTop: 12 }}><IosRow title="Show shared photos" end={<IosSwitch on={conf.show.photos} onChange={(v) => setShow({ photos: v })} label="Show shared photos" />} /></IosGroup>}
      <p className="kd-foot">A Ring or other doorbell snapshot: save it to Photos from the Ring app, then pick it here. The Kindle shows it in black and white, full screen, then as a card on the fridge screen.</p>
    </>}

    {part === "camera" && !teacher && conf && <>
      <IosHeader>Camera still</IosHeader>
      <IosGroup>
        {conf.camera ? <IosRow lead={<Camera size={20} />} title={conf.camera.name} sub={conf.camera.where} end={<IosSwitch on={conf.show.camera} onChange={(v) => setShow({ camera: v })} label="Show the camera" />} /> : <IosRow title="No camera yet" sub="Paste a snapshot address below" />}
      </IosGroup>
      <div style={{ padding: "12px 16px 0" }}><IosCard>
        <input value={cam.name} onChange={(e) => setCam({ ...cam, name: e.target.value.slice(0, 40) })} placeholder={conf.camera?.name || "Front door"} aria-label="Camera name" className="kd-text" />
        <input value={cam.url} onChange={(e) => setCam({ ...cam, url: e.target.value.trim() })} placeholder="https://… snapshot address" aria-label="Snapshot address" className="kd-text" style={{ marginTop: 8 }} autoCapitalize="off" autoCorrect="off" spellCheck={false} />
        <IosButton disabled={busy || (!cam.url && !conf.camera) || !conf.canSave} onClick={() => run(() => api("camera", "PUT", { name: cam.name || conf.camera?.name || "Camera", url: cam.url || undefined }), "Saved.").then(() => setCam({ name: "", url: "" }))} style={{ marginTop: 12, width: "100%" }}>Save camera</IosButton>
        {conf.camera && <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
          <IosButton kind="tint" disabled={busy} onClick={() => run(() => api("camera/test", "POST", {}))} style={{ flex: 1 }}>Test it</IosButton>
          <IosButton kind="gray" disabled={busy} onClick={() => run(() => api("camera", "PUT", { off: true }), "Camera removed.")} style={{ flex: 1 }}>Remove</IosButton>
        </div>}
      </IosCard></div>
      <p className="kd-foot">A Kindle can't play video, so it shows the camera's latest picture, new every few minutes. The address has to work from the internet and give a JPEG or PNG. Home Assistant: use your Home Assistant Cloud address with /api/camera_proxy/camera.front_door and a long-lived token in the link. Cameras that only work at home, and Ring's own app, can't be reached. The address is kept encrypted and never shown on the Kindle.</p>
    </>}

    {part === "home" && !teacher && conf && <>
      <IosHeader action={conf.buttons.length < 8 ? <span><Plus size={15} style={{ verticalAlign: -2 }} /> Add</span> : undefined} onAction={() => setBtn({ id: "", name: "", icon: "bulb", method: "POST", url: "", body: "" })}>Home buttons</IosHeader>
      {conf.buttons.length ? <IosGroup>{conf.buttons.map((b) => <IosRow key={b.id} lead={<Zap size={20} />} title={b.name} sub={`${HOME_ICON_NAMES[b.icon]} · ${b.method} ${b.where}`}
        end={<span style={{ display: "flex", gap: 4 }}>
          <button type="button" className="kd-move" style={{ width: "auto", padding: "0 8px", color: "var(--a)", fontWeight: 600 }} onClick={() => run(() => api(`button/${b.id}/test`, "POST", {}))}>Test</button>
          <button type="button" className="kd-move" aria-label={`Edit ${b.name}`} style={{ width: "auto", padding: "0 8px", color: "var(--a)", fontWeight: 600 }} onClick={() => setBtn({ id: b.id, name: b.name, icon: b.icon, method: b.method, url: "", body: "" })}>Edit</button>
          <button type="button" className="kd-move" aria-label={`Delete ${b.name}`} onClick={() => run(() => api(`button/${b.id}`, "DELETE"), "Deleted.")}><Trash2 size={17} /></button>
        </span>} />)}</IosGroup> : <p className="kd-foot">No buttons yet. Add one for your lights, a scene, the fan.</p>}
      {btn && <div style={{ padding: "12px 16px 0" }}><IosCard>
        <input value={btn.name} onChange={(e) => setBtn({ ...btn, name: e.target.value.slice(0, 30) })} placeholder="Kitchen lights" aria-label="Button name" className="kd-text" />
        <div className="kd-label">Picture</div>
        <IosChips value={btn.icon} onChange={(v) => setBtn({ ...btn, icon: v })} label="Picture" options={HOME_ICONS.map((i) => [i, HOME_ICON_NAMES[i]] as [HomeIcon, string])} />
        <div className="kd-label">Calls</div>
        <IosSeg value={btn.method} onChange={(v) => setBtn({ ...btn, method: v })} label="Method" options={[["POST", "POST"], ["GET", "GET"]]} />
        <input value={btn.url} onChange={(e) => setBtn({ ...btn, url: e.target.value.trim() })} placeholder={btn.id ? "Leave empty to keep the address" : "https://… webhook address"} aria-label="Address" className="kd-text" style={{ marginTop: 8 }} autoCapitalize="off" autoCorrect="off" spellCheck={false} />
        {btn.method === "POST" && <textarea value={btn.body} onChange={(e) => setBtn({ ...btn, body: e.target.value.slice(0, 2000) })} rows={2} placeholder={btn.id ? "Body (leave empty to keep it)" : 'Body, optional: {"entity_id": "light.kitchen"}'} aria-label="Body" className="kd-text" style={{ marginTop: 8 }} />}
        <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
          <IosButton disabled={busy || !btn.name.trim() || (!btn.id && !btn.url) || !conf.canSave} onClick={() => run(() => api("button", "PUT", { id: btn.id || undefined, name: btn.name, icon: btn.icon, method: btn.method, url: btn.url || undefined, ...(btn.body || !btn.id ? { body: btn.body } : {}) }), "Saved.").then(() => setBtn(null))} style={{ flex: 1 }}>Save</IosButton>
          <IosButton kind="gray" onClick={() => setBtn(null)} style={{ flex: 1 }}>Cancel</IosButton>
        </div>
      </IosCard></div>}
      <IosGroup style={{ marginTop: 12 }}><IosRow title="Show Home buttons" end={<IosSwitch on={conf.show.home} onChange={(v) => setShow({ home: v })} label="Show Home buttons" />} /></IosGroup>
      <p className="kd-foot">Each button calls a web address when it's tapped on the Kindle. Home Assistant: make an automation with a Webhook trigger and paste https://your-name.ui.nabu.casa/api/webhook/your-id (POST). IFTTT: make an applet with "Webhooks" as the trigger (it can turn Hue, Kasa, SmartThings and more on or off) and paste https://maker.ifttt.com/trigger/lights_on/with/key/your-key. Addresses are kept encrypted and never shown on the Kindle. Apple Home can't be reached from a Kindle.</p>
    </>}
  </div>;
}
