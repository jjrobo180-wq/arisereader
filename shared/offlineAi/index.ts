// Arise Offline AI: Ari with no internet and no AI model (shared/offlineAi/brain.ts). Loaded only when it's needed
// (client/src/components/LifeAssistant.tsx imports it on demand), so the app's startup stays small.
export { offlineAnswer, OFFLINE_HELP, clauses, rows, type OfflineContext, type OfflineResult } from "./brain";
export { parseWhen } from "./dates";
export { computeAnswer } from "./compute";
export { factAnswer, FACTS, type Fact } from "./facts";
export { placeAnswer, COUNTRY_LIST, STATE_LIST, ELEMENT_LIST, PLANET_LIST } from "./places";
export { findFood, OFFLINE_FOODS } from "./foods";

export { cleanTaughtFacts, factWords, type TaughtFact } from "./taught";
