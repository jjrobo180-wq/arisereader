// A quiz's score in eye gaze mode: the regular result (score, percent, points, certificate, review), with big buttons.
import { useLocation } from "wouter";
import { GazeScreen, Icon } from "./kit";

type Props = { title: string; score: number; total: number; passed: boolean; passingScore: number; points?: number; wroteAnswers: boolean;
  onCertificate: () => void; onReview: () => void };

export default function GazeResult(p: Props) {
  const [, navigate] = useLocation();
  const pct = Math.round((p.score / Math.max(1, p.total)) * 100);
  return (
    <GazeScreen label="Your score" className="gz-center">
      <div className="gz-wide" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 14, textAlign: "center", marginTop: 8 }}>
        <div style={{ width: 88, height: 88, borderRadius: 99, background: p.passed ? "#f2bd1d" : "#34304a", display: "grid", placeItems: "center" }}>
          <svg viewBox="0 0 24 24" width="46" height="46" fill="none" stroke={p.passed ? "#1c1600" : "#f5f6fb"} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={p.passed ? "M5 12l5 5L20 7" : "M6 6l12 12M18 6L6 18"} /></svg>
        </div>
        <h1 className="gz-h1" style={{ fontSize: 36 }}>{p.passed ? "Passed!" : "Not Passed"}</h1>
        <p className="gz-muted" style={{ margin: "-6px 0 0", fontSize: 18 }}>{p.title}</p>
        <div className="gz-result-box" style={{ width: "100%", maxWidth: 520, background: p.passed ? "#f2bd1d" : "#25223a", color: p.passed ? "#1c1600" : "#c4c0d8" }}>
          <div className="n">{p.score}</div>
          <div style={{ fontSize: 17, fontWeight: 700, marginTop: 4 }}>out of {p.total} correct</div>
          <div style={{ fontSize: 30, fontWeight: 900, marginTop: 4 }}>{pct}%</div>
        </div>
        <p className="gz-gold" style={{ margin: 0, fontSize: 20, fontWeight: 800 }}>{p.passed ? (p.points ? `You earned ${p.points} points!` : "Great reading!") : `You needed ${p.passingScore} correct to pass.`}</p>
        {p.wroteAnswers && <p style={{ margin: "-6px 0 0", fontSize: 16, color: "#34d399", fontWeight: 700 }}>Your written answers went to your teacher.</p>}
      </div>
      <div className="gz-fill" />
      <div className="gz-wide" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <div className="gz-row">
          <button type="button" className="gz-btn tall gold" disabled={!p.passed} onClick={p.onCertificate}>Get Certificate</button>
          <button type="button" className="gz-btn tall" onClick={p.onReview}>Ask for a review</button>
        </div>
        <button type="button" className="gz-btn huge" style={{ borderColor: "#f5f6fb" }} onClick={() => navigate("/library")}>{Icon.back}Back to Library</button>
      </div>
    </GazeScreen>
  );
}
