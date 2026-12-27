// A quiz in eye gaze mode (Quiz.tsx shows it after the proctor step): each question on its own page with four big
// answers, then (when it's offered) the optional written answers, each on its own page with big letter keys, then
// "Ready to hand it in?". The questions, the answers sent and the score are exactly the regular quiz's.
import { useEffect, useState } from "react";
import { COMPREHENSION, COMPREHENSION_PROMPTS, type ComprehensionAnswers } from "@shared/comprehension";
import { Dots, GazeKeys, GazeScreen, Icon, ListenButton, PauseButton } from "./kit";

type Q = { id: number; questionText: string; optionA: string; optionB: string; optionC: string; optionD: string };
type Props = {
  title: string;
  questions: Q[];
  answers: Record<string, string>;
  onAnswer: (questionId: number, letter: string) => void;
  offerWriting: boolean;
  writing: ComprehensionAnswers;
  onWriting: (next: ComprehensionAnswers) => void;
  onSubmit: () => void;
  submitting: boolean;
  error: string;
  onExit: () => void;
};
type Step = { kind: "q"; i: number } | { kind: "intro" } | { kind: "w"; i: number } | { kind: "hand-in" };

export default function GazeQuiz(p: Props) {
  const steps: Step[] = [
    ...p.questions.map((_, i) => ({ kind: "q", i }) as Step),
    ...(p.offerWriting ? [{ kind: "intro" } as Step] : []),
    { kind: "hand-in" },
  ];
  const [at, setAt] = useState(0);
  const [doWriting, setDoWriting] = useState(false);
  const flow: Step[] = doWriting ? [...steps.slice(0, -1), ...COMPREHENSION_PROMPTS.map((_, i) => ({ kind: "w", i }) as Step), steps[steps.length - 1]] : steps;
  const step = flow[Math.min(at, flow.length - 1)];
  const go = (n: number) => setAt(Math.max(0, Math.min(flow.length - 1, n)));
  useEffect(() => { if (p.error) setAt(flow.length - 1); }, [p.error]); // eslint-disable-line react-hooks/exhaustive-deps

  const answered = p.questions.filter((q) => p.answers[String(q.id)]).length;
  const tidy = (s: string) => s.replace(/\s+/g, " ").trim();
  const writtenDone = COMPREHENSION_PROMPTS.every((pr) => tidy(p.writing[pr.id] || "").length >= COMPREHENSION.minChars);

  if (step.kind === "q") {
    const q = p.questions[step.i];
    const picked = p.answers[String(q.id)];
    const opts = [["A", q.optionA], ["B", q.optionB], ["C", q.optionC], ["D", q.optionD]].filter(([, t]) => t);
    return (
      <GazeScreen label={`Question ${step.i + 1}`}>
        <div className="gz-top gz-wide" style={{ ["--n" as string]: 2 }}>
          <ListenButton text={`${q.questionText} ${opts.map(([l, t]) => `${l}: ${t}`).join(". ")}`} />
          <PauseButton />
        </div>
        <div className="gz-wide" style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span className="gz-soft" style={{ fontWeight: 800, fontSize: 17 }}>Question {step.i + 1} of {p.questions.length}</span>
          <span style={{ flex: 1 }} />
          <Dots count={p.questions.length} at={step.i} done={(i) => !!p.answers[String(p.questions[i].id)]} />
        </div>
        <div className="gz-card gz-q gz-wide"><span className="gz-num">{step.i + 1}</span><span className="gz-q-text">{q.questionText}</span></div>
        <div className="gz-opts gz-wide gz-fill">
          {opts.map(([l, t]) => (
            <button key={l} type="button" role="radio" aria-checked={picked === l} className={"gz-btn gz-opt" + (picked === l ? " on" : "")} onClick={() => p.onAnswer(q.id, l)}>
              <span className="gz-radio"><i /></span><span>{t}</span>
            </button>
          ))}
        </div>
        <div className="gz-row gz-wide">
          <button type="button" className="gz-btn tall" onClick={() => (at === 0 ? p.onExit() : go(at - 1))}>{Icon.back}{at === 0 ? "Exit" : "Back"}</button>
          <button type="button" className="gz-btn tall gold" disabled={!picked} onClick={() => go(at + 1)}>{step.i === p.questions.length - 1 ? "Finish" : "Next"}{Icon.next}</button>
        </div>
      </GazeScreen>
    );
  }

  if (step.kind === "intro") {
    return (
      <GazeScreen label="Reading comprehension">
        <div className="gz-top gz-wide" style={{ ["--n" as string]: 2 }}>
          <button type="button" className="gz-btn" onClick={() => go(at - 1)}>{Icon.back}Back</button>
          <PauseButton />
        </div>
        <div className="gz-green-card gz-wide">
          <h1 className="gz-h1" style={{ fontSize: 28 }}>Reading comprehension</h1>
          <span className="gz-chip" style={{ alignSelf: "flex-start", background: "#0f3b31", color: "#34d399" }}>Up to {COMPREHENSION.bonusPoints} extra points</span>
          <p className="gz-soft" style={{ margin: 0, fontSize: 19, lineHeight: 1.45 }}>Optional. Answer 3 questions in your own words. Your teacher reads them and gives you up to {COMPREHENSION.bonusPoints} extra points. Answer all 3, or skip all 3.</p>
          <p style={{ margin: 0, fontSize: 17, lineHeight: 1.4, color: "#9fe7c9" }}>You type with big letter keys, one question on each page.</p>
        </div>
        <div className="gz-fill" />
        <div className="gz-wide" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <button type="button" className="gz-btn huge green" onClick={() => { setDoWriting(true); go(at + 1); }}>Answer the 3 questions</button>
          <button type="button" className="gz-btn huge gold" onClick={() => { setDoWriting(false); p.onWriting({ retell: "", problem: "", lesson: "" }); setAt(steps.length - 1); }}>Skip, hand in my quiz</button>
        </div>
      </GazeScreen>
    );
  }

  if (step.kind === "w") {
    const pr = COMPREHENSION_PROMPTS[step.i];
    const value = p.writing[pr.id] || "";
    const long = tidy(value).length >= COMPREHENSION.minChars;
    const shown = value.length > 120 ? "…" + value.slice(-120) : value;
    return (
      <GazeScreen label={pr.label}>
        <div className="gz-top gz-wide" style={{ ["--n" as string]: 2 }}>
          <ListenButton text={pr.text} />
          <PauseButton />
        </div>
        <div className="gz-q gz-wide">
          <span className="gz-num green">{p.questions.length + step.i + 1}</span>
          <div><span style={{ display: "block", color: "#34d399", fontSize: 15, fontWeight: 800, letterSpacing: ".06em", textTransform: "uppercase" }}>{pr.label}</span><span className="gz-q-text" style={{ fontSize: 19 }}>{pr.text}</span></div>
        </div>
        <div className={"gz-answer gz-wide" + (value ? "" : " empty")} aria-live="polite">{shown || pr.hint}<span className="gz-caret" /></div>
        <p className="gz-muted gz-wide" style={{ margin: "-6px auto 0", fontSize: 15 }}>{long ? `Long enough · ${value.length} letters` : `Write ${COMPREHENSION.minChars} letters or more · ${tidy(value).length} so far`}</p>
        <div className="gz-fill" />
        <div className="gz-wide"><GazeKeys value={value} max={COMPREHENSION.maxChars} onChange={(v) => p.onWriting({ ...p.writing, [pr.id]: v })} /></div>
        <div className="gz-row gz-wide">
          <button type="button" className="gz-btn" style={{ minHeight: 84 }} onClick={() => go(at - 1)}>{Icon.back}Back</button>
          <button type="button" className="gz-btn green" style={{ minHeight: 84 }} disabled={!long} onClick={() => go(at + 1)}>{step.i === COMPREHENSION_PROMPTS.length - 1 ? "Done" : "Next"}{Icon.next}</button>
        </div>
      </GazeScreen>
    );
  }

  return (
    <GazeScreen label="Hand in">
      <div className="gz-top gz-wide" style={{ ["--n" as string]: 2 }}>
        <button type="button" className="gz-btn" onClick={() => go(at - 1)}>{Icon.back}Go back</button>
        <PauseButton />
      </div>
      <h1 className="gz-h1 gz-wide" style={{ marginTop: 10 }}>{p.title}</h1>
      <div className="gz-card gz-wide" style={{ padding: "6px 18px" }}>
        <div style={{ display: "flex", padding: "14px 0", borderBottom: "1px solid #34304a", fontSize: 19, fontWeight: 700 }}><span style={{ flex: 1 }}>Questions answered</span><span className="gz-gold">{answered} of {p.questions.length}</span></div>
        {p.offerWriting && <div style={{ display: "flex", padding: "14px 0", fontSize: 19, fontWeight: 700 }}><span style={{ flex: 1 }}>Written answers</span><span className="gz-gold">{doWriting && writtenDone ? "3 of 3" : "Skipped"}</span></div>}
      </div>
      <p className="gz-soft gz-wide" style={{ margin: 0, fontSize: 18 }}>{answered < p.questions.length ? "Answer every question before you hand it in." : "Once it's handed in, your answers can't be changed."}</p>
      {p.error && <p className="gz-wide" role="alert" style={{ margin: 0, color: "#ffb4c0", fontSize: 18, fontWeight: 700 }}>{p.error}</p>}
      <div className="gz-fill" />
      <button type="button" className="gz-btn huge gold gz-wide" data-gaze-long disabled={p.submitting || answered < p.questions.length} onClick={p.onSubmit}>{p.submitting ? "Handing it in…" : "Hand in my quiz"}</button>
    </GazeScreen>
  );
}
