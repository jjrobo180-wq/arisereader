/**
 * Single-use, short-lived sign-in bridge from arisereader.com to arisetodo.com
 * (two independent cookie origins). Teachers, parents, LifeHub-only accounts and
 * administrators who sign in on Arise Reader are carried into their hub on
 * arisetodo.com without typing their password again. Students never use it.
 * Never place the actual bearer token or password in the redirect URL.
 *
 * The deployed Render service currently has one application instance.
 * Failed/expired transfers simply show the normal sign-in option.
 * (The routes keep their original "admin-handoff" names so links already in
 * people's browsers keep working.)
 */
import { TODO_HOSTS } from "@shared/todoHosts";
import { randomBytes } from "node:crypto";
import type { Express, Request, Response, NextFunction } from "express";

type Authentication = (req: any, res: Response, next: NextFunction) => unknown;
type SessionLookup = (token: string) => Promise<{ user?: any } | null | undefined>;
type Ticket = { sessionToken: string; userId: number; expiresAt: number };
/** A plan-page ticket: an Arise session, or (from Podster, whose accounts are separate) a verified email. */
type PayTicket = { sessionToken: string; userId: number; expiresAt: number; email?: string; usedAt?: number; uses?: number; signedIn?: { user: any; token: string } };
/** Signs in the Arise account for a verified email, making one if there isn't one (Podster's All Access). */
export type EmailAccount = (email: string) => Promise<{ user: any; token: string } | null>;

// The plan-page codes live here so Podster's account routes can issue one for a verified email.
const payTickets = new Map<string, PayTicket>();
const PAY_TTL_MS = 2 * 60_000;
/** A code that opens arisetodo.com signed in to the Arise account for this email (Podster → All Access). */
export function issueEmailHandoff(email: string, at = Date.now()): string | null {
  for (const [c, k] of payTickets) if (k.expiresAt <= at) payTickets.delete(c);
  if (payTickets.size >= MAX_TICKETS) return null;
  const code = randomBytes(32).toString("hex");
  payTickets.set(code, { sessionToken: "", userId: 0, email: email.trim().toLowerCase(), expiresAt: at + PAY_TTL_MS });
  return code;
}
const TTL_MS = 60_000;
const MAX_TICKETS = 500;
const readerHosts = new Set(["arisereader.com", "www.arisereader.com"]);
const todoHosts = new Set<string>(TODO_HOSTS);

/** Accounts whose home is a hub on arisetodo.com. */
export function isHubAccount(user: any): boolean {
  return !!user && (user.isAdmin === true || user.role === "teacher" || user.role === "parent" || user.role === "todo");
}

function host(req: Request): string {
  return String(req.headers.host || "").split(":")[0].toLowerCase();
}

function noCache(res: Response): void {
  res.setHeader("Cache-Control", "no-store, private");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Referrer-Policy", "no-referrer");
}

export function registerAdminHandoffRoutes(
  app: Express,
  requireAuth: Authentication,
  opts: { getSession?: SessionLookup; now?: () => number; emailAccount?: EmailAccount } = {},
): void {
  const now = opts.now ?? Date.now;
  const getSession: SessionLookup = opts.getSession ?? (async (token) => (await import("./storage")).storage.getSession(token));
  const tickets = new Map<string, Ticket>();
  const sweepExpired = () => {
    const t = now();
    for (const [code, ticket] of tickets) if (ticket.expiresAt <= t) tickets.delete(code);
  };

  // A signed-in Reader account with a hub requests a random one-use code using their existing bearer token.
  app.post("/api/auth/admin-handoff/start", requireAuth, (req: any, res: Response) => {
    noCache(res);
    if (!readerHosts.has(host(req))) return res.status(403).json({ message: "Open Arise Reader to continue." });
    if (!isHubAccount(req.realUser) || !req.sessionToken) {
      return res.status(403).json({ message: "Only teacher, parent and LifeHub accounts open a hub." });
    }
    sweepExpired();
    if (tickets.size >= MAX_TICKETS) return res.status(429).json({ message: "Please retry in a moment." });

    const code = randomBytes(32).toString("hex");
    tickets.set(code, { sessionToken: String(req.sessionToken), userId: Number(req.realUser.id), expiresAt: now() + TTL_MS });
    res.json({ code, expiresInSeconds: TTL_MS / 1000 });
  });

  // From the Arise Reader iPhone app to its plan page in Safari: a one-use code so the person lands
  // signed in (no typing their password again). Any account can ask for one for itself; it's redeemed on
  // arisereader.com only, once, within two minutes. The code is never the session token.
  app.post("/api/auth/web-handoff/start", requireAuth, (req: any, res: Response) => {
    noCache(res);
    if (!req.realUser || !req.sessionToken || req.realUser.isAdmin) return res.status(403).json({ message: "Sign in again to continue." });
    const t = now();
    for (const [c, k] of payTickets) if (k.expiresAt <= t) payTickets.delete(c);
    if (payTickets.size >= MAX_TICKETS) return res.status(429).json({ message: "Please retry in a moment." });
    const code = randomBytes(32).toString("hex");
    payTickets.set(code, { sessionToken: String(req.sessionToken), userId: Number(req.realUser.id), expiresAt: t + PAY_TTL_MS });
    res.json({ code });
  });
  app.post("/api/auth/web-handoff/consume", async (req: Request, res: Response) => {
    noCache(res);
    // Redeemed on our own websites only: arisereader.com (the Reader plan) and arisetodo.com (All Access).
    if (!readerHosts.has(host(req)) && !todoHosts.has(host(req))) return res.status(403).json({ message: "Open arisereader.com or arisetodo.com to continue." });
    const code: unknown = req.body?.code;
    if (typeof code !== "string" || !/^[a-f0-9]{64}$/.test(code)) return res.status(400).json({ message: "Invalid sign-in link." });
    const ticket = payTickets.get(code);
    const t = now();
    // One person, one link: it can be opened again for a minute after its first use (the iPhone can hand
    // the same link to Safari twice), at most three times, and never after it expires.
    if (!ticket || ticket.expiresAt <= t || (ticket.usedAt && (t - ticket.usedAt > 60_000 || (ticket.uses ?? 0) >= 3))) {
      payTickets.delete(code);
      return res.status(401).json({ message: "This sign-in link expired. Please sign in." });
    }
    ticket.usedAt = ticket.usedAt ?? t; ticket.uses = (ticket.uses ?? 0) + 1;
    try {
      if (ticket.email) {
        // From Podster: the Arise account for that verified email (made now if there isn't one), once;
        // opening the link again gives the same sign-in.
        const got = ticket.signedIn ?? (opts.emailAccount ? await opts.emailAccount(ticket.email) : null);
        if (!got) return res.status(401).json({ message: "Please sign in." });
        ticket.signedIn = got; ticket.sessionToken = got.token; ticket.userId = Number(got.user.id);
        return res.json({ user: got.user, token: got.token });
      }
      const session = await getSession(ticket.sessionToken);
      if (!session?.user || Number(session.user.id) !== ticket.userId) return res.status(401).json({ message: "Please sign in." });
      return res.json({ user: session.user, token: ticket.sessionToken });
    } catch {
      return res.status(503).json({ message: "Could not complete sign-in. Please sign in." });
    }
  });

  // Redeem on the To-Do origin only. Remove the code before any async work;
  // two requests can never redeem one ticket.
  app.post("/api/auth/admin-handoff/consume", async (req: Request, res: Response) => {
    noCache(res);
    if (!todoHosts.has(host(req))) return res.status(403).json({ message: "Open arisetodo.com to continue." });
    const code: unknown = req.body?.code;
    if (typeof code !== "string" || !/^[a-f0-9]{64}$/.test(code)) {
      return res.status(400).json({ message: "Invalid sign-in link." });
    }
    sweepExpired();
    const ticket = tickets.get(code);
    tickets.delete(code);
    if (!ticket || ticket.expiresAt <= now()) {
      return res.status(401).json({ message: "This sign-in link expired. Please sign in again." });
    }
    try {
      const session = await getSession(ticket.sessionToken);
      if (!isHubAccount(session?.user) || Number(session!.user.id) !== ticket.userId) {
        return res.status(401).json({ message: "Your session has changed. Please sign in again." });
      }
      return res.json({ user: session!.user, token: ticket.sessionToken });
    } catch {
      console.error("Unable to verify the sign-in handoff.");
      return res.status(503).json({ message: "Could not complete sign-in. Please try again." });
    }
  });
}
