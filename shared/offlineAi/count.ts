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
import { medicalCount } from "./medical";
import { historyCount } from "./history";
import { geo2Count } from "./geo2";
import { mediaCount } from "./media";
import { dictCount } from "./dict";
import { newsCount } from "./news";
import { natureCount } from "./nature";
import { sports2Count } from "./sports2";
import { countries3Count } from "./countries3";
import { spaceCount } from "./space";
import { geo3Count, geo3Pairs } from "./geo3";

/** Distinct answers it can give, by kind. Each fact counts once, however many ways there are to ask it. */
export function knowledgeCount() {
  const w = worldCounts(), words = wordCounts();
  const parts = {
    facts: new Set(allFacts().map((f) => f.a)).size + know3Count() + natureCount() + sports2Count() + spaceCount(),
    places: COUNTRY_LIST.length * 3 + w.countries * 3 + w.populations + STATE_LIST.length * 2 + w.states * 3 + w.provinces * 2 + PLANET_LIST.length * 3 + countries2Count() + geo2Count() + countries3Count() + geo3Count(),
    elements: ELEMENT_LIST.length * 2 + elements2Count(),
    foods: OFFLINE_FOODS.length * 4,
    people: peopleCount + presidentCount + people2Count(),
    health: medicalCount(),
    history: historyCount() + mediaCount() + newsCount(),
    words: words.acronyms + words.spelling + words.definitions + words.thesaurus + dictCount(),
  };
  // What it can work out by putting facts together (distances between cities), shown apart from what it knows.
  return { ...parts, total: Object.values(parts).reduce((a, b) => a + b, 0), workedOut: geo3Pairs() };
}
