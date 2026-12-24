// Arise Offline AI, round 2 (Dec 24, 2026): health, history, news, places, music and movies, animals, space,
// translations, sports history and more conversation; about 39,000 answers in all (3× the last build).
import { test } from "node:test";
import assert from "node:assert/strict";
import { offlineAnswer, knowledgeCount } from "../shared/offlineAi";

const now = new Date("2026-12-24T15:00:00");
const pic = { text: "", refs: {}, more: {} } as any;
const ask = (q: string) => offlineAnswer(q, { pic, now, history: [] }).reply;

test("health: conditions and medicines, and never a dose", () => {
  assert.match(ask("symptoms of strep throat"), /sore throat/);
  assert.match(ask("symtoms of shingels"), /rash/);
  assert.match(ask("what is cancer"), /abnormal cells/); // not "cancel"
  assert.match(ask("what is cymbalta for"), /depression/);
  assert.match(ask("side effects of metformin"), /stomach/);
  assert.match(ask("how much tylenol should i take"), /can't give doses/);
  assert.match(ask("when should i see a doctor for a fever"), /103°F/);
  assert.match(ask("what is croup"), /barking cough/);
});

test("history, news and sports history", () => {
  assert.match(ask("what happened in 1969"), /Apollo 11/);
  assert.match(ask("who was king of england in 1600"), /Elizabeth I/);
  assert.match(ask("what happened in april 2026"), /Artemis II/);
  assert.match(ask("what's the latest news"), /can't see today's headlines/);
  assert.match(ask("who won the 1988 f1 championship"), /Senna/);
  assert.match(ask("who won f1 in 2026"), /Antonelli/);
  assert.match(ask("who won ncaa 2026"), /Michigan/);
  assert.match(ask("who won the world series in 1927"), /Yankees/);
  assert.match(ask("who won the stanley cup in 1980"), /Islanders/);
  assert.match(ask("who won the 1962 nba championship"), /Celtics/);
});

test("places, flags, space and animals", () => {
  assert.match(ask("what airport is LAX"), /Los Angeles/);
  assert.match(ask("how long is the nile"), /4,130/);
  assert.match(ask("what does the flag of japan look like"), /red circle/);
  assert.match(ask("what color is the italian flag"), /green, white and red/);
  assert.match(ask("which side of the road do they drive on in ireland"), /left/);
  assert.match(ask("highest mountain in peru"), /Huascarán/);
  assert.match(ask("how many moons does saturn have"), /274/);
  assert.match(ask("what is sirius"), /brightest star/);
  assert.match(ask("what is titan"), /Saturn/);
  assert.match(ask("what do pandas eat"), /bamboo/);
  assert.match(ask("where do penguins live"), /Southern Hemisphere/); // not the hockey team
  assert.match(ask("is a bat a bird"), /^No/);
  assert.match(ask("how long do elephants live"), /60 to 70/);
});

test("movies, music and TV, titles only", () => {
  assert.match(ask("who won best picture"), /One Battle After Another/);
  assert.match(ask("who directed jaws"), /Spielberg/);
  assert.match(ask("who sang bohemian rapsody"), /Queen/);
  assert.match(ask("when did blinding lights come out"), /2019/);
  assert.match(ask("album of the year 2026"), /Bad Bunny/);
  assert.match(ask("what network was friends on"), /NBC/);
  assert.match(ask("when did the titanic sink"), /1912/); // the ship, not the movie
});

test("translations both ways", () => {
  assert.match(ask("how do you say water in spanish"), /agua/);
  assert.match(ask("what is cat in french"), /chat/);
  assert.match(ask("how do you say to forgive in portuguese"), /perdoar/);
  assert.match(ask("what does gato mean"), /cat/);
  assert.match(ask("what does Kühlschrank mean"), /fridge/);
  assert.match(ask("what's your name in french"), /appelles/);
  assert.match(ask("what is the german word for flag"), /Flagge/);
  assert.match(ask("how do you say chicken in spanish"), /pollo/);
});

test("more conversation", () => {
  assert.match(ask("i had a bad day"), /sorry/i);
  assert.match(ask("guess what"), /tell me|happened|listening/i);
  assert.match(ask("tell me a tongue twister"), /three times fast/);
  assert.match(ask("can i ask you something"), /Ask away/);
  assert.match(ask("should i get pizza or tacos"), /I'd go with (pizza|tacos)/);
  assert.match(ask("how do i start a conversation"), /conversation starters/i);
});

test("about three times the last build's 12,999 answers", () => {
  const k = knowledgeCount();
  assert.ok(k.total >= 3 * 12999, `only ${k.total}`);
  assert.ok(k.health > 1000 && k.history > 1500, JSON.stringify(k));
});
