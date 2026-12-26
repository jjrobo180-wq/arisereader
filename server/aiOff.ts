// AI off on the server (shared/aiOff.ts): saved per account in settings, and checked in front of every AI route.
import type { Express, RequestHandler } from "express";
import { getAdminSupabase } from "./supabase";
import { AI_OFF, AI_OFF_MESSAGE } from "../shared/aiOff";

const KEY = (id: number) => `ai_off_u${id}`;
const cache = new Map<number, { off: boolean; at: number }>();
const KEEP_MS = 60_000;

export async function readAiOff(userId: number, db: () => any = getAdminSupabase): Promise<boolean> {
  const hit = cache.get(userId);
  if (hit && Date.now() - hit.at < KEEP_MS) return hit.off;
  const { data, error } = await db().from("settings").select("value").eq("key", KEY(userId)).maybeSingle();
  if (error) throw error;
  const off = data?.value === "1";
  cache.set(userId, { off, at: Date.now() });
  if (cache.size > 20000) cache.delete(cache.keys().next().value!);
  return off;
}

export async function saveAiOff(userId: number, off: boolean, db: () => any = getAdminSupabase): Promise<void> {
  const { error } = await db().from("settings").upsert({ key: KEY(userId), value: off ? "1" : "0" }, { onConflict: "key" });
  if (error) throw error;
  cache.set(userId, { off, at: Date.now() });
}

/** In front of every AI route: an account with the AI off is told so, and nothing is sent to the AI. */
export const aiOffGuard: RequestHandler = async (req: any, res, next) => {
  try {
    const user = req.adminPreview && req.realUser ? req.realUser : req.user;
    if (user && (await readAiOff(Number(user.id)))) return res.status(403).json({ code: AI_OFF, message: AI_OFF_MESSAGE });
  } catch (e: any) { console.error("[ai-off] check:", e?.message); }
  next();
};

export function registerAiOffRoutes(app: Express, authMiddleware: RequestHandler) {
  app.get("/api/ai-off", authMiddleware, async (req: any, res) => {
    res.set("Cache-Control", "no-store");
    try { res.json({ off: await readAiOff(Number(req.user.id)) }); } catch { res.status(503).json({ message: "Couldn't load your AI setting." }); }
  });
  app.put("/api/ai-off", authMiddleware, async (req: any, res) => {
    if (req.adminPreview) return res.status(403).json({ message: "Sign in to your own account to change this." });
    if (typeof req.body?.off !== "boolean") return res.status(400).json({ message: "Say on or off." });
    try { await saveAiOff(Number(req.user.id), req.body.off); res.json({ off: req.body.off }); } catch { res.status(503).json({ message: "Couldn't save your AI setting. Try again." }); }
  });
}
