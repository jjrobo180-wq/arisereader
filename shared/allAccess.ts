// Todo Super App Unlimited, as people see it: one $10-a-month plan for every Arise app (sold in server/plans.ts,
// kind "all_access"). Shared by the website, the iPhone apps and Podster.
import { PLUGIN_COUNT_LABEL } from "./pluginCount";
export const ALL_ACCESS = {
  name: "Todo Super App Unlimited",
  price: "$10",
  per: "a month",
  /** Where it's bought (the website; the iPhone apps link here only where Apple allows it). */
  url: "https://arisetodo.com/app#/all-access",
  /** A free trial for first-time subscribers (website: Stripe; iPhone: the introductory offer in App Store Connect). */
  trialDays: 3,
  /** Storage that comes with it (Drive, files and photos). Free accounts have 1 GB (shared/driveApp.ts). */
  storageGb: 50,
  /** Free accounts can try the AI this many times in all, never reset (enforced in server/plans.ts aiMeter). */
  freeAiTries: 5,
  /** What it includes, most important first, then what it adds in the other Arise apps (shown smaller). */
  perks: [
    { app: `All ${PLUGIN_COUNT_LABEL} plugins`, detail: "Every plugin in the Plugin Store, in LifeHub, FamilyHub and WorkHub" },
    { app: "Arise Intelligence", detail: "The AI that knows your day: adds tasks, plans your week, makes documents and answers anything" },
    { app: "50 GB of storage", detail: "For your files, photos and documents (Free has 1 GB)" },
    { app: "Notes", detail: "Notes Plus: 1,500 recording minutes a month" },
    { app: "Premium plugins", detail: "Fitness, health and food: workouts, sleep, meal plans, recipes and every premium tracker" },
    { app: "Arise Podcasts", detail: "Ad-free listening" },
  ],
} as const;

/** Apps in the US App Store may show a price and link to buying on the website (App Review 3.1.1(a),
 *  US storefront, since 2025). Elsewhere the iPhone apps show what's included, with no price or link.
 *  The phone's region stands in for the App Store country. */
export function usRegion(lang?: string | null): boolean {
  const tags = [lang, ...(typeof navigator !== "undefined" ? [navigator.language, ...(navigator.languages || [])] : [])].filter(Boolean) as string[];
  let region = "";
  try { region = new Intl.DateTimeFormat().resolvedOptions().locale.split("-").find((p, i) => i > 0 && /^[A-Z]{2}$/.test(p)) || ""; } catch { /* no Intl */ }
  if (!region) for (const t of tags) { const m = /-([A-Za-z]{2})(?:-|$)/.exec(t); if (m) { region = m[1].toUpperCase(); break; } }
  return region === "US";
}

/** The app a person came from: the Todo Super App Unlimited page wears that app's name and colors and sends them back to it. */
export type AllAccessApp = "todo" | "fit" | "notes" | "podster";
export const ALL_ACCESS_APPS: Record<AllAccessApp, { name: string; from: string; to: string; site: string; perk: string }> = {
  todo: { name: "Todo Super App", from: "#7c3aed", to: "#4f46e5", site: "https://arisetodo.com/", perk: `All ${PLUGIN_COUNT_LABEL} plugins` },
  fit: { name: "Cooked Fitness by Arise", from: "#ff5a1f", to: "#e0401a", site: "https://arisetodo.com/cooked/", perk: "Premium plugins" },
  notes: { name: "Arise Notes", from: "#5169ed", to: "#11b9af", site: "https://arisetodo.com/notes/", perk: "Notes" },
  podster: { name: "Podster", from: "#8b64e9", to: "#5169ed", site: "https://arisetodo.com/podster/", perk: "Arise Podcasts" },
};
export const isAllAccessApp = (v: unknown): v is AllAccessApp => typeof v === "string" && v in ALL_ACCESS_APPS;

/** The Todo Super App Unlimited page for one app, signed in when there's a one-use code. */
export function allAccessLink(app: AllAccessApp = "todo", code?: string | null): string {
  const q = new URLSearchParams();
  if (code && /^[a-f0-9]{64}$/.test(code)) q.set("signin", code);
  if (app !== "todo") q.set("for", app);
  const qs = q.toString();
  return `https://arisetodo.com/app${qs ? `?${qs}` : ""}#/all-access`;
}
