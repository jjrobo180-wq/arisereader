// Knowledge batch 92 for Arise Offline AI (Dec 25, 2026), sent from the server: fun facts about great inventions,
// so a conversation can keep going after "who invented the telephone" ("fun facts about the telephone", "tell me
// something interesting about the internet"). Rows: "invention|other names, comma separated|answer".
import { packLines, spelled } from "./offlineAiPackBatch63";

export const INVENTION_FACTS = `
telephone|phone invention,the telephone|Fun facts about the telephone: Alexander Graham Bell got the patent in 1876, just hours before Elisha Gray filed a similar design; Bell suggested answering calls with "ahoy" instead of "hello"; and the first transatlantic phone cable came into use in 1956.
light bulb|lightbulb,the light bulb|Fun facts about the light bulb: Thomas Edison didn't invent the first one, but in 1879 his team made a practical, long-lasting bulb, testing thousands of materials for the filament; a bulb in a California fire station has been glowing almost constantly since 1901; and LEDs use about 75% less energy than old bulbs.
internet|the internet,world wide web|Fun facts about the internet: it grew from ARPANET, a US research network whose first message, in 1969, was "lo," because the system crashed while typing "login"; Tim Berners-Lee invented the World Wide Web in 1989; and the first website still exists, at CERN.
airplane|airplanes,aeroplane|Fun facts about airplanes: the Wright brothers' first flight in 1903 lasted 12 seconds and covered 37 m (120 ft), shorter than the wingspan of a modern jumbo jet; airliners usually cruise at about 10,000 to 12,000 m (33,000 to 39,000 ft); and planes are struck by lightning about once a year on average, usually without harm.
car|cars,automobile|Fun facts about cars: Karl Benz built what's considered the first practical car in 1886; Henry Ford's moving assembly line, from 1913, cut the time to build a Model T from about 12 hours to about 90 minutes; and there are now more than a billion cars on Earth.
computer|computers|Fun facts about computers: ENIAC, from 1945, weighed about 27 tonnes (30 tons) and filled a large room; the first "computer bug" was a real moth found in a Harvard computer in 1947; and a modern smartphone is millions of times more powerful than the computers that guided Apollo 11.
television|tv,the television|Fun facts about television: Philo Farnsworth, who first imagined his electronic TV system as a teenager while plowing a field, demonstrated it in 1927; color TV broadcasts began in the US in the 1950s; and the remote control was once nicknamed the "lazy bones."
printing press|the printing press,gutenberg press|Fun facts about the printing press: Johannes Gutenberg built his movable-type press around 1440 in Germany; the Gutenberg Bible, printed around 1455, was its first major book; within 50 years, millions of books had been printed in Europe, spreading literacy and new ideas.
wheel|the wheel|Fun facts about the wheel: it was invented about 5,500 years ago in Mesopotamia, but first for pottery, not transport; the oldest known wooden wheel, found in Slovenia, is about 5,000 years old; and peoples of ancient Mexico made wheeled toys but didn't use wheels for transport, having no draft animals.
radio|the radio|Fun facts about radio: Guglielmo Marconi sent radio signals across the Atlantic in 1901; the first regular commercial radio station in the US, KDKA in Pittsburgh, began broadcasting in 1920 with election results; and radio waves travel at the speed of light.
smartphone|smartphones,iphone invention|Fun facts about smartphones: the IBM Simon, from 1994, is often called the first smartphone; Apple's iPhone, unveiled in 2007, made touchscreen smartphones mainstream; and there are now more mobile phone subscriptions than people on Earth.
camera|cameras,photography|Fun facts about cameras: the oldest surviving photograph, taken by Joseph Nicéphore Niépce around 1826, needed an exposure of hours or even days; Kodak's 1888 camera came with the slogan "You press the button, we do the rest"; and an engineer at Kodak, Steven Sasson, invented the digital camera in 1975.
`;

const FUN_ASKS = (n: string) => [`fun|interesting|cool|surprising|random facts|fact|trivia ${n}`, `tell something interesting|cool ${n}`, `${n} fun|interesting|cool facts|fact|trivia`];
const table = (t: string) => t.trim().split("\n").map((l) => l.split("|"));

/** The Q&A lines for batch 92. */
export function batch92Lines(): string {
  return table(INVENTION_FACTS).flatMap(([n, alts, a]) => packLines([n, ...alts.split(",").filter(Boolean)].flatMap((x) => FUN_ASKS(x).flatMap((k) => spelled(k, "x y"))), a)).join("\n");
}
export const BATCH92 = { INVENTION_FACTS: table(INVENTION_FACTS) };
export const batch92Count = () => BATCH92.INVENTION_FACTS.length;
