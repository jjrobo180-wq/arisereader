// Kindle Fridge Screen, Connect: the server side of shared/kindleConnect.ts.
//
// On the Kindle (arisetodo.com/kindle, server/kindle.ts calls in here):
//   - a QR code on the sign-in page (scan it with the phone's camera: arisetodo.com/tv?code=…, one tap to approve),
//   - "Show me": a small QR on the family screen, and a strip of faces. Scanning or tapping shows that person's day for a
//     few minutes, then the family screen comes back. A person can have a 4-digit PIN (5 wrong tries lock it 10 minutes).
//   - an announcement from a phone or Siri, huge on the screen until OK (or 30 minutes),
//   - a photo shared from the phone, full screen, then as a card,
//   - a camera still (the owner's snapshot address, fetched here, never shown to the Kindle),
//   - smart-home buttons that call a web address the owner set (Home Assistant, IFTTT …), from here, never the Kindle.
// On the phone: /api/kindle-link/* (signed in).
//
// Secrets: camera and button addresses are encrypted (AES-256-GCM) before they're saved, and the phone gets them back
// only masked. The Kindle knows itself by a random HttpOnly cookie on /kindle; the server keeps only its hash. Nothing
// secret goes into a Kindle page or address: the pages ask /kindle/camera.jpg and /kindle/photo.jpg, which answer from
// the Kindle's own cookie. Addresses are https, public hosts only, checked again at every redirect.
import { createCipheriv, createDecipheriv, createHash, randomBytes, randomInt, scryptSync, timingSafeEqual } from "node:crypto";
import { deflateSync } from "node:zlib";
import type { Express, Router } from "express";
import QRCode from "qrcode";
import {
  MAX_BUTTONS, PHOTO_MINUTES, SHOW_MINUTES, activeAnnouncement, activePhoto, addPerson, agoWords, announce, checkAddress, checkBody, cleanConf, cleanDevice,
  defaultShow, maskAddress, newDevice, pinLocked, pinOk, pinRight, pinWrong, pingVersion, removePerson, sharePhoto, showing, startShowing, stopShowing,
  HOME_ICONS, type ConnectShow, type HomeButton, type KindleConf, type KindleDevice,
} from "../shared/kindleConnect";

export type ConnectStore = { get(key: string): Promise<string>; set(key: string, value: string): Promise<void> };
export type ConnectDeps = {
  store: ConnectStore;
  /** Encrypts the camera and button addresses (JWT_SECRET). With none, those can't be saved. */
  secret: string;
  now?: () => number;
  fetchImage(url: string): Promise<{ type: string; bytes: Buffer } | null>;
  /** Calls a button's address: true when it answered 2xx. */
  callHook(method: "GET" | "POST", url: string, body: string): Promise<boolean>;
  /** Adds to the grocery list the Kindle shows (FamilyHub's when there's a family, else LifeHub's). */
  addGrocery?(userId: number, title: string): Promise<string>;
};

const DEV_COOKIE = "arise_kindle_dev";
const PHOTO_SEEN = "arise_kindle_pseen";
const LETTERS = "BCDFGHJKLMNPQRSTVWXZ23456789";
const PAIR_MS = 15 * 60_000;
const MAX_PHOTO = 1_600_000;

/* ---------------- small helpers ---------------- */
const esc = (v: unknown): string => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
function cookiesOf(req: any): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of String(req.headers.cookie || "").split(";")) {
    const i = part.indexOf("=");
    if (i < 1) continue;
    try { out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim()); } catch { /* not ours */ }
  }
  return out;
}
function setCookie(req: any, res: any, name: string, value: string, seconds: number) {
  const https = req.secure || String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim() === "https";
  res.append("Set-Cookie", `${name}=${encodeURIComponent(value)}; Path=/kindle; Max-Age=${seconds}; HttpOnly; SameSite=Lax${https ? "; Secure" : ""}`);
}
const hashOf = (dev: string) => createHash("sha256").update(`kindle-dev:${dev}`).digest("hex").slice(0, 40);
const shortId = (hash: string) => hash.slice(0, 16);
const clockAt = (ms: number, zone: string) => {
  try { return new Date(ms).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", ...(zone && !/^-?\d+$/.test(zone) ? { timeZone: zone } : {}) }).replace(/\u202f/g, " "); }
  catch { return new Date(ms).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }); }
};
const firstName = (u: any) => String(u?.displayName || u?.username || "Someone").split(" ")[0].slice(0, 40);

/* ---------------- QR codes, as a PNG the 2011 Kindle browser shows ---------------- */
/** A QR code as a black-and-white PNG data address: `scale` pixels a square, a 4-square white edge. */
export function qrPng(text: string, scale = 6): string {
  const q = QRCode.create(text, { errorCorrectionLevel: "M" });
  const n = q.modules.size, edge = 4, side = (n + edge * 2) * scale;
  const rows = Buffer.alloc((side + 1) * side, 255);
  for (let y = 0; y < side; y++) {
    rows[y * (side + 1)] = 0; // no filter
    const my = Math.floor(y / scale) - edge;
    for (let x = 0; x < side; x++) {
      const mx = Math.floor(x / scale) - edge;
      if (my >= 0 && my < n && mx >= 0 && mx < n && q.modules.get(my, mx)) rows[y * (side + 1) + 1 + x] = 0;
    }
  }
  const crcTable = Array.from({ length: 256 }, (_, i) => { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (b: Buffer) => { let c = 0xffffffff; for (const x of b) c = crcTable[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const c = Buffer.alloc(4); c.writeUInt32BE(crc(td));
    return Buffer.concat([len, td, c]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(side, 0); ihdr.writeUInt32BE(side, 4); ihdr[8] = 8; ihdr[9] = 0; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(rows, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
  return `data:image/png;base64,${png.toString("base64")}`;
}

/* ---------------- secrets ---------------- */
export function sealer(secret: string) {
  const key = secret ? createHash("sha256").update(`kindle-connect:${secret}`).digest() : null;
  return {
    ready: !!key,
    seal(plain: string): string {
      if (!key) throw new Error("no key");
      const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", key, iv);
      const data = Buffer.concat([c.update(plain, "utf8"), c.final()]);
      return `v1.${iv.toString("base64url")}.${c.getAuthTag().toString("base64url")}.${data.toString("base64url")}`;
    },
    open(sealed: string): string {
      if (!key || !sealed) return "";
      const [v, iv, tag, data] = sealed.split(".");
      if (v !== "v1" || !iv || !tag || data === undefined) return "";
      try {
        const d = createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "base64url"));
        d.setAuthTag(Buffer.from(tag, "base64url"));
        return Buffer.concat([d.update(Buffer.from(data, "base64url")), d.final()]).toString("utf8");
      } catch { return ""; }
    },
  };
}

/* ---------------- PINs ---------------- */
export function hashPin(pin: string, salt = randomBytes(16).toString("hex")): string {
  return `${salt}:${scryptSync(`kindle-pin:${pin}`, salt, 32).toString("hex")}`;
}
export function pinMatches(pin: string, saved: string): boolean {
  const [salt, want] = saved.split(":");
  if (!salt || !want || !pinOk(pin)) return false;
  const got = scryptSync(`kindle-pin:${pin}`, salt, 32);
  const w = Buffer.from(want, "hex");
  return w.length === got.length && timingSafeEqual(w, got);
}

/** A few tries a window, per key (in memory: one app instance). */
function limiter(most: number, windowMs: number, now: () => number) {
  const hits = new Map<string, number[]>();
  return (key: string) => {
    const t = now(), list = (hits.get(key) || []).filter((x) => x > t - windowMs);
    if (list.length >= most) { hits.set(key, list); return false; }
    list.push(t); hits.set(key, list);
    if (hits.size > 5000) hits.delete(hits.keys().next().value!);
    return true;
  };
}

/* ---------------- the Kindle's look for these pieces (same rules as server/kindle.ts: 2011 WebKit) ---------------- */
export const CONNECT_CSS = `.kc-faces{background:#fff;border-radius:1.3em;padding:.7em .9em;margin:0 0 .7em}
.kc-faces .hd{margin:0 0 .4em}
.kc-face{display:inline-block;text-align:center;width:4.6em;margin:0 .3em .2em 0;vertical-align:top;text-decoration:none!important;font-size:.82em}
.kc-face b{display:block;width:2.6em;height:2.6em;line-height:2.6em;margin:0 auto .25em;border-radius:50%;background:#000;color:#fff;font-size:1.25em}
.kc-face.on b{background:#fff;color:#000;border:.15em solid #000;line-height:2.35em}
.kc-me{display:table;width:100%;border-spacing:0}
.kc-me>*{display:table-cell;vertical-align:middle}
.kc-me .q{width:7.4em;padding-left:.7em;text-align:right}
.kc-me img{width:6.6em;height:6.6em;display:inline-block}
.kc-qr{text-align:center}.kc-qr img{width:12em;height:12em}
.kc-or{text-align:center;font-size:.8em;color:#555;margin:.2em 0 .6em}
.kc-was{background:#000;color:#fff;border-radius:1.3em;padding:.6em 1em;margin:0 0 .7em}
.kc-was a{color:#fff;font-weight:bold}
.kc-ann{background:#fff;border:.25em solid #000;border-radius:1.4em;padding:1.6em 1.2em;margin:.6em 0 .7em;text-align:center}
.kc-ann .tx{font-size:2.6em;line-height:1.12;font-weight:bold;word-wrap:break-word;margin:.2em 0 .4em}
.kc-ann .by{font-size:1em;margin:0 0 .9em}
.kc-pic{background:#fff;border-radius:1.3em;padding:.5em;margin:0 0 .7em;text-align:center}
.kc-pic img{display:block;width:100%;border-radius:.9em}
.kc-pic .by{font-size:.85em;margin:.4em 0 .1em}
.kc-pic .hd{padding:.35em .55em .2em;text-align:left}
.kc-pic .hd span{text-align:right}
.row .kc-rm{width:6.5em;text-align:right}
.kc-rm .btn{display:inline-block;width:auto;margin:0;padding:.35em .8em;font-size:.85em}
.kc-cam{height:11em;overflow:hidden;border-radius:.9em;background:#bbb}
.kc-cap{font-size:.72em;color:#555;text-align:center;margin:.3em 0 0}
.kc-home{margin:0 -.35em}
.kc-home form{display:inline-block;width:50%;padding:0 .35em;vertical-align:top}
.kc-home .btn{margin:0 0 .7em;padding:1em .4em}
.kc-home svg{display:block;width:2.2em;height:2.2em;margin:0 auto .3em}
.kc-pin{width:100%;border-spacing:.5em;display:table;table-layout:fixed}
.kc-pin input{font-size:2em;text-align:center;letter-spacing:.3em}
`;
const stroke = (d: string) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const HOME_SVG: Record<string, string> = {
  bulb: stroke('<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/>'),
  "bulb-off": stroke('<path d="M9 18h6M10 21h4M8.5 13.9A6 6 0 0 1 12 3a6 6 0 0 1 5 9.3M3 3l18 18"/>'),
  scene: stroke('<path d="M12 3l2.2 5.3L20 9l-4.4 3.8L17 18.5 12 15.6 7 18.5l1.4-5.7L4 9l5.8-.7z"/>'),
  lock: stroke('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>'),
  fan: stroke('<circle cx="12" cy="12" r="2"/><path d="M12 10c0-4 1-7 4-7s2 5-4 7zM14 12c4 0 7 1 7 4s-5 2-7-4zM12 14c0 4-1 7-4 7s-2-5 4-7zM10 12c-4 0-7-1-7-4s5-2 7 4z"/>'),
  power: stroke('<path d="M12 3v9M6.3 6.3a8 8 0 1 0 11.4 0"/>'),
};

type Ctx = { user: any; key: string; hub: "life" | "family" | "work"; day: string; time: string; path: string; [k: string]: any };
type Tools = { send(req: any, res: any, v: { title: string; body: string; every?: number }, status?: number): unknown; top(c: any): string };
type Dev = { hash: string; d: KindleDevice };

/* ---------------- the service ---------------- */
export function kindleConnect(deps: ConnectDeps) {
  const now = deps.now ?? Date.now;
  const lock = sealer(deps.secret);
  const K = { dev: (h: string) => `kindle_dev:${h}`, photo: (h: string) => `kindle_photo:${h}`, conf: (u: number) => `kindle_conf:${u}`, mine: (u: number) => `kindle_mine:${u}` };

  const readJson = async (key: string): Promise<unknown> => { try { const s = await deps.store.get(key); return s ? JSON.parse(s) : null; } catch { return null; } };
  const readDev = async (hash: string): Promise<KindleDevice | null> => cleanDevice(await readJson(K.dev(hash)));
  const writeDev = (hash: string, d: KindleDevice) => deps.store.set(K.dev(hash), JSON.stringify(d));
  const readConf = async (userId: number): Promise<KindleConf> => cleanConf(await readJson(K.conf(userId)));
  const writeConf = (userId: number, c: KindleConf) => deps.store.set(K.conf(userId), JSON.stringify(c));
  const readMine = async (userId: number): Promise<string[]> => { const r = await readJson(K.mine(userId)); return Array.isArray(r) ? r.filter((x) => typeof x === "string" && /^[0-9a-f]{40}$/.test(x)).slice(0, 20) : []; };
  const setMine = async (userId: number, hash: string, on: boolean) => {
    const list = (await readMine(userId)).filter((h) => h !== hash);
    await deps.store.set(K.mine(userId), JSON.stringify(on ? [hash, ...list].slice(0, 20) : list));
  };
  /** One change to a device, read fresh (two phones at once: the second sees the first's change). */
  const changeDev = async (hash: string, fn: (d: KindleDevice) => KindleDevice | null): Promise<KindleDevice | null> => {
    const d = await readDev(hash);
    if (!d) return null;
    const next = fn(d);
    if (next && next !== d) await writeDev(hash, next);
    return next;
  };

  // Show-me codes: a short code on the Kindle's screen, good for 15 minutes, standing for the Kindle (never its cookie).
  const pairs = new Map<string, { hash: string; until: number }>();
  const pairOf = new Map<string, string>();
  const pairFor = (hash: string): string => {
    const t = now(), had = pairOf.get(hash), p = had ? pairs.get(had) : undefined;
    if (had && p && p.until - t > 5 * 60_000) return had;
    for (const [code, v] of pairs) if (v.until <= t) { pairs.delete(code); if (pairOf.get(v.hash) === code) pairOf.delete(v.hash); }
    let code = "";
    do { code = Array.from({ length: 10 }, () => LETTERS[randomInt(LETTERS.length)]).join(""); } while (pairs.has(code));
    pairs.set(code, { hash, until: t + PAIR_MS }); pairOf.set(hash, code);
    return code;
  };
  const devOfPair = (code: unknown): string | null => {
    const c = typeof code === "string" ? code.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10) : "";
    const p = pairs.get(c);
    return p && p.until > now() ? p.hash : null;
  };

  const camCache = new Map<number, { at: number; type: string; bytes: Buffer } | { at: number; none: true }>();
  const pressOk = limiter(30, 10 * 60_000, now), sendOk = limiter(20, 60 * 60_000, now), pairOk = limiter(30, 10 * 60_000, now), testOk = limiter(20, 10 * 60_000, now);

  const origin = (req: any) => {
    const host = String(req.headers["x-forwarded-host"] || req.headers.host || "arisetodo.com").split(",")[0].trim();
    return /^[a-z0-9.-]+(:\d+)?$/i.test(host) ? `https://${host.replace(/^www\./, "")}` : "https://arisetodo.com";
  };

  /* ---- the Kindle side ---- */

  /** The sign-in code page's QR (scan it to open arisetodo.com/tv with the code filled in). */
  function signInQr(req: any, code: string): string {
    return `<div class="kc-qr"><img alt="QR code: scan it with your phone's camera" src="${qrPng(`${origin(req)}/tv?code=${encodeURIComponent(code)}`, 7)}"></div>`
      + `<p class="kc-or">Scan it with your phone's camera, then tap <b>Sign in the device</b>.</p>`;
  }

  /** Before every signed-in Kindle page: which Kindle this is, and whose day it's showing. */
  async function prepare(req: any, res: any, c: Ctx): Promise<void> {
    const jar = cookiesOf(req);
    let dev = jar[DEV_COOKIE] || "";
    if (!/^[0-9a-f]{48}$/.test(dev)) dev = "";
    let hash = dev ? hashOf(dev) : "", d = hash ? await readDev(hash) : null;
    const ownerId = Number(c.user.id);
    if (!d || d.owner !== ownerId) {
      // A new Kindle, or another account signed in on it: a fresh record (nobody else's people carried over).
      dev = randomBytes(24).toString("hex"); hash = hashOf(dev);
      d = newDevice(ownerId, "Kindle");
      d = addPerson(d, { id: ownerId, name: firstName(c.user) }) ?? d;
      try { await writeDev(hash, d); await setMine(ownerId, hash, true); setCookie(req, res, DEV_COOKIE, dev, 365 * 24 * 3600); } catch (e: any) { console.error("[kindle] device:", e?.message); return; }
    }
    req.kdev = { hash, d } as Dev;
    req.kowner = c.user;
    const who = showing(d, now());
    if (who && who.id !== ownerId) {
      c.user = { id: who.id, displayName: who.name, username: "", role: "" };
      c.hub = "life";
      req.kshowing = who;
    }
  }

  /** Forgets this Kindle when it's signed out. */
  async function signedOut(req: any, res: any): Promise<void> {
    const dev = cookiesOf(req)[DEV_COOKIE] || "";
    setCookie(req, res, DEV_COOKIE, "", 0);
    if (!/^[0-9a-f]{48}$/.test(dev)) return;
    const hash = hashOf(dev), d = await readDev(hash).catch(() => null);
    if (!d) return;
    try {
      for (const p of d.people) await setMine(p.id, hash, false);
      await setMine(d.owner, hash, false);
      await deps.store.set(K.dev(hash), "");
      await deps.store.set(K.photo(hash), "");
    } catch (e: any) { console.error("[kindle] forget:", e?.message); }
  }

  /** What Connect adds to a page: an announcement or photo in front of everything, the "Showing Sam's day" line, and on
   *  the family screen the faces, the Show-me code, the camera and the Home buttons. */
  async function decorate(req: any, c: Ctx, body: string, path: string, isPreview = false): Promise<string> {
    const dev: Dev | undefined = req.kdev;
    if (!dev) return body;
    const t = now(), d = dev.d, owner = req.kowner ?? c.user;
    const conf = await readConf(Number(owner.id));
    const zone = String(cookiesOf(req).arise_kindle_zone || cookiesOf(req).arise_kindle_auto || "");
    const ping = `<span id="ping" data-v="${esc(pingVersion(d, t))}"></span>`;
    const a = conf.show.announce ? activeAnnouncement(d, t) : null;
    if (a) {
      return `<div class="kc-ann"><div class="sm">Announcement</div><div class="tx">${esc(a.text)}</div><div class="by">From ${esc(a.by || "someone")} at ${esc(clockAt(a.at, zone))}</div>`
        + `<form method="post" action="/kindle/connect/ok">${hidden(c.key, { what: "ann", back: c.path })}<button class="btn b">OK</button></form></div>${ping}`;
    }
    const family = !req.kshowing && (path === "/" || path === "/fridge");
    const homeish = c.hub !== "work";
    const p = homeish && conf.show.photos ? activePhoto(d, t) : null;
    if (p && family && !isPreview && cookiesOf(req)[PHOTO_SEEN] !== p.id) {
      return `<div class="kc-pic"><img alt="A photo shared to this Kindle" src="/kindle/photo.jpg?p=${esc(p.id)}"><div class="by">Shared by ${esc(p.by || "someone")} at ${esc(clockAt(p.at, zone))}</div></div>`
        + `<form method="post" action="/kindle/connect/ok">${hidden(c.key, { what: "photo", back: c.path })}<button class="btn b">Show my day</button></form>`
        + `<form method="post" action="/kindle/connect/ok">${hidden(c.key, { what: "photo-off", back: c.path })}<button class="btn">Take the photo down</button></form>${ping}`;
    }
    let top = "", bottom = "";
    if (req.kshowing) {
      top = `<div class="kc-was">Showing ${esc(req.kshowing.name)}'s day until ${esc(clockAt(d.show!.until, zone))}. &nbsp; <a href="/kindle/connect/family">Back to the family screen</a></div>`;
    }
    if (family) {
      const others = d.people;
      const faces = conf.show.faces && others.length > 1 ? others.map((x, i) => `<a class="kc-face" href="/kindle/connect/me?to=${i}"><b>${esc((x.name[0] || "?").toUpperCase())}</b>${esc(x.name)}</a>`).join("") : "";
      const pair = conf.show.qr ? pairFor(dev.hash) : "";
      const qr = pair ? `<div class="q"><img alt="Scan with your phone to show your day" data-k="${pair}" src="${qrPng(`${origin(req)}/tv?k=${pair}`, 4)}"><div class="kc-cap">Scan to show yours</div></div>` : "";
      if (faces || qr) bottom += `<div class="kc-faces"><div class="hd"><h2>Who's looking?</h2><span><a href="/kindle/connect/people">People</a></span></div><div class="kc-me"><div>${faces ? `${faces}<div class="sm mut">Tap your face to see your day for ${conf.show.minutes} minutes.</div>` : `<p class="sm">Scan the code with your phone's camera to see your own day here for ${conf.show.minutes} minutes, or to add yourself.</p>`}</div>${qr}</div></div>`;
      if (p && !isPreview) bottom += `<div class="kc-pic"><img alt="The photo shared to this Kindle" src="/kindle/photo.jpg?p=${esc(p.id)}"><div class="by">Shared by ${esc(p.by || "someone")}</div></div>`;
      if (homeish && conf.show.camera && conf.camera) {
        const cam = camCache.get(Number(owner.id));
        bottom += isPreview
          ? `<div class="kc-pic"><div class="hd"><h2>${esc(conf.camera.name)}</h2><span>every few minutes</span></div><div style="background:#bbb;border-radius:.9em;padding:3.2em 0;text-align:center" class="sm">The camera's latest picture shows here on the Kindle</div></div>`
          : `<div class="kc-pic"><div class="hd"><h2>${esc(conf.camera.name)}</h2><span>${cam ? esc(agoWords(cam.at, t)) : "updating"}</span></div><div class="kc-cam"><img alt="The latest picture from ${esc(conf.camera.name)}" src="/kindle/camera.jpg?t=${Math.floor(t / 120_000)}"></div></div>`;
      }
      const said = req.query?.r === "ok" ? "Done" : req.query?.r === "no" ? "Didn't work" : req.query?.r === "slow" ? "Too many taps" : "";
      if (homeish && conf.show.home && conf.buttons.length) bottom += homeButtons(c, conf.buttons, "/kindle" + (path === "/" ? "" : path), said);
    }
    const at = body.lastIndexOf('<p class="foot">');
    const withBottom = bottom ? (at >= 0 ? body.slice(0, at) + bottom + body.slice(at) : body + bottom) : body;
    return top + withBottom + ping;
  }

  /** The phone's live preview: the account's own Kindle (the first one it owns), or how a new one would look. */
  async function preview(c: Ctx, body: string, path: string): Promise<string> {
    const ownerId = Number(c.user.id);
    let found: Dev | null = null;
    for (const hash of await readMine(ownerId)) { const d = await readDev(hash); if (d && d.owner === ownerId) { found = { hash, d }; break; } }
    const dev: Dev = found ?? { hash: "0".repeat(40), d: addPerson(newDevice(ownerId), { id: ownerId, name: firstName(c.user) })! };
    const fake = { kdev: dev, kowner: c.user, headers: { host: "arisetodo.com" }, query: {} };
    return decorate(fake, c, body, path, true);
  }

  const hidden = (key: string, f: Record<string, string>) => [`<input type="hidden" name="k" value="${esc(key)}">`, ...Object.entries(f).map(([k, v]) => `<input type="hidden" name="${k}" value="${esc(v)}">`)].join("");
  const homeButtons = (c: Ctx, buttons: HomeButton[], back: string, said = "") =>
    `<div class="card"><div class="hd"><h2>Home</h2><span>${esc(said)}</span></div><div class="kc-home">${buttons.map((b) =>
      `<form method="post" action="/kindle/connect/press">${hidden(c.key, { id: b.id, back })}<button class="btn">${HOME_SVG[b.icon] || ""}${esc(b.name)}</button></form>`).join("")}</div></div>`;
  const backTo = (v: unknown) => (typeof v === "string" && /^\/kindle(?:\/(?:tasks|week|grocery|more|fridge|connect\/home))?(?:\?[\w=&%.~-]{0,200})?$/.test(v) ? v : "/kindle");

  /** The Kindle's own Connect pages and taps (after sign-in; POSTs carry the page key like every Kindle form). */
  function routes(r: Router, tools: Tools): void {
    r.get("/ping", (req: any, res) => { res.type("text/plain").send(pingVersion(req.kdev?.d ?? null, now())); });
    r.get("/connect/family", async (req: any, res) => {
      const dev: Dev | undefined = req.kdev;
      if (dev) await changeDev(dev.hash, stopShowing).catch(() => null);
      res.redirect(303, "/kindle");
    });
    const pinPage = (c: Ctx, i: number, name: string, msg = "") => card(`<h1>Hi ${esc(name)}</h1><p>Type your 4-digit PIN.</p>${msg ? `<div class="note" role="alert">${esc(msg)}</div>` : ""}<form method="post" action="/kindle/connect/me">${hidden(c.key, { to: String(i) })}<input type="password" name="pin" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="off" aria-label="PIN"><button class="btn b">Show my day</button></form><a class="btn" href="/kindle">Cancel</a>`);
    const card = (inner: string) => `<div class="card">${inner}</div>`;
    const switchTo = async (req: any, res: any, i: number, pin: string | null) => {
      const c: Ctx = req.ctx, dev: Dev | undefined = req.kdev;
      if (!dev) return res.redirect(303, "/kindle");
      const owner = req.kowner ?? c.user;
      const person = dev.d.people[i];
      if (!person) return res.redirect(303, "/kindle");
      if (person.id === Number(owner.id)) { await changeDev(dev.hash, stopShowing); return res.redirect(303, "/kindle"); }
      if (person.pin) {
        if (pinLocked(dev.d, person.id, now())) return tools.send(req, res, { title: "PIN", body: pinPage(c, i, person.name, "Too many wrong tries. Try again in 10 minutes.") }, 429);
        if (pin === null) return tools.send(req, res, { title: "PIN", body: pinPage(c, i, person.name) });
        if (!pinMatches(pin, person.pin)) {
          const d = await changeDev(dev.hash, (x) => pinWrong(x, person.id, now()));
          const locked = d ? pinLocked(d, person.id, now()) : false;
          return tools.send(req, res, { title: "PIN", body: pinPage(c, i, person.name, locked ? "Too many wrong tries. Try again in 10 minutes." : "That PIN isn't right.") }, 403);
        }
        await changeDev(dev.hash, (x) => pinRight(x, person.id));
      }
      const minutes = (await readConf(Number(owner.id))).show.minutes;
      await changeDev(dev.hash, (x) => startShowing(x, person.id, minutes, now()));
      res.redirect(303, "/kindle");
    };
    r.get("/connect/me", (req: any, res) => switchTo(req, res, Math.floor(Number(req.query.to)), null));
    r.post("/connect/me", (req: any, res) => switchTo(req, res, Math.floor(Number(req.body?.to)), String(req.body?.pin || "")));

    r.post("/connect/ok", async (req: any, res) => {
      const dev: Dev | undefined = req.kdev, what = String(req.body?.what || "");
      if (dev && what === "ann") await changeDev(dev.hash, (d) => ({ ...d, ann: null }));
      if (dev && what === "photo" && dev.d.photo) setCookie(req, res, PHOTO_SEEN, dev.d.photo.id, 24 * 3600);
      if (dev && what === "photo-off") await changeDev(dev.hash, (d) => ({ ...d, photo: null }));
      res.redirect(303, backTo(req.body?.back));
    });

    r.get("/connect/people", (req: any, res) => {
      const c: Ctx = req.ctx, dev: Dev | undefined = req.kdev;
      if (!dev) return res.redirect(303, "/kindle");
      const ownerId = Number((req.kowner ?? c.user).id);
      const rows = dev.d.people.map((p, i) => `<div class="row"><div class="t"><b>${esc(p.name)}</b><span class="d">${p.id === ownerId ? "This Kindle's account" : p.pin ? "Has a PIN" : "No PIN"}</span></div>${p.id === ownerId ? "" : `<div class="kc-rm"><form method="post" action="/kindle/connect/forget">${hidden(c.key, { to: String(i) })}<button class="btn">Remove</button></form></div>`}</div>`).join("");
      tools.send(req, res, { title: "People", body: `${tools.top(c)}<div class="card"><h1>People on this Kindle</h1>${rows}<p class="sm mut">To add someone: they scan the code on the fridge screen with their phone's camera and tap <b>Add me</b>. Each person can set a PIN from their phone.</p><a class="btn" href="/kindle">Done</a></div>` });
    });
    r.post("/connect/forget", async (req: any, res) => {
      const c: Ctx = req.ctx, dev: Dev | undefined = req.kdev;
      const person = dev?.d.people[Math.floor(Number(req.body?.to))];
      if (dev && person && person.id !== Number((req.kowner ?? c.user).id)) { await changeDev(dev.hash, (d) => removePerson(d, person.id)); await setMine(person.id, dev.hash, false); }
      res.redirect(303, "/kindle/connect/people");
    });

    r.get("/photo.jpg", async (req: any, res) => {
      const dev: Dev | undefined = req.kdev;
      const p = dev ? activePhoto(dev.d, now()) : null;
      if (!dev || !p) return res.status(404).end();
      const saved = await readJson(K.photo(dev.hash)) as { id?: string; b64?: string } | null;
      if (!saved?.b64 || saved.id !== p.id) return res.status(404).end();
      res.setHeader("Cache-Control", "private, max-age=3600");
      res.type("image/jpeg").send(Buffer.from(saved.b64, "base64"));
    });
    r.get("/camera.jpg", async (req: any, res) => {
      const c: Ctx = req.ctx;
      const owner = Number((req.kowner ?? c.user).id);
      const conf = await readConf(owner);
      if (!conf.camera || !conf.show.camera) return res.status(404).end();
      const got = await cameraStill(owner, conf);
      if (!got) return res.status(502).end();
      res.setHeader("Cache-Control", "private, no-store");
      res.type(got.type).send(got.bytes);
    });

    r.get("/connect/home", async (req: any, res) => {
      const c: Ctx = req.ctx;
      const conf = await readConf(Number((req.kowner ?? c.user).id));
      const said = req.query.r === "ok" ? "Done" : req.query.r === "no" ? "Didn't work" : req.query.r === "slow" ? "Too many taps. Wait a minute." : "";
      const body = conf.buttons.length && c.hub !== "work" ? homeButtons(c, conf.buttons, "/kindle/connect/home", said) : `<div class="card"><h1>Home</h1><p>Set up buttons for your lights and scenes in the Kindle Fridge Screen plugin on your phone (Connect).</p></div>`;
      tools.send(req, res, { title: "Home", body: `${tools.top(c)}${body}` });
    });
    r.post("/connect/press", async (req: any, res) => {
      const c: Ctx = req.ctx, dev: Dev | undefined = req.kdev;
      const back = backTo(req.body?.back), join = back.includes("?") ? "&" : "?";
      const owner = Number((req.kowner ?? c.user).id);
      const conf = await readConf(owner);
      const b = conf.buttons.find((x) => x.id === String(req.body?.id || ""));
      if (!b || c.hub === "work" || !conf.show.home) return res.redirect(303, back);
      if (!pressOk(`press:${dev?.hash || owner}`)) return res.redirect(303, `${back}${join}r=slow`);
      const ok = await press(b);
      res.redirect(303, `${back}${join}r=${ok ? "ok" : "no"}`);
    });
  }

  async function press(b: HomeButton): Promise<boolean> {
    const url = lock.open(b.url), body = b.body ? lock.open(b.body) : "";
    if (!url || !checkAddress(url).ok) return false;
    try { return await deps.callHook(b.method, url, body); } catch { return false; }
  }
  async function cameraStill(owner: number, conf: KindleConf): Promise<{ type: string; bytes: Buffer } | null> {
    const kept = camCache.get(owner), t = now();
    if (kept && t - kept.at < 60_000) return "none" in kept ? null : kept;
    const url = conf.camera ? lock.open(conf.camera.url) : "";
    const got = url && checkAddress(url).ok ? await deps.fetchImage(url).catch(() => null) : null;
    // The 2011 Kindle browser shows JPEG, PNG and GIF, not WebP or AVIF.
    const ok = got && /^image\/(jpeg|png|gif)$/.test(got.type) && got.bytes.length <= 5_000_000 ? got : null;
    camCache.set(owner, ok ? { at: t, type: ok.type, bytes: ok.bytes } : { at: t, none: true });
    if (camCache.size > 2000) camCache.delete(camCache.keys().next().value!);
    return ok;
  }

  /* ---- by voice (server/alexaSkill.ts): announce on every Kindle this person is on, and press a Home button by name ---- */
  const devicesOf = async (userId: number): Promise<{ hash: string }[]> => {
    const out: { hash: string }[] = [];
    for (const hash of await readMine(userId)) {
      const d = await readDev(hash);
      if (d && (d.owner === userId || d.people.some((p) => p.id === userId))) out.push({ hash });
    }
    return out;
  };
  const voice = {
    /** How many Kindles got it (0: not on a Kindle yet; -1: too many lately). */
    async announce(userId: number, by: string, text: string): Promise<number> {
      const t = text.replace(/\s+/g, " ").trim().slice(0, 200);
      if (!t) return 0;
      if (!sendOk(`send:${userId}`)) return -1;
      const id = randomBytes(6).toString("hex");
      let n = 0;
      for (const x of await devicesOf(userId)) { await changeDev(x.hash, (d) => announce(d, t, by.slice(0, 40), now(), id)); n++; }
      return n;
    },
    /** The Home buttons' names, for telling someone what they can say. */
    async buttons(userId: number): Promise<string[]> { return (await readConf(userId)).buttons.map((b) => b.name); },
    async press(userId: number, name: string): Promise<"ok" | "failed" | "missing" | "slow"> {
      const want = name.toLowerCase().replace(/[^a-z0-9 ]/g, "").replace(/\b(the|my|a)\b/g, "").replace(/\s+/g, " ").trim();
      const buttons = (await readConf(userId)).buttons;
      const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, "").replace(/\b(the|my|a)\b/g, "").replace(/\s+/g, " ").trim();
      const b = buttons.find((x) => norm(x.name) === want) || (want ? buttons.find((x) => norm(x.name).includes(want) || want.includes(norm(x.name))) : undefined);
      if (!b) return "missing";
      if (!pressOk(`press:voice:${userId}`)) return "slow";
      return (await press(b)) ? "ok" : "failed";
    },
  };

  /* ---- the phone side ---- */
  function registerApi(app: Express, auth: any): void {
    const P = "/api/kindle-link";
    const me = (req: any) => req.realUser || req.user;
    const uid = (req: any) => Number(me(req)?.id);
    const noStore = (_req: any, res: any, next: any) => { res.setHeader("Cache-Control", "no-store, private"); next(); };
    /** The Kindles this person is on, that they can still find. */
    const myDevices = async (userId: number): Promise<Dev[]> => {
      const out: Dev[] = [];
      for (const hash of await readMine(userId)) {
        const d = await readDev(hash);
        if (d && (d.owner === userId || d.people.some((p) => p.id === userId))) out.push({ hash, d });
      }
      return out;
    };
    const findMine = async (userId: number, id: unknown): Promise<Dev | null> => (await myDevices(userId)).find((x) => shortId(x.hash) === String(id || "")) ?? null;
    const view = (x: Dev, userId: number) => {
      const owner = x.d.owner === userId, self = x.d.people.find((p) => p.id === userId);
      return {
        id: shortId(x.hash), name: x.d.name, owner, pin: !!self?.pin,
        people: owner ? x.d.people.map((p, i) => ({ i, name: p.name, me: p.id === userId, pin: !!p.pin })) : undefined,
        showing: (() => { const w = showing(x.d, now()); return w ? w.name : ""; })(),
        announcement: (() => { const a = activeAnnouncement(x.d, now()); return a ? a.text : ""; })(),
        photo: !!activePhoto(x.d, now()),
      };
    };

    app.post(`${P}/pair`, auth, noStore, async (req: any, res) => {
      if (!pairOk(`pair:${uid(req)}`)) return res.status(429).json({ message: "Too many tries. Wait a few minutes." });
      const hash = devOfPair(req.body?.pair);
      const d = hash ? await readDev(hash) : null;
      if (!hash || !d) return res.status(404).json({ message: "That code has run out. Scan the code on the Kindle again." });
      const conf = await readConf(d.owner);
      res.json({ name: d.name, added: d.people.some((p) => p.id === uid(req)), minutes: conf.show.minutes, owner: d.owner === uid(req) });
    });
    const joinPair = async (req: any, res: any, show: boolean) => {
      if (!pairOk(`pair:${uid(req)}`)) return res.status(429).json({ message: "Too many tries. Wait a few minutes." });
      const hash = devOfPair(req.body?.pair);
      if (!hash) return res.status(404).json({ message: "That code has run out. Scan the code on the Kindle again." });
      const u = me(req), id = uid(req);
      let full = false;
      const d0 = await readDev(hash);
      if (!d0) return res.status(404).json({ message: "That Kindle isn't signed in any more." });
      const minutes = (await readConf(d0.owner)).show.minutes;
      const d = await changeDev(hash, (x) => {
        const added = addPerson(x, { id, name: firstName(u) });
        if (!added) { full = true; return x; }
        return show && id !== x.owner ? startShowing(added, id, minutes, now()) : show ? stopShowing(added) : added;
      });
      if (full) return res.status(409).json({ message: "This Kindle has 8 people already. Remove someone on the Kindle (People) first." });
      if (!d) return res.status(404).json({ message: "That Kindle isn't signed in any more." });
      await setMine(id, hash, true);
      res.json({ ok: true, name: d.name, minutes, until: d.show?.until ?? 0 });
    };
    app.post(`${P}/show`, auth, noStore, (req, res) => joinPair(req, res, true));
    app.post(`${P}/join`, auth, noStore, (req, res) => joinPair(req, res, false));

    app.get(`${P}/mine`, auth, noStore, async (req: any, res) => {
      const list = await myDevices(uid(req));
      res.json({ kindles: list.map((x) => view(x, uid(req))) });
    });
    app.post(`${P}/leave`, auth, noStore, async (req: any, res) => {
      const x = await findMine(uid(req), req.body?.id);
      if (!x) return res.status(404).json({ message: "That Kindle isn't yours any more." });
      const owner = x.d.owner === uid(req);
      // The owner removes someone (by their place in the list); anyone removes themselves.
      const target = owner && Number.isInteger(req.body?.person) ? x.d.people[req.body.person]?.id : uid(req);
      if (!target) return res.status(404).json({ message: "That person isn't on this Kindle." });
      if (target === x.d.owner) return res.status(400).json({ message: "This is your Kindle. Sign it out on the Kindle (More, Settings) to forget it." });
      await changeDev(x.hash, (d) => removePerson(d, target));
      await setMine(target, x.hash, false);
      res.json({ ok: true });
    });
    app.post(`${P}/pin`, auth, noStore, async (req: any, res) => {
      const x = await findMine(uid(req), req.body?.id);
      if (!x) return res.status(404).json({ message: "That Kindle isn't yours any more." });
      const pin = String(req.body?.pin ?? "");
      if (pin && !pinOk(pin)) return res.status(400).json({ message: "A PIN is 4 digits." });
      await changeDev(x.hash, (d) => ({ ...d, people: d.people.map((p) => (p.id === uid(req) ? { ...p, pin: pin ? hashPin(pin) : "" } : p)), fails: pinRight(d, uid(req)).fails }));
      res.json({ ok: true, pin: !!pin });
    });
    app.post(`${P}/rename`, auth, noStore, async (req: any, res) => {
      const x = await findMine(uid(req), req.body?.id);
      if (!x || x.d.owner !== uid(req)) return res.status(404).json({ message: "Only the Kindle's own account can rename it." });
      const name = String(req.body?.name || "").replace(/\s+/g, " ").trim().slice(0, 40);
      if (!name) return res.status(400).json({ message: "Give it a name." });
      await changeDev(x.hash, (d) => ({ ...d, name }));
      res.json({ ok: true, name });
    });

    const announceAll = async (userId: number, by: string, text: string): Promise<number> => {
      const id = randomBytes(6).toString("hex");
      let n = 0;
      for (const x of await myDevices(userId)) { await changeDev(x.hash, (d) => announce(d, text, by, now(), id)); n++; }
      return n;
    };
    app.post(`${P}/announce`, auth, noStore, async (req: any, res) => {
      const text = String(req.body?.text || "").replace(/\s+/g, " ").trim().slice(0, 200);
      if (!text) return res.status(400).json({ message: "Type what to announce." });
      if (!sendOk(`send:${uid(req)}`)) return res.status(429).json({ message: "That's a lot of announcements. Try again later." });
      const n = await announceAll(uid(req), firstName(me(req)), text);
      if (!n) return res.status(404).json({ message: "You're not on a Kindle yet. Scan the code on a Kindle's fridge screen first." });
      res.json({ ok: true, sent: n });
    });
    app.post(`${P}/announce/clear`, auth, noStore, async (req: any, res) => {
      for (const x of await myDevices(uid(req))) await changeDev(x.hash, (d) => ({ ...d, ann: null }));
      res.json({ ok: true });
    });

    app.post(`${P}/photo`, auth, noStore, async (req: any, res) => {
      const b64 = typeof req.body?.jpeg === "string" ? req.body.jpeg.replace(/^data:image\/jpeg;base64,/, "") : "";
      const bytes = b64 && /^[A-Za-z0-9+/=]+$/.test(b64) ? Buffer.from(b64, "base64") : Buffer.alloc(0);
      if (bytes.length < 100 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return res.status(400).json({ message: "Pick a photo." });
      if (bytes.length > MAX_PHOTO) return res.status(413).json({ message: "That photo is too big." });
      if (!sendOk(`send:${uid(req)}`)) return res.status(429).json({ message: "That's a lot of photos. Try again later." });
      const minutes = (PHOTO_MINUTES as readonly number[]).includes(req.body?.minutes) ? req.body.minutes : 10;
      const id = randomBytes(6).toString("hex");
      let n = 0;
      for (const x of await myDevices(uid(req))) {
        await deps.store.set(K.photo(x.hash), JSON.stringify({ id, b64: bytes.toString("base64") }));
        await changeDev(x.hash, (d) => sharePhoto(d, id, firstName(me(req)), minutes, now()));
        n++;
      }
      if (!n) return res.status(404).json({ message: "You're not on a Kindle yet. Scan the code on a Kindle's fridge screen first." });
      res.json({ ok: true, sent: n });
    });
    app.post(`${P}/photo/off`, auth, noStore, async (req: any, res) => {
      for (const x of await myDevices(uid(req))) { await changeDev(x.hash, (d) => ({ ...d, photo: null })); await deps.store.set(K.photo(x.hash), ""); }
      res.json({ ok: true });
    });

    const confView = (c: KindleConf) => ({
      show: c.show, canSave: lock.ready,
      camera: c.camera ? { name: c.camera.name, where: maskAddress(lock.open(c.camera.url)) } : null,
      buttons: c.buttons.map((b) => ({ id: b.id, name: b.name, icon: b.icon, method: b.method, where: maskAddress(lock.open(b.url)), body: !!b.body })),
    });
    app.get(`${P}/conf`, auth, noStore, async (req: any, res) => res.json(confView(await readConf(uid(req)))));
    app.put(`${P}/show`, auth, noStore, async (req: any, res) => {
      const c = await readConf(uid(req));
      const s: ConnectShow = cleanConf({ show: { ...c.show, ...(req.body?.show || {}) } }).show;
      await writeConf(uid(req), { ...c, show: s });
      res.json(confView({ ...c, show: s }));
    });
    app.put(`${P}/camera`, auth, noStore, async (req: any, res) => {
      const c = await readConf(uid(req));
      if (req.body?.off) { await writeConf(uid(req), { ...c, camera: null }); camCache.delete(uid(req)); return res.json(confView({ ...c, camera: null })); }
      if (!lock.ready) return res.status(503).json({ message: "Saving addresses isn't set up on the server yet." });
      const name = String(req.body?.name || "Camera").replace(/\s+/g, " ").trim().slice(0, 40) || "Camera";
      let url = c.camera?.url || "";
      if (req.body?.url) { const a = checkAddress(req.body.url); if (!a.ok) return res.status(400).json({ message: a.why }); url = lock.seal(a.url); }
      if (!url) return res.status(400).json({ message: "Paste the camera's snapshot address." });
      const next = { ...c, camera: { name, url } };
      await writeConf(uid(req), next); camCache.delete(uid(req));
      res.json(confView(next));
    });
    app.post(`${P}/camera/test`, auth, noStore, async (req: any, res) => {
      if (!testOk(`test:${uid(req)}`)) return res.status(429).json({ message: "Wait a minute before trying again." });
      const c = await readConf(uid(req));
      if (!c.camera) return res.status(404).json({ message: "Add a camera first." });
      camCache.delete(uid(req));
      const got = await cameraStill(uid(req), c);
      res.json(got ? { ok: true, message: "It works. The Kindle shows a new picture every few minutes." } : { ok: false, message: "No picture came back. Check the address works from outside your home, and that it gives a JPEG or PNG." });
    });
    app.put(`${P}/button`, auth, noStore, async (req: any, res) => {
      const c = await readConf(uid(req));
      if (!lock.ready) return res.status(503).json({ message: "Saving addresses isn't set up on the server yet." });
      const had = c.buttons.find((b) => b.id === String(req.body?.id || ""));
      if (!had && c.buttons.length >= MAX_BUTTONS) return res.status(400).json({ message: "8 buttons at most." });
      const name = String(req.body?.name || "").replace(/\s+/g, " ").trim().slice(0, 30);
      if (!name) return res.status(400).json({ message: "Name the button." });
      let url = had?.url || "";
      if (req.body?.url) { const a = checkAddress(req.body.url); if (!a.ok) return res.status(400).json({ message: a.why }); url = lock.seal(a.url); }
      if (!url) return res.status(400).json({ message: "Paste the address the button calls." });
      let body = had?.body || "";
      if (typeof req.body?.body === "string") { const b = checkBody(req.body.body); if (!b.ok) return res.status(400).json({ message: b.why }); body = b.body ? lock.seal(b.body) : ""; }
      const icon = (HOME_ICONS as readonly string[]).includes(req.body?.icon) ? req.body.icon : had?.icon || "bulb";
      const method = req.body?.method === "GET" ? "GET" : req.body?.method === "POST" ? "POST" : had?.method || "POST";
      const b: HomeButton = { id: had?.id || randomBytes(5).toString("hex"), name, icon, method, url, body };
      const next = { ...c, buttons: had ? c.buttons.map((x) => (x.id === had.id ? b : x)) : [...c.buttons, b] };
      await writeConf(uid(req), next);
      res.json(confView(next));
    });
    app.delete(`${P}/button/:id`, auth, noStore, async (req: any, res) => {
      const c = await readConf(uid(req));
      const next = { ...c, buttons: c.buttons.filter((b) => b.id !== String(req.params.id)) };
      await writeConf(uid(req), next);
      res.json(confView(next));
    });
    app.post(`${P}/button/:id/test`, auth, noStore, async (req: any, res) => {
      if (!testOk(`test:${uid(req)}`)) return res.status(429).json({ message: "Wait a minute before trying again." });
      const b = (await readConf(uid(req))).buttons.find((x) => x.id === String(req.params.id));
      if (!b) return res.status(404).json({ message: "That button is gone." });
      const ok = await press(b);
      res.json({ ok, message: ok ? "It worked." : "It didn't answer OK. Check the address, and that it works from outside your home." });
    });

    // Siri and the Shortcuts app ("Add milk to the Kindle list", "Announce on the Kindle"), by way of the app.
    app.post(`${P}/siri`, auth, noStore, async (req: any, res) => {
      const what = String(req.body?.do || ""), text = String(req.body?.text || "").replace(/\s+/g, " ").trim();
      if (!text) return res.status(400).json({ message: "Say what to add." });
      if (what === "announce") {
        if (!sendOk(`send:${uid(req)}`)) return res.status(429).json({ message: "That's a lot of announcements. Try again later." });
        const n = await announceAll(uid(req), firstName(me(req)), text.slice(0, 200));
        return n ? res.json({ ok: true, message: `Announced on ${n === 1 ? "your Kindle" : `${n} Kindles`}.` }) : res.status(404).json({ message: "You're not on a Kindle yet." });
      }
      if (what === "add" && deps.addGrocery) {
        try { return res.json({ ok: true, message: await deps.addGrocery(uid(req), text.slice(0, 60)) }); }
        catch (e: any) { return res.status(500).json({ message: e?.message || "Couldn't add it." }); }
      }
      res.status(400).json({ message: "Unknown." });
    });
  }

  return { prepare, decorate, preview, routes, registerApi, signInQr, signedOut, voice };
}

/* ---------------- calling a button's address (SSRF-safe) ---------------- */
export function hookCaller(publicHost: (host: string) => Promise<boolean>) {
  return async (method: "GET" | "POST", start: string, body: string): Promise<boolean> => {
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 8000);
    try {
      let url = start;
      for (let hop = 0; hop < 4; hop++) {
        const a = checkAddress(url);
        if (!a.ok || !(await publicHost(new URL(a.url).hostname))) return false;
        const r = await fetch(a.url, {
          method, redirect: "manual", signal: ctl.signal,
          headers: body ? { "Content-Type": "application/json", "User-Agent": "TodoSuperApp-Kindle/1" } : { "User-Agent": "TodoSuperApp-Kindle/1" },
          body: method === "POST" ? body || undefined : undefined,
        });
        try { await r.body?.cancel(); } catch { /* fine */ }
        if (r.status >= 300 && r.status < 400 && r.headers.get("location")) { url = new URL(r.headers.get("location")!, a.url).toString(); continue; }
        return r.status >= 200 && r.status < 300;
      }
      return false;
    } catch { return false; } finally { clearTimeout(timer); }
  };
}

export { defaultShow, SHOW_MINUTES };
