// Arise Offline AI: how much it knows, counted from the data itself (shown on the plugin's page).
import { allFacts } from "./facts";
import { COUNTRY_LIST, STATE_LIST, ELEMENT_LIST, PLANET_LIST } from "./places";
import { OFFLINE_FOODS } from "./foods";
import { peopleCount, presidentCount } from "./people";
import { worldCounts } from "./world";
import { wordCounts } from "./words";

/** Distinct answers it can give, by kind. Each fact counts once, however many ways there are to ask it. */
export function knowledgeCount() {
  const w = worldCounts(), words = wordCounts();
  const parts = {
    facts: new Set(allFacts().map((f) => f.a)).size,
    places: COUNTRY_LIST.length * 3 + w.countries * 3 + w.populations + STATE_LIST.length * 2 + w.states * 3 + w.provinces * 2 + PLANET_LIST.length * 3,
    elements: ELEMENT_LIST.length * 2,
    foods: OFFLINE_FOODS.length * 4,
    people: peopleCount + presidentCount,
    words: words.acronyms + words.spelling + words.definitions,
  };
  return { ...parts, total: Object.values(parts).reduce((a, b) => a + b, 0) };
}
