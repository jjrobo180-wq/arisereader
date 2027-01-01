// Wartime's server side (shared/wartime.ts has the logic): the profile (mode, reminder time, days read, journal,
// saved stories) on the account, so it's the same on every device and in every hub. Every History plugin (shared/warList.ts)
// keeps its own: World War II under wartime_profile:<user> as it always has, the others under wartime_profile:<war>:<user>.
//   GET/PUT /api/wartime/profile[?war=ww1|civilwar|koreanwar|vietnamwar]
import type { Express, RequestHandler } from "express";
import { cleanWarProfile, mergeWarProfiles, type WarProfile } from "../shared/wartime";
import { isWarId } from "../shared/warList";

/** Where a war's profile is kept for a user (World War II keeps the key it always had). */
export const profileKey = (war: unknown, user: number) => (isWarId(war) && war !== "ww2" ? `wartime_profile:${war}:${user}` : `wartime_profile:${user}`);

type Settings = { getSetting(key: string): Promise<string | null | undefined>; upsertSetting(key: string, value: string): Promise<unknown> };
const parse = (s: string | null | undefined): unknown => { try { return s ? JSON.parse(s) : null; } catch { return null; } };

export function registerWartimeRoutes(app: Express, auth: RequestHandler, settings: Settings) {
  const uid = (req: any) => Number(req.user?.id) || 0;
  const key = (req: any) => profileKey(req.query?.war ?? req.body?.war, uid(req));
  let chain: Promise<unknown> = Promise.resolve();
  const serial = <T,>(fn: () => Promise<T>): Promise<T> => { const run = chain.then(fn, fn); chain = run.catch(() => {}); return run; };
  app.get("/api/wartime/profile", auth, async (req: any, res) => {
    res.set("Cache-Control", "no-store");
    const saved = await settings.getSetting(key(req)).catch(() => "");
    res.json({ profile: saved ? cleanWarProfile(parse(saved)) : null });
  });
  app.put("/api/wartime/profile", auth, async (req: any, res) => {
    const mine = cleanWarProfile(req.body?.profile);
    try {
      const out = await serial(async () => {
        const saved = await settings.getSetting(key(req));
        const merged: WarProfile = saved ? mergeWarProfiles(mine, cleanWarProfile(parse(saved))) : mine;
        await settings.upsertSetting(key(req), JSON.stringify(merged));
        return merged;
      });
      res.json({ profile: out });
    } catch { res.status(503).json({ message: "Couldn't save right now." }); }
  });
}
