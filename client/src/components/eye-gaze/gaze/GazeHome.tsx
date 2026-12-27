// The Library in eye gaze mode (Dec 27, 2026; the owner: "you didn't actually take the time to focus on quality and
// rebuilding it for eyegazers"). Built for an eye tracker: the student's name and points, the class buttons, search
// with big letter keys, the 5-Minute Reads by kind and the books, each shelf showing a few big covers at a time with
// Back and More. The page moves with big Up and Down buttons; Pause is always there.
import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "wouter";
import { useAuth } from "@/context/AuthContext";
import { API_BASE } from "@/lib/queryClient";
import { readCover } from "@/lib/readCovers";
import { openGazeSettings } from "@/lib/eyeGazeMode";
import { useNews } from "@/pages/news/useNews";
import { NEWS_ARTICLES, NEWS_POINTS, QUICK_CATEGORIES, newsReadMinutes, quickCategoryOf, type NewsArticle } from "@shared/ariseNews";
import { GazeKeys, GazeScreen, Icon, PauseButton, usePerRow } from "./kit";

type Book = { id: number; title: string; author?: string; pointsValue?: number; coverUrl?: string | null };

function Shelf<T>({ title, count, items, per, render, empty }: { title: string; count?: string; items: T[]; per: number; render: (t: T) => JSX.Element; empty?: string }) {
  const [at, setAt] = useState(0);
  useEffect(() => { setAt(0); }, [items.length, title]);
  const start = Math.min(at, Math.max(0, items.length - per));
  const shown = items.slice(start, start + per);
  return (
    <section style={{ display: "flex", flexDirection: "column", gap: 12 }} aria-label={title}>
      <div className="gz-section-head">
        <h2 className="gz-h2">{title}</h2>
        {count && <span className="gz-chip">{count}</span>}
        <span style={{ flex: 1 }} />
        {items.length > per && <span className="gz-muted" style={{ fontWeight: 700 }}>{start + 1}–{Math.min(items.length, start + per)} of {items.length}</span>}
      </div>
      {items.length ? <div className="gz-shelf" style={{ ["--per" as string]: per }}>{shown.map(render)}</div> : <p className="gz-muted" style={{ margin: 0, fontSize: 18 }}>{empty}</p>}
      {items.length > per && (
        <div className="gz-row">
          <button type="button" className="gz-btn" disabled={start === 0} onClick={() => setAt(Math.max(0, start - per))}>{Icon.back}Back</button>
          <button type="button" className="gz-btn" disabled={start + per >= items.length} onClick={() => setAt(start + per)}>More{Icon.next}</button>
        </div>
      )}
    </section>
  );
}

export default function GazeHome() {
  const { user, token } = useAuth();
  const [, navigate] = useLocation();
  const { resultFor } = useNews();
  const per = usePerRow();
  const box = useRef<HTMLDivElement>(null);
  const [cat, setCat] = useState(QUICK_CATEGORIES[0].label);
  const [books, setBooks] = useState<Book[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [picking, setPicking] = useState(false);
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (!token) return;
    let alive = true;
    fetch(`${API_BASE}/api/books`, { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => (r.ok ? r.json() : []))
      .then((d) => { if (alive) setBooks((Array.isArray(d) ? d : d?.books || []).filter((b: Book) => (b.pointsValue ?? 0) > 0)); })
      .catch(() => { if (alive) setBooks([]); });
    return () => { alive = false; };
  }, [token]);

  const reads = useMemo(() => [...NEWS_ARTICLES].sort((a, b) => b.publishedOn.localeCompare(a.publishedOn)), []);
  const inCat = useMemo(() => reads.filter((a) => quickCategoryOf(a).label === cat), [reads, cat]);
  const shelfBooks = useMemo(() => [...(books || [])].sort((a, b) => (b.pointsValue ?? 0) - (a.pointsValue ?? 0) || a.title.localeCompare(b.title)), [books]);
  const q = query.trim().toLowerCase();
  const foundReads = q ? reads.filter((a) => a.title.toLowerCase().includes(q)) : [];
  const foundBooks = q ? shelfBooks.filter((b) => b.title.toLowerCase().includes(q) || String(b.author || "").toLowerCase().includes(q)) : [];

  const move = (dir: 1 | -1) => {
    const el = box.current;
    if (!el) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    el.scrollBy({ top: dir * Math.max(200, el.clientHeight - 90), behavior: reduce ? "auto" : "smooth" });
  };

  const readCard = (a: NewsArticle) => {
    const done = resultFor(a);
    return (
      <button key={a.slug} type="button" className="gz-btn gz-book" onClick={() => navigate(`/news/${a.slug}`)} aria-label={`${a.title}. ${newsReadMinutes(a)} minute read.${done ? " Done." : ""}`}>
        <img src={readCover(a)} alt="" loading="lazy" style={a.photo?.focus ? { objectPosition: a.photo.focus } : undefined} />
        {done && <span className="gz-done">Done</span>}
        <span className="gz-book-text">
          <span className="gz-book-title">{a.title}</span>
          <span className="gz-book-meta">{quickCategoryOf(a).label} · {newsReadMinutes(a)} min · {NEWS_POINTS} pts</span>
          <span className="gz-book-go">Read &amp; Quiz</span>
        </span>
      </button>
    );
  };
  const bookCard = (b: Book) => (
    <button key={b.id} type="button" className="gz-btn gz-book" onClick={() => navigate(`/quiz/${b.id}`)} aria-label={`${b.title}${b.author ? ` by ${b.author}` : ""}. ${b.pointsValue} points.`}>
      {b.coverUrl ? <img src={`${API_BASE}/api/book-cover/${b.id}`} alt="" loading="lazy" /> : <span className="gz-cover" />}
      <span className="gz-book-text">
        <span className="gz-book-title">{b.title}</span>
        <span className="gz-book-meta">{b.author ? `${b.author} · ` : ""}{b.pointsValue} pts</span>
        <span className="gz-book-go">Take the quiz</span>
      </span>
    </button>
  );

  // Picking a kind of read: every kind on one screen, big.
  if (picking) {
    return (
      <GazeScreen label="Pick a kind of read">
        <div className="gz-top gz-wide" style={{ ["--n" as string]: 2 }}>
          <button type="button" className="gz-btn" onClick={() => setPicking(false)}>{Icon.back}Library</button>
          <PauseButton />
        </div>
        <h1 className="gz-h1 gz-wide" style={{ fontSize: 26 }}>Pick a kind of read</h1>
        <div className="gz-cats gz-wide gz-fill" style={{ alignContent: "start", gridAutoRows: "minmax(64px, 1fr)", maxHeight: "100%" }}>
          {QUICK_CATEGORIES.map((c) => (
            <button key={c.label} type="button" aria-pressed={cat === c.label} className={"gz-btn" + (cat === c.label ? " on" : "")} onClick={() => { setCat(c.label); setPicking(false); }}>{c.label}</button>
          ))}
        </div>
      </GazeScreen>
    );
  }

  if (searching) {
    return (
      <GazeScreen label="Search books">
        <div className="gz-top" style={{ ["--n" as string]: 2 }}>
          <button type="button" className="gz-btn" onClick={() => { setSearching(false); setQuery(""); }}>{Icon.back}Library</button>
          <PauseButton />
        </div>
        <div className="gz-answer" style={{ borderColor: "#f2bd1d", minHeight: 64, display: "flex", alignItems: "center", gap: 10 }}>
          {Icon.search}<span className={query ? "" : "gz-muted"}>{query || "Type a title with the letters below"}</span><span className="gz-caret" />
        </div>
        <div className="gz-fill" style={{ overflow: "hidden", display: "flex", flexDirection: "column", gap: 10 }}>
          {q && <p className="gz-muted" style={{ margin: 0, fontSize: 16 }}>{foundReads.length + foundBooks.length} found{foundReads.length + foundBooks.length > 3 ? " · type more to narrow it" : ""}</p>}
          {[...foundReads.map((a) => ({ key: a.slug, title: a.title, img: readCover(a), go: () => navigate(`/news/${a.slug}`), note: "5-Minute Read" })),
            ...foundBooks.map((b) => ({ key: `b${b.id}`, title: b.title, img: b.coverUrl ? `${API_BASE}/api/book-cover/${b.id}` : "", go: () => navigate(`/quiz/${b.id}`), note: `${b.pointsValue} pts` }))]
            .slice(0, 3).map((r) => (
              <button key={r.key} type="button" className="gz-btn" style={{ justifyContent: "flex-start", textAlign: "left", minHeight: 84 }} onClick={r.go}>
                {r.img ? <img src={r.img} alt="" style={{ width: 44, height: 66, objectFit: "cover", borderRadius: 6, flex: "none" }} /> : null}
                <span style={{ flex: 1 }}>{r.title}<span className="gz-muted" style={{ display: "block", fontSize: 15, fontWeight: 600 }}>{r.note}</span></span>
              </button>
            ))}
        </div>
        <GazeKeys value={query} onChange={(v) => setQuery(v.slice(0, 40))} />
      </GazeScreen>
    );
  }

  return (
    <GazeScreen label="Library">
      <div ref={box} className="gz-scroll">
        <div className="gz-scroll-in gz-wide">
          <div className="gz-me">
            <span className="gz-logo" aria-hidden="true">R</span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="gz-h2" style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{user?.displayName || "My library"}</div>
              <div className="gz-gold" style={{ fontWeight: 800, fontSize: 17 }}>{user?.totalPoints ?? 0} points</div>
            </div>
            <button type="button" className="gz-btn" style={{ minWidth: 68 }} aria-label="Eye gaze settings" onClick={openGazeSettings}>{Icon.menu}</button>
          </div>

          <div className="gz-row" style={{ ["--n" as string]: per >= 3 ? 4 : 2 }}>
            <button type="button" className="gz-btn white" onClick={() => navigate("/live-quiz")}>Join Live</button>
            <button type="button" className="gz-btn" style={{ background: "#4f5fe0", borderColor: "#4f5fe0" }} onClick={() => navigate("/scene-live")}>Join Teacher Scene</button>
            <button type="button" className="gz-btn" style={{ background: "#12241b", borderColor: "#f2bd1d" }} onClick={() => navigate("/study")}>Study Squad</button>
            <button type="button" className="gz-btn" onClick={() => navigate("/reading-level-up")}>Level Up</button>
          </div>

          <button type="button" className="gz-btn" style={{ justifyContent: "flex-start", color: "#aaa6c2", fontWeight: 600 }} onClick={() => setSearching(true)}>{Icon.search}Search books by title or author</button>

          <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 6 }}>
            <div className="gz-section-head"><h2 className="gz-h1" style={{ fontSize: 28 }}>5-Minute Reads</h2><span className="gz-chip gold">{NEWS_POINTS} points each</span></div>
            <p className="gz-muted" style={{ margin: 0, fontSize: 17, lineHeight: 1.4 }}>Short reads you can finish in 5 minutes, then a 5-question quiz. Pick a kind of read.</p>
          </div>
          <button type="button" className="gz-btn" style={{ justifyContent: "space-between" }} onClick={() => setPicking(true)}>
            <span style={{ textAlign: "left" }}><span className="gz-muted" style={{ display: "block", fontSize: 14, fontWeight: 700 }}>Kind of read</span>{cat}</span>
            <span className="gz-gold">Change{Icon.next}</span>
          </button>
          <Shelf title={cat} count={`${inCat.length} reads`} items={inCat} per={per} render={readCard} empty="No reads here yet." />

          <Shelf title="Books" count={books ? `${shelfBooks.length} quizzes` : undefined} items={shelfBooks} per={per} render={bookCard} empty={books ? "No books yet." : "Loading the books…"} />
        </div>
      </div>
      <div className="gz-rail">
        <button type="button" className="gz-btn" onClick={() => move(-1)}>{Icon.up}Up</button>
        <PauseButton />
        <button type="button" className="gz-btn" onClick={() => move(1)}>{Icon.down}Down</button>
      </div>
    </GazeScreen>
  );
}
