// Arise Offline AI: where cities are, so it can work things out (Dec 24, 2026): "how far is Paris from Tokyo",
// "what time is it in Sydney", "what time zone is Chicago in", "time difference between London and New York".
// Each city: country | latitude | longitude | standard UTC offset (hours) | daylight saving rule.
// Distances are worked out along the Earth's surface (great-circle), rounded, so they're "about".
import { findEntity, plainWords, addVocab } from "./fuzzy";

const RAW = `
New York|United States|40.71|-74.01|-5|us
Los Angeles|United States|34.05|-118.24|-8|us
Chicago|United States|41.88|-87.63|-6|us
Houston|United States|29.76|-95.37|-6|us
Phoenix|United States|33.45|-112.07|-7|none
Philadelphia|United States|39.95|-75.17|-5|us
San Antonio|United States|29.42|-98.49|-6|us
San Diego|United States|32.72|-117.16|-8|us
Dallas|United States|32.78|-96.80|-6|us
Austin|United States|30.27|-97.74|-6|us
San Francisco|United States|37.77|-122.42|-8|us
Seattle|United States|47.61|-122.33|-8|us
Denver|United States|39.74|-104.99|-7|us
Washington, D.C.|United States|38.91|-77.04|-5|us
Boston|United States|42.36|-71.06|-5|us
Nashville|United States|36.16|-86.78|-6|us
Atlanta|United States|33.75|-84.39|-5|us
Miami|United States|25.76|-80.19|-5|us
Orlando|United States|28.54|-81.38|-5|us
Las Vegas|United States|36.17|-115.14|-8|us
Detroit|United States|42.33|-83.05|-5|us
Minneapolis|United States|44.98|-93.27|-6|us
New Orleans|United States|29.95|-90.07|-6|us
Portland|United States|45.52|-122.68|-8|us
St. Louis|United States|38.63|-90.20|-6|us
Kansas City|United States|39.10|-94.58|-6|us
Salt Lake City|United States|40.76|-111.89|-7|us
Charlotte|United States|35.23|-80.84|-5|us
Indianapolis|United States|39.77|-86.16|-5|us
Columbus|United States|39.96|-83.00|-5|us
Memphis|United States|35.15|-90.05|-6|us
Oklahoma City|United States|35.47|-97.52|-6|us
Albuquerque|United States|35.08|-106.65|-7|us
Anchorage|United States|61.22|-149.90|-9|us
Honolulu|United States|21.31|-157.86|-10|none
Toronto|Canada|43.65|-79.38|-5|us
Montreal|Canada|45.50|-73.57|-5|us
Vancouver|Canada|49.28|-123.12|-8|us
Calgary|Canada|51.05|-114.07|-7|us
Ottawa|Canada|45.42|-75.70|-5|us
Halifax|Canada|44.65|-63.57|-4|us
Mexico City|Mexico|19.43|-99.13|-6|none
Guadalajara|Mexico|20.66|-103.35|-6|none
Cancún|Mexico|21.16|-86.85|-5|none
Havana|Cuba|23.11|-82.37|-5|us
Kingston|Jamaica|18.02|-76.80|-5|none
San Juan|Puerto Rico|18.47|-66.11|-4|none
Panama City|Panama|8.98|-79.52|-5|none
Bogotá|Colombia|4.71|-74.07|-5|none
Lima|Peru|-12.05|-77.04|-5|none
Quito|Ecuador|-0.18|-78.47|-5|none
Caracas|Venezuela|10.48|-66.90|-4|none
Santiago|Chile|-33.45|-70.67|-4|cl
Buenos Aires|Argentina|-34.60|-58.38|-3|none
Montevideo|Uruguay|-34.90|-56.16|-3|none
São Paulo|Brazil|-23.55|-46.63|-3|none
Rio de Janeiro|Brazil|-22.91|-43.17|-3|none
Brasília|Brazil|-15.79|-47.88|-3|none
La Paz|Bolivia|-16.50|-68.15|-4|none
Asunción|Paraguay|-25.26|-57.58|-3|none
London|United Kingdom|51.51|-0.13|0|eu
Manchester|United Kingdom|53.48|-2.24|0|eu
Edinburgh|United Kingdom|55.95|-3.19|0|eu
Dublin|Ireland|53.35|-6.26|0|eu
Paris|France|48.86|2.35|1|eu
Marseille|France|43.30|5.37|1|eu
Madrid|Spain|40.42|-3.70|1|eu
Barcelona|Spain|41.39|2.17|1|eu
Lisbon|Portugal|38.72|-9.14|0|eu
Rome|Italy|41.90|12.50|1|eu
Milan|Italy|45.46|9.19|1|eu
Venice|Italy|45.44|12.32|1|eu
Naples|Italy|40.85|14.27|1|eu
Berlin|Germany|52.52|13.40|1|eu
Munich|Germany|48.14|11.58|1|eu
Frankfurt|Germany|50.11|8.68|1|eu
Hamburg|Germany|53.55|9.99|1|eu
Amsterdam|Netherlands|52.37|4.90|1|eu
Brussels|Belgium|50.85|4.35|1|eu
Zurich|Switzerland|47.38|8.54|1|eu
Geneva|Switzerland|46.20|6.14|1|eu
Vienna|Austria|48.21|16.37|1|eu
Prague|Czechia|50.08|14.44|1|eu
Warsaw|Poland|52.23|21.01|1|eu
Budapest|Hungary|47.50|19.04|1|eu
Copenhagen|Denmark|55.68|12.57|1|eu
Stockholm|Sweden|59.33|18.07|1|eu
Oslo|Norway|59.91|10.75|1|eu
Helsinki|Finland|60.17|24.94|2|eu
Reykjavík|Iceland|64.15|-21.94|0|none
Athens|Greece|37.98|23.73|2|eu
Istanbul|Turkey|41.01|28.98|3|none
Ankara|Turkey|39.93|32.86|3|none
Moscow|Russia|55.76|37.62|3|none
Saint Petersburg|Russia|59.93|30.36|3|none
Kyiv|Ukraine|50.45|30.52|2|eu
Bucharest|Romania|44.43|26.10|2|eu
Sofia|Bulgaria|42.70|23.32|2|eu
Belgrade|Serbia|44.79|20.45|1|eu
Zagreb|Croatia|45.81|15.98|1|eu
Cairo|Egypt|30.04|31.24|2|eg
Casablanca|Morocco|33.57|-7.59|1|none
Marrakesh|Morocco|31.63|-7.99|1|none
Tunis|Tunisia|36.81|10.18|1|none
Lagos|Nigeria|6.52|3.38|1|none
Abuja|Nigeria|9.08|7.40|1|none
Accra|Ghana|5.60|-0.19|0|none
Dakar|Senegal|14.72|-17.47|0|none
Nairobi|Kenya|-1.29|36.82|3|none
Addis Ababa|Ethiopia|9.03|38.74|3|none
Kampala|Uganda|0.35|32.58|3|none
Dar es Salaam|Tanzania|-6.79|39.21|3|none
Kinshasa|Democratic Republic of the Congo|-4.44|15.27|1|none
Johannesburg|South Africa|-26.20|28.05|2|none
Cape Town|South Africa|-33.92|18.42|2|none
Luanda|Angola|-8.84|13.23|1|none
Kigali|Rwanda|-1.94|30.06|2|none
Dubai|United Arab Emirates|25.20|55.27|4|none
Abu Dhabi|United Arab Emirates|24.45|54.38|4|none
Doha|Qatar|25.29|51.53|3|none
Riyadh|Saudi Arabia|24.71|46.68|3|none
Jeddah|Saudi Arabia|21.49|39.19|3|none
Mecca|Saudi Arabia|21.39|39.86|3|none
Kuwait City|Kuwait|29.38|47.99|3|none
Tehran|Iran|35.69|51.39|3.5|none
Baghdad|Iraq|33.31|44.37|3|none
Jerusalem|Israel|31.77|35.21|2|il
Tel Aviv|Israel|32.09|34.78|2|il
Amman|Jordan|31.95|35.93|3|none
Beirut|Lebanon|33.89|35.50|2|eu
Karachi|Pakistan|24.86|67.01|5|none
Lahore|Pakistan|31.55|74.34|5|none
Islamabad|Pakistan|33.68|73.05|5|none
Delhi|India|28.61|77.21|5.5|none
Mumbai|India|19.08|72.88|5.5|none
Bangalore|India|12.97|77.59|5.5|none
Kolkata|India|22.57|88.36|5.5|none
Chennai|India|13.08|80.27|5.5|none
Hyderabad|India|17.39|78.49|5.5|none
Dhaka|Bangladesh|23.81|90.41|6|none
Kathmandu|Nepal|27.72|85.32|5.75|none
Colombo|Sri Lanka|6.93|79.86|5.5|none
Kabul|Afghanistan|34.56|69.21|4.5|none
Tashkent|Uzbekistan|41.30|69.24|5|none
Almaty|Kazakhstan|43.24|76.89|5|none
Beijing|China|39.90|116.41|8|none
Shanghai|China|31.23|121.47|8|none
Hong Kong|China|22.32|114.17|8|none
Guangzhou|China|23.13|113.26|8|none
Shenzhen|China|22.54|114.06|8|none
Chengdu|China|30.57|104.07|8|none
Taipei|Taiwan|25.03|121.57|8|none
Tokyo|Japan|35.68|139.69|9|none
Osaka|Japan|34.69|135.50|9|none
Kyoto|Japan|35.01|135.77|9|none
Seoul|South Korea|37.57|126.98|9|none
Busan|South Korea|35.18|129.08|9|none
Pyongyang|North Korea|39.04|125.76|9|none
Ulaanbaatar|Mongolia|47.89|106.91|8|none
Bangkok|Thailand|13.76|100.50|7|none
Hanoi|Vietnam|21.03|105.85|7|none
Ho Chi Minh City|Vietnam|10.82|106.63|7|none
Phnom Penh|Cambodia|11.56|104.93|7|none
Yangon|Myanmar|16.84|96.17|6.5|none
Kuala Lumpur|Malaysia|3.14|101.69|8|none
Singapore|Singapore|1.35|103.82|8|none
Jakarta|Indonesia|-6.21|106.85|7|none
Bali|Indonesia|-8.65|115.22|8|none
Manila|Philippines|14.60|120.98|8|none
Sydney|Australia|-33.87|151.21|10|au
Melbourne|Australia|-37.81|144.96|10|au
Brisbane|Australia|-27.47|153.03|10|none
Perth|Australia|-31.95|115.86|8|none
Adelaide|Australia|-34.93|138.60|9.5|au
Canberra|Australia|-35.28|149.13|10|au
Auckland|New Zealand|-36.85|174.76|12|nz
Wellington|New Zealand|-41.29|174.78|12|nz
Suva|Fiji|-18.14|178.44|12|none
`.trim().split("\n").map((l) => { const [name, country, lat, lon, utc, dst] = l.split("|"); return { name, country, lat: Number(lat), lon: Number(lon), utc: Number(utc), dst }; });
addVocab(() => RAW.map((c) => c.name));

type City = (typeof RAW)[number];
const ALIAS: Record<string, string[]> = { "New York": ["nyc", "new york city"], "Los Angeles": ["la", "l.a."], "Washington, D.C.": ["washington dc", "dc", "d.c."], "Saint Petersburg": ["st petersburg", "st. petersburg"], "Ho Chi Minh City": ["saigon"], "Mumbai": ["bombay"], "Delhi": ["new delhi"], "Kolkata": ["calcutta"], "Chennai": ["madras"], "Yangon": ["rangoon"], "Beijing": ["peking"], "Bangalore": ["bengaluru"], "Kyiv": ["kiev"], "Cancún": ["cancun"], "Bogotá": ["bogota"], "São Paulo": ["sao paulo"], "Brasília": ["brasilia"], "Reykjavík": ["reykjavik"], "Asunción": ["asuncion"], "Marrakesh": ["marrakech"] };
const names = (c: City) => [c.name, ...(ALIAS[c.name] ?? [])].filter((n) => n.length >= 2);

/** Two cities named in a question, in the order said. */
function twoCities(q: string): [City, City] | null {
  const t = ` ${plainWords(q).join(" ")} `;
  const hits: { c: City; at: number; len: number }[] = [];
  for (const c of RAW) for (const n of names(c)) {
    const k = ` ${plainWords(n).join(" ")} `;
    const at = t.indexOf(k);
    if (at >= 0 && !hits.some((h) => h.c === c)) hits.push({ c, at, len: k.length });
  }
  // A shorter name inside a longer one ("york" in "new york") doesn't count twice.
  const kept = hits.filter((h) => !hits.some((o) => o !== h && o.at <= h.at && o.at + o.len >= h.at + h.len && o.len > h.len)).sort((a, b) => a.at - b.at);
  return kept.length >= 2 ? [kept[0].c, kept[1].c] : null;
}

export function distanceKm(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const r = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lon - a.lon) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}
const round = (n: number) => (n < 100 ? Math.round(n / 5) * 5 : n < 1000 ? Math.round(n / 10) * 10 : Math.round(n / 50) * 50);

// ── Daylight saving ─────────────────────────────────────────────────────────────────────────────────────────────
const nthSunday = (y: number, m: number, n: number) => { const d = new Date(Date.UTC(y, m, 1)); const first = (7 - d.getUTCDay()) % 7; return Date.UTC(y, m, 1 + first + 7 * (n - 1)); };
const lastSunday = (y: number, m: number) => { const d = new Date(Date.UTC(y, m + 1, 0)); return Date.UTC(y, m, d.getUTCDate() - d.getUTCDay()); };
const lastFriday = (y: number, m: number) => { const d = new Date(Date.UTC(y, m + 1, 0)); return Date.UTC(y, m, d.getUTCDate() - ((d.getUTCDay() + 2) % 7)); };
function inDst(rule: string, utcMs: number, std: number): boolean {
  const y = new Date(utcMs).getUTCFullYear();
  const local = utcMs + std * 3_600_000;
  switch (rule) {
    case "us": return local >= nthSunday(y, 2, 2) + 2 * 3_600_000 && local < nthSunday(y, 10, 1) + 2 * 3_600_000;
    case "eu": return utcMs >= lastSunday(y, 2) + 3_600_000 && utcMs < lastSunday(y, 9) + 3_600_000;
    case "il": return local >= lastSunday(y, 2) - 2 * 86_400_000 + 2 * 3_600_000 && local < lastSunday(y, 9) + 2 * 3_600_000;
    case "eg": return local >= lastFriday(y, 3) && local < lastFriday(y, 9);
    case "au": return local < nthSunday(y, 3, 1) + 3 * 3_600_000 || local >= nthSunday(y, 9, 1) + 2 * 3_600_000;
    case "nz": return local < nthSunday(y, 3, 1) + 3 * 3_600_000 || local >= lastSunday(y, 8) + 2 * 3_600_000;
    case "cl": return local < nthSunday(y, 3, 1) || local >= nthSunday(y, 8, 1);
    default: return false;
  }
}
export function offsetAt(c: City, now: Date): number { return c.utc + (inDst(c.dst, now.getTime(), c.utc) ? 1 : 0); }
const fmtOffset = (o: number) => `UTC${o >= 0 ? "+" : "−"}${Math.floor(Math.abs(o))}${Math.abs(o) % 1 ? `:${String(Math.round((Math.abs(o) % 1) * 60)).padStart(2, "0")}` : ""}`;
function clock(c: City, now: Date): string {
  const d = new Date(now.getTime() + offsetAt(c, now) * 3_600_000);
  const h = d.getUTCHours(), m = d.getUTCMinutes();
  const day = d.toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" });
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"} on ${day}`;
}

export const geo3Count = () => RAW.length * 2;
/** Pairs of cities it can work a distance out for, shown apart from the facts it knows. */
export const geo3Pairs = () => (RAW.length * (RAW.length - 1)) / 2;

export function geo3Answer(q: string, now: Date): string | null {
  const t = plainWords(q).join(" ");
  if (/\b(how far|distance|miles|kilometers|km|how long (?:is the )?flight|fly from)\b/.test(t)) {
    const two = twoCities(q);
    if (two) {
      const km = distanceKm(two[0], two[1]);
      const hrs = km / 830 + 0.5;
      const flight = km > 300 ? ` A nonstop flight would take roughly ${hrs < 1.5 ? "an hour or so" : `${Math.round(hrs)} hours`}.` : "";
      return `${two[0].name} to ${two[1].name} is about ${round(km * 0.621371).toLocaleString()} miles (${round(km).toLocaleString()} km) in a straight line.${flight}`;
    }
  }
  if (/\b(time difference|hours ahead|hours behind|ahead of|behind)\b/.test(t)) {
    const two = twoCities(q);
    if (two) {
      const d = offsetAt(two[0], now) - offsetAt(two[1], now);
      if (d === 0) return `${two[0].name} and ${two[1].name} are on the same time right now.`;
      const h = Math.abs(d);
      return `${d > 0 ? two[0].name : two[1].name} is ${h} hour${h === 1 ? "" : "s"} ahead of ${d > 0 ? two[1].name : two[0].name} right now.`;
    }
  }
  const c = findEntity(q, RAW, names, 5);
  if (!c) return null;
  if (/\btime ?zone\b/.test(t)) return `${c.name} is on ${fmtOffset(c.utc)}${c.dst !== "none" ? `, and ${fmtOffset(c.utc + 1)} during daylight saving time` : " all year (no daylight saving)"}.`;
  if (/\b(what time|time is it|current time|time now|local time)\b/.test(t)) return `It's ${clock(c, now)} in ${c.name} (${fmtOffset(offsetAt(c, now))}).`;
  if (/\b(latitude|longitude|coordinates)\b/.test(t)) return `${c.name}, ${c.country}, is at about ${Math.abs(c.lat).toFixed(1)}°${c.lat >= 0 ? "N" : "S"}, ${Math.abs(c.lon).toFixed(1)}°${c.lon >= 0 ? "E" : "W"}.`;
  return null;
}
