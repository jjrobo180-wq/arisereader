// Arise Sites (shared/ariseSites.ts, server/ariseSites.ts): the owner's side of the API.
import { API_BASE } from "@/lib/queryClient";
import type { InboxEntry, SiteConfig } from "@shared/ariseSites";

export type MySite = { site: SiteConfig; url: string; linksUrl: string; waiting?: number; problems: string[] };

export function sitesApi(token: string | null) {
  const call = async <T,>(path: string, init: RequestInit = {}): Promise<T> => {
    const res = await fetch(`${API_BASE}${path}`, { ...init, headers: { ...(typeof init.body === "string" ? { "Content-Type": "application/json" } : {}), ...(init.headers as Record<string, string> | undefined), ...(token ? { Authorization: `Bearer ${token}` } : {}) } });
    const j = await res.json().catch(() => null);
    if (!res.ok) throw new Error(j?.message || "That didn't work. Try again.");
    return j as T;
  };
  return {
    mine: () => call<MySite>("/api/sites/mine"),
    save: (site: SiteConfig) => call<MySite>("/api/sites/mine", { method: "PUT", body: JSON.stringify({ site }) }),
    slug: (name: string) => call<{ slug: string; free: boolean; message: string }>(`/api/sites/slug?name=${encodeURIComponent(name)}`),
    image: (blob: Blob) => call<{ url: string }>("/api/sites/mine/image", { method: "POST", body: blob, headers: { "Content-Type": blob.type === "image/png" ? "image/png" : "image/jpeg" } }),
    inbox: () => call<{ entries: InboxEntry[] }>("/api/sites/mine/inbox").then((r) => r.entries),
    update: (id: string, change: { status?: InboxEntry["status"]; paid?: boolean }) => call<{ entry: InboxEntry; message: string }>(`/api/sites/mine/inbox/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(change) }),
    toMoney: (id: string) => call<{ entry: InboxEntry; message: string }>(`/api/sites/mine/inbox/${encodeURIComponent(id)}/money`, { method: "POST", body: "{}" }),
    remove: (id: string) => call<{ ok: true }>(`/api/sites/mine/inbox/${encodeURIComponent(id)}`, { method: "DELETE" }),
  };
}

/** Where a picture the site keeps is loaded from in the app (the iPhone app's own address isn't the server's). */
export const siteAsset = (ref: string) => (ref ? `${API_BASE}${ref}` : "");
