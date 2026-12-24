// Arise Offline AI: how much it knows, counted from the data itself (shown on the plugin's page).
import { allFacts } from "./facts";
import { COUNTRY_LIST, STATE_LIST, ELEMENT_LIST, PLANET_LIST } from "./places";
import { OFFLINE_FOODS } from "./foods";
import { peopleCount, presidentCount } from "./people";
import { people2Count } from "./people2";
import { worldCounts } from "./world";
import { countries2Count } from "./countries2";
import { elements2Count } from "./elements2";
import { know3Count } from "./know3";
import { wordCounts } from "./words";

/** Distinct answers it can give, by kind. Each fact counts once, however many ways there are to ask it. */
export function knowledgeCount() {
  const w = worldCounts(), words = wordCounts();
  const parts = {
    facts: new Set(allFacts().map((f) => f.a)).size + know3Count(),
    places: COUNTRY_LIST.length * 3 + w.countries * 3 + w.populations + STATE_LIST.length * 2 + w.states * 3 + w.provinces * 2 + PLANET_LIST.length * 3 + countries2Count(),
    elements: ELEMENT_LIST.length * 2 + elements2Count(),
    foods: OFFLINE_FOODS.length * 4,
    people: peopleCount + presidentCount + people2Count(),
    words: words.acronyms + words.spelling + words.definitions + words.thesaurus,
  };
  return { ...parts, total: Object.values(parts).reduce((a, b) => a + b, 0) };
}
