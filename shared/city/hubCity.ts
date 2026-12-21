// Haven City in the hubs (Dec 21, 2026, the owner: "place the game I made for arisereader, the gta real world type
// game and make it into a plugin under plugin store arcade"). The same city as Arise Reader's, opened from a game
// plugin in LifeHub, FamilyHub and WorkHub. It is its own city: grown-ups never share streets with Arise Reader's
// students, and in it you only see the people you know in Arise (your Chat, teams and family).

/** Where the hubs' city is served (server/clubArise.ts). Arise Reader's stays at /api/city/*. */
export const HUB_CITY_API = "/api/hub-city";
/** How many people the hubs' city holds at once. */
export const HUB_CITY_CAPACITY = 200;

/** The looks grown-ups walk around in (client/src/lib/avatarCharacters.ts), none of them spooky. */
export const HUB_CITY_LOOKS = ["robin-hood", "sherlock-holmes", "king-arthur", "hercules", "odysseus", "sinbad", "alice", "musketeer"] as const;
/** Someone's look, the same every visit, so people they know can tell them apart. */
export function hubCityLook(userId: number): string {
  const n = Math.abs(Math.trunc(Number(userId) || 0));
  return HUB_CITY_LOOKS[n % HUB_CITY_LOOKS.length];
}

/** The people someone sees in the hubs' city: themselves and the people they know, nobody else. */
export function visibleInHubCity<V extends { userId: number }>(selfId: number, known: ReadonlySet<number>, visitors: readonly V[]): V[] {
  return visitors.filter((v) => v.userId === selfId || known.has(v.userId));
}

/** Places in the city that open Arise Reader's own pages or spend Reader Coins: in the hubs they stay closed. */
export const HUB_CITY_CLOSED_SPOTS = ["home", "library", "cinema", "smash", "build", "dealer", "petshop", "cabinet"] as const;
export const hubCitySpotOpen = (kind: string) => !(HUB_CITY_CLOSED_SPOTS as readonly string[]).includes(kind);
/** "Go to" places that are only for Arise Reader, left out of the hubs' list. */
export const HUB_CITY_HIDDEN_PLACES = ["smash", "build", "cinema", "library", "dealer", "petshop", "arcade"] as const;
export const hubCityPlaceShown = (id: string) => !(HUB_CITY_HIDDEN_PLACES as readonly string[]).includes(id);
