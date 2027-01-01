// Arise Offline AI: Ari with no internet and no AI model (shared/offlineAi/brain.ts). Loaded only when it's needed
// (client/src/components/LifeAssistant.tsx imports it on demand), so the app's startup stays small.
export { offlineAnswer, OFFLINE_HELP, clauses, rows, type OfflineContext, type OfflineResult } from "./brain";
export { parseWhen } from "./dates";
export { computeAnswer } from "./compute";
export { factAnswer, allFacts, relatedFacts, FACTS, type Fact } from "./facts";
export { fixTyping, editDistance } from "./fuzzy";
export { moreMath, calorieAnswer, toRoman } from "./math2";
export { peopleAnswer, peopleCount, presidentCount } from "./people";
export { worldAnswer, worldCounts } from "./world";
export { wordAnswer, wordCounts } from "./words";
export { knowledgeCount } from "./count";
export { medicalAnswer, medicalCount } from "./medical";
export { historyAnswer, historyCount } from "./history";
export { geo2Answer, geo2Count } from "./geo2";
export { mediaAnswer, mediaCount } from "./media";
export { placeAnswer, COUNTRY_LIST, STATE_LIST, ELEMENT_LIST, PLANET_LIST } from "./places";
export { findFood, OFFLINE_FOODS } from "./foods";
export { installFoodList, foodListCount, searchFoodList } from "./foodList";

export { cleanTaughtFacts, factWords, type TaughtFact } from "./taught";
export { installPack, cleanPack, parseNewsLines, packFingerprint, packVersion, PACK_LIMITS, PACK_SMALL_CHARS, cutQa, type KnowledgePack, type PackNews } from "./pack";
export { readFileBytes, type FileDoc, type FileRead } from "./fileRead";
export { describeDocs, docAnswer } from "./docs";
export { paletteFor, type Visual } from "./visual";
