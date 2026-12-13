// Arise Business Hub's storage (Dec 12, 2026): plain rows in its own Supabase tables
// (migrations/business_suite.sql), read and written only by the server with the service key. The routes
// use this small interface, so the same rules run against an in-memory copy in the tests.
export type BizTable = "biz_workspaces" | "biz_members" | "biz_invites" | "biz_teams" | "biz_team_members" | "biz_objects" | "biz_object_versions" | "biz_shares" | "biz_activity" | "biz_inbox" | "biz_comments";
type Where = Record<string, string | number | boolean>;
export type SelectOpts = { in?: [string, (string | number)[]]; order?: [string, "asc" | "desc"]; limit?: number };

export interface BizDb {
  select<T>(table: BizTable, where: Where, opts?: SelectOpts): Promise<T[]>;
  /** Throws a BizClash when a row with the same key is already there. */
  insert<T extends object>(table: BizTable, row: T): Promise<void>;
  /** How many rows changed. */
  update(table: BizTable, where: Where, patch: Record<string, unknown>): Promise<number>;
  remove(table: BizTable, where: Where, opts?: Pick<SelectOpts, "in">): Promise<number>;
}

export class BizClash extends Error { constructor() { super("already there"); } }

/** Each table's key, for the in-memory copy (the real tables have the same primary keys). */
const KEYS: Record<BizTable, string[]> = {
  biz_workspaces: ["id"], biz_members: ["workspace_id", "user_id"], biz_invites: ["id"],
  biz_teams: ["id"], biz_team_members: ["team_id", "user_id"],
  biz_objects: ["id"], biz_object_versions: ["object_id", "version"], biz_shares: ["id"],
  biz_activity: ["id"], biz_inbox: ["id"], biz_comments: ["id"],
};

export function supabaseBizDb(getAdminSupabase: () => any): BizDb {
  const db = () => getAdminSupabase();
  const fail = (error: any) => { if (error?.code === "23505") throw new BizClash(); throw new Error(error?.message || "database error"); };
  return {
    async select(table, where, opts = {}) {
      let q = db().from(table).select("*").match(where);
      if (opts.in) q = q.in(opts.in[0], opts.in[1]);
      if (opts.order) q = q.order(opts.order[0], { ascending: opts.order[1] === "asc" });
      if (opts.limit) q = q.limit(opts.limit);
      const { data, error } = await q;
      if (error) fail(error);
      return (data ?? []) as any[];
    },
    async insert(table, row) {
      const { error } = await db().from(table).insert(row);
      if (error) fail(error);
    },
    async update(table, where, patch) {
      const { data, error } = await db().from(table).update(patch).match(where).select(KEYS[table][0]);
      if (error) fail(error);
      return (data ?? []).length;
    },
    async remove(table, where, opts = {}) {
      let q = db().from(table).delete().match(where);
      if (opts.in) q = q.in(opts.in[0], opts.in[1]);
      const { data, error } = await q.select(KEYS[table][0]);
      if (error) fail(error);
      return (data ?? []).length;
    },
  };
}

/** The same thing in memory, for the tests. */
export function memoryBizDb(): BizDb & { rows: Record<BizTable, any[]> } {
  const rows: Record<BizTable, any[]> = { biz_workspaces: [], biz_members: [], biz_invites: [], biz_teams: [], biz_team_members: [], biz_objects: [], biz_object_versions: [], biz_shares: [], biz_activity: [], biz_inbox: [], biz_comments: [] };
  const fits = (r: any, where: Where, opts: Pick<SelectOpts, "in"> = {}) =>
    Object.entries(where).every(([k, v]) => r[k] === v) && (!opts.in || opts.in[1].includes(r[opts.in[0]]));
  const copy = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
  return {
    rows,
    async select(table, where, opts = {}) {
      let out = rows[table].filter((r) => fits(r, where, opts)).map(copy);
      if (opts.order) { const [k, dir] = opts.order; out.sort((a, b) => (a[k] < b[k] ? -1 : a[k] > b[k] ? 1 : 0) * (dir === "asc" ? 1 : -1)); }
      if (opts.limit) out = out.slice(0, opts.limit);
      return out;
    },
    async insert(table, row) {
      const key = KEYS[table];
      if (rows[table].some((r) => key.every((k) => r[k] === (row as any)[k]))) throw new BizClash();
      rows[table].push(copy(row));
    },
    async update(table, where, patch) {
      const hit = rows[table].filter((r) => fits(r, where));
      for (const r of hit) Object.assign(r, copy(patch));
      return hit.length;
    },
    async remove(table, where, opts = {}) {
      const before = rows[table].length;
      rows[table] = rows[table].filter((r) => !fits(r, where, opts));
      return before - rows[table].length;
    },
  };
}
