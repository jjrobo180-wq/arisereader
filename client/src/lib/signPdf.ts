// Arise Sign: the signed document as a PDF, made in the browser from what the server keeps (the page pictures, every
// signer's answers, the audit trail): each page with its signatures and answers drawn on it, then a certificate page
// (who signed, when, from where, and the original's SHA-256 fingerprint), written as a PDF (shared/pdfWriter.ts).
import { FIELD_BY_TYPE, type AuditEvent, type SignField, type SignPage, type SignRecipient } from "@shared/ariseSign";
import { imagesToPdf, type PdfPage } from "@shared/pdfWriter";

export type FinalDoc = {
  id: string; title: string; senderName: string; senderEmail: string; docName: string; docHash: string;
  sentAt?: string; completedAt?: string; status: string; pages: SignPage[]; fields: SignField[];
  recipients: Pick<SignRecipient, "id" | "name" | "email" | "role" | "status" | "signedAt" | "viewedAt" | "ip">[];
  values: Record<string, string>; audit: AuditEvent[];
};

const loadImg = (src: string) => new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => ok(i); i.onerror = () => bad(new Error("A page didn't load.")); i.src = src; });
const jpegBytes = async (c: HTMLCanvasElement) => new Uint8Array(await (await new Promise<Blob>((ok) => c.toBlob((b) => ok(b!), "image/jpeg", 0.88))).arrayBuffer());
const when = (iso?: string) => (iso ? new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" }) : "—");

async function drawPage(src: string, fields: SignField[], values: Record<string, string>): Promise<PdfPage> {
  const img = await loadImg(src);
  const c = document.createElement("canvas"); c.width = img.naturalWidth; c.height = img.naturalHeight;
  const ctx = c.getContext("2d")!;
  ctx.drawImage(img, 0, 0);
  for (const f of fields) {
    const v = values[f.id]; if (!v) continue;
    const x = f.x * c.width, y = f.y * c.height, w = f.w * c.width, h = f.h * c.height;
    if (f.type === "signature" || f.type === "initials") {
      const mark = await loadImg(v);
      const s = Math.min(w / mark.naturalWidth, h / mark.naturalHeight);
      ctx.drawImage(mark, x, y + (h - mark.naturalHeight * s) / 2, mark.naturalWidth * s, mark.naturalHeight * s);
    } else if (f.type === "checkbox") {
      ctx.strokeStyle = "#111827"; ctx.lineWidth = Math.max(2, h * 0.14); ctx.beginPath(); ctx.moveTo(x + w * 0.18, y + h * 0.55); ctx.lineTo(x + w * 0.42, y + h * 0.8); ctx.lineTo(x + w * 0.85, y + h * 0.2); ctx.stroke();
    } else {
      ctx.fillStyle = "#111827"; ctx.textBaseline = "middle";
      let size = Math.min(h * 0.72, 34); ctx.font = `${size}px Helvetica, Arial, sans-serif`;
      while (ctx.measureText(v).width > w && size > 8) { size -= 1; ctx.font = `${size}px Helvetica, Arial, sans-serif`; }
      ctx.fillText(v, x + 2, y + h / 2);
    }
  }
  return { jpeg: await jpegBytes(c), width: c.width, height: c.height };
}

/** The certificate: one page (more if the audit trail is long) the size of a letter page at 1700 px wide. */
async function certificate(d: FinalDoc): Promise<PdfPage[]> {
  const W = 1700, H = 2200, M = 120;
  const out: PdfPage[] = [];
  let c = document.createElement("canvas"), ctx = c.getContext("2d")!, y = 0;
  const start = (more = false) => {
    c = document.createElement("canvas"); c.width = W; c.height = H; ctx = c.getContext("2d")!;
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#4b2a8a"; ctx.fillRect(0, 0, W, 16);
    ctx.fillStyle = "#111827"; ctx.font = "bold 54px Helvetica, Arial, sans-serif"; ctx.fillText(more ? "Certificate of completion (continued)" : "Certificate of completion", M, 140);
    ctx.font = "28px Helvetica, Arial, sans-serif"; ctx.fillStyle = "#6b7280"; ctx.fillText("Arise Document Sign", M, 186);
    y = 250;
  };
  const line = (label: string, value: string, size = 30) => {
    ctx.font = `bold ${size - 4}px Helvetica, Arial, sans-serif`; ctx.fillStyle = "#6b7280"; ctx.fillText(label, M, y);
    ctx.font = `${size}px Helvetica, Arial, sans-serif`; ctx.fillStyle = "#111827";
    for (const part of wrap(value, W - M * 2 - 380, size)) { ctx.fillText(part, M + 380, y); y += size + 12; }
    y += 6;
  };
  const wrap = (text: string, width: number, size: number) => {
    ctx.font = `${size}px Helvetica, Arial, sans-serif`;
    const words = String(text).split(/(\s+)/); const lines: string[] = []; let cur = "";
    for (const w of words) { const t = cur + w; if (ctx.measureText(t).width > width && cur.trim()) { lines.push(cur.trim()); cur = w.trimStart(); } else cur = t; }
    if (cur.trim()) lines.push(cur.trim());
    // A long word (a fingerprint) is cut where it reaches the edge.
    return lines.flatMap((l) => { if (ctx.measureText(l).width <= width) return [l]; const parts: string[] = []; let p = ""; for (const ch of l) { if (ctx.measureText(p + ch).width > width) { parts.push(p); p = ""; } p += ch; } if (p) parts.push(p); return parts; });
  };
  const heading = (t: string) => { y += 20; ctx.font = "bold 36px Helvetica, Arial, sans-serif"; ctx.fillStyle = "#4b2a8a"; ctx.fillText(t, M, y); y += 20; ctx.fillStyle = "#e5e7eb"; ctx.fillRect(M, y, W - M * 2, 3); y += 50; };
  const room = async (need: number) => { if (y + need > H - 140) { out.push({ jpeg: await jpegBytes(c), width: W, height: H }); start(true); } };

  start();
  heading("Document");
  line("Title", d.title);
  line("File", d.docName);
  line("Envelope", d.id);
  line("Status", d.status === "completed" ? "Completed: everyone signed" : d.status);
  line("Sent by", `${d.senderName}${d.senderEmail ? ` (${d.senderEmail})` : ""}`);
  line("Sent", when(d.sentAt));
  line("Completed", when(d.completedAt));
  line("Pages", String(d.pages.length));
  line("SHA-256 of original", d.docHash || "—", 26);
  heading("Signers");
  for (const r of d.recipients) {
    await room(260);
    line(r.role === "cc" ? "Copy to" : "Signer", `${r.name}${r.email ? ` (${r.email})` : ""}${r.role === "inperson" ? ", signed in person" : ""}`);
    if (r.role !== "cc") {
      line("Viewed", when(r.viewedAt));
      line("Signed", r.signedAt ? `${when(r.signedAt)}${r.ip ? ` from ${r.ip}` : ""}` : r.status === "declined" ? "Declined" : "Not signed");
      const sig = d.fields.find((f) => f.recipient === r.id && f.type === "signature" && d.values[f.id]);
      if (sig) { const img = await loadImg(d.values[sig.id]); const h = 90, w = Math.min(520, (img.naturalWidth / img.naturalHeight) * h); ctx.strokeStyle = "#e5e7eb"; ctx.strokeRect(M + 380, y - 30, w + 20, h + 20); ctx.drawImage(img, M + 390, y - 20, w, h); y += h + 30; }
    }
    y += 14;
  }
  heading("History");
  for (const a of d.audit) {
    await room(90);
    line(when(a.at), `${a.who}: ${a.what}${a.detail ? `. ${a.detail}` : ""}${a.ip ? ` (${a.ip})` : ""}`, 24);
  }
  await room(160);
  y += 30;
  for (const t of wrap("Each signer agreed to use electronic records and signatures before signing. The SHA-256 fingerprint identifies the original document that was sent: any change to that file gives a different fingerprint.", W - M * 2, 24)) { ctx.font = "24px Helvetica, Arial, sans-serif"; ctx.fillStyle = "#6b7280"; ctx.fillText(t, M, y); y += 34; }
  out.push({ jpeg: await jpegBytes(c), width: W, height: H });
  return out;
}

/** The signed PDF: every page with its answers drawn on, then the certificate. */
export async function buildSignedPdf(d: FinalDoc, pageSrc: (n: number) => Promise<string> | string, opts: { certificate?: boolean } = {}): Promise<Blob> {
  const pages: PdfPage[] = [];
  for (let n = 0; n < d.pages.length; n++) pages.push(await drawPage(await pageSrc(n), d.fields.filter((f) => f.page === n), d.values));
  if (opts.certificate !== false) pages.push(...await certificate(d));
  const bytes = imagesToPdf(pages, { title: d.title, author: d.senderName, subject: `Signed with Arise Document Sign · ${d.id}` });
  return new Blob([bytes], { type: "application/pdf" });
}

/** Saves a file the person can open (a download on a computer, the share sheet's Save on a phone). */
export function saveFile(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

/** Everyone's answers together, by field id. */
export const allValues = (recipients: { values?: Record<string, string> }[]) => Object.assign({}, ...recipients.map((r) => r.values ?? {})) as Record<string, string>;
export const fieldLabel = (f: SignField) => f.label || FIELD_BY_TYPE.get(f.type)!.label;
