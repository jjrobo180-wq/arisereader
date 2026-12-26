// A sample family for Family Safety (client/src/components/family-hub/FamilySafety.tsx), as GET /api/family-safety
// answers it, for the screenshot checks (script/familySafetyShots.ts, script/darkCheck.ts). Times are relative to now.
export function familySafetySample(now = Date.now()) {
  const min = 60_000;
  const home = { id: "home", name: "Home", lat: 39.7392, lng: -104.9903, radius: 150 };
  const school = { id: "school", name: "School", lat: 39.7553, lng: -104.9701, radius: 200 };
  const soccer = { id: "soccer", name: "Soccer practice", lat: 39.7221, lng: -105.0153, radius: 200 };
  const fix = (lat: number, lng: number, ago: number, battery: number, speed = 0) => ({ lat, lng, acc: 12, speed, at: now - ago * min, battery });
  const drive = (id: string, daysAgo: number, km: number, mins: number, topKph: number, hardBrakes: number, from: string, to: string) =>
    ({ id, start: now - daysAgo * 1440 * min, end: now - daysAgo * 1440 * min + mins * min, km, topKph, avgKph: Math.round(km / (mins / 60)), hardBrakes, hardStarts: 0, fastKm: 0, from, to });
  return {
    family: { name: "The Robinsons" }, me: 1, now,
    members: [
      { id: 1, name: "Jermaine Robinson", me: true, sharing: true, fix: fix(home.lat, home.lng, 2, 0.76), inside: ["home"], driving: false, sos: null, shareDrives: true,
        drives: [drive("d1", 0.2, 9.8, 17, 88, 1, "Home", "Soccer practice"), drive("d2", 1.1, 14.2, 22, 104, 0, "Home", "School")] },
      { id: 2, name: "Mia", me: false, sharing: true, fix: fix(school.lat, school.lng, 4, 0.52), inside: ["school"], driving: false, sos: null, shareDrives: false, drives: [] },
      { id: 3, name: "Leo", me: false, sharing: true, fix: fix(39.7301, -105.003, 1, 0.12, 14), inside: [], driving: true, sos: null, shareDrives: true,
        drives: [drive("d3", 0.5, 6.1, 12, 72, 2, "School", "Home")] },
      { id: 4, name: "Ava", me: false, sharing: false, fix: null, inside: [], driving: false, sos: null, shareDrives: false, drives: [] },
    ],
    places: [home, school, soccer],
    events: [
      { id: "e1", kind: "arrive", userId: 2, at: now - 4 * min, placeId: "school", placeName: "School" },
      { id: "e2", kind: "leave", userId: 3, at: now - 12 * min, placeId: "school", placeName: "School" },
      { id: "e3", kind: "arrive", userId: 1, at: now - 40 * min, placeId: "home", placeName: "Home" },
    ],
    settings: { sharing: true, shareDrives: true, alerts: true },
  };
}
