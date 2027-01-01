// Offline Ari's big food list (shared/offlineAi/foodList.ts): USDA FoodData Central's survey, standard reference (with
// chain restaurant items) and foundation foods, about 13,000, with household servings. Built from USDA's public
// downloads by script/buildOfflineFoods.py (.github/workflows/offline-foods.yml) into server/data/offlineFoods.json.
//   GET /api/offline-ai/foods?have=V   everyone: { same: true } when the phone already has version V, otherwise
//                                      { version, foods } (one food a line). Sent gzipped when the phone takes it.
// Data only, read by code the app already has, so a new list reaches phones with a server deploy.
import type { Express } from "express";
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import data from "./data/offlineFoods.json";

const FOODS: string = typeof (data as any)?.foods === "string" ? (data as any).foods : "";
export const OFFLINE_FOODS_VERSION = createHash("sha256").update(FOODS).digest("hex").slice(0, 16);
export const offlineFoodCount = () => (FOODS ? FOODS.trim().split("\n").length : 0);

let zipped: Buffer | null = null;
export function registerOfflineFoodRoutes(app: Express): void {
  app.get("/api/offline-ai/foods", (req, res) => {
    res.set("Cache-Control", "public, max-age=3600");
    if (String(req.query.have ?? "") === OFFLINE_FOODS_VERSION) return res.json({ same: true, version: OFFLINE_FOODS_VERSION });
    const body = JSON.stringify({ version: OFFLINE_FOODS_VERSION, foods: FOODS });
    if (/\bgzip\b/.test(String(req.headers["accept-encoding"] ?? ""))) {
      zipped ??= gzipSync(body);
      res.set({ "Content-Type": "application/json; charset=utf-8", "Content-Encoding": "gzip", Vary: "Accept-Encoding" });
      return res.end(zipped);
    }
    res.type("application/json").send(body);
  });
}
