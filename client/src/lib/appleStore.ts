// Todo Super App Unlimited bought in the iPhone app with Apple's in-app purchase (native/arise-store, StoreKit 2).
// The server checks each purchase Apple signs (server/appleStore.ts) and turns Todo Super App Unlimited on for the
// signed-in account. Builds without the plugin (older TestFlight builds, the website) never show it.
import { API_BASE } from "@/lib/queryClient";
import { hasNativePlugin, nativeAppInfo, nativeCall, nativeListen } from "@/lib/nativeApp";

const PLUGIN = /AriseStore/;
const call = (method: string, options?: unknown) => nativeCall(PLUGIN, "AriseStore", method, options);

/** This app build can sell Todo Super App Unlimited with Apple. */
export const appleStoreReady = (): boolean => hasNativePlugin(PLUGIN);
/** This app's Todo Super App Unlimited product in App Store Connect. */
export const allAccessProductId = (): string => `${nativeAppInfo().bundle}.allaccess.monthly`;

/** The App Store country (e.g. "USA"), or "" when it can't be told. */
export async function appStoreCountry(): Promise<string> {
  if (!appleStoreReady()) return "";
  try { return String((await call("storefront"))?.country || ""); } catch { return ""; }
}

/** trialDays: the free trial this Apple ID can still start (0 when none or used). offerDays: the trial set in App Store
 *  Connect for new subscribers, whether or not this Apple ID can still have it. */
export type AppleOffer = { price: string; trialDays: number; offerDays: number };
/** Todo Super App Unlimited in the App Store here: Apple's price ("$9.99") and the free trial this Apple ID can still
 *  start (0 when there's none, or they've had it); null when the App Store doesn't offer it. */
export async function allAccessAppleOffer(): Promise<AppleOffer | null> {
  if (!appleStoreReady()) return null;
  try {
    const p = await call("product", { id: allAccessProductId() });
    if (!p?.available) return null;
    const days = Math.max(0, Math.floor(Number(p.trialDays) || 0));
    return { price: String(p.displayPrice), trialDays: p.trialEligible === true ? days : 0, offerDays: days };
  } catch { return null; }
}
/** The price Apple shows for Todo Super App Unlimited here ("$9.99"), or null when the App Store doesn't offer it. */
export async function allAccessApplePrice(): Promise<string | null> {
  return (await allAccessAppleOffer())?.price ?? null;
}

async function api(path: string, token: string, body?: unknown) {
  const r = await fetch(`${API_BASE}${path}`, { method: body ? "POST" : "GET", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined, cache: "no-store" });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d?.message || "That didn't work. Please try again.");
  return d;
}

/** Hands Apple's signed purchases to the server. */
export async function sendApplePurchases(token: string, transactions: string[]) {
  if (!transactions.length) return null;
  return api("/api/all-access/apple", token, { transactions });
}

export type AppleBuy = { status: "purchased" | "pending" | "cancelled"; live?: boolean };
/** Buys Todo Super App Unlimited with Apple for the signed-in account. */
export async function buyAllAccessWithApple(token: string): Promise<AppleBuy> {
  const { token: accountToken } = await api("/api/all-access/apple-token", token);
  const r = await call("purchase", { id: allAccessProductId(), token: accountToken });
  if (r?.status !== "purchased" || !r.jws) return { status: r?.status === "pending" ? "pending" : "cancelled" };
  const saved = await sendApplePurchases(token, [String(r.jws)]);
  return { status: "purchased", live: !!saved?.live };
}

/** Asks the App Store for purchases made before (a new phone, a reinstall) and sends them. */
export async function restoreApplePurchases(token: string) {
  const r = await call("restore");
  const list: string[] = Array.isArray(r?.transactions) ? r.transactions.map(String) : [];
  return list.length ? sendApplePurchases(token, list) : { ok: true, live: false, none: true };
}

/** Apple's own Manage Subscriptions sheet (to cancel or change a plan bought in the app). */
export const manageAppleSubscription = () => call("manage").catch(() => undefined);

// ——— Arise Credits (packs for plugins people make; shared/creatorStore.ts) ———————————————————————————
/** A credit pack's App Store product in this app. */
export const creditPackProductId = (pack: string): string => `${nativeAppInfo().bundle}.credits.${pack}`;
/** Apple's price for a credit pack here ("$4.99"), or null when the App Store doesn't offer it. */
export async function creditPackApplePrice(pack: string): Promise<string | null> {
  if (!appleStoreReady()) return null;
  try { const p = await call("product", { id: creditPackProductId(pack) }); return p?.available ? String(p.displayPrice) : null; } catch { return null; }
}
/** Buys a credit pack with Apple; the server adds the credits to the signed-in account. */
export async function buyCreditsWithApple(token: string, pack: string): Promise<{ status: "purchased" | "pending" | "cancelled"; credits?: number }> {
  const { token: accountToken } = await api("/api/credits/apple-token", token);
  const r = await call("purchase", { id: creditPackProductId(pack), token: accountToken });
  if (r?.status !== "purchased" || !r.jws) return { status: r?.status === "pending" ? "pending" : "cancelled" };
  const saved = await api("/api/credits/apple", token, { transactions: [String(r.jws)] });
  return { status: "purchased", credits: Number(saved?.credits) || 0 };
}
/** Whether Apple's signed purchase is a credit pack (read from its payload; the server checks the signature). */
export const isCreditPurchase = (jws: string): boolean => {
  try { const part = jws.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"); return /\.credits\.\d+$/.test(String(JSON.parse(atob(part + "===".slice((part.length + 3) % 4)))?.productId || "")); } catch { return false; }
};

let started = "";
/** On opening the app signed in: sends running subscriptions (renewals) and listens for new ones. */
export function startAppleSync(token: string | null) {
  if (!token || !appleStoreReady() || started === token) return;
  started = token;
  call("entitlements").then((r) => sendApplePurchases(token, Array.isArray(r?.transactions) ? r.transactions.map(String) : [])).catch(() => {});
  // A credit pack approved later (Ask to Buy) goes to the credits; everything else to Todo Super App Unlimited.
  void nativeListen("AriseStore", "transaction", (d: any) => {
    if (!d?.jws || !started) return;
    const jws = String(d.jws);
    (isCreditPurchase(jws) ? api("/api/credits/apple", started, { transactions: [jws] }) : sendApplePurchases(started, [jws])).catch(() => {});
  });
}
