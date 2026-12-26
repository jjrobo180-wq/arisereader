// Arise Offline AI's taught facts (shared/offlineAi): the admin teaches a fact here, and every device picks it up the
// next time it's online (client/src/lib/offlineAi.ts refreshFacts, once a day). Kept in app_settings, so it's data:
// no app build.
//   GET    /api/offline-ai/facts             everyone (kept 5 minutes): the taught facts
//   POST   /api/admin/offline-ai/facts       the admin: { ask, answer } adds one ("pool hours, when does the pool open")
//   DELETE /api/admin/offline-ai/facts/:id   the admin: takes one out
//   GET    /api/offline-ai/pack?have=V       everyone (kept 5 minutes): the knowledge pack, or { same: true } when the
//                                            phone already has version V. With &store=db (builds that keep it in the
//                                            phone's database storage) the whole pack; without it (older builds) at
//                                            most PACK_SMALL_CHARS of Q&A, so it can't crowd their other saves.
//   PUT    /api/admin/offline-ai/pack        the admin: { qa, news } replaces the admin's part of the pack
// The knowledge pack (shared/offlineAi/pack.ts) is more Q&A and dated news: data only, read by code the app already has.
// It's what ships in server/offlineAiPackData.ts (a server deploy, no app build) plus what the admin adds here.
import type { Express, RequestHandler } from "express";
import { cleanTaughtFacts, factWords, type TaughtFact } from "../shared/offlineAi/taught";
import { cleanPack, cutQa, packFingerprint, parseNewsLines, PACK_LIMITS, PACK_SMALL_CHARS, type KnowledgePack } from "../shared/offlineAi/pack";
import { PACK_QA, PACK_NEWS } from "./offlineAiPackData";
import { howToLines, packLines } from "./offlineAiPackKnowledge";
import { batch3Lines } from "./offlineAiPackBatch3";
import { batch4Lines } from "./offlineAiPackBatch4";
import { batch5Lines } from "./offlineAiPackBatch5";
import { batch6Lines } from "./offlineAiPackBatch6";
import { batch7Lines } from "./offlineAiPackBatch7";
import { batch8Lines } from "./offlineAiPackBatch8";
import { batch9Lines } from "./offlineAiPackBatch9";
import { batch11Lines } from "./offlineAiPackBatch11";
import { batch12Lines } from "./offlineAiPackBatch12";
import { batch13Lines } from "./offlineAiPackBatch13";
import { batch14Lines } from "./offlineAiPackBatch14";
import { batch15Lines } from "./offlineAiPackBatch15";
import { batch16Lines } from "./offlineAiPackBatch16";
import { batch17Lines } from "./offlineAiPackBatch17";
import { batch18Lines } from "./offlineAiPackBatch18";
import { batch19Lines } from "./offlineAiPackBatch19";
import { batch20Lines } from "./offlineAiPackBatch20";
import { batch21Lines } from "./offlineAiPackBatch21";
import { batch22Lines, spellGuardLines } from "./offlineAiPackBatch22";
import { batch23Lines } from "./offlineAiPackBatch23";
import { batch24Lines } from "./offlineAiPackBatch24";
import { batch25Lines } from "./offlineAiPackBatch25";
import { batch26Lines } from "./offlineAiPackBatch26";
import { batch27Lines } from "./offlineAiPackBatch27";
import { batch28Lines } from "./offlineAiPackBatch28";
import { batch29Lines } from "./offlineAiPackBatch29";
import { batch30Lines } from "./offlineAiPackBatch30";
import { batch31Lines } from "./offlineAiPackBatch31";
import { batch32Lines } from "./offlineAiPackBatch32";
import { batch33Lines } from "./offlineAiPackBatch33";
import { batch34Lines } from "./offlineAiPackBatch34";
import { batch35Lines } from "./offlineAiPackBatch35";
import { batch36Lines } from "./offlineAiPackBatch36";
import { batch37Lines } from "./offlineAiPackBatch37";
import { batch38Lines } from "./offlineAiPackBatch38";
import { batch39Lines } from "./offlineAiPackBatch39";
import { batch40Lines } from "./offlineAiPackBatch40";
import { batch41Lines } from "./offlineAiPackBatch41";
import { batch42Lines } from "./offlineAiPackBatch42";
import { batch43Lines } from "./offlineAiPackBatch43";
import { batch44Lines } from "./offlineAiPackBatch44";
import { batch45Lines } from "./offlineAiPackBatch45";
import { batch46Lines } from "./offlineAiPackBatch46";
import { batch47Lines } from "./offlineAiPackBatch47";
import { batch48Lines } from "./offlineAiPackBatch48";
import { batch49Lines } from "./offlineAiPackBatch49";
import { batch50Lines } from "./offlineAiPackBatch50";
import { batch51Lines } from "./offlineAiPackBatch51";
import { batch52Lines } from "./offlineAiPackBatch52";
import { batch53Lines } from "./offlineAiPackBatch53";
import { batch54Lines } from "./offlineAiPackBatch54";
import { batch55Lines } from "./offlineAiPackBatch55";
import { batch56Lines } from "./offlineAiPackBatch56";
import { batch57Lines } from "./offlineAiPackBatch57";
import { batch58Lines } from "./offlineAiPackBatch58";
import { batch59Lines } from "./offlineAiPackBatch59";
import { batch60Lines } from "./offlineAiPackBatch60";
import { batch61Lines } from "./offlineAiPackBatch61";
import { batch62Lines } from "./offlineAiPackBatch62";
import { batch63Lines } from "./offlineAiPackBatch63";
import { batch64Lines } from "./offlineAiPackBatch64";
import { batch65Lines } from "./offlineAiPackBatch65";
import { batch66Lines } from "./offlineAiPackBatch66";
import { batch67Lines } from "./offlineAiPackBatch67";
import { batch68Lines } from "./offlineAiPackBatch68";
import { batch69Lines } from "./offlineAiPackBatch69";
import { batch70Lines } from "./offlineAiPackBatch70";
import { batch71Lines } from "./offlineAiPackBatch71";
import { batch72Lines } from "./offlineAiPackBatch72";
import { batch73Lines } from "./offlineAiPackBatch73";
import { batch74Lines } from "./offlineAiPackBatch74";
import { batch75Lines } from "./offlineAiPackBatch75";
import { batch76Lines } from "./offlineAiPackBatch76";
import { batch77Lines } from "./offlineAiPackBatch77";
import { batch78Lines } from "./offlineAiPackBatch78";
import { batch79Lines } from "./offlineAiPackBatch79";
import { batch80Lines } from "./offlineAiPackBatch80";
import { batch81Lines } from "./offlineAiPackBatch81";
import { batch82Lines } from "./offlineAiPackBatch82";
import { batch83Lines } from "./offlineAiPackBatch83";
import { batch84Lines } from "./offlineAiPackBatch84";
import { batch85Lines } from "./offlineAiPackBatch85";
import { batch86Lines } from "./offlineAiPackBatch86";
import { batch87Lines } from "./offlineAiPackBatch87";
import { batch88Lines } from "./offlineAiPackBatch88";
import { batch89Lines } from "./offlineAiPackBatch89";
import { batch90Lines } from "./offlineAiPackBatch90";
import { batch91Lines } from "./offlineAiPackBatch91";
import { batch92Lines } from "./offlineAiPackBatch92";
import { batch93Lines } from "./offlineAiPackBatch93";
import { batch94Lines } from "./offlineAiPackBatch94";
import { batch95Lines } from "./offlineAiPackBatch95";
import { batch96Lines } from "./offlineAiPackBatch96";
import { PACK_SETS } from "./offlineAiPackSets";

export const OFFLINE_PACK_KEY = "offline_ai_pack";
/** The pack phones download: the shipped part, then the admin's part (at most `maxQa` characters of Q&A). */
export function buildPack(adminRaw: string | null | undefined, maxQa: number = PACK_LIMITS.qaChars): KnowledgePack {
  let admin: { qa?: unknown; news?: unknown } = {};
  try { admin = JSON.parse(adminRaw || "{}") ?? {}; } catch { admin = {}; }
  const extra = cleanPack({ qa: admin.qa, news: admin.news, sets: (admin as any).sets }) ?? { version: "", qa: "", news: [] };
  const body = `${PACK_QA.trim()}\n${packLines()}\n${howToLines()}\n${batch3Lines()}\n${batch4Lines()}\n${batch5Lines()}\n${batch6Lines()}\n${batch7Lines()}\n${batch8Lines()}\n${batch9Lines()}\n${batch11Lines()}\n${batch12Lines()}\n${batch13Lines()}\n${batch14Lines()}\n${batch15Lines()}\n${batch16Lines()}\n${batch17Lines()}\n${batch18Lines()}\n${batch19Lines()}\n${batch20Lines()}\n${batch21Lines()}\n${batch22Lines()}\n${batch23Lines()}\n${batch24Lines()}\n${batch25Lines()}\n${batch26Lines()}\n${batch27Lines()}\n${batch28Lines()}\n${batch29Lines()}\n${batch30Lines()}\n${batch31Lines()}\n${batch32Lines()}\n${batch33Lines()}\n${batch34Lines()}\n${batch35Lines()}\n${batch36Lines()}\n${batch37Lines()}\n${batch38Lines()}\n${batch39Lines()}\n${batch40Lines()}\n${batch41Lines()}\n${batch42Lines()}\n${batch43Lines()}\n${batch44Lines()}\n${batch45Lines()}\n${batch46Lines()}\n${batch47Lines()}\n${batch48Lines()}\n${batch49Lines()}\n${batch50Lines()}\n${batch51Lines()}\n${batch52Lines()}\n${batch53Lines()}\n${batch54Lines()}\n${batch55Lines()}\n${batch56Lines()}\n${batch57Lines()}\n${batch58Lines()}\n${batch59Lines()}\n${batch60Lines()}\n${batch61Lines()}\n${batch62Lines()}\n${batch63Lines()}\n${batch64Lines()}\n${batch65Lines()}\n${batch66Lines()}\n${batch67Lines()}\n${batch68Lines()}\n${batch69Lines()}\n${batch70Lines()}\n${batch71Lines()}\n${batch72Lines()}\n${batch73Lines()}\n${batch74Lines()}\n${batch75Lines()}\n${batch76Lines()}\n${batch77Lines()}\n${batch78Lines()}\n${batch79Lines()}\n${batch80Lines()}\n${batch81Lines()}\n${batch82Lines()}\n${batch83Lines()}\n${batch84Lines()}\n${batch85Lines()}\n${batch86Lines()}\n${batch87Lines()}\n${batch88Lines()}\n${batch89Lines()}\n${batch90Lines()}\n${batch91Lines()}\n${batch92Lines()}\n${batch93Lines()}\n${batch94Lines()}\n${batch95Lines()}\n${batch96Lines()}`;
  // The spelling guard is made from every answer above, so new batches are covered by themselves (offlineAiPackBatch22.ts).
  const qa = cutQa(`${body}\n${spellGuardLines(body).join("\n")}\n${extra.qa}`, Math.min(maxQa, PACK_LIMITS.qaChars));
  const news = [...parseNewsLines(PACK_NEWS), ...extra.news].slice(0, PACK_LIMITS.news);
  // Lists Ari picks from (jokes, trivia…): only builds with database storage read them, so the small pack leaves them out.
  const whole = maxQa >= PACK_LIMITS.qaChars;
  const sets = whole ? cleanPack({ sets: Object.fromEntries(Object.entries(PACK_SETS).map(([k, v]) => [k, [...v, ...((extra.sets as any)?.[k] ?? [])]])) })?.sets : undefined;
  return { version: packFingerprint(qa, news, sets), qa, news, ...(sets ? { sets } : {}) };
}

export const OFFLINE_FACTS_KEY = "offline_ai_facts";
export type OfflineAiDeps = { getSetting(key: string): Promise<string | null | undefined>; saveSetting(key: string, value: string): Promise<unknown>; now(): number };

export function registerOfflineAiRoutes(app: Express, auth: RequestHandler, deps: OfflineAiDeps): void {
  let kept: { at: number; list: TaughtFact[] } | null = null;
  const load = async () => {
    if (kept && deps.now() - kept.at < 15_000) return kept.list;
    let raw: unknown = [];
    try { raw = JSON.parse((await deps.getSetting(OFFLINE_FACTS_KEY)) || "[]"); } catch { raw = []; }
    const list = cleanTaughtFacts(raw);
    kept = { at: deps.now(), list };
    return list;
  };
  const save = async (list: TaughtFact[]) => { await deps.saveSetting(OFFLINE_FACTS_KEY, JSON.stringify(list)); kept = { at: deps.now(), list }; };
  const admin = (req: any, res: any) => { if (!req.user?.isAdmin) { res.status(403).json({ message: "Only an admin can teach Arise Offline AI." }); return false; } return true; };

  let packKept: { at: number; whole: KnowledgePack; small: KnowledgePack } | null = null;
  const loadPack = async (whole = true) => {
    if (!packKept || deps.now() - packKept.at >= 60_000) {
      const raw = await deps.getSetting(OFFLINE_PACK_KEY).catch(() => "");
      packKept = { at: deps.now(), whole: buildPack(raw), small: buildPack(raw, PACK_SMALL_CHARS) };
    }
    return whole ? packKept.whole : packKept.small;
  };
  app.get("/api/offline-ai/pack", async (req, res) => {
    try {
      res.set("Cache-Control", "public, max-age=300");
      const pack = await loadPack(String(req.query.store ?? "") === "db");
      if (String(req.query.have ?? "") === pack.version) return res.json({ same: true, version: pack.version });
      res.json({ pack });
    } catch { res.json({ pack: buildPack("", String(req.query.store ?? "") === "db" ? PACK_LIMITS.qaChars : PACK_SMALL_CHARS) }); }
  });
  app.put("/api/admin/offline-ai/pack", auth, async (req: any, res) => {
    if (!admin(req, res)) return;
    try {
      const qa = cutQa(String(req.body?.qa ?? ""), PACK_LIMITS.qaChars);
      const news = typeof req.body?.news === "string" ? parseNewsLines(req.body.news) : (cleanPack({ news: req.body?.news })?.news ?? []);
      await deps.saveSetting(OFFLINE_PACK_KEY, JSON.stringify({ qa, news }));
      packKept = null;
      const pack = await loadPack();
      res.json({ version: pack.version, lines: pack.qa.split("\n").filter((l) => l.includes("=>")).length, news: pack.news.length });
    } catch (e: any) { console.error("[offline-ai] pack save failed:", e?.message); res.status(500).json({ message: "The knowledge pack couldn't be saved. Please try again." }); }
  });

  app.get("/api/offline-ai/facts", async (_req, res) => {
    try { res.set("Cache-Control", "public, max-age=300"); res.json({ facts: await load() }); }
    catch { res.json({ facts: [] }); }
  });
  app.post("/api/admin/offline-ai/facts", auth, async (req: any, res) => {
    if (!admin(req, res)) return;
    try {
      const k = factWords(String(req.body?.ask ?? "").slice(0, 300));
      const a = String(req.body?.answer ?? "").replace(/\s+/g, " ").trim().slice(0, 1200);
      if (!k || k.replace(/[| ]/g, "").length < 3) return res.status(400).json({ message: "Write a few words people would use to ask, like \"pool hours\"." });
      if (!a) return res.status(400).json({ message: "Write the answer." });
      const list = await load();
      const at = new Date(deps.now()).toISOString();
      const id = `f${deps.now().toString(36)}`;
      const next = cleanTaughtFacts([...list.filter((f) => f.k !== k), { id, k, a, at }]);
      await save(next);
      res.json({ facts: next });
    } catch (e: any) { console.error("[offline-ai] save failed:", e?.message); res.status(500).json({ message: "The fact couldn't be saved. Please try again." }); }
  });
  app.delete("/api/admin/offline-ai/facts/:id", auth, async (req: any, res) => {
    if (!admin(req, res)) return;
    try { const next = (await load()).filter((f) => f.id !== String(req.params.id)); await save(next); res.json({ facts: next }); }
    catch (e: any) { console.error("[offline-ai] delete failed:", e?.message); res.status(500).json({ message: "The fact couldn't be taken out. Please try again." }); }
  });
}
