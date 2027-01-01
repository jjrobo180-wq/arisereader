// The History plugins' wars, each on the one engine (shared/warEngine.ts): World War II (shared/wartime.ts and
// shared/wartimeEvents.ts) and World War I, the Civil War, the Korean War and the Vietnam War (their libraries in
// shared/wars/*.ts, where things stood in shared/warStories.ts). The names, dates and ids are in shared/warList.ts.
import { WAR_LIST, warMeta, type WarId, type WarMeta } from "./warList";
import { makeWar, type War } from "./warEngine";
import { WW2 } from "./wartime";
import { WAR_ARTICLES } from "./wartimeEvents";
import { PHOTO_PICKS, type PhotoPick } from "./warPhotoPicks";
import { CIVIL_WAR_STORY, KOREA_STORY, VIETNAM_STORY, WW1_STORY } from "./warStories";
import * as WW1_LIB from "./wars/ww1Events";
import * as CIVIL_LIB from "./wars/civilWarEvents";
import * as KOREA_LIB from "./wars/koreaEvents";
import * as VIETNAM_LIB from "./wars/vietnamEvents";

export type WarDef = WarMeta & { engine: War };

type Lib = { FRONTS: Record<string, string>; EVENTS: readonly { d: string; f: string; t: string; b: string; big?: true; mature?: true }[]; WAR_INFO: { start: string; end: string } };
const on = (lib: Lib, story: typeof WW1_STORY, meta: WarMeta): War =>
  // The war's own dates come from its library; the list's are the same (tests/wars.test.ts checks).
  makeWar({ start: lib.WAR_INFO.start || meta.start, end: lib.WAR_INFO.end || meta.end, fronts: lib.FRONTS, events: [...lib.EVENTS].sort((x, y) => x.d.localeCompare(y.d)), phases: story.phases, before: story.before, after: story.after, prompts: story.prompts });

const ENGINES: Record<WarId, () => War> = {
  ww2: () => WW2 as unknown as War,
  ww1: () => on(WW1_LIB, WW1_STORY, warMeta("ww1")),
  civilwar: () => on(CIVIL_LIB, CIVIL_WAR_STORY, warMeta("civilwar")),
  koreanwar: () => on(KOREA_LIB, KOREA_STORY, warMeta("koreanwar")),
  vietnamwar: () => on(VIETNAM_LIB, VIETNAM_STORY, warMeta("vietnamwar")),
};
const made = new Map<WarId, War>();
/** A war, on the engine (made the first time it's asked for). */
export function warEngine(id: WarId): War {
  let w = made.get(id);
  if (!w) { w = ENGINES[id](); made.set(id, w); }
  return w;
}
export const warDef = (id: WarId): WarDef => ({ ...warMeta(id), engine: warEngine(id) });
export const WARS = (): WarDef[] => WAR_LIST.map((w) => warDef(w.id));

/** The picked photo for a story: World War II's article for every story, the others' for their biggest ones. */
export function photoPickOf(id: WarId, title: string): PhotoPick | undefined {
  if (id === "ww2") { const article = WAR_ARTICLES[title]; return article ? { article } : undefined; }
  return PHOTO_PICKS[id]?.[title];
}
