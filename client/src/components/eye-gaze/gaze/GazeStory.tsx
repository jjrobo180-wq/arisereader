// A 5-Minute Read in eye gaze mode: one screen at a time with no scrolling. The cover and headline first, then the
// story cut into pages that fit the screen (shared/eyeGazeMode.ts pageStory), then Words to know, then the quiz.
// Big Back and Next page at the bottom; Library, Listen (Arise's AI voice) and Pause at the top.
import { useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";
import { readCover } from "@/lib/readCovers";
import { NEWS_POINTS, newsReadMinutes, quickCategoryOf, type NewsArticle } from "@shared/ariseNews";
import { pageStory, type GazePiece } from "@shared/eyeGazeMode";
import { GazeScreen, Icon, ListenButton, PauseButton } from "./kit";

type Props = { article: NewsArticle; bookId: number | null; canTakeQuiz: boolean; result: { score: number; total: number } | null; loading: boolean };

const pieceText = (p: GazePiece) => (p.kind === "list" ? `${p.title}. ${p.items.join(". ")}` : p.kind === "fact" ? `${p.title}. ${p.text}` : p.text);

export default function GazeStory({ article, bookId, canTakeQuiz, result, loading }: Props) {
  const [, navigate] = useLocation();
  const [at, setAt] = useState(0);
  const [screen, setScreen] = useState(() => ({ h: window.innerHeight, w: window.innerWidth }));
  useEffect(() => { const on = () => setScreen({ h: window.innerHeight, w: window.innerWidth }); window.addEventListener("resize", on); return () => window.removeEventListener("resize", on); }, []);
  useEffect(() => { setAt(0); }, [article.slug]);
  // Words on a page: what fits the story card (gaze.css) between the top buttons and Back/Next, at 22 px on a phone
  // (about 6 to 7 words a line, 33 px a line) and 30 px on a computer (about 11 words a line, 45 px a line).
  const pages = useMemo(() => {
    const { h, w } = screen;
    const budget = w < 900 ? ((h - 370) / 33) * 6.5 : ((h - 400) / 45) * 11;
    return pageStory(article.body, Math.max(30, Math.min(140, Math.round(budget))));
  }, [article, screen]);
  const last = pages.length + 2; // cover, story pages, words, quiz
  const page = Math.min(at, last);
  const go = (n: number) => setAt(Math.max(0, Math.min(last, n)));
  const takeQuiz = canTakeQuiz && !!bookId && !result;

  const listenText = page === 0 ? `${article.title}. ${article.dek}`
    : page <= pages.length ? pages[page - 1].map(pieceText).join(" ")
    : page === pages.length + 1 ? `Words to know. ${article.words.map((w) => `${w.word}: ${w.meaning}`).join(". ")}`
    : `Ready for the quiz? ${article.questions.length} questions. Get ${Math.ceil(article.questions.length * 0.7)} right to earn ${NEWS_POINTS} points.`;

  return (
    <GazeScreen label={article.title}>
      <div className="gz-top gz-wide">
        <button type="button" className="gz-btn" onClick={() => navigate("/library")}>{Icon.back}Library</button>
        <ListenButton text={listenText} />
        <PauseButton />
      </div>
      <div className="gz-wide" style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
        <span className="gz-soft" style={{ flex: 1, minWidth: 0, fontWeight: 800, fontSize: 16, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{article.title}</span>
        <span className="gz-gold" style={{ fontWeight: 800, fontSize: 16, whiteSpace: "nowrap" }}>Page {page + 1} of {last + 1}</span>
      </div>

      <div className="gz-page" data-testid="gaze-story-page">
        {page === 0 && <>
          <div className="gz-cover-page">
            <img src={readCover(article, 500)} alt={article.photo?.alt || ""} style={article.photo?.focus ? { objectPosition: article.photo.focus } : undefined} />
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <span className="gz-chip">{quickCategoryOf(article).label}</span>
              <span className="gz-muted" style={{ fontWeight: 600, fontSize: 16 }}>{newsReadMinutes(article)} min read · {NEWS_POINTS} points</span>
            </div>
          </div>
          <h1 className="gz-h1">{article.title}</h1>
          <p className="gz-soft" style={{ fontSize: 20 }}>{article.dek}</p>
        </>}
        {page > 0 && page <= pages.length && pages[page - 1].map((p, i) =>
          p.kind === "h" ? <h2 key={i}>{p.text}</h2>
          : p.kind === "fact" ? <div key={i} className="gz-fact"><b>{p.title}</b><span>{p.text}</span></div>
          : p.kind === "quote" ? <blockquote key={i}>{p.text}{p.by ? <span className="gz-muted" style={{ display: "block", fontStyle: "normal", fontSize: 17, marginTop: 6 }}>— {p.by}</span> : null}</blockquote>
          : p.kind === "list" ? <div key={i}><h2>{p.title}</h2><ul>{p.items.map((it) => <li key={it}>{it}</li>)}</ul></div>
          : <p key={i}>{p.text}</p>)}
        {page === pages.length + 1 && <>
          <h2>Words to know</h2>
          {article.words.map((w) => <div key={w.word} className="gz-word"><b>{w.word}</b><span>{w.meaning}</span></div>)}
        </>}
        {page === last && (
          <div style={{ margin: "auto 0", display: "flex", flexDirection: "column", gap: 16, alignItems: "flex-start" }}>
            <span className="gz-gold" style={{ fontSize: 56, fontWeight: 900, lineHeight: 1 }}>+{NEWS_POINTS}<span style={{ display: "block", fontSize: 18 }}>points</span></span>
            <h1 className="gz-h1">{result ? "You took this quiz" : "Ready for the quiz?"}</h1>
            <p className="gz-soft" style={{ fontSize: 21 }}>{result ? `You got ${result.score} of ${result.total} right.` : `${article.questions.length} questions about what you just read, one on each page. Get ${Math.ceil(article.questions.length * 0.7)} right to earn ${NEWS_POINTS} points.`}</p>
          </div>
        )}
      </div>

      <div className="gz-row gz-wide">
        <button type="button" className="gz-btn tall" disabled={page === 0} onClick={() => go(page - 1)}>{Icon.back}Back</button>
        {page < last
          ? <button type="button" className="gz-btn tall gold" onClick={() => go(page + 1)}>{page === last - 1 ? "Quiz" : "Next page"}{Icon.next}</button>
          : <button type="button" className="gz-btn tall gold" disabled={!takeQuiz} onClick={() => bookId && navigate(`/quiz/${bookId}`)}>{result ? "Quiz done" : takeQuiz ? "Take the quiz" : loading ? "Loading…" : "Quiz coming soon"}{takeQuiz ? Icon.next : null}</button>}
      </div>
    </GazeScreen>
  );
}
