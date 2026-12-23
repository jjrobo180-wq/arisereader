// Arise Offline AI: Ari with no internet and no AI model (shared/offlineAi/brain.ts). Loaded only when it's needed
// (client/src/components/LifeAssistant.tsx imports it on demand), so the app's startup stays small.
export { offlineAnswer, OFFLINE_HELP, clauses, rows, type OfflineContext, type OfflineResult } from "./brain";
export { parseWhen } from "./dates";
export { computeAnswer } from "./compute";
export { factAnswer, allFacts, FACTS, type Fact } from "./facts";
export { fixTyping, editDistance } from "./fuzzy";
export { moreMath, calorieAnswer, toRoman } from "./math2";
export { peopleAnswer, peopleCount, presidentCount } from "./people";
export { worldAnswer, worldCounts } from "./world";
export { wordAnswer, wordCounts } from "./words";
export { knowledgeCount } from "./count";
export { placeAnswer, COUNTRY_LIST, STATE_LIST, ELEMENT_LIST, PLANET_LIST } from "./places";
export { findFood, OFFLINE_FOODS } from "./foods";

export { cleanTaughtFacts, factWords, type TaughtFact } from "./taught";
