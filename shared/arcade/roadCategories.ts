// The Road trip games' categories (the owner, Dec 22, 2026: "it should also allow the user to choose categories - I want
// lots of categories"). Players pick as many as they like before a game, or none for everything. Each category says
// which games it fits (`modes`), and what the AI should write about (`topic`, server/roadTrip.ts). The starter
// questions are tagged with them (shared/arcade/roadTrip.ts STARTER), so picking works offline too; with Unlimited,
// fresh questions are written for exactly the categories picked. Sing-Along's categories only sort its own classic
// songs (published before 1929), since its lines are never written fresh.
import type { RoadGameMode, RoadMode } from "./roadTrip";

export type RoadCategory = { id: string; name: string; group: string; modes: readonly RoadMode[]; topic: string };
const c = (group: string, modes: string, list: [id: string, name: string, topic: string][]): RoadCategory[] =>
  list.map(([id, name, topic]) => ({ id, name, group, modes: modes.split(" ") as RoadMode[], topic }));

export const CATEGORY_GROUPS = ["Music", "Movies", "Famous people", "History", "Science and nature", "Sports", "World and fun", "Sing-Along"] as const;

export const CATEGORIES: readonly RoadCategory[] = [
  ...c("Music", "songs", [
    ["m60s", "60s and 70s", "hit songs from the 1960s and 1970s"],
    ["m80s", "80s Hits", "hit songs from the 1980s"],
    ["m90s", "90s Hits", "hit songs from the 1990s"],
    ["m2000s", "2000s Hits", "hit songs from 2000 to 2009"],
    ["mnow", "2010s and Today", "hit songs from 2010 to today"],
    ["pop", "Pop", "pop hits"],
    ["rock", "Rock Classics", "classic rock songs"],
    ["motown", "Motown", "Motown Records hits"],
    ["latin", "Latin Hits", "Latin music hits, in Spanish or English"],
    ["moviesongs", "Movie and Disney Songs", "songs from movies, including Disney and Pixar"],
    ["groups", "Boy Bands and Girl Groups", "hits by boy bands and girl groups"],
  ]),
  ...c("Music", "songs people", [
    ["hiphop", "Hip-Hop and Rap", "hip-hop and rap songs and artists"],
    ["rnb", "R&B and Soul", "R&B and soul songs and singers"],
    ["country", "Country", "country songs and singers"],
    ["gospel", "Gospel", "gospel songs and singers"],
    ["legends", "Music Legends", "the most famous musicians of all time and their songs"],
  ]),
  ...c("Movies", "movies", [
    ["disney", "Disney and Pixar", "Disney and Pixar movies"],
    ["animated", "Animated Movies", "animated movies from any studio"],
    ["superheroes", "Superheroes", "superhero movies"],
    ["m7080", "70s and 80s Movies", "movies from the 1970s and 1980s"],
    ["m90", "90s Movies", "movies from the 1990s"],
    ["mnew", "2000s and New Movies", "movies from 2000 to today"],
    ["classics", "Classic Hollywood", "classic Hollywood movies from before 1970"],
    ["scifi", "Sci-Fi and Adventure", "science fiction and adventure movies"],
    ["comedy", "Comedies", "comedy movies"],
    ["scary", "Thrillers and Scary Movies", "thrillers and scary movies that aren't gory"],
    ["blackcinema", "Black Cinema", "movies by and about Black Americans"],
    ["oscars", "Oscar Winners", "movies that won Academy Awards"],
    ["family", "Family Movie Night", "family movies kids and grown-ups love"],
  ]),
  ...c("Famous people", "people", [
    ["stars", "Stars and Entertainers", "actors, TV hosts and entertainers"],
    ["artists", "Artists and Writers", "painters, writers and poets"],
    ["athletes", "Athletes", "famous athletes from every sport"],
  ]),
  ...c("Famous people", "people history", [
    ["leaders", "Presidents and Leaders", "U.S. presidents and world leaders"],
    ["women", "Women Who Made History", "women who changed history"],
    ["explorers", "Explorers and Astronauts", "explorers, pilots and astronauts"],
  ]),
  ...c("History", "history people", [
    ["blackhistory", "Black History", "Black American history and the people who made it"],
    ["civilrights", "Civil Rights", "the civil rights movement and its heroes"],
    ["native", "Native American History", "Native American nations, history and leaders"],
  ]),
  ...c("History", "history people facts", [
    ["american", "American History", "American history"],
    ["inventions", "Inventions and Inventors", "inventions and the people who made them"],
    ["space", "Space", "space, planets and space exploration"],
  ]),
  ...c("History", "history facts", [
    ["world", "World History", "world history"],
    ["ancient", "Ancient World", "ancient Egypt, Greece, Rome, China, the Maya, Aztec and Inca"],
    ["wars", "Wars and Heroes", "wars and the people who served, told without gore"],
  ]),
  ...c("Science and nature", "facts", [
    ["animals", "Animals", "animals"],
    ["ocean", "Ocean Life", "the ocean and sea creatures"],
    ["dinosaurs", "Dinosaurs", "dinosaurs and prehistoric life"],
    ["science", "Science", "science"],
    ["body", "The Human Body", "the human body"],
    ["weather", "Weather and Earth", "weather, volcanoes, earthquakes and the Earth"],
    ["myths", "Myths Busted", "common myths people believe"],
    ["weird", "Weird but True", "weird but true facts"],
  ]),
  ...c("Sports", "people facts history", [
    ["sports", "Sports", "sports of every kind"],
    ["basketball", "Basketball", "basketball and the NBA and WNBA"],
    ["football", "Football", "American football and the NFL"],
    ["baseball", "Baseball", "baseball"],
    ["soccer", "Soccer", "soccer around the world"],
    ["olympics", "Olympics", "the Olympic Games"],
  ]),
  ...c("World and fun", "facts history", [
    ["geography", "Geography", "geography of the world"],
    ["states", "U.S. States", "the fifty U.S. states"],
    ["holidays", "Holidays", "holidays and traditions"],
  ]),
  ...c("World and fun", "facts", [
    ["food", "Food", "food and cooking"],
    ["toys", "Toys and Games", "toys, board games and puzzles"],
    ["cars", "Cars and Road Trips", "cars, highways and road trips"],
  ]),
  ...c("World and fun", "facts people", [
    ["videogames", "Video Games", "video games and the people who made them"],
  ]),
  ...c("Sing-Along", "lyrics", [
    ["sing_holiday", "Holiday Songs", ""],
    ["sing_patriotic", "Patriotic Songs", ""],
    ["sing_spirituals", "Spirituals and Hymns", ""],
    ["sing_kids", "Kids and Campfire", ""],
    ["sing_folk", "Folk and Ballpark", ""],
  ]),
];
export const CATEGORY: Readonly<Record<string, RoadCategory>> = Object.fromEntries(CATEGORIES.map((x) => [x.id, x]));

/** The categories a game offers: those that fit its kind of question (all of them in Road Trip Mix). */
export function categoriesFor(mode: RoadGameMode): RoadCategory[] {
  return mode === "mix" ? [...CATEGORIES] : CATEGORIES.filter((x) => x.modes.includes(mode));
}
/** Picked categories kept to real ones that fit the game. */
export function cleanCats(ids: unknown, mode: RoadGameMode): string[] {
  const ok = new Set(categoriesFor(mode).map((x) => x.id));
  return Array.isArray(ids) ? [...new Set(ids.map(String))].filter((id) => ok.has(id)).slice(0, CATEGORIES.length) : [];
}
/** The kinds of question a mix asks for the categories picked (all of them with none picked). */
export function modesForCats(cats: readonly string[], order: readonly RoadMode[]): RoadMode[] {
  if (!cats.length) return [...order];
  const out = order.filter((m) => cats.some((id) => CATEGORY[id]?.modes.includes(m)));
  return out.length ? out : [...order];
}
/** The picked categories that fit one kind of question. */
export const catsForMode = (cats: readonly string[], mode: RoadMode) => cats.filter((id) => CATEGORY[id]?.modes.includes(mode));
/** "All categories", "Black History", or "Black History and 4 more", for the screen and the welcome. */
export function catsWords(cats: readonly string[]): string {
  const names = cats.map((id) => CATEGORY[id]?.name).filter(Boolean);
  if (!names.length) return "All categories";
  if (names.length === 1) return names[0];
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names[0]} and ${names.length - 1} more`;
}
