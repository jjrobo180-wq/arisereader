import { Fragment, useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useLocation, useParams } from "wouter";
import { NEWS_ARTICLES, NEWS_POINTS, newsBySlug, newsPhotoPage, newsReadMinutes, type NewsArticle as Article, type NewsBlock } from "@shared/ariseNews";
import { NewsArt, formatNewsDate, sectionStyle, useNews } from "./useNews";
import "./news.css";
import { useGazeMode } from "@/components/eye-gaze/useGazeMode";
import { pageStory, wordsForScreen } from "@shared/eyeGazeMode";

const SIZES = [17, 19, 21, 24];
const SIZE_KEY = "news_text_size";
function PhotoCredit({article}:{article: Article}) {
  const [credit, setCredit] = useState<{page:string;author:string;license:string}|null>(null);
  useEffect(() => { let live = true; if (article.photo?.wikipediaTitle) fetch(`/api/news/photo-credit/${article.slug}`).then(r=>r.ok?r.json():null).then(d=>{ if(live && d?.page) setCredit(d); }).catch(()=>{}); return ()=>{live=false;}; },[article.slug,article.photo?.wikipediaTitle]);
  if (article.photo?.wikipediaTitle) return credit ? <p className="nw-credit">Photo: <a href={credit.page} target="_blank" rel="noopener noreferrer">{credit.author}</a> · {credit.license} · Wikimedia Commons</p> : <p className="nw-credit">Photo: Wikimedia Commons (credit loads when image is available)</p>;
  return article.photo ? <p className="nw-credit">Photo: <a href={newsPhotoPage(article)!} target="_blank" rel="noopener noreferrer">{article.photo.credit ?? "Wikimedia Commons"}</a>{article.photo.license ? ` · ${article.photo.license}` : ""} · <a href={newsPhotoPage(article)!} target="_blank" rel="noopener noreferrer">Image details</a></p> : null;
}
const Back = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>;

/** Marks the first time each glossary word appears, with its meaning on hover. */
function withTerms(text: string, words: Article["words"], used: Set<string>): ReactNode {
  const todo = words.filter((w) => !used.has(w.word));
  if (!todo.length) return text;
  const re = new RegExp(`\\b(${todo.map((w) => w.word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})\\b`, "i");
  const m = text.match(re);
  if (!m || m.index === undefined) return text;
  const w = todo.find((x) => x.word.toLowerCase() === m[1].toLowerCase())!;
  used.add(w.word);
  return <>{text.slice(0, m.index)}<dfn title={w.meaning}>{m[1]}</dfn>{withTerms(text.slice(m.index + m[1].length), words, used)}</>;
}

function Block({ b, words, used, dateline }: { b: NewsBlock; words: Article["words"]; used: Set<string>; dateline?: string }) {
  if (b.kind === "p") return <p>{dateline && <span className="nw-dateline">{dateline} — </span>}{withTerms(b.text, words, used)}</p>;
  if (b.kind === "h") return <h2>{b.text}</h2>;
  if (b.kind === "fact") return <aside className="nw-fact"><h3>{b.title}</h3><p>{withTerms(b.text, words, used)}</p></aside>;
  if (b.kind === "quote") return <blockquote className="nw-quote"><p>“{b.text}”</p>{b.by && <cite>{b.by}</cite>}</blockquote>;
  return <aside className="nw-list"><h3>{b.title}</h3><ul>{b.items.map((i) => <li key={i}>{i}</li>)}</ul></aside>;
}

export default function NewsArticle() {
  const { slug } = useParams<{ slug: string }>();
  const [, navigate] = useLocation();
  const article = newsBySlug(slug || "");
  const { books, resultFor, canTakeQuiz } = useNews();
  const [size, setSize] = useState(() => { try { const v = Number(localStorage.getItem(SIZE_KEY)); return SIZES.includes(v) ? v : 19; } catch { return 19; } });
  const [read, setRead] = useState(0);

  useEffect(() => { window.scrollTo(0, 0); }, [slug]);
  useEffect(() => { try { localStorage.setItem(SIZE_KEY, String(size)); } catch { /* fine */ } }, [size]);
  useEffect(() => {
    const on = () => { const h = document.documentElement; setRead(Math.min(1, h.scrollTop / Math.max(1, h.scrollHeight - h.clientHeight))); };
    on(); window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, [slug]);

  // Eye gaze mode (shared/eyeGazeMode.ts): the story turns page by page, sized to fit the screen with no scrolling.
  const gazeOn = useGazeMode();
  const [gazePage, setGazePage] = useState(0);
  const [screen, setScreen] = useState(() => ({ h: window.innerHeight, w: window.innerWidth }));
  useEffect(() => { setGazePage(0); }, [slug]);
  useEffect(() => { const on = () => setScreen({ h: window.innerHeight, w: window.innerWidth }); window.addEventListener("resize", on); return () => window.removeEventListener("resize", on); }, []);
  const gazePages = useMemo(() => (article && gazeOn ? pageStory(article.body, wordsForScreen(screen.h, screen.w)) : []), [article, gazeOn, screen]);

  const more = useMemo(() => {
    if (!article) return [];
    const i = NEWS_ARTICLES.indexOf(article);
    return [1, 2, 3].map((k) => NEWS_ARTICLES[(i + k) % NEWS_ARTICLES.length]);
  }, [article]);

  if (!article) {
    return <main className="nw"><div className="nw-wrap nw-missing"><p>We couldn't find that article.</p><Link href="/news" className="nw-cta">See all articles</Link></div></main>;
  }

  const used = new Set<string>();
  const bookId = books?.[article.slug];
  const result = resultFor(article);
  const step = SIZES.indexOf(size);

  if (gazeOn) {
    // Page 1: the picture, headline and summary. Then the story, then Words to know, then the quiz.
    const last = gazePages.length + 1;
    const at = Math.min(gazePage, last);
    const go = (n: number) => { setGazePage(Math.max(0, Math.min(last, n))); window.scrollTo({ top: 0 }); };
    const takeQuiz = canTakeQuiz && bookId && !result;
    return (
      <main className="nw nw-gaze" style={sectionStyle(article)} data-testid="gaze-article">
        <header className="nw-mast">
          <div className="nw-wrap nw-mast-row">
            <Link href="/news" className="nw-back"><Back /><span>All articles</span></Link>
            <span className="nw-logo" style={{ fontSize: 26 }}>Arise <span>Originals</span></span>
            <span className="eg-step" style={{ margin: 0 }}>Page {at + 1} of {last + 1}</span>
          </div>
        </header>
        <article className="nw-wrap">
          {at === 0 && <>
            <div className="nw-hero"><NewsArt article={article} wide /><PhotoCredit article={article} /></div>
            <div className="nw-head">
              <span className="nw-kicker"><span className="nw-section">{article.section}</span></span>
              <h1>{article.title}</h1>
              <p className="nw-dek">{article.dek}</p>
              <div className="nw-byline"><span>By <b>Arise Originals</b></span><span>{newsReadMinutes(article)} min read</span></div>
            </div>
          </>}
          {at > 0 && at <= gazePages.length && (
            <div className={"nw-body" + (article.kind === "news" ? " news" : "")} style={{ ["--fs" as string]: `${Math.max(size, 22)}px` }}>
              {gazePages[at - 1].map((b, i) => <Fragment key={i}><Block b={b as NewsBlock} words={article.words} used={used} dateline={at === 1 && i === 0 && b.block === 0 && article.kind === "news" ? article.dateline : undefined} /></Fragment>)}
            </div>
          )}
          {at === last && <>
            <section className="nw-words" aria-labelledby="words-to-know">
              <h2 id="words-to-know">Words to know</h2>
              <dl>{article.words.map((w) => <div key={w.word}><dt>{w.word}</dt><dd>{w.meaning}</dd></div>)}</dl>
            </section>
            <section className="nw-quiz" aria-labelledby="quiz-title">
              <div className="nw-quiz-num">+{NEWS_POINTS}<small>points</small></div>
              <div>
                <h2 id="quiz-title">{result ? "You took this quiz" : "Ready for the quiz?"}</h2>
                <p>{result ? `You got ${result.score} of ${result.total} right.` : `${article.questions.length} questions about this article. Get ${Math.ceil(article.questions.length * 0.7)} right to earn ${NEWS_POINTS} points.`}</p>
              </div>
            </section>
          </>}
          <div className="eg-nav" data-testid="gaze-nav">
            <button type="button" className="eg-back" onClick={() => (at === 0 ? navigate("/library") : go(at - 1))}>{at === 0 ? "‹ Library" : "‹ Back"}</button>
            {at < last
              ? <button type="button" className="eg-next" onClick={() => go(at + 1)}>Next page ›</button>
              : <button type="button" className="eg-next" disabled={!takeQuiz} onClick={() => bookId && navigate(`/quiz/${bookId}`)}>{result ? "Quiz done" : takeQuiz ? "Take the quiz ›" : books ? "Quiz coming soon" : "Loading…"}</button>}
          </div>
        </article>
      </main>
    );
  }

  return (
    <main className="nw" style={sectionStyle(article)}>
      <div className="nw-bar" style={{ width: `${read * 100}%` }} aria-hidden="true" />
      <header className="nw-mast">
        <div className="nw-wrap nw-mast-row">
          <Link href="/news" className="nw-back"><Back /><span>All articles</span></Link>
          <span className="nw-logo" style={{ fontSize: 26 }}>Arise <span>Originals</span></span>
          <div className="nw-tools" role="group" aria-label="Text size">
            <button type="button" onClick={() => setSize(SIZES[step - 1])} disabled={step <= 0} aria-label="Smaller text">A−</button>
            <button type="button" onClick={() => setSize(SIZES[step + 1])} disabled={step >= SIZES.length - 1} aria-label="Bigger text">A+</button>
          </div>
        </div>
      </header>

      <article className="nw-wrap">
        <div className="nw-hero"><NewsArt article={article} wide /><PhotoCredit article={article} /></div>
        <div className="nw-head">
          <span className="nw-kicker">{article.kind === "news" && <span className="nw-section">World News</span>}<span className="nw-section">{article.section}</span></span>
          <h1>{article.title}</h1>
          <p className="nw-dek">{article.dek}</p>
          <div className="nw-byline"><span>By <b>Arise Originals</b></span><span>{article.kind === "news" ? "Published " : ""}{formatNewsDate(article.publishedOn)}</span><span>{newsReadMinutes(article)} min read</span><span>{article.grades}</span></div>
        </div>

        <div className="nw-layout">
          <div className={"nw-body" + (article.kind === "news" ? " news" : "")} style={{ ["--fs" as string]: `${size}px` }}>
            {article.body.map((b, i) => <Fragment key={i}><Block b={b} words={article.words} used={used} dateline={i === 0 && article.kind === "news" ? article.dateline : undefined} /></Fragment>)}
            {article.sources?.length ? (
              <section className="nw-sources" aria-labelledby="sources">
                <h2 id="sources">Sources</h2>
                <ol>{article.sources.map((src) => <li key={src.url}><a href={src.url} target="_blank" rel="noopener noreferrer">{src.name}</a></li>)}</ol>
              </section>
            ) : null}
          </div>
          <div className="nw-rail">
            <section className="nw-words" aria-labelledby="words-to-know">
              <h2 id="words-to-know">Words to know</h2>
              <dl>{article.words.map((w) => <div key={w.word}><dt>{w.word}</dt><dd>{w.meaning}</dd></div>)}</dl>
            </section>
          </div>
        </div>

        <section className="nw-quiz" aria-labelledby="quiz-title">
          <div className="nw-quiz-num">+{NEWS_POINTS}<small>points</small></div>
          <div>
            <h2 id="quiz-title">{result ? "You took this quiz" : "Ready for the quiz?"}</h2>
            <p>{result
              ? `You got ${result.score} of ${result.total} right${result.passed ? ` and earned ${result.pointsEarned ?? NEWS_POINTS} points.` : ". Read another article to earn more points."}`
              : `${article.questions.length} questions about this article. Get ${Math.ceil(article.questions.length * 0.7)} right to earn ${NEWS_POINTS} points.`}</p>
          </div>
          {result ? <span className="nw-result">{result.passed ? "Points earned" : "Quiz done"}</span>
            : canTakeQuiz ? <button type="button" className="nw-cta" disabled={!bookId} onClick={() => bookId && navigate(`/quiz/${bookId}`)}>{bookId ? "Take the quiz" : books ? "Quiz coming soon" : "Loading…"}</button>
              : <span className="nw-result">Students take this quiz</span>}
        </section>

        <section className="nw-more" aria-labelledby="more-stories">
          <h2 id="more-stories">Keep reading</h2>
          <div className="nw-grid">
            {more.map((a) => (
              <Link key={a.slug} href={`/news/${a.slug}`} className="nw-card" style={sectionStyle(a)}>
                <NewsArt article={a} />
                <span><span className="nw-section">{a.section}</span></span>
                <h3>{a.title}</h3>
                <p>{a.dek}</p>
              </Link>
            ))}
          </div>
        </section>
      </article>
    </main>
  );
}
