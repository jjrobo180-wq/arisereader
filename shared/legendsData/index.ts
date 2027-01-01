import type { PersonIn } from "../legends";
import { ARTISTS } from "./artists";
import { ACTORS } from "./actors";
import { ATHLETES } from "./athletes";
import { FOUNDERS } from "./founders";

export const PEOPLE_IN: PersonIn[] = [...ARTISTS, ...ACTORS, ...ATHLETES, ...FOUNDERS];
