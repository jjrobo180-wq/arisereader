// Arise Business Hub (Dec 12, 2026): the things a company works on, each kept as its own row (biz_objects): wiki
// pages and docs now, projects and files next. Each has a version number; a save is only taken over the version the
// person last saw (or they're told someone else changed it), and every earlier version is kept for restoring.
import { htmlText, sanitizeHtml } from "../office/docModel";
import type { BizGeneral, BizLevel, BizShareLevel } from "./access";

export const ITEM_KINDS = ["page", "doc", "project", "task", "folder"] as const;
export type BizItemKind = (typeof ITEM_KINDS)[number];
export const isItemKind = (v: unknown): v is BizItemKind => typeof v === "string" && (ITEM_KINDS as readonly string[]).includes(v);
export const ITEM_LABEL: Record<BizItemKind, string> = { page: "Wiki page", doc: "Doc", project: "Project", task: "Task", folder: "Folder" };

export const ITEM_TITLE_MAX = 120;
/** A page's formatted text (pictures aren't kept yet). */
export const ITEM_HTML_MAX = 400_000;
export const ITEM_TEXT_MAX = 20_000;
export const ITEM_VERSIONS_KEPT = 50;
export const BIZ_MAX_ITEMS = 20_000;
/** A share link: 24 characters, about 140 bits. */
export const LINK_TOKEN_LEN = 24;

export type BizItemRow = {
  id: string; workspace_id: string; kind: BizItemKind; parent_id: string | null; title: string;
  body: Record<string, unknown>; text: string; general: BizGeneral | null; version: number; sort: number;
  created_by: number; created_at: string; updated_by: number; updated_at: string; deleted_at: string | null; deleted_by: number | null;
};
export type BizVersionRow = { object_id: string; workspace_id: string; version: number; title: string; body: Record<string, unknown>; saved_by: number; saved_at: string };
export type BizShareRow = {
  id: string; workspace_id: string; object_id: string; to_kind: "user" | "team" | "link"; to_user: number | null; to_team: string | null;
  level: BizShareLevel; expires_at: string | null; token: string | null; password_hash: string | null; created_by: number; created_at: string;
};

/** An item in a list (no body). */
export type BizItemCard = {
  id: string; kind: BizItemKind; parentId: string | null; title: string; general: BizGeneral | null; level: BizLevel;
  version: number; sort: number; createdBy: number; updatedBy: number; updatedAt: string; deletedAt: string | null;
  /** A project's stages, a task's stage, people, dates and notes (shared/business/projects.ts). */
  fields?: Record<string, unknown>;
};
export type BizShareView = { id: string; to: "user" | "team" | "link"; userId: number | null; teamId: string | null; level: BizShareLevel; expiresAt: string | null; hasPassword: boolean; link: string | null; by: number };
/** An item opened: its body, my access, who it's shared with (for people who can share), and its general access in force. */
export type BizItemView = BizItemCard & { body: { html?: string }; shares: BizShareView[]; generalNow: BizGeneral; inheritedFrom: string | null };
export type BizVersionView = { version: number; title: string; savedBy: number; savedAt: string };
/** A share link opened by anyone, with no account. */
export type BizLinkView = { title: string; kind: BizItemKind; html: string; workspace: string; updatedAt: string };

const squash = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "");
export const cleanItemTitle = (v: unknown) => squash(v, ITEM_TITLE_MAX);
/** A page's HTML made safe: allowed tags only, no pictures or scripts. null when it's too long to keep (the save is
 *  turned back, never cut short). */
export function cleanItemHtml(raw: unknown): string | null {
  if (typeof raw !== "string" || !raw.trim()) return "";
  if (raw.length > ITEM_HTML_MAX * 2) return null;
  const safe = sanitizeHtml(raw).replace(/<img\b[^>]*>/gi, "");
  if (safe.length > ITEM_HTML_MAX) return null;
  return htmlText(safe).trim() || /<(table|ul|ol|hr)\b/i.test(safe) ? safe : "";
}
/** The plain text of a page, for search and previews. */
export const itemTextOf = (html: string) => htmlText(html).replace(/\s+/g, " ").trim().slice(0, ITEM_TEXT_MAX);

const ID_CHARS = "abcdefghijkmnpqrstuvwxyz23456789";
const TOKEN_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
const pick = (chars: string, n: number, rand: (n: number) => number) => Array.from({ length: n }, () => chars[rand(chars.length)]).join("");
export const makeItemId = (rand: (n: number) => number) => "o" + pick(ID_CHARS, 13, rand);
export const makeShareId = (rand: (n: number) => number) => "s" + pick(ID_CHARS, 13, rand);
export const isItemId = (v: unknown): v is string => typeof v === "string" && /^o[a-z2-9]{13}$/.test(v);
export const isShareId = (v: unknown): v is string => typeof v === "string" && /^s[a-z2-9]{13}$/.test(v);
export const makeLinkToken = (rand: (n: number) => number) => pick(TOKEN_CHARS, LINK_TOKEN_LEN, rand);
export const isLinkToken = (v: unknown): v is string => typeof v === "string" && new RegExp(`^[A-HJ-NP-Za-km-z2-9]{${LINK_TOKEN_LEN}}$`).test(v);
export const shareLink = (origin: string, token: string) => `${origin.replace(/\/+$/, "")}/app#/bshare/${token}`;

/** Is an item hidden because it, or something it's inside, is in the trash? */
export function inTrash(id: string, byId: Map<string, Pick<BizItemRow, "id" | "parent_id" | "deleted_at">>): boolean {
  const seen = new Set<string>();
  let cur = byId.get(id);
  while (cur && !seen.has(cur.id)) { if (cur.deleted_at) return true; seen.add(cur.id); cur = cur.parent_id ? byId.get(cur.parent_id) : undefined; }
  return false;
}

/** Would putting `id` inside `parent` make a loop? */
export function makesLoop(id: string, parent: string | null, byId: Map<string, Pick<BizItemRow, "id" | "parent_id">>): boolean {
  const seen = new Set<string>();
  let cur = parent;
  while (cur && !seen.has(cur)) { if (cur === id) return true; seen.add(cur); cur = byId.get(cur)?.parent_id ?? null; }
  return false;
}
