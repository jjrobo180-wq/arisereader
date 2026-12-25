// Knowledge batch 77 for Arise Offline AI (Dec 25, 2026), sent from the server: ideas, movements and terms:
// philosophies, art movements, house and building styles, literary terms, psychology effects, economics terms and
// some tech terms. Probed first: all were unknown, and "relativism" got Einstein's relativity, "parable" got
// parallel lines. ("Free verse" is left out: any question with "free" goes to the calendar.) Rows: "name|other names, comma separated|answer".
import { entryLines, rows } from "./offlineAiPackBatch3";

export const PHILOSOPHY = rows(`
existentialism|existentialist|Existentialism is a philosophy holding that life has no built-in meaning, so each person must create meaning through their own free choices and take responsibility for them. It's linked with thinkers like Søren Kierkegaard, Friedrich Nietzsche, Jean-Paul Sartre and Simone de Beauvoir.
stoicism|stoic philosophy,stoics|Stoicism is an ancient Greek and Roman philosophy teaching that we should focus on what we can control, our own judgments and actions, and accept calmly what we can't, living with virtue, reason and self-discipline. Famous Stoics include Epictetus, Seneca and the emperor Marcus Aurelius.
nihilism|nihilist|Nihilism is the view that life has no meaning, purpose or built-in value, and sometimes that moral rules have no real basis. Friedrich Nietzsche wrote about it as a danger of modern times that people must overcome by creating their own values.
utilitarianism|utilitarian|Utilitarianism is an ethical theory saying the right action is the one that produces the greatest good, or happiness, for the greatest number of people. It was developed by Jeremy Bentham and John Stuart Mill in the 1700s and 1800s.
rationalism|rationalist|Rationalism is the philosophical view that reason, rather than the senses, is the main source of knowledge, and that some truths can be known without experience, like those of math. René Descartes, Baruch Spinoza and Gottfried Leibniz were leading rationalists.
empiricism|empiricist|Empiricism is the philosophical view that knowledge comes mainly from experience and the senses, through observation and experiment. John Locke, George Berkeley and David Hume were leading empiricists, and it shaped the scientific method.
determinism|determinist|Determinism is the idea that every event, including human choices, is fully caused by earlier events and the laws of nature, so the future could in principle be predicted. Philosophers debate whether it leaves room for free will.
relativism|moral relativism,cultural relativism|Relativism is the view that truth or morality isn't absolute but depends on a person's culture, society or point of view. Cultural relativism, used in anthropology, means understanding a culture by its own standards. It isn't the same as Einstein's theory of relativity.
idealism|idealist philosophy|In philosophy, idealism is the view that reality is fundamentally mental or made of ideas, linked with George Berkeley and Hegel. In everyday speech, idealism means pursuing high ideals or seeing things as they could be rather than as they are.
humanism|humanist|Humanism is a way of thinking that puts human beings, their reason, dignity and potential, at the center. Renaissance humanists revived the study of ancient Greek and Roman learning, and modern humanism often means living ethically without relying on religion.
skepticism|skeptic philosophy,scepticism|Skepticism is the attitude of questioning and doubting claims until there's good evidence. In philosophy, it can go further, questioning whether certain knowledge is possible at all, as ancient Greek skeptics like Pyrrho did.
absurdism|absurdist|Absurdism is a philosophy, linked with Albert Camus, saying that humans seek meaning in a universe that offers none, and that we should embrace life anyway rather than despair. Camus compared life to the myth of Sisyphus, endlessly rolling a boulder uphill.
transcendentalism|transcendentalist|Transcendentalism was an American philosophical movement of the 1830s and 1840s, led by Ralph Waldo Emerson and Henry David Thoreau, teaching that people and nature are inherently good, and that intuition and self-reliance matter more than society or organized religion. Thoreau's "Walden" is a classic of it.
`);

export const ART_STYLES = rows(`
expressionism|expressionist art|Expressionism was an art movement of the early 1900s, especially in Germany, in which artists distorted shapes and used bold, unnatural colors to show emotions and inner feelings rather than realistic scenes. Edvard Munch's The Scream is an early example.
abstract expressionism|abstract expressionist|Abstract Expressionism was an American art movement of the 1940s and 1950s, centered in New York, of large, nonrepresentational paintings expressing emotion through color, gesture and texture. Jackson Pollock's drip paintings and Mark Rothko's color fields are famous examples.
dadaism|dada,dada art|Dada was an art movement begun in Zurich in 1916, during World War I, that rejected logic and traditional art with absurd, playful and shocking works. Marcel Duchamp's Fountain, a urinal signed "R. Mutt," is its most famous piece, and it led to Surrealism.
futurism|futurist art|Futurism was an Italian art movement founded in 1909 by the poet Filippo Tommaso Marinetti that celebrated speed, machines, cities and modern technology, often showing motion in paintings and sculptures. The word also means the study of possible futures.
fauvism|fauves|Fauvism was a short-lived French art movement from about 1905 to 1908, led by Henri Matisse and André Derain, known for wild, bright, unnatural colors and bold brushstrokes. A critic called the painters "les fauves," French for "the wild beasts."
pointillism|pointillist|Pointillism is a painting technique of tiny dots of pure color that blend in the viewer's eye from a distance, developed by Georges Seurat and Paul Signac in the 1880s. Seurat's A Sunday Afternoon on the Island of La Grande Jatte is the famous example.
neoclassicism|neoclassical|Neoclassicism was a movement in art, architecture and design from the mid-1700s to the early 1800s that revived the style of ancient Greece and Rome, with order, symmetry and columns. The US Capitol and Jacques-Louis David's paintings are examples.
modernism|modernist|Modernism was a broad movement in art, literature, architecture and music from the late 1800s to the mid-1900s that broke with tradition to experiment with new forms, like cubist painting, stream-of-consciousness novels by James Joyce and Virginia Woolf, and glass-and-steel buildings.
postmodernism|postmodern|Postmodernism is a movement in art, architecture, literature and philosophy from the late 1900s that questions big universal truths, mixes styles from different eras, and often uses irony and playfulness. In architecture, it brought colorful, decorative buildings after plain modernism.
brutalism|brutalist architecture,brutalist|Brutalism is a style of architecture from the 1950s to 1970s with massive, blocky buildings of raw, exposed concrete. Its name comes from the French "béton brut," "raw concrete." Many government buildings, universities and housing projects were built this way.
bauhaus|bauhaus school|The Bauhaus was a German art and design school founded by Walter Gropius in 1919, which taught that design should be simple, functional and made for mass production. It closed under Nazi pressure in 1933, but its clean, modern style shaped architecture and furniture worldwide.
victorian architecture|victorian house,victorian home|Victorian architecture is the style of buildings from Queen Victoria's reign, 1837 to 1901, often houses with steep roofs, towers, bay windows, decorative trim called gingerbread, and bright colors. San Francisco's "Painted Ladies" are famous examples.
colonial architecture|colonial house,colonial home|Colonial architecture in the US is the style of the American colonies in the 1600s and 1700s, and of later revivals: usually a symmetrical, rectangular two-story house with a centered front door, evenly spaced windows with shutters, and a chimney.
craftsman house|craftsman style,craftsman home,bungalow|A Craftsman house is an American style from about 1905 to the 1930s, part of the Arts and Crafts movement, with low-pitched roofs, wide overhanging eaves, exposed beams, a front porch with thick, tapered columns and handcrafted woodwork. Many are small bungalows.
mid century modern|mid-century modern,midcentury modern|Mid-century modern is a design style from about 1945 to 1970, with clean lines, organic curves, large windows connecting indoors and outdoors, and furniture like the Eames lounge chair. It's popular again today in homes and furniture.
`);

export const LIT_TERMS = rows(`
allegory|allegorical|An allegory is a story in which characters and events stand for bigger ideas, like moral, political or religious meanings. George Orwell's Animal Farm, where farm animals represent the Russian Revolution, and Plato's Allegory of the Cave are famous examples.
satire|satirical|Satire is writing or performance that uses humor, exaggeration and irony to criticize people, institutions or society. Jonathan Swift's "A Modest Proposal," Orwell's Animal Farm and political comedy shows and cartoons are examples.
pun|puns,play on words|A pun is a joke that plays on a word with two meanings or on words that sound alike, like "I used to be a banker, but I lost interest." Shakespeare used many puns, and people often answer good ones with a groan.
monologue|monolog|A monologue is a long speech by one character to other characters or to the audience, in a play, movie or story. Comedians' opening talks on late-night shows are also called monologues.
soliloquy|soliloquies|A soliloquy is a speech in a play where a character, alone on stage, speaks their thoughts aloud so the audience can hear them. Hamlet's "To be, or not to be" is the most famous one.
point of view|narrative point of view,pov|Point of view in a story is who's telling it and how. First person uses "I," from a character's view; second person uses "you"; and third person uses "he," "she" or "they," either limited to one character's thoughts or omniscient, knowing everyone's.
parable|parables|A parable is a short, simple story that teaches a moral or spiritual lesson, often with everyday characters. Jesus's parables in the Gospels, like the Good Samaritan and the Prodigal Son, are the best-known examples.
iambic pentameter|iambic|Iambic pentameter is a rhythm in poetry where each line has five "iambs," pairs of syllables with the stress on the second, like "da-DUM da-DUM da-DUM da-DUM da-DUM." Shakespeare wrote most of his plays and sonnets in it.
`);

export const PSYCH_ECON = rows(`
dunning kruger effect|dunning-kruger,dunning kruger|The Dunning-Kruger effect is a pattern, described by psychologists David Dunning and Justin Kruger in 1999, in which people with low skill in an area tend to overestimate their ability, while experts sometimes underestimate theirs. It's a reminder to stay humble about what we know.
bystander effect|bystander apathy|The bystander effect is the tendency for people to be less likely to help someone in an emergency when other people are around, because each assumes someone else will act. Pointing to one specific person and asking them to help can overcome it.
halo effect|halo effect bias|The halo effect is a bias where one good trait, like attractiveness or confidence, makes us assume a person has other good traits too, like intelligence or kindness. Its opposite, the horns effect, lets one bad trait color everything.
mandela effect|mandela effect meaning|The Mandela effect is when many people share the same false memory, like believing Nelson Mandela died in prison in the 1980s, when he was released in 1990 and lived until 2013. Other examples include misremembered logos and movie lines.
learned helplessness|learned helpless|Learned helplessness is when someone stops trying to change a bad situation because past experience taught them they had no control, even when change becomes possible. Psychologist Martin Seligman described it in the 1960s; therapy can help unlearn it.
diminishing returns|law of diminishing returns|The law of diminishing returns says that adding more of one input, like workers, fertilizer or study time, eventually produces smaller and smaller gains, if other things stay the same. The first hour of practice helps a lot; the tenth hour in a row helps much less.
stagflation|stagflation meaning|Stagflation is an economic situation of high inflation combined with slow economic growth and high unemployment, which is hard to fix because the usual cures for one make the other worse. The US had stagflation in the 1970s, after oil price shocks.
hyperinflation|hyper inflation|Hyperinflation is extremely fast inflation, often defined as prices rising more than 50% a month, so money quickly becomes almost worthless. Famous cases include Germany in 1923, Zimbabwe in the 2000s and Venezuela in the 2010s.
`);

export const TECH = rows(`
firmware|firmware update|Firmware is software built into a device's hardware that controls how it works at a basic level, like the programs inside a router, TV, printer or phone. Firmware updates fix bugs, close security holes and sometimes add features.
bios|uefi|The BIOS (Basic Input/Output System), now usually replaced by UEFI, is the firmware that starts a computer when you turn it on: it checks the hardware and loads the operating system. You can usually enter its settings by pressing a key like F2 or Delete at startup.
dns|domain name system|DNS, the Domain Name System, is like the internet's phone book: it translates names people remember, like example.com, into the numeric IP addresses computers use to find each other. When DNS has problems, websites may fail to load even though the internet is working.
smart tv|smart television|A smart TV is a television that connects to the internet and runs apps, so you can stream shows and movies from services like Netflix, YouTube and others without a separate device. Many also have voice assistants and screen mirroring from phones.
refresh rate|screen refresh rate,hz monitor|A screen's refresh rate is how many times a second it redraws the picture, measured in hertz (Hz). Most screens are 60 Hz; 120 Hz or higher makes scrolling, games and video look smoother.
dolby atmos|atmos|Dolby Atmos is a surround-sound technology that places sounds in three-dimensional space, including overhead, rather than only in fixed speaker channels. It's used in movie theaters, home theaters, soundbars, headphones and music streaming.
noise cancelling|noise canceling,active noise cancellation|Active noise cancelling, in headphones and earbuds, uses tiny microphones to pick up outside sound and plays an opposite sound wave that cancels much of it out, especially steady, low noise like engines. Passive noise isolation simply blocks sound with a tight seal.
airpods|air pods|AirPods are Apple's wireless earbuds, first released in 2016, which connect by Bluetooth and charge in a small case. AirPods Pro add active noise cancelling, and AirPods Max are over-ear headphones. They work with Apple devices and others.
fitbit|fitbit tracker|Fitbit is a brand of wearable fitness trackers and smartwatches, owned by Google since 2021, that count steps, track sleep, heart rate and exercise, and sync with a phone app.
kindle|amazon kindle,kindle reader|The Kindle is Amazon's line of e-readers, first released in 2007, with E Ink screens that look like paper, are easy to read in sunlight and use little battery. Kindle is also an app for reading Amazon e-books on phones and tablets.
drone|drones,quadcopter|A drone is an aircraft without a pilot on board, flown by remote control or automatically. Small camera drones, usually quadcopters with four rotors, are popular for photos and videos. In the US, many drones must be registered with the FAA, and there are rules about where you can fly. A drone is also a male honeybee.
vr headset|virtual reality headset,vr goggles|A VR (virtual reality) headset is a device worn over the eyes with screens and sensors that track your head, putting you inside a 3D digital world for games, videos and training. Examples include Meta Quest and Apple Vision Pro.
augmented reality|ar technology|Augmented reality (AR) adds digital images and information on top of the real world, seen through a phone camera, glasses or headset, like Pokémon Go creatures in your street or furniture apps that show how a sofa would look in your room.
`);

const ASK = "what|whats|explain|define|definition|mean|meaning|means|tell|about|example|examples|is|are";

/** The Q&A lines for batch 77. */
export function batch77Lines(): string {
  return [PHILOSOPHY, ART_STYLES, LIT_TERMS, PSYCH_ECON, TECH].flatMap((r) => entryLines(r, ASK)).join("\n");
}
export const BATCH77 = { PHILOSOPHY, ART_STYLES, LIT_TERMS, PSYCH_ECON, TECH };
export const batch77Count = () => Object.values(BATCH77).reduce((n, r) => n + r.length, 0);
