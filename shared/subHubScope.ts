// A sub hub's own documents, notes, boards and chats (the owner, Dec 13, 2026: "a sub hub has its own documents,
// notes, boards, files and chats"). The plugins whose things are kept for the whole account (Docs, Sheets, Slides,
// Arise Notes, the Notes apps, Kanban and Messenger) keep a separate set for each sub hub: the app says which sub hub
// is open (client/src/lib/hubScope.ts) and the server keeps that sub hub's things apart from the main hub's.
// Drive and the hub's own Notes section were already separate: they're saved inside each hub.

/** The sub hub a request is for: its id (shared/hubSpaces.ts isHubSpaceId), or null for the main hubs. */
export const subHubOf = (v: unknown): string | null => (typeof v === "string" && /^h[a-z0-9]{8,24}$/.test(v) ? v : null);

/** Premium plugin data (/api/app-data/<app>) kept apart in each sub hub: the Notes apps and Kanban. */
export const SCOPED_APP_DATA = [/^notes-/, /^pro-kanban$/];
export const scopedAppId = (app: string, sub: string | null): string => (sub && SCOPED_APP_DATA.some((r) => r.test(app)) ? `${app}-in-${sub}` : app);

/** Does this list entry belong where we are? An entry with no sub hub is the main hubs'. */
export const inSubHub = (entrySub: unknown, sub: string | null): boolean => (typeof entrySub === "string" && entrySub ? entrySub : null) === sub;
