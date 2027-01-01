// Web push, built on Node's own crypto (VAPID sign-in + RFC 8291 message encryption),
// so it needs no extra package. Works for iPhone/iPad Home Screen apps (iOS 16.4+),
// Android, and desktop browsers.
import crypto from "node:crypto";

export type VapidKeys = { publicKey: string; privateKey: string; subject: string };
export type PushSubscriptionInfo = { endpoint: string; keys: { p256dh: string; auth: string } };
export type PushMessage = { /** Reply from the notification on iPhone (server/applePush.ts). */ reply?: { kind: "mail" | "chat"; id: string }; title: string; body: string; url?: string; tag?: string; /** The line under the title on iPhone; browsers show it above the words. */ subtitle?: string; /** Stays on screen and buzzes until it is dealt with (a timer going off). */ urgent?: boolean; /** Notifications with these tags are taken away when this one arrives. */ closeTags?: string[];
  /** Lets the notification be snoozed from its own button (server/pushNotifications.ts): who, which reminder, and a signature. */ snooze?: { u: number; key: string; sig: string } };
export type PushResult = { ok: boolean; status: number; gone: boolean };

const b64u = (buf: Buffer) => buf.toString("base64url");
const fromB64u = (text: string) => Buffer.from(text, "base64url");

/** A fresh sign-in key pair, as the two url-safe strings browsers and push services use. */
export function generateVapidKeys(): { publicKey: string; privateKey: string } {
  const { privateKey, publicKey } = crypto.generateKeyPairSync("ec", { namedCurve: "prime256v1" });
  const jwk = privateKey.export({ format: "jwk" }) as { d: string };
  const pub = publicKey.export({ format: "jwk" }) as { x: string; y: string };
  const raw = Buffer.concat([Buffer.from([4]), fromB64u(pub.x), fromB64u(pub.y)]);
  return { publicKey: b64u(raw), privateKey: jwk.d };
}

function privateKeyObject(keys: VapidKeys) {
  const pub = fromB64u(keys.publicKey);
  return crypto.createPrivateKey({
    format: "jwk",
    key: { kty: "EC", crv: "P-256", d: keys.privateKey, x: b64u(pub.subarray(1, 33)), y: b64u(pub.subarray(33, 65)) },
  });
}

/** The signed pass that tells the push service this message comes from us. */
export function vapidAuthorization(endpoint: string, keys: VapidKeys, nowMs = Date.now()): string {
  const audience = new URL(endpoint).origin;
  const header = b64u(Buffer.from(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const claims = b64u(Buffer.from(JSON.stringify({ aud: audience, exp: Math.floor(nowMs / 1000) + 12 * 3600, sub: keys.subject })));
  const signature = crypto.sign("sha256", Buffer.from(`${header}.${claims}`), { key: privateKeyObject(keys), dsaEncoding: "ieee-p1363" });
  return `vapid t=${header}.${claims}.${b64u(signature)}, k=${keys.publicKey}`;
}

/** Encrypts a message so only the subscribed device can read it (aes128gcm). */
export function encryptPush(payload: Buffer, subscription: PushSubscriptionInfo): Buffer {
  const userPublic = fromB64u(subscription.keys.p256dh);
  const authSecret = fromB64u(subscription.keys.auth);
  if (userPublic.length !== 65 || authSecret.length < 16) throw new Error("Bad push subscription keys");

  const ecdh = crypto.createECDH("prime256v1");
  ecdh.generateKeys();
  const serverPublic = ecdh.getPublicKey();
  const shared = ecdh.computeSecret(userPublic);

  const keyInfo = Buffer.concat([Buffer.from("WebPush: info\0"), userPublic, serverPublic]);
  const ikm = Buffer.from(crypto.hkdfSync("sha256", shared, authSecret, keyInfo, 32));
  const salt = crypto.randomBytes(16);
  const cek = Buffer.from(crypto.hkdfSync("sha256", ikm, salt, Buffer.from("Content-Encoding: aes128gcm\0"), 16));
  const nonce = Buffer.from(crypto.hkdfSync("sha256", ikm, salt, Buffer.from("Content-Encoding: nonce\0"), 12));

  const cipher = crypto.createCipheriv("aes-128-gcm", cek, nonce);
  const body = Buffer.concat([cipher.update(Buffer.concat([payload, Buffer.from([2])])), cipher.final(), cipher.getAuthTag()]);
  const size = Buffer.alloc(4);
  size.writeUInt32BE(4096);
  return Buffer.concat([salt, size, Buffer.from([serverPublic.length]), serverPublic, body]);
}

/**
 * The push services phones and browsers really use. A device's address is checked against this before anything is
 * sent to it, so nobody can sign up an address of their own and have the server send requests there.
 * (PUSH_EXTRA_HOSTS, a comma-separated list of host names, adds more.)
 */
const PUSH_HOSTS = [
  /^fcm\.googleapis\.com$/, // Chrome, Edge, Opera, Brave, Samsung Internet and the other Chromium browsers
  /^android\.googleapis\.com$/, // older Chrome on Android
  /(^|\.)push\.services\.mozilla\.com$/, // Firefox
  /(^|\.)push\.apple\.com$/, // Safari, and Home Screen apps on iPhone and iPad
  /(^|\.)notify\.windows\.com$/, // Edge on Windows
];

export function isPushServiceUrl(endpoint: string, extraHosts: string[] = (process.env.PUSH_EXTRA_HOSTS || "").split(",")): boolean {
  try {
    const url = new URL(endpoint);
    if (url.protocol !== "https:" || url.username || url.password) return false;
    if (url.port && url.port !== "443") return false;
    const host = url.hostname.toLowerCase();
    return PUSH_HOSTS.some((pattern) => pattern.test(host)) || extraHosts.some((extra) => extra.trim().toLowerCase() === host);
  } catch {
    return false;
  }
}

export async function sendWebPush(subscription: PushSubscriptionInfo, message: PushMessage, keys: VapidKeys, fetchImpl: typeof fetch = fetch): Promise<PushResult> {
  if (!isPushServiceUrl(subscription.endpoint)) throw new Error("That is not an address of a known push service.");
  const payload = Buffer.from(JSON.stringify(message).slice(0, 3000));
  const response = await fetchImpl(subscription.endpoint, {
    method: "POST",
    redirect: "manual", // a push service answers directly; being sent somewhere else is never right
    headers: {
      Authorization: vapidAuthorization(subscription.endpoint, keys),
      "Content-Encoding": "aes128gcm",
      "Content-Type": "application/octet-stream",
      TTL: "86400",
      Urgency: "normal",
    },
    body: new Uint8Array(encryptPush(payload, subscription)),
    signal: AbortSignal.timeout(15_000),
  });
  // 404 / 410: the device turned notifications off or removed the app, so forget it.
  return { ok: response.ok, status: response.status, gone: response.status === 404 || response.status === 410 };
}
