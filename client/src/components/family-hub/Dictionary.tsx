// Dictionary (a premium plugin, Dec 15, 2026): look up any English word, hear it said, learn a word a day and keep
// the words you like. The same look as News, Today in history and What's trending: Live (look up, with the word of
// the day and your recent words), Swipe (flashcards: guess the meaning, then reveal), Digest (this week's words and
// yours, A to Z) and Saved (My words).
import { useMemo, useState, type FormEvent } from "react";
import { BookOpen, Bookmark, BookmarkCheck, Copy, RefreshCw, Search, Share2, Shuffle, Trash2, Volume2, X } from "lucide-react";
import { WORDS, forDay, type Definition, type WordOfDay } from "@shared/lifePlugins";
import { readId } from "@shared/dailyReads";
import { sayAI } from "@/lib/aiVoice";
import { useLifeFeed } from "./useLifeFeed";
import { Empty, Panel, danger, inputClass, plain, primary, soft, type SectionProps } from "./ui";
import { Chips, DigestGroup, DigestRow, IconButton, ReadsHead, SwipeDeck, shareRead, useReadView, type SwipeCard } from "./reads/ReadsKit";

const RECENT_KEY = "arise-dictionary-recent";
const recentGet = (): string[] => { try { const v = JSON.parse(localStorage.getItem(RECENT_KEY) || "[]"); return Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, 12) : []; } catch { return []; } };
const recentSet = (list: string[]) => { try { localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, 12))); } catch { /* fine */ } };
const dayBefore = (date: string, n: number) => { const d = new Date(`${date}T12:00:00`); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

export default function Dictionary({ family, setFamily, today, makeId, say }: SectionProps) {
  const wotd = forDay(WORDS, today);
  const week = useMemo(() => Array.from({ length: 7 }, (_, i) => ({ date: dayBefore(today, i), w: forDay(WORDS, dayBefore(today, i)) })), [today]);
  const [view, setView] = useReadView("word", family, setFamily);
  const [draft, setDraft] = useState("");
  const [word, setWord] = useState("");
  const [recent, setRecent] = useState<string[]>(recentGet);
  const [sort, setSort] = useState<"new" | "az">("new");
  const [filter, setFilter] = useState("");
  const entry = useLifeFeed<Definition>(word ? `/api/lifehub/define?word=${encodeURIComponent(word)}` : null);
  const mine = family.savedWords;
  const saved = (w: string) => mine.some((x) => x.word.toLowerCase() === w.toLowerCase());
  const toggleSave = (w: string, definition: string) => {
    if (saved(w)) { setFamily((f) => ({ ...f, savedWords: f.savedWords.filter((x) => x.word.toLowerCase() !== w.toLowerCase()) })); say(`Took “${w}” off My words.`); return; }
    setFamily((f) => ({ ...f, savedWords: [...f.savedWords, { id: makeId(), word: w, definition: definition.slice(0, 500) }] }));
    say(`Saved “${w}” to My words.`);
  };
  const look = (w: string) => {
    const clean = w.trim(); if (!clean) return;
    setDraft(clean); setWord(clean.toLowerCase());
    const next = [clean.toLowerCase(), ...recent.filter((x) => x !== clean.toLowerCase())].slice(0, 12); setRecent(next); recentSet(next);
    if (view !== "live") setView("live");
    window.scrollTo?.({ top: 0, behavior: "smooth" });
  };
  const play = (url: string) => { try { void new Audio(url).play(); } catch { say("Can't play sound here."); } };
  // The app's AI voice, never the phone's robot voice (tests/ai-voice-only.test.ts).
  const speak = (w: string) => { void sayAI(w, { onError: () => say("Can't play sound right now.") }); };
  const copy = async (text: string) => { try { await navigator.clipboard.writeText(text); say("Copied"); } catch { say("Couldn't copy from here"); } };
  const d = entry.data;
  const firstDef = d?.meanings[0]?.definitions[0]?.definition || "";

  const head = <ReadsHead kind="word" eyebrow="Dictionary" tint="#0891b2" view={view} setView={setView} savedCount={mine.length}
    title={view === "swipe" ? "Flashcards" : view === "digest" ? "Your words this week" : view === "saved" ? "My words" : "Look it up"}
    blurb="Definitions, how to say it and examples for any English word, a new word every day, and flashcards for the words you keep."
    action={<button type="button" onClick={() => { const w = WORDS[Math.floor(Math.random() * WORDS.length)]; look(w.word); }} className={plain}><Shuffle size={15} />Random word</button>} />;

  const searchBox = <form onSubmit={(e: FormEvent) => { e.preventDefault(); look(draft); }} className="flex gap-2">
    <label className="relative min-w-0 flex-1"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
      <input value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={40} placeholder="Type any word" className={inputClass + " min-h-12 pl-9 text-base"} aria-label="Word to look up" autoCapitalize="none" autoCorrect="off" spellCheck={false} /></label>
    <button type="submit" className={primary} disabled={!draft.trim()}>Define</button>
  </form>;

  const wotdCard = (w: WordOfDay, label = "Word of the day") => <section className="rounded-[1.5rem] bg-gradient-to-br from-[#0c4a6e] to-[#0891b2] p-6 text-white shadow-[0_18px_40px_#0891b233]" data-testid="dictionary-wotd">
    <p className="text-[11px] font-extrabold uppercase tracking-[.2em] text-cyan-100">{label}</p>
    <p className="mt-2 text-3xl font-black tracking-tight">{w.word} <span className="text-sm font-bold italic text-cyan-100">{w.type}</span></p>
    <p className="mt-2 leading-6">{w.definition}</p>
    <p className="mt-2 text-sm italic text-cyan-100">“{w.example}”</p>
    <div className="mt-4 flex flex-wrap gap-2">
      <button type="button" onClick={() => look(w.word)} className="inline-flex min-h-10 items-center rounded-xl bg-white/15 px-3 text-sm font-semibold hover:bg-white/25">Full entry</button>
      <button type="button" onClick={() => speak(w.word)} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-white/15 px-3 text-sm font-semibold hover:bg-white/25"><Volume2 size={15} />Say it</button>
      <button type="button" onClick={() => toggleSave(w.word, w.definition)} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-white/15 px-3 text-sm font-semibold hover:bg-white/25">{saved(w.word) ? <BookmarkCheck size={15} /> : <Bookmark size={15} />}{saved(w.word) ? "Saved" : "Save"}</button>
      <button type="button" onClick={() => shareRead(`Word of the day: ${w.word} (${w.type}): ${w.definition}`, "", say)} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-white/15 px-3 text-sm font-semibold hover:bg-white/25"><Share2 size={15} />Share</button>
    </div>
  </section>;

  const wordLink = (s: string) => <button key={s} type="button" onClick={() => look(s)} className="min-h-8 rounded-lg bg-cyan-50 px-2 text-xs font-bold text-cyan-800 hover:bg-cyan-100">{s}</button>;

  const body = (() => {
    if (view === "saved") {
      const list = [...mine].filter((w) => !filter || w.word.toLowerCase().includes(filter.toLowerCase()) || w.definition.toLowerCase().includes(filter.toLowerCase()));
      if (sort === "az") list.sort((a, b) => a.word.localeCompare(b.word)); else list.reverse();
      return <div className="space-y-3" data-testid="dictionary-saved">
        <div className="flex flex-wrap items-center gap-2">
          <Chips label="Sort" value={sort} onChange={setSort} items={[{ id: "new", label: "Newest" }, { id: "az", label: "A to Z" }]} />
          <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Find in My words" aria-label="Find in My words" className={inputClass + " !min-h-10 ml-auto w-48"} />
          {mine.length > 1 && <button type="button" onClick={() => copy(mine.map((w) => `${w.word}: ${w.definition}`).join("\n"))} className={plain}><Copy size={14} />Copy all</button>}
        </div>
        {list.length ? <ul className="divide-y divide-slate-100 rounded-[1.5rem] bg-white px-4 shadow-[0_3px_16px_#17152b08] ring-1 ring-[#e7e8f0]">{list.map((w) => <li key={w.id} className="flex items-start gap-3 py-3">
          <button type="button" onClick={() => look(w.word)} className="min-w-0 flex-1 text-left"><span className="block text-[15px] font-extrabold text-[#232139]">{w.word}</span>{w.definition && <span className="line-clamp-2 block text-sm text-slate-500">{w.definition}</span>}</button>
          <IconButton label={`Say ${w.word}`} onClick={() => speak(w.word)}><Volume2 size={16} /></IconButton>
          <button type="button" onClick={() => setFamily((f) => ({ ...f, savedWords: f.savedWords.filter((x) => x.id !== w.id) }))} className={danger + " px-2"} aria-label={`Remove ${w.word}`}><Trash2 size={14} /></button>
        </li>)}</ul> : <Empty icon={<BookOpen />} title={mine.length ? "No words match." : "No saved words yet."}>{mine.length ? "Try another search." : "Save words you want to remember. They become your flashcards."}</Empty>}
      </div>;
    }
    if (view === "swipe") {
      // Flashcards: your words first, then this week's words of the day. Guess, Reveal, then Save (right) or Skip.
      const seen = new Set<string>();
      const cards: SwipeCard[] = [
        ...[...mine].reverse().map((w) => ({ word: w.word, definition: w.definition, type: "My word" })),
        ...week.map(({ w }) => ({ word: w.word, definition: `${w.definition} “${w.example}”`, type: `${w.type} · word of the day` })),
      ].filter((c) => { const k = c.word.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; })
        .map((c) => ({ id: readId("word", c.word.toLowerCase()), color: "#0891b2", tag: c.type, title: <span className="text-4xl sm:text-5xl">{c.word}</span>, hidden: c.definition || "No meaning saved for this one.", hiddenBelow: true,
          item: { id: readId("word", c.word.toLowerCase()), kind: "word" as const, title: c.word, detail: c.definition, url: "", source: "Dictionary" } }));
      return <SwipeDeck cards={cards} isSaved={(id) => mine.some((w) => readId("word", w.word.toLowerCase()) === id)} onSave={(item) => { if (!saved(item.title)) toggleSave(item.title, item.detail); }}
        onOpen={(c) => look(c.item.title)} emptyText="Save a few words and they'll show up here as flashcards." say={say}
        footer={<p className="mt-2 text-center text-xs text-slate-400">Your saved words, then this week's words of the day. Open shows the full entry.</p>} />;
    }
    if (view === "digest") return <div className="grid grid-cols-1 gap-4 lg:grid-cols-2" data-testid="dictionary-digest">
      {wotdCard(wotd)}
      <DigestGroup title="This week's words" color="#0891b2" count={7}>
        {week.slice(1).map(({ date, w }) => <DigestRow key={date} badge={<span className="flex h-8 w-12 shrink-0 items-center justify-center rounded-lg bg-cyan-50 text-[11px] font-black text-cyan-800">{new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { weekday: "short" })}</span>}
          title={w.word} meta={w.definition} onOpen={() => look(w.word)} saved={saved(w.word)} onSave={() => toggleSave(w.word, w.definition)} />)}
      </DigestGroup>
      <DigestGroup title="My words" color="#7c3aed" count={mine.length} more={mine.length > 6 ? <button type="button" onClick={() => setView("saved")} className="mt-2 min-h-9 text-xs font-bold text-violet-700 hover:underline">See all {mine.length} →</button> : undefined}>
        {mine.length ? [...mine].reverse().slice(0, 6).map((w) => <DigestRow key={w.id} badge={<span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-50 text-sm font-black uppercase text-violet-700">{w.word[0]}</span>}
          title={w.word} meta={w.definition} onOpen={() => look(w.word)} saved onSave={() => toggleSave(w.word, w.definition)} />) : <li className="py-4 text-sm text-slate-500">Words you save show up here.</li>}
      </DigestGroup>
      <DigestGroup title="You looked up" color="#64748b" count={recent.length}>
        {recent.length ? <li className="flex flex-wrap gap-1.5 py-3">{recent.map(wordLink)}</li> : <li className="py-4 text-sm text-slate-500">Words you look up show up here (on this device).</li>}
      </DigestGroup>
    </div>;
    return <div className="space-y-5">
      <Panel>
        {searchBox}
        {recent.length > 0 && !d && <div className="mt-3 flex flex-wrap items-center gap-1.5"><span className="text-xs font-bold text-slate-500">Recent:</span>{recent.slice(0, 8).map(wordLink)}
          <button type="button" onClick={() => { setRecent([]); recentSet([]); }} className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100" aria-label="Clear recent words"><X size={13} /></button></div>}
        {entry.busy && <p className="mt-5 flex items-center gap-2 text-sm text-slate-500"><RefreshCw size={15} className="animate-spin" />Looking up “{word}”…</p>}
        {entry.error && <div className="mt-5 rounded-xl bg-rose-50 p-3 text-sm text-rose-700" role="alert">{entry.error} <button type="button" onClick={() => window.open(`https://www.google.com/search?q=define+${encodeURIComponent(word)}`, "_blank", "noopener,noreferrer")} className="font-bold underline">Search the web</button></div>}
        {d && !entry.busy && <article className="mt-6" data-testid="dictionary-entry">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="mr-1 text-4xl font-black tracking-tight text-[#232139]">{d.word}</h2>
            {d.phonetic && <span className="text-lg text-slate-500">{d.phonetic}</span>}
            <button type="button" onClick={() => (d.audio ? play(d.audio) : speak(d.word))} className={soft + " px-2.5"} aria-label="Hear it"><Volume2 size={17} /></button>
            <button type="button" onClick={() => toggleSave(d.word, firstDef)} className={plain}>{saved(d.word) ? <BookmarkCheck size={15} /> : <Bookmark size={15} />}{saved(d.word) ? "Saved" : "Save"}</button>
            <button type="button" onClick={() => copy(`${d.word}${d.phonetic ? ` ${d.phonetic}` : ""}: ${firstDef}`)} className={plain}><Copy size={15} />Copy</button>
            <button type="button" onClick={() => shareRead(`${d.word}: ${firstDef}`, "", say)} className={plain}><Share2 size={15} />Share</button>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">{[...new Set(d.meanings.map((m) => m.partOfSpeech))].map((p) => <span key={p} className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-bold italic text-slate-600">{p}</span>)}</div>
          <div className="mt-4 space-y-5">{d.meanings.map((m, i) => <section key={i} className="rounded-2xl bg-slate-50 p-4">
            <p className="text-sm font-black italic text-cyan-700">{m.partOfSpeech}</p>
            <ol className="mt-2 list-decimal space-y-2 pl-5 text-[15px] leading-7 text-slate-700">{m.definitions.map((def, j) => <li key={j}>{def.definition}{def.example && <span className="block text-slate-500">“{def.example}”</span>}</li>)}</ol>
            {m.synonyms.length > 0 && <p className="mt-3 flex flex-wrap items-center gap-1.5 text-xs text-slate-500"><span className="font-bold">Similar:</span>{m.synonyms.map(wordLink)}</p>}
            {(m.antonyms?.length ?? 0) > 0 && <p className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-slate-500"><span className="font-bold">Opposite:</span>{m.antonyms!.map(wordLink)}</p>}
          </section>)}</div>
          <p className="mt-4 text-[11px] text-slate-400">From the Free Dictionary (dictionaryapi.dev).</p>
        </article>}
      </Panel>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {wotdCard(wotd)}
        <DigestGroup title={`My words · ${mine.length}`} color="#7c3aed" more={mine.length ? <button type="button" onClick={() => setView("swipe")} className="mt-2 min-h-9 text-xs font-bold text-violet-700 hover:underline">Practice with flashcards →</button> : undefined}>
          {mine.length ? [...mine].reverse().slice(0, 5).map((w) => <DigestRow key={w.id} badge={<span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-50 text-sm font-black uppercase text-violet-700">{w.word[0]}</span>}
            title={w.word} meta={w.definition} onOpen={() => look(w.word)} saved onSave={() => toggleSave(w.word, w.definition)} />) : <li className="py-4 text-sm text-slate-500">Save words you want to remember.</li>}
        </DigestGroup>
      </div>
    </div>;
  })();

  return <div className="space-y-5">{head}{view !== "live" && view !== "saved" && searchBox}{body}</div>;
}
