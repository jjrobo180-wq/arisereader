// Arise Offline AI: words. What abbreviations stand for, how to spell tricky words (even when the question
// misspells them), what words mean, and current slang. Written Dec 23, 2026; definitions are in our own words.
import { editDistance, plainWords } from "./fuzzy";
import { DEFINITIONS2, THESAURUS, ACRONYMS2, SPELLING2 } from "./words2";

const ACRONYMS = `
NASA|National Aeronautics and Space Administration
FBI|Federal Bureau of Investigation
CIA|Central Intelligence Agency
IRS|Internal Revenue Service
DMV|Department of Motor Vehicles
USPS|United States Postal Service
UPS|United Parcel Service
FAQ|Frequently Asked Questions
ASAP|As Soon As Possible
RSVP|Répondez s'il vous plaît (French for "please reply")
FYI|For Your Information
DIY|Do It Yourself
ETA|Estimated Time of Arrival
AKA|Also Known As
TBD|To Be Determined
TBA|To Be Announced
BRB|Be Right Back
BTW|By The Way
LOL|Laughing Out Loud
LMAO|Laughing My A** Off
OMG|Oh My God (or Gosh)
IDK|I Don't Know
IMO|In My Opinion
IMHO|In My Humble Opinion
TBH|To Be Honest
NGL|Not Gonna Lie
SMH|Shaking My Head
FOMO|Fear Of Missing Out
YOLO|You Only Live Once
GOAT|Greatest Of All Time
TL;DR|Too Long; Didn't Read (a short summary)
TLDR|Too Long; Didn't Read (a short summary)
ICYMI|In Case You Missed It
IRL|In Real Life
DM|Direct Message
POV|Point Of View
OOO|Out Of Office
EOD|End Of Day
COB|Close Of Business
WFH|Work From Home
PTO|Paid Time Off
CEO|Chief Executive Officer
CFO|Chief Financial Officer
COO|Chief Operating Officer
CTO|Chief Technology Officer
HR|Human Resources
PR|Public Relations
ROI|Return On Investment
KPI|Key Performance Indicator
B2B|Business To Business
LLC|Limited Liability Company
IPO|Initial Public Offering
GDP|Gross Domestic Product
ATM|Automated Teller Machine
PIN|Personal Identification Number
APR|Annual Percentage Rate
APY|Annual Percentage Yield
IRA|Individual Retirement Account
FICO|Fair Isaac Corporation (the company behind the credit score)
SSN|Social Security Number
EIN|Employer Identification Number
W-2|the IRS form that reports an employee's yearly wages and tax withheld
ID|Identification
DOB|Date Of Birth
MD|Doctor of Medicine
DO|Doctor of Osteopathic Medicine
RN|Registered Nurse
PhD|Doctor of Philosophy
MBA|Master of Business Administration
BA|Bachelor of Arts
BS|Bachelor of Science
GPA|Grade Point Average
SAT|originally Scholastic Aptitude Test; now just "SAT"
ACT|originally American College Testing; now just "ACT"
AP|Advanced Placement
GED|General Educational Development (high school equivalency test)
ESL|English as a Second Language
IEP|Individualized Education Program
ADHD|Attention-Deficit/Hyperactivity Disorder
OCD|Obsessive-Compulsive Disorder
PTSD|Post-Traumatic Stress Disorder
ASD|Autism Spectrum Disorder
CPR|Cardiopulmonary Resuscitation
AED|Automated External Defibrillator
ER|Emergency Room
ICU|Intensive Care Unit
EMT|Emergency Medical Technician
DNA|Deoxyribonucleic Acid
RNA|Ribonucleic Acid
MRI|Magnetic Resonance Imaging
CT|Computed Tomography
EKG|Electrocardiogram (also ECG)
BMI|Body Mass Index
HIV|Human Immunodeficiency Virus
AIDS|Acquired Immunodeficiency Syndrome
COVID|Coronavirus Disease (COVID-19: 2019)
CDC|Centers for Disease Control and Prevention
FDA|Food and Drug Administration
WHO|World Health Organization
NIH|National Institutes of Health
EPA|Environmental Protection Agency
FEMA|Federal Emergency Management Agency
TSA|Transportation Security Administration
FAA|Federal Aviation Administration
NOAA|National Oceanic and Atmospheric Administration
NSA|National Security Agency
DHS|Department of Homeland Security
ICE|Immigration and Customs Enforcement (or In Case of Emergency)
DOJ|Department of Justice
SEC|Securities and Exchange Commission
FTC|Federal Trade Commission
FCC|Federal Communications Commission
UN|United Nations
EU|European Union
NATO|North Atlantic Treaty Organization
UNESCO|United Nations Educational, Scientific and Cultural Organization
UNICEF|originally United Nations International Children's Emergency Fund; now the United Nations Children's Fund
OPEC|Organization of the Petroleum Exporting Countries
IMF|International Monetary Fund
USA|United States of America
UK|United Kingdom
UAE|United Arab Emirates
USSR|Union of Soviet Socialist Republics
NYC|New York City
LA|Los Angeles
DC|District of Columbia
NFL|National Football League
NBA|National Basketball Association
MLB|Major League Baseball
NHL|National Hockey League
MLS|Major League Soccer
WNBA|Women's National Basketball Association
NCAA|National Collegiate Athletic Association
FIFA|Fédération Internationale de Football Association (International Federation of Association Football)
UFC|Ultimate Fighting Championship
WWE|World Wrestling Entertainment
ESPN|Entertainment and Sports Programming Network
MVP|Most Valuable Player
NASCAR|National Association for Stock Car Auto Racing
PGA|Professional Golfers' Association
NPR|National Public Radio
PBS|Public Broadcasting Service
BBC|British Broadcasting Corporation
CNN|Cable News Network
HBO|Home Box Office
MTV|Music Television
AI|Artificial Intelligence
AGI|Artificial General Intelligence
LLM|Large Language Model
GPT|Generative Pre-trained Transformer
API|Application Programming Interface
URL|Uniform Resource Locator
HTML|HyperText Markup Language
CSS|Cascading Style Sheets
HTTP|HyperText Transfer Protocol
HTTPS|HyperText Transfer Protocol Secure
WWW|World Wide Web
PDF|Portable Document Format
JPEG|Joint Photographic Experts Group
GIF|Graphics Interchange Format
PNG|Portable Network Graphics
MP3|MPEG Audio Layer III
MP4|MPEG-4 Part 14
USB|Universal Serial Bus
HDMI|High-Definition Multimedia Interface
CPU|Central Processing Unit
GPU|Graphics Processing Unit
RAM|Random Access Memory
ROM|Read-Only Memory
SSD|Solid-State Drive
HDD|Hard Disk Drive
OS|Operating System
iOS|the iPhone operating system (originally iPhone OS)
IP|Internet Protocol (or Intellectual Property)
VPN|Virtual Private Network
Wi-Fi|a trademark name for wireless networking (it doesn't officially stand for anything)
LAN|Local Area Network
ISP|Internet Service Provider
GPS|Global Positioning System
SMS|Short Message Service (text messages)
MMS|Multimedia Messaging Service
QR|Quick Response (code)
NFC|Near-Field Communication
LED|Light-Emitting Diode
LCD|Liquid Crystal Display
OLED|Organic Light-Emitting Diode
UV|Ultraviolet
SPF|Sun Protection Factor
AC|Air Conditioning (or Alternating Current)
DC current|Direct Current
HVAC|Heating, Ventilation and Air Conditioning
MPG|Miles Per Gallon
MPH|Miles Per Hour
RPM|Revolutions Per Minute
SUV|Sport Utility Vehicle
EV|Electric Vehicle
VIN|Vehicle Identification Number
DUI|Driving Under the Influence
BYOB|Bring Your Own Bottle (or Beer)
PB&J|Peanut Butter and Jelly
BLT|Bacon, Lettuce and Tomato
MSG|Monosodium Glutamate
BBQ|Barbecue
CBD|Cannabidiol
PS|Postscript
PTA|Parent-Teacher Association
ESPN|Entertainment and Sports Programming Network
AM|Ante Meridiem (before noon)
PM|Post Meridiem (after noon)
BC|Before Christ
AD|Anno Domini ("in the year of the Lord")
BCE|Before Common Era
CE|Common Era
RIP|Rest In Peace
SOS|a distress signal; it doesn't stand for anything (it's easy to send in Morse code: ··· ––– ···)
AWOL|Absent Without Leave
MIA|Missing In Action
POW|Prisoner Of War
VIP|Very Important Person
ESP|Extrasensory Perception
UFO|Unidentified Flying Object
UAP|Unidentified Anomalous Phenomena
NPC|Non-Player Character
RPG|Role-Playing Game
FPS|First-Person Shooter (or Frames Per Second)
MMO|Massively Multiplayer Online (game)
DLC|Downloadable Content
AFK|Away From Keyboard
GG|Good Game
OP|Overpowered (or Original Poster)
NSFW|Not Safe For Work
`;

// Words people often misspell (the right spelling). Asked "how do you spell X", the closest wins.
const SPELLING = `accommodate accommodation acknowledge acquire across address aggressive allegiance amateur apparent appearance argument
assassination athlete beautiful beginning believe benefit bizarre business calendar camouflage category cemetery changeable
colleague column coming committee committed completely conscience conscientious conscious consensus convenient criticize
definitely dependent desperate develop difference dilemma disappear disappoint discipline drunkenness dumbbell embarrass
environment equipment especially exaggerate excellent exercise existence experience explanation familiar fascinating February
fiery finally fluorescent foreign foreseeable forty forward friend fulfill gauge government grammar grateful guarantee guard
harass height hierarchy humorous hygiene hypocrisy ignorance immediately independent indispensable intelligence interrupt
irrelevant island jewelry judgment knowledge leisure liaison library license lieutenant lightning maintenance maneuver
medieval millennium miniature mischievous misspell necessary neighbor noticeable occasion occasionally occurred occurrence
official opportunity parallel parliament pastime perseverance personnel persuade playwright possession precede prejudice
privilege probably professor pronunciation publicly questionnaire receipt receive recommend reference referred relevant
religious repetition restaurant rhyme rhythm ridiculous sacrilegious schedule secretary seize separate sergeant similar
sincerely souvenir successful supersede surprise temperature tendency threshold tomorrow tongue truly twelfth tyranny
unnecessary until vacuum vehicle vicious Wednesday weird whether withhold yacht yield zucchini broccoli spaghetti cappuccino
espresso mayonnaise cinnamon pharaoh bureaucracy entrepreneur reminisce acquaintance anonymous apologize abundance accessible
accidentally achievement aisle annual arctic awkward balloon bananas boundary buoy caffeine Caribbean ceiling chauffeur
choir cologne commitment congratulations connoisseur controversial curiosity daiquiri deceive decision desirable diarrhea
dictionary disastrous ecstasy eighth eligible eliminate embarrassment emperor enormous especially exhilarate extraordinary
fahrenheit financially gorgeous handkerchief harassment hemorrhage humorous hundred illegible imaginary incidentally inoculate
interesting irresistible itinerary jealous kindergarten laboratory lasagna leprechaun liquefy manageable mathematics
mediocre memento minuscule mortgage niece ninety ninth nuisance obedience omission parentheses pavilion peculiar
perceive permanent phenomenon physician pneumonia possess preferred presence prestigious privilege psychology pursue
quarantine queue recede recurrence renaissance resistance restaurateur rhinoceros sandwich scissors siege silhouette
skiing strength subtle sufficient suppose surgeon technique theater thorough tragedy unforeseen unfortunately usually
vegetable villain wholly woolly wrath Halloween Hanukkah Massachusetts Mississippi Tennessee Connecticut Cincinnati Albuquerque
Pittsburgh Philadelphia Arkansas Illinois Michigan Oklahoma Hawaii Nevada Arizona colonel quinoa gnocchi croissant
prosciutto jalapeño chihuahua dachshund rottweiler Pomeranian`.split(/\s+/).filter(Boolean);

// Word | what it means (in our own words)
const DEFINITIONS = `
ubiquitous|found everywhere; seeming to be in all places at once
pragmatic|dealing with things in a practical, realistic way rather than by theory
ambiguous|having more than one possible meaning; unclear
empathy|the ability to understand and share someone else's feelings
sympathy|feeling sorry for someone else's trouble
nostalgia|a wistful longing for the past
paradigm|a typical model or pattern; a set of beliefs that shapes how something is seen
resilience|the ability to recover quickly from difficulty
resilient|able to recover quickly from difficulty
gaslighting|manipulating someone into doubting their own memory or sense of reality
cognitive dissonance|the discomfort of holding two conflicting beliefs or acting against what you believe
irony|saying the opposite of what you mean, or an outcome that's the opposite of what was expected
sarcasm|mocking remarks that say the opposite of what's meant, usually to criticize or joke
hypocrite|someone who claims beliefs or standards they don't live by
narcissist|someone with an inflated sense of self-importance and a strong need for admiration
introvert|someone who recharges by spending time alone and finds big groups draining
extrovert|someone who gets energy from being around other people
ambivert|someone with a balance of introvert and extrovert traits
procrastinate|to put off doing something you should do
procrastination|putting off things you should do
mindfulness|paying calm, full attention to the present moment without judging it
serendipity|finding something good by happy chance
ephemeral|lasting only a short time
eloquent|fluent and persuasive in speaking or writing
meticulous|showing great attention to detail
benevolent|kind and well-meaning
malevolent|wishing harm on others
candid|truthful and straightforward
conundrum|a confusing, difficult problem
dichotomy|a division into two opposing or contrasting parts
quintessential|the most perfect example of something
juxtaposition|placing two things side by side to contrast them
epitome|a perfect example of a quality or type
facetious|joking at an inappropriate time
esoteric|understood only by a small group with special knowledge
mundane|ordinary and dull
altruism|selfless concern for others' well-being
integrity|being honest and having strong moral principles
equity|fairness; giving people what they need to have equal chances (in finance, ownership value)
equality|everyone being treated the same or having the same rights
inflation|a general rise in prices, so money buys less
recession|a significant, widespread decline in economic activity
entrepreneur|someone who starts and runs a business, taking on the risk
fiduciary|someone legally trusted to act in another person's best interest, like a financial adviser
liability|a legal responsibility, or a debt or obligation
asset|something valuable that someone owns
collateral|property pledged as security for a loan
mortgage|a loan used to buy property, with the property as collateral
escrow|money or property held by a neutral third party until a deal is done
amortization|paying off a loan with regular payments over time
deductible|the amount you pay before insurance pays; or an expense that lowers taxable income
premium|the amount paid for an insurance policy; or something of higher quality
copay|a fixed amount you pay for a medical visit or prescription
affidavit|a written statement sworn to be true
subpoena|a legal order to appear in court or provide evidence
plaintiff|the person who brings a case in court
defendant|the person accused or sued in court
verdict|a jury's or judge's decision in a case
felony|a serious crime, usually punishable by more than a year in prison
misdemeanor|a less serious crime than a felony
filibuster|a long speech or tactic used to delay or block a vote in a legislature
gerrymandering|drawing voting districts to give one party or group an unfair advantage
bipartisan|supported by both major political parties
democracy|government by the people, usually through elected representatives
republic|a country where power rests with the people and their elected representatives, with no monarch
monarchy|a country ruled by a king or queen
algorithm|a step-by-step set of rules for solving a problem, especially by a computer
encryption|scrambling information so only someone with the key can read it
cryptocurrency|digital money secured by cryptography and usually recorded on a blockchain
blockchain|a shared digital record of transactions, linked in blocks that are very hard to change
bitcoin|the first and largest cryptocurrency, created in 2009 by a person or group called Satoshi Nakamoto
nft|a non-fungible token: a unique digital record of ownership on a blockchain
metaverse|shared, immersive virtual worlds people can enter online
photosynthesis|how plants use sunlight, water and carbon dioxide to make food and give off oxygen
ecosystem|a community of living things and their environment, working together
biodiversity|the variety of life in a place
climate|the usual weather of a place over many years
weather|the conditions of the air at a certain time and place
metaphor|a figure of speech that calls one thing another to compare them ("time is a thief")
simile|a comparison using "like" or "as" ("brave as a lion")
alliteration|repeating the first sound in nearby words ("Peter Piper picked")
onomatopoeia|a word that sounds like what it means ("buzz", "sizzle")
hyperbole|deliberate exaggeration ("I've told you a million times")
personification|giving human traits to something non-human ("the wind whispered")
oxymoron|a phrase that combines opposite words ("jumbo shrimp")
idiom|a phrase whose meaning isn't clear from its words ("break a leg")
protagonist|the main character of a story
antagonist|the character or force that opposes the main character
theme|the central idea or message of a story
plot|the sequence of events in a story
hypothesis|a proposed explanation that can be tested
theory|in science, a well-tested explanation backed by lots of evidence
osmosis|the movement of water through a membrane from a weaker to a stronger solution
catalyst|something that speeds up a reaction or change without being used up
entropy|a measure of disorder; things naturally tend toward more disorder
quantum|the smallest possible amount of something, like energy; also about the physics of very small things
velocity|speed in a given direction
momentum|mass times velocity; also the force gained by moving
rizz|charm or skill at flirting (short for charisma)
mid|mediocre, just average
cap|a lie ("no cap" means "no lie, for real")
bussin|really good, especially food
slay|to do something extremely well
delulu|delusional, usually about a crush or big dream, said jokingly
sus|suspicious
bet|okay, sure, deal
lowkey|a little, or secretly
highkey|very, or openly
salty|bitter or upset about something small
ghosting|suddenly cutting off all contact without explanation
situationship|a romantic relationship that isn't clearly defined
glow up|a big improvement in looks, confidence or life
main character|someone acting like the star of their own movie
aura|someone's overall vibe or coolness; "aura points" are gained or lost by cool or embarrassing moments
brain rot|low-quality online content, or the dulled feeling from scrolling too much (Oxford's Word of the Year for 2024)
skibidi|a silly nonsense word from the "Skibidi Toilet" videos; used to mean cool, bad or nothing at all
six seven|a 2025 meme (often said "six-seven" with a palm-juggling hand motion) that started with Skrilla's song "Doot Doot (6 7)" and basketball clips; it doesn't mean anything, and that's the joke. Dictionary.com named "67" its 2025 Word of the Year
67|a 2025 meme (said "six-seven", often with a palm-juggling hand motion) that started with Skrilla's song "Doot Doot (6 7)" and basketball clips; it doesn't mean anything, and that's the joke. Dictionary.com named it its 2025 Word of the Year
labubu|a toothy, bunny-eared monster character created by artist Kasing Lung and sold as collectible blind-box plush toys by Pop Mart; a huge trend in 2025
fanum tax|jokingly taking a bite of a friend's food (from the streamer Fanum)
gyatt|an exclamation of surprise, usually at someone's looks
yeet|to throw something hard, or an excited exclamation
vibe|a feeling or atmosphere; "vibing" means relaxing or enjoying
stan|an extremely devoted fan; to support someone enthusiastically
simp|someone who does too much for a person they like
npc|someone acting like a background character in a video game: unoriginal or on autopilot
touch grass|go outside and take a break from the internet
it's giving|it looks or feels like ("it's giving summer")
periodt|period, end of discussion, for emphasis
tea|gossip ("spill the tea")
receipts|proof, like screenshots
`;

const uniq = <T,>(list: T[], key: (x: T) => string) => { const seen = new Set<string>(); return list.filter((x) => { const k = key(x).toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; }); };
const ACR = uniq(`${ACRONYMS.trim()}\n${ACRONYMS2.trim()}`.split("\n").map((l) => { const [k, v] = l.split("|"); return { k, v }; }), (x) => x.k);
const DEF = uniq(`${DEFINITIONS.trim()}\n${DEFINITIONS2.trim()}`.split("\n").map((l) => { const at = l.indexOf("|"); return { w: l.slice(0, at).toLowerCase(), d: l.slice(at + 1) }; }), (x) => x.w);
const THES = THESAURUS.trim().split("\n").map((l) => { const [w, syn, ant] = l.split("|"); return { w, syn, ant: ant || "" }; });
const SPELL_ALL = uniq([...SPELLING, ...SPELLING2.split(/\s+/).filter(Boolean)], (x) => x);
export const wordCounts = () => ({ acronyms: ACR.length, spelling: SPELL_ALL.length, definitions: DEF.length, thesaurus: THES.length + THES.filter((x) => x.ant).length });

/** "what does NASA stand for", "how do you spell neccesary", "what does ubiquitous mean", "what does rizz mean". */
export function wordAnswer(q: string, loose = false): string | null {
  const t = q.trim();
  // What an abbreviation stands for.
  const st = /\bwhat (?:does|do|is)\s+(?:an?\s+|the\s+)?["']?([A-Za-z0-9&;.\-/]{2,10})["']?\s+(?:stand for|mean|short for|abbreviation for)\b|\b([A-Za-z0-9&;.\-/]{2,10})\s+stands? for\b|^(?:what is |what's )?(?:the )?(?:full form|meaning) of ([A-Za-z0-9&;.\-/]{2,10})\??$|\bwhat (?:does|is) ([A-Z0-9&.\-/]{2,8}) mean\b/i.exec(t);
  const abbr = (st?.[1] ?? st?.[2] ?? st?.[3] ?? st?.[4])?.replace(/\./g, "");
  if (abbr) {
    const hit = ACR.find((a) => a.k.replace(/\./g, "").toLowerCase() === abbr.toLowerCase());
    if (hit && (abbr === abbr.toUpperCase() || /stand|abbreviat|short for|full form/i.test(t) || !DEF.some((d) => d.w === abbr.toLowerCase()))) return `${hit.k} stands for ${hit.v}.`;
  }
  // Synonyms and opposites: "another word for happy", "synonym for big", "opposite of hot".
  const th = /\b(?:another word for|other words for|synonyms? (?:for|of)|word that means|similar (?:word )?to)\s+["']?([a-z-]+)["']?\??$/i.exec(t) ?? /\b(?:opposite of|antonyms? (?:for|of)|opposite word for)\s+["']?([a-z-]+)["']?\??$/i.exec(t);
  if (th) {
    const w = th[1].toLowerCase(), hit = THES.find((x) => x.w === w);
    if (hit) return /opposite|antonym/i.test(t) ? (hit.ant ? `The opposite of "${w}": ${hit.ant}.` : `I don't have an opposite for "${w}".`) : `Other words for "${w}": ${hit.syn}.`;
  }
  // How to spell a word: "how do you spell neccessary", "spell restaurant", "is it recieve or receive".
  const sp = /\b(?:how (?:do (?:you|i)|to|does one) spell|spell(?:ing of| check)?|correct spelling (?:of|for)|spelling of|is it spelled)\s+["']?([a-zA-Zñé' -]{3,40}?)["']?\??$/i.exec(t);
  if (sp) {
    const said = sp[1].trim().toLowerCase();
    let best = "", bd = 9;
    for (const w of SPELL_ALL) { const d = editDistance(said, w.toLowerCase(), 3); if (d < bd) { best = w; bd = d; } }
    if (best && bd <= Math.max(1, Math.min(3, Math.floor(said.length / 3)))) return `It's spelled "${best}": ${best.toUpperCase().split("").join("-")}.${bd > 0 ? "" : " You had it right."}`;
    if (/^[a-z]+$/.test(said)) return `"${said}" is spelled ${said.toUpperCase().split("").join("-")}.`;
  }
  const either = /\bis it\s+([a-z]+)\s+or\s+([a-z]+)\b/i.exec(t);
  if (either) { const a = either[1].toLowerCase(), b = either[2].toLowerCase(); const right = SPELL_ALL.find((w) => w.toLowerCase() === a || w.toLowerCase() === b); if (right) return `It's "${right}".`; }
  // What a word means.
  const mm = /\b(?:what (?:does|do|is the meaning of|is the definition of)|define|definition of|meaning of|what's the meaning of|what is meant by)\s+["']?([a-z0-9' -]{2,40}?)["']?(?:\s+mean|\s+stand for)?\??$/i.exec(t) ?? (loose ? /\bwhat(?: is|'s| are)\s+(?:an?\s+)?["']?([a-z0-9' -]{2,30}?)["']?\??$/i.exec(t) : null);
  if (mm) {
    const said = plainWords(mm[1]).join(" ").replace(/\bthe\b/g, "").trim();
    const hit = DEF.find((d) => d.w === said || d.w.replace(/\s+/g, "") === said.replace(/\s+/g, "")) ?? (said.length >= 6 ? DEF.find((d) => editDistance(d.w, said, 2) <= (said.length >= 9 ? 2 : 1)) : undefined);
    if (hit) return `"${hit.w}" means ${hit.d}.`;
    const ab = ACR.find((a) => a.k.replace(/\./g, "").toLowerCase() === said.replace(/\s+/g, ""));
    if (ab && said.length <= 6) return `${ab.k} stands for ${ab.v}.`;
  }
  return null;
}
