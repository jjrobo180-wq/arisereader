// Mobility & Stretching's routines sorted for Mobility A (client/src/pages/fit/MobilityIos.tsx, Jan 1, 2027): the
// body parts each works, its picture's pose, the routine that suits right now and the shelves of the home page.
import { sessionMins, type Session } from "./fitSessions";

export type Area = "neck" | "back" | "hips" | "shoulders" | "legs";
export const AREA_NAME: Record<Area, string> = { neck: "neck", back: "back", hips: "hips", shoulders: "shoulders", legs: "legs" };
const AREAS: Record<string, Area[]> = {
  "mob-desk": ["neck", "shoulders", "back", "hips"], "mob-hips": ["hips", "legs"], "mob-shoulders": ["shoulders", "back"], "mob-back": ["back"],
  "mob-full": ["neck", "shoulders", "back", "hips", "legs"], "mob-prerun": ["legs", "hips"], "mob-postlift": ["shoulders", "back", "legs"],
};
const WORDS: [Area, RegExp][] = [["neck", /neck|chin/i], ["back", /back|twist|cat-cow|child|sphinx|bird dog/i], ["hips", /hip|pigeon|lunge|figure four|90\/90|frog|butterfly|couch/i],
  ["shoulders", /shoulder|chest|arm|thread|puppy|lat|triceps|band/i], ["legs", /leg|quad|hamstring|calf|ankle|squat|stride|skip|kick|march/i]];
/** The body parts a routine works: named for the built-in ones, read from its stretches for any other. */
export function areasOf(s: Session): Area[] {
  if (AREAS[s.id]) return AREAS[s.id];
  const names = s.phases.map((p) => p.name).join(" ");
  return WORDS.filter(([, re]) => re.test(names)).map(([a]) => a);
}
const POSE: Record<string, "reach" | "fold" | "lunge" | "sit"> = { "mob-desk": "sit", "mob-hips": "lunge", "mob-shoulders": "reach", "mob-back": "fold", "mob-full": "reach", "mob-prerun": "lunge", "mob-postlift": "fold" };
export const poseOf = (s: Session) => POSE[s.id] ?? (areasOf(s)[0] === "hips" || areasOf(s)[0] === "legs" ? "lunge" : areasOf(s)[0] === "back" ? "fold" : "reach");
const PHOTO: Record<string, { src: string; pos: string }> = {
  "mob-desk": { src: "/mobility/mob-desk.jpg", pos: "50% 25%" },
  "mob-hips": { src: "/mobility/mob-hips.jpg", pos: "50% 35%" },
  "mob-shoulders": { src: "/mobility/mob-shoulders.jpg", pos: "50% 20%" },
  "mob-back": { src: "/mobility/mob-back.jpg", pos: "50% 35%" },
  "mob-full": { src: "/mobility/mob-full.jpg", pos: "50% 45%" },
  "mob-prerun": { src: "/mobility/mob-prerun.jpg", pos: "50% 35%" },
  "mob-postlift": { src: "/mobility/mob-postlift.jpg", pos: "50% 30%" },
};
const AREA_PHOTO: Record<Area, { src: string; pos: string }> = {
  neck: PHOTO["mob-desk"],
  shoulders: PHOTO["mob-shoulders"],
  back: PHOTO["mob-back"],
  hips: PHOTO["mob-hips"],
  legs: PHOTO["mob-prerun"],
};
export const photoOf = (s: Session) => PHOTO[s.id] ?? AREA_PHOTO[areasOf(s)[0]] ?? PHOTO["mob-full"];
export const metaOf = (s: Session) => `${s.level} · ${areasOf(s).slice(0, 2).map((a) => AREA_NAME[a]).join(", ") || "whole body"}`;

/** The routine that suits right now, and why: after training, a workday, or the rest of the day. */
export function rightNow(list: Session[], trainedToday: boolean, hour: number): { s: Session | undefined; why: string } {
  const id = trainedToday ? "mob-postlift" : hour >= 9 && hour < 18 ? "mob-desk" : "mob-full";
  const why = trainedToday ? "Right now · after your workout" : hour >= 9 && hour < 18 ? "Right now · after a day of sitting" : hour < 9 ? "Right now · to start the day" : "Right now · to wind down";
  return { s: list.find((x) => x.id === id) ?? list[0], why };
}

/** The shelves: short ones, ones for runners, ones for a low back, then everything. Empty shelves are left out. */
export function shelves(list: Session[]): { title: string; items: Session[] }[] {
  return [
    { title: "Under 10 minutes", items: list.filter((s) => sessionMins(s) < 10) },
    { title: "For runners", items: list.filter((s) => areasOf(s).includes("legs")) },
    { title: "Low back relief", items: list.filter((s) => areasOf(s).includes("back")) },
    { title: "Every routine", items: list },
  ].filter((x) => x.items.length);
}

