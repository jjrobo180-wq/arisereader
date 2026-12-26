// The Final Showdown on the server: what each screen may see, and the teacher's switch, the finalists'
// bets and their guesses. The rules are in shared/liveFinal.ts; the database functions that keep them
// are in migrations/live_final_showdown.sql.
import type { Express } from "express";
import { FINAL_MAX_GUESSES, FINAL_SECONDS, cleanWager, finalQuestionById, matchGuess, pickFinalQuestion, type FinalQuestion } from "../shared/liveFinal";

export const FINAL_STATUSES = ["final_wager", "final_question", "final_results"];
/** The board question a session's Final Showdown will use: the teacher's pick, else one chosen by its id. */
export function sessionFinalQuestion(session: { id: string; final_question_id?: string | null }): FinalQuestion {
  return finalQuestionById(session.final_question_id) || pickFinalQuestion(String(session.id));
}
/** A database that hasn't had migrations/live_final_showdown.sql yet: the call names a missing function. */
export const missingFunction = (issue: any) => issue && (issue.code === "PGRST202" || /could not find the function|p_question|p_status|p_final/i.test(issue.message || ""));

type FinalistRow = { user_id: number; seat: number; wager: number | null; guesses: string[] | null; found: number[] | null; board_points: number | null; change: number | null };

/**
 * The Showdown as one viewer may see it. Bets stay hidden until the board is revealed (a finalist sees
 * their own); while the board is open a finalist sees only the answers they found and nobody else sees
 * any; afterwards everyone sees everything.
 */
export function finalView(session: any, rows: FinalistRow[], players: { user_id: number; display_name: string; score: number }[], myId: number) {
  const fq = (session.final_question || sessionFinalQuestion(session)) as FinalQuestion;
  const done = session.status === "final_results" || session.status === "finished";
  const mine = rows.find((f: any) => f.user_id === myId);
  const names = new Map(players.map((p: any) => [p.user_id, p]));
  if (!rows.length) return null;
  return {
    prompt: session.status === "final_wager" ? null : fq.prompt,
    answerCount: fq.answers.length,
    seconds: FINAL_SECONDS,
    maxGuesses: FINAL_MAX_GUESSES,
    // The board: every answer once the round is over; before that a finalist sees only the ones they found.
    board: fq.answers.map((answer, index) => done || (mine && session.status === "final_question" && (mine.found || []).includes(index))
      ? { text: answer.text, points: answer.points } : null),
    finalists: rows.map((f: any) => {
      const me = f.user_id === myId, open = done || me;
      return {
        userId: f.user_id, seat: f.seat, name: names.get(f.user_id)?.display_name || "Player",
        score: names.get(f.user_id)?.score ?? 0,
        wagered: f.wager !== null && f.wager !== undefined,
        ...(open ? { wager: f.wager ?? 0, found: f.found || [], guesses: f.guesses || [],
          misses: (f.guesses || []).filter((g: string) => matchGuess(fq, g) < 0) } : {}),
        foundCount: (f.found || []).length, boardPoints: f.board_points || 0,
        ...(done ? { change: f.change ?? 0 } : {}),
      };
    }),
    meFinalist: Boolean(mine),
  };
}

export function registerLiveFinalRoutes(app: Express, auth: any, db: () => any, who: { teacher: (user: any) => boolean; student: (user: any) => boolean }) {
  const { teacher, student } = who;
  const error = (res: any, issue: any) => res.status(400).json({ message: issue?.message || "Please try again." });
  async function finalistCall(req: any, res: any, fn: string, args: Record<string, unknown>) {
    const { data, error: issue } = await db().rpc(fn, { p_session: req.params.id, p_user: req.user.id, ...args });
    if (issue) return res.status(missingFunction(issue) ? 503 : 400).json({ message: missingFunction(issue) ? "The Final Showdown isn't ready on this server yet." : issue.message || "Please try again." });
    res.json(data);
  }

  // The teacher turns the Final Showdown on or off, or picks another board question, until it starts.
  app.post("/api/live-sessions/:id/final", auth, async (req: any, res) => {
    if (!teacher(req.user)) return res.status(403).json({ message: "Teacher access required" });
    try {
      const client = db();
      const { data: session, error: issue } = await client.from("live_sessions").select("*").eq("id", req.params.id).maybeSingle();
      if (issue) throw issue;
      if (!session || session.teacher_id !== req.user.id) return res.status(404).json({ message: "Game not found" });
      if (!("final_enabled" in session)) return res.status(503).json({ message: "The Final Showdown isn't ready on this server yet." });
      if (!["lobby", "question", "results"].includes(session.status)) return res.status(400).json({ message: "The Final Showdown has already started." });
      const update: Record<string, unknown> = {};
      if (typeof req.body?.enabled === "boolean") update.final_enabled = req.body.enabled;
      if (req.body?.shuffle) update.final_question_id = pickFinalQuestion(Math.random().toString(36), sessionFinalQuestion(session).id).id;
      if (!Object.keys(update).length) return res.status(400).json({ message: "Nothing to change." });
      const { error: updateIssue } = await client.from("live_sessions").update(update).eq("id", req.params.id).eq("teacher_id", req.user.id);
      if (updateIssue) throw updateIssue;
      const next = sessionFinalQuestion({ ...session, ...update });
      res.json({ enabled: (update.final_enabled ?? session.final_enabled) !== false, id: next.id, prompt: next.prompt });
    } catch (issue) { error(res, issue); }
  });

  // A finalist's bet: none, some or all of their points.
  app.post("/api/live-sessions/:id/wager", auth, async (req: any, res) => {
    if (!student(req.user)) return res.status(403).json({ message: "Student access required" });
    try {
      const { data: me } = await db().from("live_players").select("score").eq("session_id", req.params.id).eq("user_id", req.user.id).maybeSingle();
      if (!me) return res.status(403).json({ message: "Join the game first." });
      const wager = cleanWager(req.body?.wager, me.score);
      if (wager === null) return res.status(400).json({ message: `Bet a whole number from 0 to ${Math.max(0, me.score).toLocaleString()}.` });
      await finalistCall(req, res, "live_final_wager", { p_wager: wager });
    } catch (issue) { error(res, issue); }
  });

  // A finalist's guess at the board. The server matches it (forgiving case, plurals and one typo).
  app.post("/api/live-sessions/:id/guess", auth, async (req: any, res) => {
    if (!student(req.user)) return res.status(403).json({ message: "Student access required" });
    const guess = String(req.body?.guess ?? "").trim();
    if (!guess || guess.length > 60) return res.status(400).json({ message: "Type an answer (up to 60 letters)." });
    try {
      const { data: session } = await db().from("live_sessions").select("status,final_question").eq("id", req.params.id).maybeSingle();
      if (!session || session.status !== "final_question" || !session.final_question) return res.status(400).json({ message: "Time is up" });
      await finalistCall(req, res, "live_final_guess", { p_guess: guess, p_index: matchGuess(session.final_question, guess) });
    } catch (issue) { error(res, issue); }
  });
}
